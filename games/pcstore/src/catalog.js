'use strict';
// =====================================================================
//  HARDWARE-KATALOG
//  Alle Hersteller- und Produktnamen des Spiels stehen in dieser Datei.
//  Zum Verfremden (z. B. „AMD“ → „AND“) einfach BRAND und LINE ändern.
// =====================================================================

const BRAND = {
  amd: 'AMD', intel: 'Intel', nvidia: 'NVIDIA',
  asus: 'ASUS', msi: 'MSI', gigabyte: 'Gigabyte', asrock: 'ASRock',
  corsair: 'Corsair', gskill: 'G.Skill', kingston: 'Kingston', crucial: 'Crucial',
  samsung: 'Samsung', wd: 'WD', seagate: 'Seagate',
  bequiet: 'be quiet!', seasonic: 'Seasonic', noctua: 'Noctua', arctic: 'Arctic',
  thermalright: 'Thermalright', coolermaster: 'Cooler Master',
  fractal: 'Fractal Design', nzxt: 'NZXT', lianli: 'Lian Li', sharkoon: 'Sharkoon',
  sapphire: 'Sapphire', powercolor: 'PowerColor', zotac: 'Zotac', palit: 'Palit', xfx: 'XFX',
  varta: 'Varta', noname: 'NoName', generic: '',
};
const LINE = {
  ryzen: 'Ryzen', core: 'Core', ultra: 'Core Ultra', geforce: 'GeForce', radeon: 'Radeon', arc: 'Arc',
};

const CAT = {
  cpu:     { name: 'Prozessor',          plural: 'Prozessoren' },
  mb:      { name: 'Mainboard',          plural: 'Mainboards' },
  ram:     { name: 'Arbeitsspeicher',    plural: 'Arbeitsspeicher' },
  gpu:     { name: 'Grafikkarte',        plural: 'Grafikkarten' },
  storage: { name: 'Speicher',           plural: 'SSDs & Festplatten' },
  psu:     { name: 'Netzteil',           plural: 'Netzteile' },
  cooler:  { name: 'CPU-Kühler',         plural: 'CPU-Kühler' },
  fan:     { name: 'Gehäuselüfter',      plural: 'Gehäuselüfter' },
  led:     { name: 'LED-Streifen',       plural: 'RGB & LED' },
  case:    { name: 'Gehäuse',            plural: 'Gehäuse' },
  cmos:    { name: 'Knopfzelle',         plural: 'Knopfzellen' },
  supply:  { name: 'Verbrauchsmaterial', plural: 'Verbrauchsmaterial' },
  tool:    { name: 'Werkzeug',           plural: 'Werkzeug & Diagnose' },
};
const CAT_ORDER = ['cpu', 'mb', 'ram', 'gpu', 'storage', 'psu', 'cooler', 'fan', 'led', 'case', 'cmos', 'supply', 'tool'];

const SOCKET = {
  LGA1151: { mem: ['DDR4'], pkg: [0.0375, 0.0375], vendor: 'intel', lever: true },
  LGA1200: { mem: ['DDR4'], pkg: [0.0375, 0.0375], vendor: 'intel', lever: true },
  LGA1700: { mem: ['DDR4', 'DDR5'], pkg: [0.045, 0.0375], vendor: 'intel', lever: true },
  LGA1851: { mem: ['DDR5'], pkg: [0.045, 0.0375], vendor: 'intel', lever: true },
  LGA1954: { mem: ['DDR5'], pkg: [0.0475, 0.0375], vendor: 'intel', lever: true },
  AM4:     { mem: ['DDR4'], pkg: [0.040, 0.040], vendor: 'amd', lever: true, pga: true },
  AM5:     { mem: ['DDR5'], pkg: [0.040, 0.040], vendor: 'amd', lever: true },
  AM6:     { mem: ['DDR6'], pkg: [0.042, 0.042], vendor: 'amd', lever: true },
};
const MEM_JEDEC = { DDR4: 2133, DDR5: 4800, DDR6: 8000 };
const ALL_SOCKETS = Object.keys(SOCKET);

const CATALOG = {};
function P(d) {
  if (d.released == null) d.released = -999;
  d.basePrice = d.price;
  CATALOG[d.id] = d;
  return d;
}

// ---------------------------------------------------------------- CPUs
function cpu(id, brand, name, o) { return P(Object.assign({ id, cat: 'cpu', brand, name }, o)); }
cpu('cpu_r5_2600',   'amd', `${LINE.ryzen} 5 2600`,    { socket: 'AM4', cores: 6, threads: 12, base: 3.4, boost: 3.9, tdp: 65, pwr: 80,  igpu: false, st: 48, mt: 36, game: 48, price: 45, gen: 2000, legacy: true });
cpu('cpu_r5_3600',   'amd', `${LINE.ryzen} 5 3600`,    { socket: 'AM4', cores: 6, threads: 12, base: 3.6, boost: 4.2, tdp: 65, pwr: 88,  igpu: false, st: 58, mt: 44, game: 58, price: 60, gen: 3000, legacy: true });
cpu('cpu_r7_3700x',  'amd', `${LINE.ryzen} 7 3700X`,   { socket: 'AM4', cores: 8, threads: 16, base: 3.6, boost: 4.4, tdp: 65, pwr: 88,  igpu: false, st: 60, mt: 56, game: 60, price: 85, gen: 3000, legacy: true });
cpu('cpu_r5_5600',   'amd', `${LINE.ryzen} 5 5600`,    { socket: 'AM4', cores: 6, threads: 12, base: 3.5, boost: 4.4, tdp: 65, pwr: 76,  igpu: false, st: 70, mt: 50, game: 68, price: 89, gen: 5000 });
cpu('cpu_r7_5700x3d','amd', `${LINE.ryzen} 7 5700X3D`, { socket: 'AM4', cores: 8, threads: 16, base: 3.0, boost: 4.1, tdp: 105, pwr: 110, igpu: false, st: 68, mt: 62, game: 90, price: 199, gen: 5000 });
cpu('cpu_r5_7600',   'amd', `${LINE.ryzen} 5 7600`,    { socket: 'AM5', cores: 6, threads: 12, base: 3.8, boost: 5.1, tdp: 65, pwr: 88,  igpu: true, st: 88, mt: 62, game: 86, price: 169, gen: 7000 });
cpu('cpu_r5_9600x',  'amd', `${LINE.ryzen} 5 9600X`,   { socket: 'AM5', cores: 6, threads: 12, base: 3.9, boost: 5.4, tdp: 65, pwr: 88,  igpu: true, st: 97, mt: 70, game: 92, price: 209, gen: 9000 });
cpu('cpu_r7_9700x',  'amd', `${LINE.ryzen} 7 9700X`,   { socket: 'AM5', cores: 8, threads: 16, base: 3.8, boost: 5.5, tdp: 65, pwr: 88,  igpu: true, st: 100, mt: 90, game: 96, price: 299, gen: 9000 });
cpu('cpu_r7_9800x3d','amd', `${LINE.ryzen} 7 9800X3D`, { socket: 'AM5', cores: 8, threads: 16, base: 4.7, boost: 5.2, tdp: 120, pwr: 140, igpu: true, st: 97, mt: 97, game: 128, price: 469, gen: 9000 });
cpu('cpu_r9_9900x',  'amd', `${LINE.ryzen} 9 9900X`,   { socket: 'AM5', cores: 12, threads: 24, base: 4.4, boost: 5.6, tdp: 120, pwr: 162, igpu: true, st: 101, mt: 132, game: 97, price: 369, gen: 9000 });
cpu('cpu_r9_9950x',  'amd', `${LINE.ryzen} 9 9950X`,   { socket: 'AM5', cores: 16, threads: 32, base: 4.3, boost: 5.7, tdp: 170, pwr: 200, igpu: true, st: 103, mt: 168, game: 99, price: 549, gen: 9000 });
cpu('cpu_r9_9950x3d','amd', `${LINE.ryzen} 9 9950X3D`, { socket: 'AM5', cores: 16, threads: 32, base: 4.3, boost: 5.7, tdp: 170, pwr: 200, igpu: true, st: 102, mt: 170, game: 130, price: 689, gen: 9000 });

cpu('cpu_i5_9400f',  'intel', `${LINE.core} i5-9400F`,  { socket: 'LGA1151', cores: 6, threads: 6, base: 2.9, boost: 4.1, tdp: 65, pwr: 75, igpu: false, st: 55, mt: 30, game: 52, price: 50, gen: 9, legacy: true });
cpu('cpu_i7_8700',   'intel', `${LINE.core} i7-8700`,   { socket: 'LGA1151', cores: 6, threads: 12, base: 3.2, boost: 4.6, tdp: 65, pwr: 95, igpu: true, st: 58, mt: 38, game: 56, price: 70, gen: 8, legacy: true });
cpu('cpu_i5_10400f', 'intel', `${LINE.core} i5-10400F`, { socket: 'LGA1200', cores: 6, threads: 12, base: 2.9, boost: 4.3, tdp: 65, pwr: 90, igpu: false, st: 60, mt: 41, game: 60, price: 70, gen: 10, legacy: true });
cpu('cpu_i3_12100f', 'intel', `${LINE.core} i3-12100F`, { socket: 'LGA1700', cores: 4, threads: 8, base: 3.3, boost: 4.3, tdp: 60, pwr: 80, igpu: false, st: 74, mt: 34, game: 66, price: 79, gen: 12 });
cpu('cpu_i5_12400f', 'intel', `${LINE.core} i5-12400F`, { socket: 'LGA1700', cores: 6, threads: 12, base: 2.5, boost: 4.4, tdp: 65, pwr: 117, igpu: false, st: 77, mt: 52, game: 74, price: 109, gen: 12 });
cpu('cpu_i5_14400f', 'intel', `${LINE.core} i5-14400F`, { socket: 'LGA1700', cores: 10, threads: 16, base: 2.5, boost: 4.7, tdp: 65, pwr: 148, igpu: false, st: 83, mt: 70, game: 81, price: 149, gen: 14 });
cpu('cpu_i5_14600k', 'intel', `${LINE.core} i5-14600K`, { socket: 'LGA1700', cores: 14, threads: 20, base: 3.5, boost: 5.3, tdp: 125, pwr: 181, igpu: true, st: 94, mt: 108, game: 93, price: 229, gen: 14, oc: true });
cpu('cpu_i7_14700k', 'intel', `${LINE.core} i7-14700K`, { socket: 'LGA1700', cores: 20, threads: 28, base: 3.4, boost: 5.6, tdp: 125, pwr: 253, igpu: true, st: 99, mt: 148, game: 98, price: 339, gen: 14, oc: true });
cpu('cpu_i9_14900k', 'intel', `${LINE.core} i9-14900K`, { socket: 'LGA1700', cores: 24, threads: 32, base: 3.2, boost: 6.0, tdp: 125, pwr: 253, igpu: true, st: 104, mt: 165, game: 102, price: 449, gen: 14, oc: true });
cpu('cpu_u5_245k',   'intel', `${LINE.ultra} 5 245K`,   { socket: 'LGA1851', cores: 14, threads: 14, base: 4.2, boost: 5.2, tdp: 125, pwr: 159, igpu: true, st: 99, mt: 112, game: 88, price: 239, gen: 200, oc: true });
cpu('cpu_u7_265k',   'intel', `${LINE.ultra} 7 265K`,   { socket: 'LGA1851', cores: 20, threads: 20, base: 3.9, boost: 5.5, tdp: 125, pwr: 250, igpu: true, st: 103, mt: 148, game: 93, price: 289, gen: 200, oc: true });
cpu('cpu_u9_285k',   'intel', `${LINE.ultra} 9 285K`,   { socket: 'LGA1851', cores: 24, threads: 24, base: 3.7, boost: 5.7, tdp: 125, pwr: 250, igpu: true, st: 107, mt: 168, game: 96, price: 549, gen: 200, oc: true });

// ---------------------------------------------------------------- Mainboards
function mb(id, brand, name, o) { return P(Object.assign({ id, cat: 'mb', brand, name, ramSlots: 4, m2: 2, sata: 4, debug: 'none', pcb: 'black', sink: '#3b3f45', accent: '#9aa1a8' }, o)); }
mb('mb_b360m',          'asus',     'PRIME B360M-A',            { socket: 'LGA1151', chipset: 'B360', form: 'mATX', mem: 'DDR4', m2: 1, sata: 6, price: 60, legacy: true, sink: '#2c3036', accent: '#c9ced4' });
mb('mb_b460m',          'gigabyte', 'B460M DS3H',               { socket: 'LGA1200', chipset: 'B460', form: 'mATX', mem: 'DDR4', m2: 1, sata: 6, price: 65, legacy: true, sink: '#34383d', accent: '#e07b2a' });
mb('mb_b450_tomahawk',  'msi',      'B450 TOMAHAWK MAX',        { socket: 'AM4', chipset: 'B450', form: 'ATX', mem: 'DDR4', m2: 1, sata: 6, debug: 'leds', price: 80, legacy: true, sink: '#2b2d31', accent: '#b8bcc2' });
mb('mb_b450m',          'asus',     'PRIME B450M-A II',         { socket: 'AM4', chipset: 'B450', form: 'mATX', mem: 'DDR4', m2: 1, sata: 4, price: 69, sink: '#30343a', accent: '#d5d9de' });
mb('mb_b550_tomahawk',  'msi',      'MAG B550 TOMAHAWK',        { socket: 'AM4', chipset: 'B550', form: 'ATX', mem: 'DDR4', m2: 2, sata: 6, debug: 'leds', price: 129, sink: '#45484d', accent: '#c7cbd0' });
mb('mb_b650m_hdv',      'asrock',   'B650M-HDV/M.2',            { socket: 'AM5', chipset: 'B650', form: 'mATX', mem: 'DDR5', ramSlots: 2, m2: 2, sata: 4, price: 109, sink: '#2a2c30', accent: '#8f969d' });
mb('mb_b650_tomahawk',  'msi',      'MAG B650 TOMAHAWK WIFI',   { socket: 'AM5', chipset: 'B650', form: 'ATX', mem: 'DDR5', m2: 2, sata: 6, debug: 'leds', price: 189, sink: '#4a4d52', accent: '#cfd3d8' });
mb('mb_x870e_strix',    'asus',     'ROG STRIX X870E-E GAMING WIFI', { socket: 'AM5', chipset: 'X870E', form: 'ATX', mem: 'DDR5', m2: 2, sata: 4, debug: 'qcode', price: 479, sink: '#1d1f23', accent: '#e0263d' });
mb('mb_b760m_ds3h',     'gigabyte', 'B760M DS3H DDR4',          { socket: 'LGA1700', chipset: 'B760', form: 'mATX', mem: 'DDR4', m2: 2, sata: 4, price: 99, sink: '#383c41', accent: '#e07b2a' });
mb('mb_b760_tuf',       'asus',     'TUF GAMING B760-PLUS WIFI',{ socket: 'LGA1700', chipset: 'B760', form: 'ATX', mem: 'DDR5', m2: 2, sata: 4, debug: 'leds', price: 169, sink: '#3d3a33', accent: '#d8b04a' });
mb('mb_z790_tomahawk',  'msi',      'MAG Z790 TOMAHAWK WIFI',   { socket: 'LGA1700', chipset: 'Z790', form: 'ATX', mem: 'DDR5', m2: 2, sata: 7, debug: 'leds', price: 249, oc: true, sink: '#4a4d52', accent: '#cfd3d8' });
mb('mb_b860m_aorus',    'gigabyte', 'B860M AORUS ELITE WIFI6E', { socket: 'LGA1851', chipset: 'B860', form: 'mATX', mem: 'DDR5', m2: 2, sata: 4, debug: 'leds', price: 169, sink: '#2f3237', accent: '#f08a1c' });
mb('mb_z890_strix',     'asus',     'ROG STRIX Z890-E GAMING WIFI', { socket: 'LGA1851', chipset: 'Z890', form: 'ATX', mem: 'DDR5', m2: 2, sata: 4, debug: 'qcode', price: 459, oc: true, sink: '#1d1f23', accent: '#e0263d' });

// ---------------------------------------------------------------- RAM (Preis = 2er-Kit)
function ram(id, brand, name, o) { return P(Object.assign({ id, cat: 'ram', brand, name, kit: 2, color: '#1c1d20', rgb: false }, o)); }
ram('ram_ddr4_2400_4',     'kingston', 'ValueRAM DDR4-2400 4 GB',        { mem: 'DDR4', gb: 4, speed: 2400, price: 20, legacy: true, bare: true, color: '#1f6a3a' });
ram('ram_ddr4_2666_8',     'crucial',  'DDR4-2666 8 GB',                 { mem: 'DDR4', gb: 8, speed: 2666, price: 30, legacy: true, bare: true, color: '#1f6a3a' });
ram('ram_ddr4_3200_8',     'kingston', 'FURY Beast DDR4-3200 8 GB',      { mem: 'DDR4', gb: 8, speed: 3200, price: 39, color: '#16171a' });
ram('ram_ddr4_3200_16',    'corsair',  'Vengeance LPX DDR4-3200 16 GB',  { mem: 'DDR4', gb: 16, speed: 3200, price: 69, color: '#121316' });
ram('ram_ddr4_3600_16',    'gskill',   'Ripjaws V DDR4-3600 16 GB',      { mem: 'DDR4', gb: 16, speed: 3600, price: 79, color: '#a3141f' });
ram('ram_ddr5_5600_8',     'kingston', 'FURY Beast DDR5-5600 8 GB',      { mem: 'DDR5', gb: 8, speed: 5600, price: 69, color: '#16171a' });
ram('ram_ddr5_6000_16',    'corsair',  'Vengeance DDR5-6000 16 GB',      { mem: 'DDR5', gb: 16, speed: 6000, price: 129, color: '#141518' });
ram('ram_ddr5_6000_16w',   'corsair',  'Vengeance DDR5-6000 16 GB weiß', { mem: 'DDR5', gb: 16, speed: 6000, price: 135, color: '#e9eaec' });
ram('ram_ddr5_6400_32',    'gskill',   'Trident Z5 RGB DDR5-6400 32 GB', { mem: 'DDR5', gb: 32, speed: 6400, price: 259, color: '#b9bec4', rgb: true });

// ---------------------------------------------------------------- Grafikkarten
function gpu(id, brand, chip, name, o) { return P(Object.assign({ id, cat: 'gpu', brand, chip, name, pcie8: 1, pin16: false, adapter8: 0, slots: 2.2, fans: 2, shroud: '#202226', accent: '#5b6068' }, o)); }
gpu('gpu_gtx1060',  'palit',    'nvidia', `${LINE.geforce} GTX 1060 Dual 6 GB`,      { vram: 6, tdp: 120, perf: 20, len: 0.22, price: 80, gen: 10, legacy: true, accent: '#d43b3b' });
gpu('gpu_gtx1650',  'msi',      'nvidia', `${LINE.geforce} GTX 1650 Ventus XS 4G`,  { vram: 4, tdp: 75, pcie8: 0, perf: 21, len: 0.18, price: 90, gen: 16, legacy: true, slots: 2 });
gpu('gpu_rtx2060',  'gigabyte', 'nvidia', `${LINE.geforce} RTX 2060 OC 6G`,         { vram: 6, tdp: 160, perf: 31, len: 0.23, price: 130, gen: 20, legacy: true, accent: '#e07b2a' });
gpu('gpu_rx580',    'sapphire', 'amd',    `Pulse ${LINE.radeon} RX 580 8 GB`,        { vram: 8, tdp: 185, perf: 21, len: 0.23, price: 70, gen: 500, legacy: true, accent: '#2f5fd0' });
gpu('gpu_rtx3060',  'zotac',    'nvidia', `${LINE.geforce} RTX 3060 Twin Edge 12 GB`,{ vram: 12, tdp: 170, perf: 37, len: 0.22, price: 199, gen: 30, legacy: true, accent: '#d9a21b' });
gpu('gpu_rx6600',   'powercolor','amd',   `Fighter ${LINE.radeon} RX 6600 8 GB`,     { vram: 8, tdp: 132, perf: 35, len: 0.20, price: 199, gen: 6000, accent: '#c22c2c' });
gpu('gpu_rx7600',   'sapphire', 'amd',    `Pulse ${LINE.radeon} RX 7600 8 GB`,       { vram: 8, tdp: 165, perf: 43, len: 0.24, price: 249, gen: 7000, accent: '#2f5fd0' });
gpu('gpu_rtx4060',  'msi',      'nvidia', `${LINE.geforce} RTX 4060 Ventus 2X 8G`,  { vram: 8, tdp: 115, perf: 45, len: 0.20, price: 289, gen: 40 });
gpu('gpu_b580',     'intel',    'intel',  `${LINE.arc} B580 Limited Edition 12 GB`,  { vram: 12, tdp: 190, perf: 50, len: 0.27, price: 279, gen: 'B', shroud: '#25272c', accent: '#2a6fdb' });
gpu('gpu_rtx5060',  'gigabyte', 'nvidia', `${LINE.geforce} RTX 5060 Eagle OC 8G`,   { vram: 8, tdp: 145, perf: 54, len: 0.24, price: 299, gen: 50, fans: 3, shroud: '#2b2e33', accent: '#d9dcdf' });
gpu('gpu_rtx5060ti','asus',     'nvidia', `Prime ${LINE.geforce} RTX 5060 Ti 16 GB`, { vram: 16, tdp: 180, perf: 63, len: 0.27, price: 449, gen: 50, fans: 3, shroud: '#1f2125', accent: '#8a939c' });
gpu('gpu_rx9060xt', 'sapphire', 'amd',    `Pulse ${LINE.radeon} RX 9060 XT 16 GB`,   { vram: 16, tdp: 160, perf: 61, len: 0.24, price: 379, gen: 9000, accent: '#c22c2c' });
gpu('gpu_rtx5070',  'msi',      'nvidia', `${LINE.geforce} RTX 5070 Ventus 2X 12G`, { vram: 12, tdp: 250, pcie8: 0, pin16: true, adapter8: 2, perf: 81, len: 0.24, price: 579, gen: 50 });
gpu('gpu_rx9070',   'powercolor','amd',   `Reaper ${LINE.radeon} RX 9070 16 GB`,     { vram: 16, tdp: 220, pcie8: 2, perf: 87, len: 0.30, price: 619, gen: 9000, fans: 3, accent: '#7d8590' });
gpu('gpu_rx9070xt', 'sapphire', 'amd',    `Pulse ${LINE.radeon} RX 9070 XT 16 GB`,   { vram: 16, tdp: 304, pcie8: 2, perf: 97, len: 0.32, price: 699, gen: 9000, fans: 3, slots: 2.8, accent: '#c22c2c' });
gpu('gpu_rtx5070ti','gigabyte', 'nvidia', `${LINE.geforce} RTX 5070 Ti Windforce OC 16G`, { vram: 16, tdp: 300, pcie8: 0, pin16: true, adapter8: 3, perf: 100, len: 0.30, price: 829, gen: 50, fans: 3, slots: 2.8, accent: '#d9dcdf' });
gpu('gpu_rtx5080',  'zotac',    'nvidia', `${LINE.geforce} RTX 5080 Solid 16 GB`,   { vram: 16, tdp: 360, pcie8: 0, pin16: true, adapter8: 3, perf: 118, len: 0.33, price: 1149, gen: 50, fans: 3, slots: 3, accent: '#d9a21b' });
gpu('gpu_rtx5090',  'asus',     'nvidia', `TUF Gaming ${LINE.geforce} RTX 5090 32 GB`, { vram: 32, tdp: 575, pcie8: 0, pin16: true, adapter8: 4, perf: 163, len: 0.35, price: 2499, gen: 50, fans: 3, slots: 3.6, shroud: '#2a2b2e', accent: '#c9a24c' });

// ---------------------------------------------------------------- Netzteile
function psu(id, brand, name, o) { return P(Object.assign({ id, cat: 'psu', brand, name, pcie8: 2, pin16: 0, sata: 6, modular: false, eff: '80+ Bronze', len: 0.14 }, o)); }
psu('psu_noname400', 'noname',  'Office Power 400 W',          { watt: 400, real: 300, eff: 'ohne Zertifikat', pcie8: 0, sata: 2, price: 19, legacy: true });
psu('psu_cx450_old', 'corsair', 'CX450 (2017)',                 { watt: 450, pcie8: 1, sata: 4, price: 35, legacy: true });
psu('psu_sp9_500',   'bequiet',  'System Power 9 500 W',        { watt: 500, pcie8: 2, sata: 6, price: 45, legacy: true });
psu('psu_sp10_450',  'bequiet',  'System Power 10 450 W',       { watt: 450, pcie8: 1, sata: 5, price: 49 });
psu('psu_cx650',     'corsair',  'CX650',                       { watt: 650, pcie8: 2, sata: 6, price: 69 });
psu('psu_pp12m_750', 'bequiet',  'Pure Power 12 M 750 W',       { watt: 750, pcie8: 2, pin16: 1, sata: 6, modular: true, eff: '80+ Gold', price: 99 });
psu('psu_rm850x',    'corsair',  'RM850x',                      { watt: 850, pcie8: 3, pin16: 1, sata: 8, modular: true, eff: '80+ Gold', price: 129, len: 0.16 });
psu('psu_focus1000', 'seasonic', 'FOCUS GX-1000 ATX 3.0',       { watt: 1000, pcie8: 4, pin16: 1, sata: 8, modular: true, eff: '80+ Gold', price: 179, len: 0.14 });
psu('psu_hx1500i',   'corsair',  'HX1500i',                     { watt: 1500, pcie8: 6, pin16: 2, sata: 12, modular: true, eff: '80+ Platinum', price: 329, len: 0.18 });

// ---------------------------------------------------------------- Speicher
function sto(id, brand, name, o) { return P(Object.assign({ id, cat: 'storage', brand, name }, o)); }
sto('st_hdd_500_old', 'wd',      'Blue 500 GB (HDD)',             { type: 'hdd', gb: 500, speed: 120, price: 15, legacy: true });
sto('st_850evo_250',  'samsung', '850 EVO 250 GB (SATA-SSD)',     { type: 'sata', gb: 250, speed: 520, price: 20, legacy: true });
sto('st_hdd_1tb',     'seagate', 'BarraCuda 1 TB (HDD)',          { type: 'hdd', gb: 1000, speed: 210, price: 45 });
sto('st_hdd_2tb',     'wd',      'Blue 2 TB (HDD)',               { type: 'hdd', gb: 2000, speed: 180, price: 59 });
sto('st_sata_500',    'samsung', '870 EVO 500 GB (SATA-SSD)',     { type: 'sata', gb: 500, speed: 560, price: 49 });
sto('st_sata_1tb',    'crucial', 'MX500 1 TB (SATA-SSD)',         { type: 'sata', gb: 1000, speed: 560, price: 65 });
sto('st_nv3_1tb',     'kingston','NV3 1 TB (NVMe PCIe 4.0)',      { type: 'm2', gb: 1000, speed: 6000, price: 59 });
sto('st_sn850x_1tb',  'wd',      '_BLACK SN850X 1 TB (NVMe PCIe 4.0)', { type: 'm2', gb: 1000, speed: 7300, price: 89 });
sto('st_990pro_2tb',  'samsung', '990 PRO 2 TB (NVMe PCIe 4.0)',  { type: 'm2', gb: 2000, speed: 7450, price: 169 });
sto('st_t705_2tb',    'crucial', 'T705 2 TB (NVMe PCIe 5.0)',     { type: 'm2', gb: 2000, speed: 14500, price: 249 });

// ---------------------------------------------------------------- CPU-Kühler
function cool(id, brand, name, o) { return P(Object.assign({ id, cat: 'cooler', brand, name, color: '#c9ced3', fanColor: '#16171a' }, o)); }
cool('cool_intel_old', 'intel',   'Boxed-Kühler (Push-Pin)',        { type: 'stock', cap: 80, h: 0.045, noise: 3, sockets: ['LGA1151', 'LGA1200'], price: 8, legacy: true });
cool('cool_wraith',    'amd',     'Wraith Stealth (Boxed)',         { type: 'stock', cap: 95, h: 0.054, noise: 3, sockets: ['AM4', 'AM5'], price: 15 });
cool('cool_laminar',   'intel',   'Laminar RM1 (Boxed)',            { type: 'stock', cap: 120, h: 0.05, noise: 3, sockets: ['LGA1700', 'LGA1851'], price: 19 });
cool('cool_hyper212',  'coolermaster', 'Hyper 212',                 { type: 'tower', cap: 150, h: 0.159, noise: 2, sockets: ['LGA1151', 'LGA1200', 'LGA1700', 'AM4', 'AM5'], price: 29, legacy: true, fanColor: '#1a1b1e' });
cool('cool_af36',      'arctic',  'Freezer 36',                     { type: 'tower', cap: 210, h: 0.159, noise: 2, sockets: ['LGA1700', 'LGA1851', 'AM4', 'AM5'], price: 35, color: '#2b2d31' });
cool('cool_pr3',       'bequiet',  'Pure Rock 3',                   { type: 'tower', cap: 200, h: 0.155, noise: 1, sockets: ['LGA1700', 'LGA1851', 'AM4', 'AM5'], price: 45, color: '#232427' });
cool('cool_pa120',     'thermalright', 'Peerless Assassin 120 SE',  { type: 'dual', cap: 245, h: 0.155, noise: 2, sockets: ['LGA1700', 'LGA1851', 'AM4', 'AM5'], price: 39 });
cool('cool_nhd15g2',   'noctua',  'NH-D15 G2',                      { type: 'dual', cap: 265, h: 0.168, noise: 1, sockets: ['LGA1700', 'LGA1851', 'AM4', 'AM5'], price: 149, fanColor: '#8a5a44', fanFrame: '#d8c6a8' });
cool('cool_lf3_240',   'arctic',  'Liquid Freezer III Pro 240',     { type: 'aio', rad: 240, cap: 275, h: 0.05, noise: 1, sockets: ['LGA1700', 'LGA1851', 'AM4', 'AM5'], price: 79, color: '#1d1e21' });
cool('cool_lf3_360',   'arctic',  'Liquid Freezer III Pro 360',     { type: 'aio', rad: 360, cap: 335, h: 0.05, noise: 1, sockets: ['LGA1700', 'LGA1851', 'AM4', 'AM5'], price: 99, color: '#1d1e21' });
cool('cool_h150i',     'corsair', 'iCUE LINK H150i RGB 360',        { type: 'aio', rad: 360, cap: 325, h: 0.055, noise: 2, sockets: ['LGA1700', 'LGA1851', 'AM4', 'AM5'], price: 189, color: '#1d1e21', rgb: true });

// ---------------------------------------------------------------- Lüfter
function fan(id, brand, name, o) { return P(Object.assign({ id, cat: 'fan', brand, name, size: 0.12, color: '#18191c', frame: '#18191c' }, o)); }
fan('fan_stock',  'generic', 'Gehäuselüfter 120 mm (Standard)', { noise: 3, air: 0.85, price: 4, legacy: true });
fan('fan_p12',    'arctic',  'P12 PWM PST 120 mm',              { noise: 2, air: 1.0, price: 7 });
fan('fan_sw4',    'bequiet',  'Silent Wings 4 120 mm',          { noise: 1, air: 1.0, price: 22 });
fan('fan_nfa12',  'noctua',  'NF-A12x25 G2 120 mm',             { noise: 1, air: 1.15, price: 35, color: '#8a5a44', frame: '#d8c6a8' });
fan('fan_p12argb', 'arctic', 'P12 PWM PST A-RGB 120 mm',         { noise: 2, air: 1.0, price: 12, rgb: true });
fan('fan_sl120',  'lianli',  'UNI FAN SL120 V2 RGB',            { noise: 2, air: 1.0, price: 30, rgb: true, color: '#e9eaec', frame: '#e9eaec' });
fan('fan_rx120',  'corsair', 'iCUE LINK RX120 RGB',             { noise: 1, air: 1.05, price: 34, rgb: true });
P({ id: 'led_strip40', cat: 'led', brand: 'generic', name: 'ARGB-LED-Streifen 40 cm', price: 15, rgb: true });
P({ id: 'led_ls100', cat: 'led', brand: 'corsair', name: 'iCUE LS100 LED-Streifen', price: 39, rgb: true });

// ---------------------------------------------------------------- Gehäuse
function cs(id, brand, name, o) { return P(Object.assign({ id, cat: 'case', brand, name, forms: ['ATX', 'mATX'], color: 'black', glass: true, inclFans: ['fan_f0', 'fan_r'], gpuMax: 0.36, coolerMax: 0.165, rad: 360 }, o)); }
cs('case_vs4',        'sharkoon', 'VS4-W',                 { glass: false, rad: 0, inclFans: ['fan_r'], gpuMax: 0.38, coolerMax: 0.155, price: 39, legacy: true, front: 'plain' });
cs('case_popair',     'fractal',  'Pop Air',               { rad: 280, inclFans: ['fan_f0', 'fan_f1', 'fan_r'], gpuMax: 0.405, coolerMax: 0.17, price: 79, front: 'hex' });
cs('case_4000d',      'corsair',  '4000D Airflow',         { gpuMax: 0.36, coolerMax: 0.17, price: 89, front: 'mesh' });
cs('case_4000d_w',    'corsair',  '4000D Airflow weiß',    { color: 'white', gpuMax: 0.36, coolerMax: 0.17, price: 94, front: 'mesh' });
cs('case_h5flow',     'nzxt',     'H5 Flow (2024) weiß',   { color: 'white', gpuMax: 0.365, coolerMax: 0.165, price: 99, front: 'perf' });
cs('case_500dx',      'bequiet',  'Pure Base 500DX',       { inclFans: ['fan_f0', 'fan_f1', 'fan_r'], gpuMax: 0.369, coolerMax: 0.19, price: 109, front: 'mesh' });
cs('case_lancool216', 'lianli',   'Lancool 216',           { inclFans: ['fan_f0', 'fan_f1', 'fan_r'], gpuMax: 0.392, coolerMax: 0.18, price: 99, front: 'mesh' });

// ---------------------------------------------------------------- Kleinteile, Verbrauch, Werkzeug
P({ id: 'cmos_cr2032', cat: 'cmos', brand: 'varta', name: 'CR2032 Knopfzelle (2er-Pack)', kit: 2, price: 3 });
P({ id: 'sup_paste', cat: 'supply', brand: 'arctic', name: 'MX-6 Wärmeleitpaste 4 g', supply: 'paste', uses: 8, price: 8 });
P({ id: 'sup_iso',   cat: 'supply', brand: 'generic', name: 'Isopropanol 99,9 % (250 ml)', supply: 'iso', uses: 20, price: 6 });
P({ id: 'sup_air',   cat: 'supply', brand: 'generic', name: 'Druckluftspray 400 ml', supply: 'air', uses: 12, price: 8 });
P({ id: 'sup_paint', cat: 'supply', brand: 'generic', name: 'Sprühlack-Set (12 Farben)', supply: 'paint', uses: 12, price: 29 });
P({ id: 'sup_stickers', cat: 'supply', brand: 'generic', name: 'Sticker-Bogen (20 Stück)', supply: 'stickers', uses: 20, price: 9 });
P({ id: 'tool_psutester', cat: 'tool', brand: 'generic', name: 'Netzteil-Tester (ATX)', tool: 'psutest', price: 24, desc: 'Prüft alle Spannungen eines Netzteils über den 24-Pin-Stecker.' });
P({ id: 'tool_postcard',  cat: 'tool', brand: 'generic', name: 'POST-Diagnosekarte (USB)', tool: 'postcard', price: 19, desc: 'Zeigt beim Einschalten den POST-Code des Mainboards an.' });
P({ id: 'tool_drill',     cat: 'tool', brand: 'generic', name: 'Akkuschrauber mit Bit-Set', tool: 'drill', price: 59, desc: 'Schraubt deutlich schneller als der Handschraubendreher.' });

// =====================================================================
//  Hilfsfunktionen
// =====================================================================
const Cat = {
  get(id) { return CATALOG[id]; },
  all() { return Object.values(CATALOG); },
  byCat(cat) { return this.all().filter(d => d.cat === cat); },
  brandName(d) { return BRAND[d.brand] || ''; },
  fullName(d) {
    if (!d) return '?';
    const b = this.brandName(d);
    if (d.cat === 'storage' && d.brand === 'wd' && d.name.startsWith('_')) return b + d.name; // „WD_BLACK“
    return (b ? b + ' ' : '') + d.name;
  },
  kitText(d) { return d.kit && d.kit > 1 ? d.kit + '× ' : ''; },
  memText(d) { return d.mem + '-' + d.speed; },
  specs(d) {
    const s = [];
    switch (d.cat) {
      case 'cpu':
        s.push(['Sockel', d.socket], ['Kerne / Threads', d.cores + ' / ' + d.threads], ['Takt', d.base.toFixed(1).replace('.', ',') + ' – ' + d.boost.toFixed(1).replace('.', ',') + ' GHz'],
          ['TDP', d.tdp + ' W'], ['Grafikeinheit', d.igpu ? 'ja' : 'nein'], ['Speicher', SOCKET[d.socket].mem.join(' / ')]);
        break;
      case 'mb':
        s.push(['Sockel', d.socket], ['Chipsatz', d.chipset], ['Formfaktor', d.form], ['RAM', d.ramSlots + '× ' + d.mem], ['M.2 / SATA', d.m2 + ' / ' + d.sata],
          ['Diagnose', d.debug === 'qcode' ? 'POST-Code-Anzeige' : d.debug === 'leds' ? 'Debug-LEDs' : '–']);
        break;
      case 'ram':
        s.push(['Typ', d.mem + '-' + d.speed], ['Kapazität', (d.kit || 1) + '× ' + d.gb + ' GB'], ['RGB', d.rgb ? 'ja' : 'nein']);
        break;
      case 'gpu':
        s.push(['Speicher', d.vram + ' GB'], ['Leistungsaufnahme', d.tdp + ' W'],
          ['Stromanschluss', d.pin16 ? '16-Pin (12V-2x6)' : d.pcie8 ? d.pcie8 + '× 8-Pin PCIe' : 'keiner'], ['Länge', Math.round(d.len * 1000) + ' mm'],
          ['Netzteil-Empfehlung', this.recPsu(d) + ' W']);
        break;
      case 'psu':
        s.push(['Leistung', d.watt + ' W'], ['Effizienz', d.eff], ['Kabel', d.modular ? 'modular' : 'fest'], ['PCIe 8-Pin', d.pcie8], ['16-Pin GPU', d.pin16 ? d.pin16 : '–'], ['SATA', d.sata]);
        break;
      case 'storage':
        s.push(['Bauform', d.type === 'm2' ? 'M.2 NVMe' : d.type === 'sata' ? '2,5" SATA-SSD' : '3,5" Festplatte'], ['Kapazität', d.gb >= 1000 ? (d.gb / 1000) + ' TB' : d.gb + ' GB'], ['Lesen', U.num(d.speed) + ' MB/s']);
        break;
      case 'cooler':
        s.push(['Bauart', d.type === 'aio' ? 'AiO-Wasserkühlung (' + d.rad + ' mm)' : d.type === 'stock' ? 'Boxed-Kühler' : d.type === 'dual' ? 'Doppelturm' : 'Turmkühler'], ['Kühlleistung', 'bis ca. ' + d.cap + ' W'], d.type === 'aio' ? ['Radiator', d.rad + ' mm, oben im Gehäuse'] : ['Höhe', Math.round(d.h * 1000) + ' mm'],
          ['Lautstärke', ['', 'sehr leise', 'normal', 'laut'][d.noise]], ['Sockel', d.sockets.join(', ')]);
        break;
      case 'fan':
        s.push(['Größe', '120 mm'], ['Lautstärke', ['', 'sehr leise', 'normal', 'laut'][d.noise]], ['Luftdurchsatz', d.air >= 1.1 ? 'hoch' : d.air >= 1 ? 'gut' : 'mäßig'], ['RGB', d.rgb ? 'ja' : 'nein']);
        break;
      case 'led':
        s.push(['Länge', '40 cm'], ['Anschluss', 'ARGB (5 V, 3-Pin)'], ['Montage', 'oben im Gehäuse, magnetisch']);
        break;
      case 'case':
        s.push(['Formfaktor', d.forms.join(', ')], ['Farbe', d.color === 'white' ? 'weiß' : 'schwarz'], ['Seitenteil', d.glass ? 'Glas' : 'Stahl'], ['Max. GPU-Länge', Math.round(d.gpuMax * 1000) + ' mm'],
          ['Max. Kühlerhöhe', Math.round(d.coolerMax * 1000) + ' mm'], ['Radiator oben', d.rad ? 'bis ' + d.rad + ' mm' : 'nein'], ['Lüfter dabei', d.inclFans.length]);
        break;
      case 'supply':
        s.push(['Reicht für', d.uses + ' Anwendungen']);
        break;
    }
    return s;
  },
  recPsu(gpuDef) { return Math.max(450, Math.ceil((gpuDef.tdp + 250) / 50) * 50); },
  short(d) {
    if (!d) return '?';
    switch (d.cat) {
      case 'ram': return this.fullName(d);
      default: return this.fullName(d);
    }
  },
};

// =====================================================================
//  ZUKÜNFTIGE HARDWARE – neue Generationen im Laufe der Spielzeit
// =====================================================================
const HW = {
  lines: ['nvidia', 'amdcpu', 'amdgpu', 'intelcpu', 'ram', 'ssd', 'intelgpu'],
  firstDay: 8, interval: 8, rumorLead: 3,
  lineNames: {
    nvidia: 'NVIDIA GeForce', amdcpu: 'AMD Ryzen', amdgpu: 'AMD Radeon', intelcpu: 'Intel Core Ultra',
    ram: 'Arbeitsspeicher', ssd: 'NVMe-SSDs', intelgpu: 'Intel Arc',
  },
  initState() {
    return { gens: { nvidia: 50, amdgpu: 9000, intelgpu: 0, amdcpu: 9000, intelcpu: 200, ram: 0, ssd: 5 }, step: 0, rumored: -1, defs: [], history: [] };
  },
  restore(st) { for (const d of st.defs) P(d); },
  nextEvent(st) {
    const i = st.step;
    return { line: this.lines[i % this.lines.length], day: this.firstDay + i * this.interval, round: Math.floor(i / this.lines.length) };
  },
  // Wird täglich aufgerufen; emit(type, text, defs)
  check(st, market, day, emit) {
    let ev = this.nextEvent(st);
    if (st.rumored < st.step && day >= ev.day - this.rumorLead) {
      st.rumored = st.step;
      emit('rumor', this.rumorText(st, ev), []);
    }
    let guard = 0;
    while (day >= ev.day && guard++ < 20) {
      const res = this.release(st, market, ev, day);
      st.history.push({ day, line: ev.line, title: res.title });
      emit('release', res.title, res.defs);
      st.step++;
      ev = this.nextEvent(st);
    }
  },
  rumorText(st, ev) {
    const g = st.gens;
    switch (ev.line) {
      case 'nvidia': return `Gerüchteküche: ${BRAND.nvidia} soll in wenigen Tagen die ${LINE.geforce}-RTX-${g.nvidia + 10}-Serie vorstellen.`;
      case 'amdcpu': return `Leak: ${BRAND.amd} bereitet die nächste ${LINE.ryzen}-Generation vor.`;
      case 'amdgpu': return `Insider berichten: Neue ${BRAND.amd}-${LINE.radeon}-Grafikkarten stehen kurz bevor.`;
      case 'intelcpu': return `${BRAND.intel} lädt zur Pressekonferenz – neue ${LINE.ultra}-Prozessoren erwartet.`;
      case 'ram': return 'Speicherhersteller kündigen schnellere RAM-Kits an.';
      case 'ssd': return 'Neue Rekord-SSDs sollen bald in den Handel kommen.';
      case 'intelgpu': return `${BRAND.intel} teasert die nächste ${LINE.arc}-Grafikkartengeneration.`;
    }
    return 'Neue Hardware ist im Anmarsch.';
  },
  _mk(d, day) { d.released = day; d.future = true; P(d); return d; },
  _drop(market, pred, factor) {
    for (const d of Cat.all()) if (pred(d)) { const m = market[d.id] || (market[d.id] = { f: 1 }); m.f *= factor; }
  },
  _off(market, pred) {
    for (const d of Cat.all()) if (pred(d)) { const m = market[d.id] || (market[d.id] = { f: 1 }); m.off = true; }
  },
  release(st, market, ev, day) {
    const r = ev.round; const out = []; let title = '';
    const add = d => { out.push(this._mk(d, day)); st.defs.push(d); };
    const partners = ['msi', 'asus', 'gigabyte', 'zotac', 'palit'];
    const suf = { msi: 'Ventus 3X', asus: 'TUF Gaming', gigabyte: 'Windforce OC', zotac: 'Twin Edge', palit: 'GamingPro', sapphire: 'Pulse', powercolor: 'Hellhound', xfx: 'Swift' };
    switch (ev.line) {
      case 'nvidia': {
        const prev = st.gens.nvidia, g = prev + 10, k = Math.pow(1.27, (g - 50) / 10);
        const tiers = [['60', 54, 145, 8, 299, 0.24], ['60 Ti', 63, 180, 16, 449, 0.27], ['70', 81, 250, 12, 579, 0.26], ['70 Ti', 100, 300, 16, 829, 0.30], ['80', 118, 360, 16, 1149, 0.32], ['90', 163, 575, 32, 2499, 0.35]];
        tiers.forEach((t, i) => {
          const br = partners[(i + r) % partners.length];
          const vram = Math.round(t[3] * (1 + 0.25 * ((g - 50) / 10)));
          add({ id: `fut_nv${g}_${t[0].replace(' ', '')}`, cat: 'gpu', brand: br, chip: 'nvidia', name: `${LINE.geforce} RTX ${g}${t[0]} ${br === 'asus' ? '' : suf[br]}`.replace(/\s+/g, ' ').trim(),
            vram, tdp: Math.round(t[2] * 0.97), pcie8: 0, pin16: t[1] > 70, adapter8: t[1] > 70 ? (t[1] > 150 ? 4 : 3) : 0, perf: Math.round(t[1] * k), len: t[5], slots: t[1] > 110 ? 3.2 : 2.6, fans: 3,
            shroud: '#1f2125', accent: ['#d9a21b', '#8a939c', '#d9dcdf', '#c9a24c'][(i + r) % 4], price: Math.round(t[4] * Math.pow(1.03, (g - 50) / 10)), gen: g });
          if (!(t[1] > 70)) out[out.length - 1].pcie8 = 1;
        });
        this._drop(market, d => d.cat === 'gpu' && d.chip === 'nvidia' && d.gen === prev, 0.82);
        this._off(market, d => d.cat === 'gpu' && d.chip === 'nvidia' && typeof d.gen === 'number' && d.gen < prev);
        st.gens.nvidia = g;
        title = `${BRAND.nvidia} bringt die ${LINE.geforce}-RTX-${g}-Serie – bis zu 27 % schneller.`;
        break;
      }
      case 'amdgpu': {
        const prev = st.gens.amdgpu, g = prev + 1000, k = Math.pow(1.28, (g - 9000) / 1000);
        const n = g / 100; // 100 → „RX 10070"
        const tiers = [['60 XT', 61, 160, 16, 379, 0.25], ['70', 87, 220, 16, 619, 0.30], ['70 XT', 97, 304, 16, 699, 0.32], ['80 XT', 120, 340, 20, 949, 0.33]];
        const ab = ['sapphire', 'powercolor', 'xfx', 'asus'];
        tiers.forEach((t, i) => {
          const br = ab[(i + r) % ab.length];
          add({ id: `fut_rx${g}_${t[0].replace(' ', '')}`, cat: 'gpu', brand: br, chip: 'amd', name: `${br === 'asus' ? 'TUF Gaming ' : (suf[br] + ' ')}${LINE.radeon} RX ${n}${t[0]} ${t[3]} GB`,
            vram: t[3], tdp: t[2], pcie8: t[1] > 80 ? 2 : 1, pin16: false, perf: Math.round(t[1] * k), len: t[5], slots: 2.8, fans: 3, shroud: '#202226', accent: ['#c22c2c', '#7d8590', '#2f5fd0', '#c9a24c'][(i + r) % 4],
            price: Math.round(t[4] * Math.pow(1.03, (g - 9000) / 1000)), gen: g });
        });
        this._drop(market, d => d.cat === 'gpu' && d.chip === 'amd' && d.gen === prev, 0.82);
        this._off(market, d => d.cat === 'gpu' && d.chip === 'amd' && typeof d.gen === 'number' && d.gen < prev);
        st.gens.amdgpu = g;
        title = `${BRAND.amd} startet die ${LINE.radeon}-RX-${n}00-Serie.`;
        break;
      }
      case 'intelgpu': {
        const letters = 'CDEFGH'; const i = st.gens.intelgpu; const L = letters[Math.min(i, letters.length - 1)];
        const k = Math.pow(1.32, i + 1);
        add({ id: `fut_arc_${L}580`, cat: 'gpu', brand: 'intel', chip: 'intel', name: `${LINE.arc} ${L}580 Limited Edition 12 GB`, vram: 12, tdp: 190, pcie8: 1, perf: Math.round(50 * k), len: 0.27, slots: 2.2, fans: 2, shroud: '#25272c', accent: '#2a6fdb', price: 289, gen: L });
        add({ id: `fut_arc_${L}770`, cat: 'gpu', brand: 'intel', chip: 'intel', name: `${LINE.arc} ${L}770 Limited Edition 16 GB`, vram: 16, tdp: 230, pcie8: 2, perf: Math.round(64 * k), len: 0.29, slots: 2.4, fans: 2, shroud: '#25272c', accent: '#2a6fdb', price: 389, gen: L });
        this._drop(market, d => d.cat === 'gpu' && d.chip === 'intel' && !d.id.includes(L), 0.8);
        st.gens.intelgpu = i + 1;
        title = `${BRAND.intel} ${LINE.arc} ${L}-Serie ist da – viel Leistung fürs Geld.`;
        break;
      }
      case 'amdcpu': {
        const prev = st.gens.amdcpu, g = prev + 1000, step = (g - 9000) / 1000;
        const newSocket = step >= 2 ? 'AM6' : 'AM5';
        const mem = newSocket === 'AM6' ? 'DDR6' : 'DDR5';
        const n = g / 1000; // 10 → „10600X"
        const kS = Math.pow(1.14, step), kM = Math.pow(1.22, step);
        const tiers = [['5', '600X', 6, 97, 70, 92, 88, 219], ['7', '700X', 8, 100, 90, 96, 88, 309], ['7', '800X3D', 8, 97, 97, 128, 140, 479], ['9', '900X', 12, 101, 132, 97, 162, 389], ['9', '950X', 16, 103, 168, 99, 200, 569]];
        tiers.forEach(t => {
          const cores = t[2] + (step >= 1 && t[2] >= 12 ? 4 * step : 0);
          add({ id: `fut_ryz${g}_${t[1]}`, cat: 'cpu', brand: 'amd', name: `${LINE.ryzen} ${t[0]} ${n}${t[1]}`, socket: newSocket, cores, threads: cores * 2, base: 4.0, boost: 5.6 + 0.1 * step,
            tdp: t[6] > 100 ? 120 : 65, pwr: t[6], igpu: true, st: Math.round(t[3] * kS), mt: Math.round(t[4] * kM), game: Math.round(t[5] * kS), price: Math.round(t[7] * Math.pow(1.02, step)), gen: g });
        });
        if (newSocket === 'AM6' && !CATALOG.fut_mb_am6_b) {
          add({ id: 'fut_mb_am6_b', cat: 'mb', brand: 'asus', name: 'TUF GAMING B950-PLUS WIFI', socket: 'AM6', chipset: 'B950', form: 'ATX', mem: 'DDR6', ramSlots: 4, m2: 2, sata: 4, debug: 'leds', pcb: 'black', sink: '#3d3a33', accent: '#d8b04a', price: 219, gen: g });
          add({ id: 'fut_mb_am6_x', cat: 'mb', brand: 'msi', name: 'MAG X970 TOMAHAWK WIFI', socket: 'AM6', chipset: 'X970', form: 'ATX', mem: 'DDR6', ramSlots: 4, m2: 2, sata: 6, debug: 'leds', pcb: 'black', sink: '#4a4d52', accent: '#cfd3d8', price: 289, oc: true, gen: g });
          add({ id: 'fut_mb_am6_m', cat: 'mb', brand: 'asrock', name: 'B950M PRO RS', socket: 'AM6', chipset: 'B950', form: 'mATX', mem: 'DDR6', ramSlots: 2, m2: 2, sata: 4, pcb: 'black', sink: '#2a2c30', accent: '#8f969d', price: 159, gen: g });
          add({ id: 'fut_ram_ddr6_16', cat: 'ram', brand: 'corsair', name: 'Vengeance DDR6-9600 16 GB', mem: 'DDR6', gb: 16, speed: 9600, kit: 2, price: 189, color: '#141518', rgb: false });
          add({ id: 'fut_ram_ddr6_24', cat: 'ram', brand: 'gskill', name: 'Trident Z6 RGB DDR6-10400 24 GB', mem: 'DDR6', gb: 24, speed: 10400, kit: 2, price: 279, color: '#b9bec4', rgb: true });
          for (const id of ['cool_af36', 'cool_pr3', 'cool_pa120', 'cool_nhd15g2', 'cool_lf3_240', 'cool_lf3_360', 'cool_h150i']) if (CATALOG[id] && !CATALOG[id].sockets.includes('AM6')) CATALOG[id].sockets.push('AM6');
        }
        this._drop(market, d => d.cat === 'cpu' && d.brand === 'amd' && d.gen === prev, 0.8);
        this._off(market, d => d.cat === 'cpu' && d.brand === 'amd' && typeof d.gen === 'number' && d.gen < prev && d.gen !== 5000);
        st.gens.amdcpu = g;
        title = newSocket === 'AM6'
          ? `${BRAND.amd} wechselt auf Sockel AM6 mit DDR6 – neue ${LINE.ryzen} ${n}000 brauchen neue Mainboards!`
          : `${BRAND.amd} ${LINE.ryzen} ${n}000 erscheinen – sie passen weiter auf AM5-Mainboards.`;
        break;
      }
      case 'intelcpu': {
        const prev = st.gens.intelcpu, g = prev === 200 ? 400 : prev + 100, step = (g - 200) / 100;
        const sock = g >= 600 ? 'LGA2010' : 'LGA1954';
        if (!SOCKET[sock]) SOCKET[sock] = { mem: ['DDR5'], pkg: [0.0475, 0.0375], vendor: 'intel', lever: true };
        const kS = Math.pow(1.1, step), kM = Math.pow(1.2, step);
        const n = g / 100;
        [['5', '45K', 18, 99, 112, 88, 159, 249], ['7', '65K', 24, 103, 148, 93, 250, 319], ['9', '85K', 28, 107, 168, 96, 250, 569]].forEach(t => {
          add({ id: `fut_cu${g}_${t[1]}`, cat: 'cpu', brand: 'intel', name: `${LINE.ultra} ${t[0]} ${n}${t[1]}`, socket: sock, cores: t[2], threads: t[2], base: 4.0, boost: 5.6 + 0.1 * step, tdp: 125, pwr: t[6], igpu: true,
            st: Math.round(t[3] * kS), mt: Math.round(t[4] * kM), game: Math.round(t[5] * kS * 1.05), price: t[7], gen: g, oc: true });
        });
        const mid = sock.replace('LGA', '');
        const chip = sock === 'LGA1954' ? '990' : '1090';
        if (!CATALOG['fut_mb_' + mid + '_z']) {
          add({ id: 'fut_mb_' + mid + '_z', cat: 'mb', brand: 'asus', name: `ROG STRIX Z${chip}-E GAMING WIFI`, socket: sock, chipset: 'Z' + chip, form: 'ATX', mem: 'DDR5', ramSlots: 4, m2: 2, sata: 4, debug: 'qcode', pcb: 'black', sink: '#1d1f23', accent: '#e0263d', price: 449, oc: true, gen: g });
          add({ id: 'fut_mb_' + mid + '_b', cat: 'mb', brand: 'gigabyte', name: `B${chip.replace('90', '60')}M AORUS ELITE WIFI7`, socket: sock, chipset: 'B' + chip.replace('90', '60'), form: 'mATX', mem: 'DDR5', ramSlots: 4, m2: 2, sata: 4, debug: 'leds', pcb: 'black', sink: '#2f3237', accent: '#f08a1c', price: 179, gen: g });
          add({ id: 'fut_mb_' + mid + '_m', cat: 'mb', brand: 'msi', name: `PRO B${chip.replace('90', '60')}-P WIFI`, socket: sock, chipset: 'B' + chip.replace('90', '60'), form: 'ATX', mem: 'DDR5', ramSlots: 4, m2: 2, sata: 4, pcb: 'black', sink: '#4a4d52', accent: '#cfd3d8', price: 159, gen: g });
          for (const id of ['cool_af36', 'cool_pr3', 'cool_pa120', 'cool_nhd15g2', 'cool_lf3_240', 'cool_lf3_360', 'cool_h150i']) if (CATALOG[id] && !CATALOG[id].sockets.includes(sock)) CATALOG[id].sockets.push(sock);
        }
        this._drop(market, d => d.cat === 'cpu' && d.brand === 'intel' && d.gen === prev, 0.8);
        this._off(market, d => d.cat === 'cpu' && d.brand === 'intel' && typeof d.gen === 'number' && d.gen < prev && d.gen > 12);
        st.gens.intelcpu = g;
        title = `${BRAND.intel} ${LINE.ultra} ${n}00 auf dem neuen Sockel ${sock} – passende Mainboards gleich mit dabei.`;
        break;
      }
      case 'ram': {
        const i = st.gens.ram; const sp = 7200 + 800 * i;
        add({ id: `fut_ram_ddr5_${sp}_24`, cat: 'ram', brand: 'corsair', name: `Vengeance DDR5-${sp} 24 GB`, mem: 'DDR5', gb: 24, speed: sp, kit: 2, price: 169 + 10 * i, color: '#141518', rgb: false });
        add({ id: `fut_ram_ddr5_${sp + 400}_32`, cat: 'ram', brand: 'gskill', name: `Trident Z5 RGB DDR5-${sp + 400} 32 GB`, mem: 'DDR5', gb: 32, speed: sp + 400, kit: 2, price: 279 + 10 * i, color: '#b9bec4', rgb: true });
        this._drop(market, d => d.cat === 'ram' && d.mem === 'DDR5' && !d.future, 0.9);
        st.gens.ram = i + 1;
        title = `Neue RAM-Kits mit bis zu DDR5-${sp + 400} sind erhältlich.`;
        break;
      }
      case 'ssd': {
        const gen = st.gens.ssd + 1; const sp = gen === 6 ? 26000 : 26000 * Math.pow(1.6, gen - 6);
        add({ id: `fut_ssd_g${gen}_2tb`, cat: 'storage', brand: 'samsung', name: `${(gen + 4) * 1000 + 100} PRO 2 TB (NVMe PCIe ${gen}.0)`, type: 'm2', gb: 2000, speed: Math.round(sp), price: 279 });
        add({ id: `fut_ssd_g${gen}_4tb`, cat: 'storage', brand: 'crucial', name: `T${gen + 2}05 4 TB (NVMe PCIe ${gen}.0)`, type: 'm2', gb: 4000, speed: Math.round(sp * 0.95), price: 429 });
        this._drop(market, d => d.cat === 'storage' && d.type === 'm2', 0.88);
        st.gens.ssd = gen;
        title = `Die ersten NVMe-SSDs mit PCIe ${gen}.0 sind da – über ${U.num(Math.round(sp / 1000))} GB/s.`;
        break;
      }
    }
    return { title, defs: out };
  },
};
