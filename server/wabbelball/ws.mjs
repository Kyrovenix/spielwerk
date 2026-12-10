// A small WebSocket implementation (RFC 6455) on top of node:http, without dependencies:
// handshake, masked client frames, text messages, ping/pong, close. Fragmented messages are put
// together up to a size limit; binary messages are refused.
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export function acceptKey(key) {
  return createHash('sha1').update(key + GUID).digest('base64');
}

// Finish the upgrade of an HTTP request; returns a Socket or null (request refused).
export function upgrade(req, socket, { maxMessage = 16384 } = {}) {
  const key = req.headers['sec-websocket-key'];
  if (req.headers.upgrade?.toLowerCase() !== 'websocket' || !key || req.headers['sec-websocket-version'] !== '13') {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return null;
  }
  socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Accept: ${acceptKey(key)}`, '', ''].join('\r\n'));
  socket.setNoDelay(true);
  return new Socket(socket, maxMessage);
}

export class Socket extends EventEmitter {
  constructor(sock, maxMessage) {
    super();
    this.sock = sock;
    this.max = maxMessage;
    this.buf = Buffer.alloc(0);
    this.parts = [];
    this.partLen = 0;
    this.open = true;
    this.alive = true;
    sock.on('data', (d) => this.data(d));
    sock.on('close', () => this.closed(1006));
    sock.on('error', () => this.closed(1006));
  }

  data(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.open) {
      const b = this.buf;
      if (b.length < 2) return;
      const fin = (b[0] & 0x80) !== 0, op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
      let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; const hi = b.readUInt32BE(2); len = b.readUInt32BE(6); off = 10; if (hi) { this.fail(1009); return; } }
      if (!masked) { this.fail(1002); return; } // clients must mask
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
      if (this.partLen > this.max) { this.fail(1009); return; }
      if (fin) {
        const text = Buffer.concat(this.parts).toString('utf8');
        this.parts = []; this.partLen = 0;
        this.emit('message', text);
      }
      return;
    }
    this.fail(1002);
  }

  send(data, op = 0x1) {
    if (!this.open) return;
    const payload = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
    const n = payload.length;
    const head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeUInt32BE(0, 2); h.writeUInt32BE(n, 6); return h; })();
    try { this.sock.write(Buffer.concat([head, payload])); } catch { this.closed(1006); }
  }

  json(o) { this.send(JSON.stringify(o)); }
  ping() { this.alive = false; this.send(Buffer.alloc(0), 0x9); }

  close(code = 1000) {
    if (!this.open) return;
    const p = Buffer.alloc(2); p.writeUInt16BE(code, 0);
    this.send(p, 0x8);
    this.open = false;
    try { this.sock.end(); } catch { /* gone */ }
    this.emit('close', code);
  }
  fail(code) { this.close(code); try { this.sock.destroy(); } catch { /* gone */ } }
  closed(code) { if (!this.open) return; this.open = false; this.emit('close', code); }
}
