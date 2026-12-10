// Small particle system with a fixed pool (no garbage while playing). Kinds:
// sand (grains thrown up), dust (soft puffs), spark (short light on strong hits), confetti (points),
// ring (expanding circle for touches of the net and the end of a rally).
const SAND = 0, DUST = 1, SPARK = 2, CONF = 3, RING = 4;

export class Particles {
  constructor(max = 400) {
    this.max = max;
    const f = () => new Float32Array(max);
    this.x = f(); this.y = f(); this.vx = f(); this.vy = f(); this.life = f(); this.age = f(); this.size = f(); this.rot = f();
    this.kind = new Uint8Array(max);
    this.col = new Array(max).fill('#fff');
    this.n = 0;
    this.level = 1; // 0 off, 0.5 low, 1 normal, 1.5 many
  }
  setLevel(l) { this.level = l; if (!l) this.n = 0; }
  add(kind, x, y, vx, vy, life, size, col) {
    if (!this.level) return;
    let i = this.n;
    if (i >= this.max) { i = (Math.random() * this.max) | 0; } else this.n++;
    this.kind[i] = kind; this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy;
    this.life[i] = life; this.age[i] = 0; this.size[i] = size; this.col[i] = col; this.rot[i] = Math.random() * 6.28;
  }
  count(n) { return Math.max(0, Math.round(n * this.level)); }

  sandBurst(x, y, power, col) {
    const n = this.count(6 + power * 10);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const v = 60 + Math.random() * 140 * (0.5 + power);
      this.add(SAND, x + (Math.random() - 0.5) * 30, y, Math.cos(a) * v, Math.sin(a) * v, 0.45 + Math.random() * 0.4, 1.4 + Math.random() * 1.8, col);
    }
    const d = this.count(2 + power * 2);
    for (let i = 0; i < d; i++) this.add(DUST, x + (Math.random() - 0.5) * 40, y - 4, (Math.random() - 0.5) * 30, -10 - Math.random() * 15, 0.6 + Math.random() * 0.4, 10 + Math.random() * 10, col);
  }
  runDust(x, y, dir, col) {
    if (Math.random() > 0.35 * this.level) return;
    this.add(DUST, x - dir * 20, y, -dir * (10 + Math.random() * 20), -6 - Math.random() * 8, 0.45, 6 + Math.random() * 5, col);
  }
  spark(x, y, nx, ny, power, col = '#fff6d6') {
    const n = this.count(4 + power * 8);
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(ny, nx) + (Math.random() - 0.5) * 2.4, v = 80 + Math.random() * 160 * power;
      this.add(SPARK, x, y, Math.cos(a) * v, Math.sin(a) * v, 0.18 + Math.random() * 0.16, 1.5 + Math.random() * 1.5, col);
    }
  }
  confetti(x, y, cols, n = 26) {
    n = this.count(n);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6, v = 160 + Math.random() * 200;
      this.add(CONF, x + (Math.random() - 0.5) * 30, y, Math.cos(a) * v, Math.sin(a) * v, 1.2 + Math.random() * 0.8, 3 + Math.random() * 3, cols[i % cols.length]);
    }
  }
  ring(x, y, r, col, life = 0.4) { if (this.level) this.add(RING, x, y, r, 0, life, 2, col); }

  update(dt) {
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      const age = this.age[i] + dt;
      if (age >= this.life[i]) continue;
      const k = this.kind[i];
      let vx = this.vx[i], vy = this.vy[i];
      if (k === SAND) { vy += 700 * dt; vx *= 0.98; }
      else if (k === DUST) { vx *= 0.96; vy *= 0.96; }
      else if (k === SPARK) { vx *= 0.9; vy *= 0.9; }
      else if (k === CONF) { vy += 380 * dt; vx *= 0.985; vy *= 0.985; this.rot[i] += dt * 8; }
      let x = this.x[i], y = this.y[i];
      if (k !== RING) { x += vx * dt; y += vy * dt; }
      if (k === SAND && y > 504) { y = 504; vy *= -0.2; vx *= 0.6; }
      if (k === CONF && y > 520) { y = 520; vy = 0; vx *= 0.8; }
      this.x[j] = x; this.y[j] = y; this.vx[j] = vx; this.vy[j] = vy; this.age[j] = age;
      this.life[j] = this.life[i]; this.size[j] = this.size[i]; this.kind[j] = k; this.col[j] = this.col[i]; this.rot[j] = this.rot[i];
      j++;
    }
    this.n = j;
  }

  draw(ctx) {
    for (let i = 0; i < this.n; i++) {
      const k = this.kind[i], t = this.age[i] / this.life[i], s = this.size[i];
      ctx.fillStyle = this.col[i];
      if (k === SAND) { ctx.globalAlpha = 1 - t * t; ctx.fillRect(this.x[i] - s / 2, this.y[i] - s / 2, s, s); }
      else if (k === DUST) { ctx.globalAlpha = 0.28 * (1 - t); ctx.beginPath(); ctx.arc(this.x[i], this.y[i], s * (0.6 + t * 0.8), 0, Math.PI * 2); ctx.fill(); }
      else if (k === SPARK) { ctx.globalAlpha = 1 - t; ctx.beginPath(); ctx.arc(this.x[i], this.y[i], s * (1 - t * 0.5), 0, Math.PI * 2); ctx.fill(); }
      else if (k === CONF) {
        ctx.globalAlpha = t > 0.8 ? (1 - t) * 5 : 1;
        ctx.save(); ctx.translate(this.x[i], this.y[i]); ctx.rotate(this.rot[i]); ctx.scale(1, Math.cos(this.rot[i] * 1.7)); ctx.fillRect(-s / 2, -s / 4, s, s / 2); ctx.restore();
      } else if (k === RING) {
        ctx.globalAlpha = 0.6 * (1 - t); ctx.strokeStyle = this.col[i]; ctx.lineWidth = 2.5 * (1 - t) + 0.5;
        ctx.beginPath(); ctx.arc(this.x[i], this.y[i], this.vx[i] * (0.4 + t), 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  clear() { this.n = 0; }
}
