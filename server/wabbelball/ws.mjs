// A small WebSocket implementation (RFC 6455) on top of node:http, without dependencies:
// handshake, masked client frames, text messages, ping/pong, close.
//
// Kept small on purpose (no npm package, see README.md "Warum ohne Paket"), and strict:
//   * only GET upgrades with a valid 16-byte key and version 13
//   * no extensions: frames with RSV bits are refused; binary messages are refused
//   * control frames must be final and at most 125 bytes; unknown opcodes close the connection
//   * a message is at most `maxMessage` bytes and at most `maxFrames` fragments, text must be UTF-8
//   * what waits to be sent to a slow receiver is limited (`maxBuffered`): above it the connection
//     is closed instead of filling the memory of the server
//   * an error in a 'message' listener closes only that connection (1011)
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const utf8 = new TextDecoder('utf-8', { fatal: true });

export function acceptKey(key) {
  return createHash('sha1').update(key + GUID).digest('base64');
}

// Finish the upgrade of an HTTP request; returns a Socket or null (request refused).
export function upgrade(req, socket, { maxMessage = 16384, maxFrames = 64, maxBuffered = 256 * 1024 } = {}) {
  const key = req.headers['sec-websocket-key'];
  const okKey = typeof key === 'string' && /^[A-Za-z0-9+/]{22}==$/.test(key) && Buffer.from(key, 'base64').length === 16;
  if (req.method !== 'GET' || String(req.headers.upgrade || '').toLowerCase() !== 'websocket' || !okKey || req.headers['sec-websocket-version'] !== '13') {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    return null;
  }
  socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Accept: ${acceptKey(key)}`, '', ''].join('\r\n'));
  socket.setNoDelay(true);
  return new Socket(socket, { maxMessage, maxFrames, maxBuffered });
}

export class Socket extends EventEmitter {
  constructor(sock, { maxMessage = 16384, maxFrames = 64, maxBuffered = 256 * 1024 } = {}) {
    super();
    this.sock = sock;
    this.max = maxMessage;
    this.maxFrames = maxFrames;
    this.maxBuffered = maxBuffered;
    this.buf = Buffer.alloc(0);
    this.parts = [];
    this.partLen = 0;
    this.open = true;
    this.alive = true;
    sock.on('data', (d) => { try { this.data(d); } catch { this.fail(1011); } });
    sock.on('close', () => this.closed(1006));
    // the other side went away (half-closed): close ours too, so nothing stays open
    sock.on('end', () => { if (this.open) this.fail(1006); });
    sock.on('error', () => this.closed(1006));
  }

  data(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.open) {
      const b = this.buf;
      if (b.length < 2) return;
      const fin = (b[0] & 0x80) !== 0, rsv = b[0] & 0x70, op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
      if (rsv) { this.fail(1002); return; } // no extensions were agreed
      let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; const hi = b.readUInt32BE(2); len = b.readUInt32BE(6); off = 10; if (hi) { this.fail(1009); return; } }
      if (!masked) { this.fail(1002); return; } // clients must mask
      if (op >= 0x8 && (!fin || len > 125)) { this.fail(1002); return; } // control frames: final and short
      if (len > this.max) { this.fail(1009); return; }
      if (b.length < off + 4 + len) return;
      const mask = b.subarray(off, off + 4), payload = Buffer.from(b.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      this.buf = b.subarray(off + 4 + len);
      this.frame(fin, op, payload);
    }
  }

  frame(fin, op, payload) {
    if (op === 0x8) { this.close(payload.length >= 2 ? payload.readUInt16BE(0) : 1000); return; }
    if (op === 0x9) { this.send(payload, 0xa); return; }
    if (op === 0xa) { this.alive = true; return; }
    if (op === 0x2) { this.fail(1003); return; }
    if (op === 0x1 || op === 0x0) {
      if (op === 0x1 && this.parts.length) { this.fail(1002); return; }
      if (op === 0x0 && !this.parts.length) { this.fail(1002); return; }
      this.parts.push(payload);
      this.partLen += payload.length;
      if (this.partLen > this.max || this.parts.length > this.maxFrames) { this.fail(1009); return; }
      if (fin) {
        const all = Buffer.concat(this.parts);
        this.parts = []; this.partLen = 0;
        let text;
        try { text = utf8.decode(all); } catch { this.fail(1007); return; }
        // a listener that throws ends only this connection, never the server
        try { this.emit('message', text); } catch { this.fail(1011); }
      }
      return;
    }
    this.fail(1002); // unknown opcode
  }

  send(data, op = 0x1) {
    if (!this.open) return;
    // a receiver that does not read: close instead of piling up data
    if (op < 0x8 && this.sock.writableLength > this.maxBuffered) { this.fail(1008); return; }
    const payload = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
    const n = payload.length;
    const head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeUInt32BE(0, 2); h.writeUInt32BE(n, 6); return h; })();
    try { this.sock.write(Buffer.concat([head, payload])); } catch { this.closed(1006); }
  }

  json(o) { this.send(JSON.stringify(o)); }
  ping() { this.alive = false; this.send(Buffer.alloc(0), 0x9); }

  close(code = 1000) {
    if (!this.open) return;
    const p = Buffer.alloc(2); p.writeUInt16BE(code >= 1000 && code < 5000 && code !== 1005 && code !== 1006 ? code : 1000, 0);
    this.send(p, 0x8);
    this.open = false;
    try { this.sock.end(); } catch { /* gone */ }
    this.emit('close', code);
  }
  fail(code) { this.close(code); try { this.sock.destroy(); } catch { /* gone */ } }
  closed(code) { if (!this.open) return; this.open = false; this.parts = []; this.buf = Buffer.alloc(0); this.emit('close', code); }
}
