// Rope Physics: textures, materials and the backdrops of the five worlds. Everything is drawn
// here (canvas textures, simple geometry), there are no image files to load.
import * as THREE from 'three';

let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const srand = (s) => { seed = s; };

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// ---------- textures ----------
const TEX = {
  wood: (base = [168, 112, 62]) => canvasTex(256, 256, (g, w, h) => {
    srand(3);
    const [r, gg, b] = base;
    for (let i = 0; i < 4; i++) {
      const k = 0.88 + rnd() * 0.22;
      g.fillStyle = `rgb(${r * k | 0},${gg * k | 0},${b * k | 0})`;
      g.fillRect(0, (i * h) / 4, w, h / 4);
      g.strokeStyle = 'rgba(40,20,5,0.18)';
      for (let l = 0; l < 14; l++) {
        g.beginPath();
        const y0 = (i * h) / 4 + rnd() * (h / 4);
        g.moveTo(0, y0);
        for (let x = 0; x <= w; x += 16) g.lineTo(x, y0 + Math.sin(x * 0.03 + l) * 2.5 + (rnd() - 0.5) * 1.5);
        g.lineWidth = 0.6 + rnd() * 1.2;
        g.stroke();
      }
      g.fillStyle = 'rgba(30,15,0,0.45)';
      g.fillRect(0, (i * h) / 4, w, 2);
      for (let k2 = 0; k2 < 2; k2++) { g.beginPath(); g.ellipse(rnd() * w, (i + 0.5) * h / 4, 6 + rnd() * 5, 3, 0, 0, 7); g.fillStyle = 'rgba(60,30,10,0.35)'; g.fill(); }
    }
  }),
  metal: (base = [150, 158, 168]) => canvasTex(256, 256, (g, w, h) => {
    srand(5);
    const [r, gg, b] = base;
    g.fillStyle = `rgb(${r},${gg},${b})`; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + rnd() * 0.05})`; g.fillRect(rnd() * w, rnd() * h, 30 + rnd() * 80, 1); }
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.strokeRect(3, 3, w - 6, h - 6);
    for (const [x, y] of [[12, 12], [w - 12, 12], [12, h - 12], [w - 12, h - 12], [w / 2, 12], [w / 2, h - 12]]) {
      const gr = g.createRadialGradient(x - 2, y - 2, 1, x, y, 6); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(60,60,70,0.9)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    }
  }),
  stone: (base = [200, 170, 120]) => canvasTex(256, 256, (g, w, h) => {
    srand(7);
    const [r, gg, b] = base;
    g.fillStyle = 'rgb(90,72,50)'; g.fillRect(0, 0, w, h);
    const rows = 4;
    for (let i = 0; i < rows; i++) {
      const off = i % 2 ? w / 4 : 0;
      for (let j = -1; j < 3; j++) {
        const k = 0.85 + rnd() * 0.25;
        g.fillStyle = `rgb(${r * k | 0},${gg * k | 0},${b * k | 0})`;
        g.fillRect(off + (j * w) / 2 + 3, (i * h) / rows + 3, w / 2 - 6, h / rows - 6);
      }
    }
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,240,210' : '60,40,20'},${rnd() * 0.12})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  }),
  ice: () => canvasTex(256, 256, (g, w, h) => {
    srand(9);
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#e9f8ff'); gr.addColorStop(1, '#a9dcf5');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 14; i++) { g.lineWidth = 0.5 + rnd(); g.beginPath(); let x = rnd() * w, y = rnd() * h; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (rnd() - 0.5) * 60; y += (rnd() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.3})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  }),
  snow: () => canvasTex(128, 128, (g, w, h) => {
    srand(11);
    g.fillStyle = '#f4f9ff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '180,205,230' : '255,255,255'},${rnd() * 0.5})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  }),
  lab: () => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#dfe6f0'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c8d2e0'; g.fillRect(0, h * 0.82, w, h * 0.18);
    g.strokeStyle = 'rgba(40,60,90,0.35)'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
    g.fillStyle = '#58c8ff'; g.fillRect(16, h * 0.86, w * 0.35, 6);
    g.fillStyle = 'rgba(40,60,90,0.5)'; for (let i = 0; i < 4; i++) g.fillRect(w - 30 - i * 14, h * 0.86, 8, 8);
  }),
  crate: () => canvasTex(256, 256, (g, w, h) => {
    srand(13);
    g.fillStyle = '#b07a45'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,220,170' : '60,30,10'},0.12)`; g.fillRect(0, (i * h) / 5, w, h / 5 - 2); g.fillStyle = 'rgba(50,25,5,0.5)'; g.fillRect(0, (i * h) / 5 - 1, w, 2); }
    g.strokeStyle = '#6e4420'; g.lineWidth = 22; g.strokeRect(11, 11, w - 22, h - 22);
    g.beginPath(); g.moveTo(20, 20); g.lineTo(w - 20, h - 20); g.stroke();
    g.fillStyle = '#3c3c44'; for (const [x, y] of [[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  }),
  weight: () => canvasTex(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#5b6068'); gr.addColorStop(1, '#2a2e34');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8e8e8'; g.font = 'bold 84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('kg', w / 2, h / 2 + 6);
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
  }),
  basket: () => canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#8a5a2b'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) {
      const o = ((x + y) / 16) % 2;
      g.fillStyle = o ? '#c48a4a' : '#a46c34';
      g.fillRect(x + 1, y + 2, 14, 12);
      g.fillStyle = 'rgba(255,230,180,0.25)'; g.fillRect(x + 2, y + 3, 12, 3);
    }
  }),
  rope: () => canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = '#c9a46b'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8a6a3c'; g.lineWidth = 7;
    for (let y = -h; y < h * 2; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 40); g.stroke(); }
    g.strokeStyle = 'rgba(255,240,200,0.5)'; g.lineWidth = 2;
    for (let y = -h; y < h * 2; y += 22) { g.beginPath(); g.moveTo(0, y + 6); g.lineTo(w, y + 46); g.stroke(); }
  }),
  belt: () => canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#26282c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3a3e45'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 8, h);
    g.fillStyle = 'rgba(255,200,40,0.8)'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4);
  }),
  hazard: () => canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#f2b51a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b1b1b';
    for (let x = -h; x < w + h; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 20, 0); g.lineTo(x + 20 - h, h); g.lineTo(x - h, h); g.fill(); }
  }),
  kugli: (c1, c2) => canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = c1; g.fillRect(0, 0, w, h);
    g.fillStyle = c2; g.fillRect(0, h * 0.42, w, h * 0.16);
    for (let i = 0; i < 8; i++) { g.beginPath(); g.arc((i + 0.5) * (w / 8), h * 0.22, 5, 0, 7); g.arc((i + 0.5) * (w / 8), h * 0.78, 5, 0, 7); g.fill(); }
  }),
  lava: () => canvasTex(256, 128, (g, w, h) => {
    srand(17);
    g.fillStyle = '#251410'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ff7a1a'; g.lineCap = 'round';
    for (let i = 0; i < 26; i++) { g.lineWidth = 1 + rnd() * 3; g.beginPath(); let x = rnd() * w, y = rnd() * h; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 40; y += (rnd() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
  }),
  galaxy: () => canvasTex(256, 128, (g, w, h) => {
    srand(19);
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#16113a'); gr.addColorStop(0.5, '#3a1f6e'); gr.addColorStop(1, '#0d1a40');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.7})`; const s = rnd() < 0.1 ? 2 : 1; g.fillRect(rnd() * w, rnd() * h, s, s); }
  }),
  magnetBall: () => canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#d8333a'; g.fillRect(0, 0, w / 2, h);
    g.fillStyle = '#3a7bd8'; g.fillRect(w / 2, 0, w / 2, h);
    g.fillStyle = '#fff'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', w / 4, h / 2); g.fillText('S', (3 * w) / 4, h / 2);
  }),
  glow: () => canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }),
  arrows: () => canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const y of [32, 96]) { g.beginPath(); g.moveTo(34, y + 14); g.lineTo(64, y - 14); g.lineTo(94, y + 14); g.stroke(); }
  }),
  swirl: () => canvasTex(256, 256, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = 5;
    for (let a = 0; a < 6; a++) { g.beginPath(); for (let t = 0; t < 1; t += 0.02) { const r = t * w * 0.48, ang = a * 1.047 + t * 5; t === 0 ? g.moveTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r) : g.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r); } g.stroke(); }
  }),
};

// ---------- materials ----------
export class Materials {
  constructor(world) {
    this.world = world;
    this.list = [];
    this.tex = {};
    this.cache = {};
  }
  t(name, ...a) { const k = name + a.join(); return this.tex[k] || (this.tex[k] = TEX[name](...a)); }
  m(key, make) {
    if (this.cache[key]) return this.cache[key];
    const mat = make();
    this.list.push(mat);
    return (this.cache[key] = mat);
  }
  // material of a block surface by its physical material name
  surface(mat) {
    const w = this.world;
    switch (mat) {
      case 'metal': case 'steel': return this.m('metal', () => new THREE.MeshStandardMaterial({ map: this.t('metal', w === 1 ? [150, 140, 125] : [150, 158, 170]), metalness: 0.65, roughness: 0.42 }));
      case 'ice': return this.m('ice', () => new THREE.MeshStandardMaterial({ map: this.t('ice'), color: 0xd4f1ff, metalness: 0.05, roughness: 0.12, transparent: true, opacity: 0.86, envMapIntensity: 1.6 }));
      case 'snow': return this.m('snow', () => new THREE.MeshStandardMaterial({ map: this.t('snow'), roughness: 0.95 }));
      case 'stone': return this.m('stone', () => new THREE.MeshStandardMaterial({ map: this.t('stone', w === 4 ? [214, 182, 128] : [176, 170, 160]), roughness: 0.9 }));
      case 'lab': return this.m('lab', () => new THREE.MeshStandardMaterial({ map: this.t('lab'), roughness: 0.45, metalness: 0.1 }));
      case 'glass': return this.m('glass', () => new THREE.MeshStandardMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0.45, roughness: 0.05, metalness: 0.1, envMapIntensity: 2 }));
      case 'rubber': return this.m('rubber', () => new THREE.MeshStandardMaterial({ color: 0x2b2d33, roughness: 0.8 }));
      case 'spikes': return this.m('spikes', () => new THREE.MeshStandardMaterial({ color: 0x8b929c, metalness: 0.8, roughness: 0.3 }));
      default: return this.m('wood', () => new THREE.MeshStandardMaterial({ map: this.t('wood', w === 2 ? [150, 120, 95] : [168, 112, 62]), roughness: 0.78 }));
    }
  }
  crate(mat) {
    if (mat === 'metal' || mat === 'steel') return this.m('weight', () => new THREE.MeshStandardMaterial({ map: this.t('weight'), metalness: 0.7, roughness: 0.38 }));
    if (mat === 'stone' || mat === 'ice' || mat === 'snow' || mat === 'glass') return this.surface(mat);
    return this.m('crate', () => new THREE.MeshStandardMaterial({ map: this.t('crate'), roughness: 0.72 }));
  }
  goal() {
    const w = this.world;
    if (w === 0) return this.m('goal', () => new THREE.MeshStandardMaterial({ map: this.t('basket'), roughness: 0.85 }));
    if (w === 1) return this.m('goal', () => new THREE.MeshStandardMaterial({ map: this.t('hazard'), roughness: 0.55, metalness: 0.2 }));
    if (w === 2) return this.m('goal', () => new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88 }));
    if (w === 3) return this.m('goal', () => new THREE.MeshStandardMaterial({ color: 0xe8ecf4, roughness: 0.35, metalness: 0.4, emissive: 0x3a2a88, emissiveIntensity: 0.25 }));
    return this.m('goal', () => new THREE.MeshStandardMaterial({ map: this.t('stone', [222, 190, 130]), roughness: 0.85, color: 0xffe2b0 }));
  }
  ball(skin, mat) {
    if (mat === 'steel') return this.m('steel', () => new THREE.MeshStandardMaterial({ color: 0xd9dde4, metalness: 1, roughness: 0.16 }));
    if (mat === 'magnet') return this.m('magnetball', () => new THREE.MeshStandardMaterial({ map: this.t('magnetBall'), metalness: 0.5, roughness: 0.3 }));
    if (mat === 'stone') return this.surface('stone');
    if (mat === 'snow') return this.surface('snow');
    if (mat === 'ice') return this.surface('ice');
    if (mat === 'metal') return this.m('steel', () => new THREE.MeshStandardMaterial({ color: 0xd9dde4, metalness: 1, roughness: 0.16 }));
    return this.m('skin-' + skin, () => {
      switch (skin) {
        case 'minz': return new THREE.MeshPhysicalMaterial({ map: this.t('kugli', '#34d6b4', '#127a6c'), roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
        case 'gold': return new THREE.MeshStandardMaterial({ color: 0xffc23d, metalness: 1, roughness: 0.22 });
        case 'glas': return new THREE.MeshPhysicalMaterial({ color: 0xbfe8ff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.55, clearcoat: 1, envMapIntensity: 2 });
        case 'lava': return new THREE.MeshStandardMaterial({ map: this.t('lava'), emissiveMap: this.t('lava'), emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.7 });
        case 'galaxie': return new THREE.MeshStandardMaterial({ map: this.t('galaxy'), emissiveMap: this.t('galaxy'), emissive: 0xffffff, emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.3 });
        default: return new THREE.MeshPhysicalMaterial({ map: this.t('kugli', '#ff8a1f', '#d94f0c'), roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.25 });
      }
    });
  }
  dispose() {
    for (const m of this.list) m.dispose();
    for (const t of Object.values(this.tex)) t.dispose();
    this.list = []; this.tex = {}; this.cache = {};
  }
}

// ---------- backdrops ----------
// sky gradient on a big plane far behind the play area
function sky(top, mid, bottom) {
  const tex = canvasTex(4, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, top); gr.addColorStop(0.55, mid); gr.addColorStop(1, bottom);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(900, 420), new THREE.MeshBasicMaterial({ map: tex, depthWrite: false, fog: false, toneMapped: false }));
  m.position.set(8, 60, -200);
  m.renderOrder = -10;
  return m;
}

// a mountain or hill silhouette
function ridge(x0, x1, base, height, rough, color, z, s) {
  srand(s);
  const shape = new THREE.Shape();
  shape.moveTo(x0, base - 30);
  const n = 80;
  const peaks = Array.from({ length: 6 }, () => [x0 + rnd() * (x1 - x0), height * (0.55 + rnd() * 0.45), 0.6 + rnd() * 1.4]);
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    let y = 0;
    for (const [px, ph, pw] of peaks) y = Math.max(y, ph * Math.exp(-(((x - px) / ((x1 - x0) * 0.09 * pw)) ** 2)));
    y += Math.sin(x * 0.7 + s) * rough + Math.sin(x * 2.3 + s * 3) * rough * 0.4;
    shape.lineTo(x, base + y);
  }
  shape.lineTo(x1, base - 30);
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false }));
  mesh.position.z = z;
  return mesh;
}

function treesInstanced(count, area, crown, trunk, snow, s) {
  srand(s);
  const g = new THREE.Group();
  const cone = new THREE.ConeGeometry(1, 2.4, 7);
  cone.translate(0, 1.2, 0);
  const trunkG = new THREE.CylinderGeometry(0.16, 0.22, 0.9, 6);
  trunkG.translate(0, -0.3, 0);
  const cm = new THREE.MeshLambertMaterial({ color: crown });
  const tm = new THREE.MeshLambertMaterial({ color: trunk });
  const ci = new THREE.InstancedMesh(cone, cm, count * 2), ti = new THREE.InstancedMesh(trunkG, tm, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  let k = 0;
  for (let i = 0; i < count; i++) {
    const x = area[0] + rnd() * (area[1] - area[0]), z = area[2] + rnd() * (area[3] - area[2]);
    const size = 0.7 + rnd() * 0.7;
    p.set(x, area[4], z); sc.set(size, size * (0.9 + rnd() * 0.4), size);
    m.compose(p, q, sc); ti.setMatrixAt(i, m);
    m.compose(p, q, sc); ci.setMatrixAt(k++, m);
    p.y += size * 1.1; sc.multiplyScalar(0.75); m.compose(p, q, sc); ci.setMatrixAt(k++, m);
  }
  if (snow) ci.instanceColor = null;
  g.add(ci, ti);
  return g;
}

function cloud(x, y, z, s, color = 0xffffff, opacity = 0.95) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false, fog: false });
  const geo = new THREE.SphereGeometry(1, 10, 8);
  srand(Math.round(x * 13 + y * 7));
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set((i - 2) * 1.1 * s + (rnd() - 0.5) * s, Math.sin(i) * 0.35 * s, 0);
    m.scale.set((1.1 + rnd() * 0.6) * s, (0.65 + rnd() * 0.35) * s, 0.6 * s);
    g.add(m);
  }
  g.position.set(x, y, z);
  return g;
}

function gearShape(r, teeth, hole) {
  const s = new THREE.Shape();
  const n = teeth * 4;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, k = i % 4 < 2 ? 1 : 0.84;
    const x = Math.cos(a) * r * k, y = Math.sin(a) * r * k;
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  const h = new THREE.Path(); h.absarc(0, 0, r * hole, 0, Math.PI * 2, true); s.holes.push(h);
  return s;
}

// The worlds: colours of the light, a backdrop group and its animation.
export function buildTheme(wi, W, H, q) {
  const group = new THREE.Group();
  const anim = [];
  let T;
  const cx = W / 2;
  if (wi === 0) {
    T = { fog: 0xbcdcef, fogNear: 34, fogFar: 150, hemi: [0xdff2ff, 0x5d7a3a, 1.1], sun: [0xfff1d6, 2.6], sunDir: [-0.45, 0.8, 0.55], exposure: 1.0 };
    group.add(sky('#5aa8e8', '#a9d6f2', '#e8f4f2'));
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow(), color: 0xfff3c0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sun.scale.set(40, 40, 1); sun.position.set(-40, 70, -180); group.add(sun);
    group.add(ridge(-120, 140, 6, 38, 1.2, 0x9cb9d4, -150, 3), ridge(-90, 110, 2, 22, 0.8, 0x7fa58a, -90, 5), ridge(-60, 80, -2, 9, 0.5, 0x5f9a4c, -45, 9));
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 160), new THREE.MeshLambertMaterial({ color: 0x5f9e3f }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(cx, -2.6, -70); group.add(ground);
    group.add(treesInstanced(Math.round(55 * q.decor), [-40, 56, -70, -22, -2.6], 0x2f7a34, 0x6b4a2a, false, 21));
    const clouds = [cloud(-8, 30, -110, 3.2), cloud(22, 36, -130, 4), cloud(44, 26, -100, 2.6), cloud(-34, 38, -150, 4.6)];
    for (const c of clouds) group.add(c);
    anim.push((dt) => { for (const c of clouds) { c.position.x += dt * 0.5; if (c.position.x > 70) c.position.x = -50; } });
  } else if (wi === 1) {
    T = { fog: 0x2a2420, hemi: [0xffd9a8, 0x3a2e24, 0.75], sun: [0xffe2b8, 2.3], sunDir: [-0.35, 0.75, 0.6], exposure: 1.05, back: true };
    group.add(sky('#1a1714', '#2d2620', '#3b3027'));
    const wallTex = canvasTex(256, 256, (g, w, h) => {
      srand(31);
      g.fillStyle = '#4a2f24'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) for (let x = (y / 32) % 2 ? -32 : 0; x < w; x += 64) { const k = 0.8 + rnd() * 0.3; g.fillStyle = `rgb(${112 * k | 0},${62 * k | 0},${48 * k | 0})`; g.fillRect(x + 2, y + 2, 60, 28); }
    });
    wallTex.repeat.set(10, 5);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(64, 32), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95, color: 0xb0a8a0 }));
    wall.position.set(cx, H / 2 + 2, -3.2); wall.receiveShadow = true; group.add(wall);
    // girders, pipes, windows
    const steel = new THREE.MeshStandardMaterial({ color: 0x5a6068, metalness: 0.7, roughness: 0.5 });
    for (const x of [-6, 22]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 30, 0.8), steel); b.position.set(x, H / 2, -2.6); b.castShadow = false; group.add(b); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(60, 0.7, 0.8), steel); beam.position.set(cx, H + 2.2, -2.6); group.add(beam);
    const pipeM = new THREE.MeshStandardMaterial({ color: 0x9a6a3a, metalness: 0.8, roughness: 0.35 });
    for (const [y, r] of [[H + 0.8, 0.22], [-1.2, 0.3]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 60, 10), pipeM); p.rotation.z = Math.PI / 2; p.position.set(cx, y, -2.8); group.add(p); }
    const winM = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
    for (let i = 0; i < 5; i++) { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3), winM); w.position.set(-10 + i * 9, H + 6.5, -3.15); group.add(w); }
    const gearM = new THREE.MeshStandardMaterial({ color: 0x4a4238, metalness: 0.75, roughness: 0.5 });
    const gears = [];
    for (const [x, y, r, sp] of [[-5, 3, 3.2, 0.25], [21.5, 6, 3.6, -0.2], [-3, 10.5, 2, -0.4], [24, 0, 2.2, 0.36]]) {
      const g = new THREE.Mesh(new THREE.ExtrudeGeometry(gearShape(r, 14, 0.3), { depth: 0.4, bevelEnabled: false }), gearM);
      g.position.set(x, y, -3.0); group.add(g); gears.push([g, sp]);
    }
    anim.push((dt) => { for (const [g, sp] of gears) g.rotation.z += sp * dt; });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), new THREE.MeshStandardMaterial({ color: 0x3c3a38, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, -2.4, -2); floor.receiveShadow = true; group.add(floor);
  } else if (wi === 2) {
    T = { fog: 0xd8ecfb, fogNear: 34, fogFar: 150, hemi: [0xf0f8ff, 0x9fb8d0, 1.25], sun: [0xffffff, 2.2], sunDir: [-0.5, 0.7, 0.5], exposure: 1.0 };
    group.add(sky('#8fc3ef', '#cfe6f8', '#f1f8ff'));
    group.add(ridge(-120, 140, 4, 44, 1.5, 0xc7dbef, -150, 41), ridge(-90, 120, 0, 26, 1, 0xe6f1fb, -95, 43), ridge(-60, 90, -2, 10, 0.6, 0xf6fbff, -45, 47));
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 160), new THREE.MeshLambertMaterial({ color: 0xf2f7fc }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(cx, -2.6, -70); group.add(ground);
    group.add(treesInstanced(Math.round(50 * q.decor), [-40, 56, -70, -22, -2.6], 0x3e6b5e, 0x5a4636, true, 51));
    // falling snow
    const n = Math.round(500 * q.decor), pos = new Float32Array(n * 3);
    srand(53);
    for (let i = 0; i < n; i++) { pos[i * 3] = -14 + rnd() * 44; pos[i * 3 + 1] = -3 + rnd() * 20; pos[i * 3 + 2] = -14 + rnd() * 17; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const snow = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.85, depthWrite: false }));
    group.add(snow);
    anim.push((dt, t) => {
      for (let i = 0; i < n; i++) {
        pos[i * 3 + 1] -= dt * (0.8 + (i % 7) * 0.12);
        pos[i * 3] += Math.sin(t * 0.7 + i) * dt * 0.3;
        if (pos[i * 3 + 1] < -3) pos[i * 3 + 1] = 17;
      }
      geo.attributes.position.needsUpdate = true;
    });
  } else if (wi === 3) {
    T = { fog: 0x0b0f24, hemi: [0xa9b8ff, 0x1a1030, 0.9], sun: [0xe6ecff, 2.1], sunDir: [-0.3, 0.7, 0.65], exposure: 1.05, back: true };
    group.add(sky('#04050f', '#0d1030', '#1b1440'));
    const n = Math.round(900 * q.decor), pos = new Float32Array(n * 3);
    srand(61);
    for (let i = 0; i < n; i++) { pos[i * 3] = -90 + rnd() * 200; pos[i * 3 + 1] = -30 + rnd() * 110; pos[i * 3 + 2] = -120 - rnd() * 40; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    group.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.45, sizeAttenuation: true, fog: false })));
    const planetTex = canvasTex(256, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffb36b'); gr.addColorStop(0.4, '#d9614a'); gr.addColorStop(0.7, '#8e3a6e'); gr.addColorStop(1, '#3a2a6e'); g.fillStyle = gr; g.fillRect(0, 0, w, h); srand(63); for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.12})`; g.fillRect(0, rnd() * h, w, 2 + rnd() * 6); } });
    const planet = new THREE.Mesh(new THREE.SphereGeometry(16, 40, 24), new THREE.MeshStandardMaterial({ map: planetTex, roughness: 0.9, fog: false }));
    planet.position.set(34, 26, -110); group.add(planet);
    const ring = new THREE.Mesh(new THREE.RingGeometry(20, 28, 64), new THREE.MeshBasicMaterial({ color: 0xffd6a8, transparent: true, opacity: 0.35, side: THREE.DoubleSide, fog: false }));
    ring.position.copy(planet.position); ring.rotation.set(1.2, 0.3, 0.2); group.add(ring);
    anim.push((dt) => { planet.rotation.y += dt * 0.03; });
    // the lab: a back wall with windows into space
    const panel = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#1d2238'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2f3858'; g.lineWidth = 4; for (let i = 0; i <= 4; i++) { g.strokeRect(2, (i * h) / 4 + 2, w - 4, h / 4 - 4); } g.fillStyle = '#58c8ff'; g.fillRect(10, h / 2 - 2, 40, 4); g.fillStyle = '#ff5ad1'; g.fillRect(w - 50, 10, 30, 4); });
    panel.repeat.set(8, 3);
    const wallShape = new THREE.Shape(); wallShape.moveTo(-24, -6); wallShape.lineTo(40, -6); wallShape.lineTo(40, 22); wallShape.lineTo(-24, 22); wallShape.lineTo(-24, -6);
    for (const [x, y, w, h] of [[-3, 3, 7, 6], [12, 3, 7, 6]]) { const p = new THREE.Path(); p.moveTo(x, y); p.lineTo(x, y + h); p.lineTo(x + w, y + h); p.lineTo(x + w, y); p.lineTo(x, y); wallShape.holes.push(p); }
    const wallGeo = new THREE.ShapeGeometry(wallShape);
    const uv = wallGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 8, uv.getY(i) / 8);
    const wall = new THREE.Mesh(wallGeo, new THREE.MeshStandardMaterial({ map: panel, roughness: 0.6, metalness: 0.3 }));
    wall.position.z = -3.2; wall.receiveShadow = true; group.add(wall);
    const frameM = new THREE.MeshStandardMaterial({ color: 0x8a93b8, metalness: 0.8, roughness: 0.3, emissive: 0x2244aa, emissiveIntensity: 0.4 });
    for (const [x, y, w, h] of [[-3, 3, 7, 6], [12, 3, 7, 6]]) {
      for (const [bx, by, bw, bh] of [[x + w / 2, y, w + 0.4, 0.3], [x + w / 2, y + h, w + 0.4, 0.3], [x, y + h / 2, 0.3, h], [x + w, y + h / 2, 0.3, h]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.4), frameM); b.position.set(bx, by, -3.0); group.add(b); }
    }
    const strip = new THREE.MeshBasicMaterial({ color: 0x58c8ff });
    for (const y of [-0.9, H + 1.2]) { const s = new THREE.Mesh(new THREE.BoxGeometry(60, 0.08, 0.1), strip); s.position.set(cx, y, -3.05); group.add(s); }
  } else {
    T = { fog: 0x2a1c10, hemi: [0xffe0b0, 0x40281a, 0.8], sun: [0xffd8a0, 2.4], sunDir: [-0.4, 0.75, 0.55], exposure: 1.05, back: true, torches: true };
    group.add(sky('#2a1608', '#4a2c14', '#6a4220'));
    const blocks = canvasTex(256, 256, (g, w, h) => {
      srand(71);
      g.fillStyle = '#3c2a18'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 64) for (let x = (y / 64) % 2 ? -64 : 0; x < w; x += 128) { const k = 0.75 + rnd() * 0.3; g.fillStyle = `rgb(${196 * k | 0},${156 * k | 0},${104 * k | 0})`; g.fillRect(x + 3, y + 3, 122, 58); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,40,20,${rnd() * 0.25})`; g.fillRect(x + 3 + rnd() * 120, y + 3 + rnd() * 56, 3, 3); } }
      g.strokeStyle = 'rgba(80,50,20,0.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(140, 70); g.lineTo(170, 100); g.lineTo(160, 124); g.stroke();
    });
    blocks.repeat.set(8, 4);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(64, 32), new THREE.MeshStandardMaterial({ map: blocks, roughness: 0.95, color: 0x8a7a66 }));
    wall.position.set(cx, H / 2 + 2, -3.2); wall.receiveShadow = true; group.add(wall);
    const colM = new THREE.MeshStandardMaterial({ map: TEX.stone([214, 180, 126]), roughness: 0.9 });
    for (const x of [-4.5, 20.5]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 22, 16), colM); c.position.set(x, H / 2, -2.2); c.receiveShadow = true; group.add(c);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.8, 3.2), colM); cap.position.set(x, H + 1.2, -2.2); group.add(cap);
    }
    const vineM = new THREE.MeshLambertMaterial({ color: 0x3f7a2c });
    srand(73);
    for (let i = 0; i < 6; i++) {
      const pts = []; const x0 = -6 + rnd() * 28; for (let k = 0; k < 4; k++) pts.push(new THREE.Vector3(x0 + Math.sin(k * 1.3 + i) * 0.6, H + 3 - k * (0.7 + rnd() * 0.5), -3.0 + rnd() * 0.2));
      const v = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.08, 5), vineM); group.add(v);
    }
    // torches with flickering flames
    const flames = [];
    const flameTex = TEX.glow();
    for (const [x, y] of [[-1.2, 7.5], [17.2, 7.5]]) {
      const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 1, 6), new THREE.MeshStandardMaterial({ color: 0x3a2a1a })); holder.position.set(x, y, -2.8); group.add(holder);
      const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color: 0xff9a3a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      f.position.set(x, y + 0.75, -2.7); f.scale.set(1.2, 1.6, 1); group.add(f);
      const light = new THREE.PointLight(0xff9a40, 18, 12, 1.6); light.position.set(x, y + 0.9, -1.6); group.add(light);
      flames.push([f, light]);
    }
    anim.push((dt, t) => { for (let i = 0; i < flames.length; i++) { const k = 0.85 + Math.sin(t * 9 + i * 2) * 0.08 + Math.sin(t * 23 + i) * 0.06; flames[i][0].scale.set(1.1 * k, 1.6 * k, 1); flames[i][1].intensity = 18 * k; } });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), new THREE.MeshStandardMaterial({ map: TEX.stone([150, 120, 85]), roughness: 0.95 }));
    floor.material.map.repeat.set(20, 8);
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, -2.4, -2); floor.receiveShadow = true; group.add(floor);
  }
  return { group, anim, ...T, update(dt, t) { for (const f of anim) f(dt, t); } };
}

export { TEX };
