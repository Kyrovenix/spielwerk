// The station radar in the corner of the HUD: a sweep turns once every 1.8 s and every robot
// it passes lights up where it was at that moment, then fades. The supply drop is always
// shown. A snowstorm puts static on the screen.
const RANGE = 48; // metres from the centre to the rim
const PERIOD = 1.8;

export class Radar {
  constructor(canvas, world) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.pings = new Map();
    this.sweep = 0;
    this.time = 0;
    // outlines of the buildings: tall, static boxes
    this.walls = world.colliders.filter((c) => !c.dynamic && c.max[1] > 1.9 && c.min[1] < 1 && c.max[0] - c.min[0] < 40 && c.max[2] - c.min[2] < 40);
  }

  reset() { this.pings.clear(); }

  draw(dt, o) {
    const { player, robots, supply, storm, pads } = o;
    const c = this.c, g = this.g, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
    if (!W || !H) return;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    this.time += dt;
    const R = W / 2 - 2 * dpr, cx = W / 2, cy = H / 2, k = R / RANGE;
    const P = player.pos, yaw = player.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const toS = (x, z) => { const dx = x - P.x, dz = z - P.z; return [cx + (dx * rx + dz * rz) * k, cy - (dx * fx + dz * fz) * k]; };
    g.clearRect(0, 0, W, H);
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2);
    g.fillStyle = 'rgba(8,14,22,0.62)'; g.fill();
    g.clip();
    // buildings
    g.fillStyle = 'rgba(160,190,220,0.16)';
    for (const w of this.walls) {
      if (w.off) continue;
      const a = toS(w.min[0], w.min[2]), b = toS(w.max[0], w.min[2]), d = toS(w.max[0], w.max[2]), e = toS(w.min[0], w.max[2]);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(d[0], d[1]); g.lineTo(e[0], e[1]); g.closePath(); g.fill();
    }
    // range rings
    g.strokeStyle = 'rgba(120,255,190,0.16)'; g.lineWidth = dpr;
    for (const f of [0.33, 0.66]) { g.beginPath(); g.arc(cx, cy, R * f, 0, Math.PI * 2); g.stroke(); }
    // sweep: a fading wedge behind the line
    const prev = this.sweep;
    this.sweep = (this.sweep + (dt / PERIOD) * Math.PI * 2) % (Math.PI * 2);
    const sw = this.sweep;
    if (g.createConicGradient) {
      const gr = g.createConicGradient(sw - 1.2, cx, cy);
      gr.addColorStop(0, 'rgba(90,255,170,0)'); gr.addColorStop(1.2 / (Math.PI * 2), 'rgba(90,255,170,0.26)'); gr.addColorStop(1.2 / (Math.PI * 2) + 0.001, 'rgba(90,255,170,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, sw - 1.2, sw); g.closePath(); g.fill();
    }
    g.strokeStyle = 'rgba(120,255,190,0.55)'; g.lineWidth = 1.5 * dpr;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(sw) * R, cy + Math.sin(sw) * R); g.stroke();
    const passed = (a) => {
      let d0 = (a - prev + Math.PI * 4) % (Math.PI * 2), d1 = (sw - prev + Math.PI * 4) % (Math.PI * 2);
      return d0 <= d1;
    };
    // robots ping when the sweep passes them, at the place they were
    for (const e of robots.list) {
      if (!e.alive) continue;
      const [sx, sy] = toS(e.pos.x, e.pos.z);
      const a = Math.atan2(sy - cy, sx - cx);
      if (passed(a)) this.pings.set(e, { x: e.pos.x, z: e.pos.z, t: this.time, type: e.type });
    }
    for (const [e, p] of this.pings) {
      const age = this.time - p.t;
      if (age > PERIOD * 1.05 || !e.alive) { if (age > PERIOD * 1.05) this.pings.delete(e); if (!e.alive && age > 0.4) this.pings.delete(e); continue; }
      let al = Math.max(0, 1 - age / (PERIOD * 1.05));
      if (storm > 0.3) al *= Math.random() < storm * 0.5 ? 0.15 : 1;
      const [sx, sy] = toS(p.x, p.z);
      const s = dpr * (p.type === 'groomer' ? 6 : p.type === 'heavy' ? 4.5 : p.type === 'tick' ? 2.4 : 3.2);
      g.fillStyle = p.type === 'mender' ? `rgba(80,255,150,${al})` : p.type === 'groomer' ? `rgba(255,150,60,${al})` : `rgba(255,70,50,${al})`;
      if (p.type === 'groomer') g.fillRect(sx - s, sy - s * 0.7, s * 2, s * 1.4);
      else if (p.type === 'sentinel') { g.beginPath(); g.moveTo(sx, sy - s * 1.3); g.lineTo(sx + s * 1.1, sy + s * 0.8); g.lineTo(sx - s * 1.1, sy + s * 0.8); g.closePath(); g.fill(); }
      else { g.beginPath(); g.arc(sx, sy, s, 0, Math.PI * 2); g.fill(); }
    }
    // supplies: pads faintly, the drop clearly (pinned to the rim when out of range)
    for (const p of pads) {
      if (!p.active) continue;
      const [sx, sy] = toS(p.x, p.z);
      g.fillStyle = p.kind === 'med' ? 'rgba(255,110,100,0.55)' : 'rgba(255,205,80,0.5)';
      g.fillRect(sx - 1.5 * dpr, sy - 1.5 * dpr, 3 * dpr, 3 * dpr);
    }
    const t = supply?.target;
    if (t) {
      let [sx, sy] = toS(t.x, t.z);
      const dx = sx - cx, dy = sy - cy, l = Math.hypot(dx, dy), m = R - 7 * dpr;
      if (l > m) { sx = cx + (dx / l) * m; sy = cy + (dy / l) * m; }
      const s = 5 * dpr * (1 + 0.15 * Math.sin(this.time * 6));
      g.fillStyle = '#ffd23a';
      g.beginPath(); g.moveTo(sx, sy - s); g.lineTo(sx + s, sy); g.lineTo(sx, sy + s); g.lineTo(sx - s, sy); g.closePath(); g.fill();
    }
    // static in a storm
    if (storm > 0.05) {
      const n = Math.floor(storm * 140);
      for (let i = 0; i < n; i++) {
        g.fillStyle = `rgba(200,230,255,${Math.random() * 0.35 * storm})`;
        g.fillRect(Math.random() * W, Math.random() * H, dpr * 1.5, dpr * 1.5);
      }
    }
    g.restore();
    // you, in the middle
    g.fillStyle = '#f2f5f8';
    g.beginPath(); g.moveTo(cx, cy - 6 * dpr); g.lineTo(cx + 4.5 * dpr, cy + 4.5 * dpr); g.lineTo(cx, cy + 2.5 * dpr); g.lineTo(cx - 4.5 * dpr, cy + 4.5 * dpr); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(160,255,200,0.4)'; g.lineWidth = 1.5 * dpr;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
  }
}
