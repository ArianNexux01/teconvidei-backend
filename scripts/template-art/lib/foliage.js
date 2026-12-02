/**
 * Folhagem e plantas pintadas à aguarela.
 *
 * Cada folha é um path orgânico (Bézier com irregularidade por semente) com gradiente radial (miolo claro,
 * borda escura), um véu de sombra de um lado, nervura central e veios translúcidos. O conjunto passa por
 * um filtro SVG (turbulência + deslocamento suave + grão de pigmento + sombra leve) que dá a aparência
 * de tinta sobre papel. Só custa uma vez, na "cozedura" para JPEG.
 *
 * Opções comuns: size (comprimento do ramo em px), palette, seed, curve (-1..1), density (0.4..1.6),
 * tint (cor e quantidade da mistura para sair do verde da paleta).
 */
const { palette } = require('./palettes');

/* ------------------------------------------------------------------ cor */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function hex2rgb(h) {
  let s = String(h).replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgb2hex = (r) => '#' + r.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
function mix(a, b, t) {
  const A = hex2rgb(a);
  const B = hex2rgb(b);
  return rgb2hex(A.map((v, i) => v + (B[i] - v) * t));
}
function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (mx + mn) / 2;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
function fromHsl([h, s, l]) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgb2hex([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
}
/** Desloca matiz (graus), saturação (multiplicador) e luminosidade (soma). */
function shift(hex, dh = 0, ds = 1, dl = 0) {
  const [h, s, l] = toHsl(hex2rgb(hex));
  return fromHsl([h + dh, clamp(s * ds, 0, 1), clamp(l + dl, 0, 1)]);
}
const f1 = (v) => Math.round(v * 10) / 10;

/* ------------------------------------------------------------ geometria */
/** Curva suave aberta por Catmull-Rom (extremos como cantos). Devolve segmentos "C ..." (sem o M). */
function smoothOpen(pts) {
  let d = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(i + 2, pts.length - 1)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d;
}

/**
 * Contorno de folha: base em (0,0), ponta em (len, ~0). Perfil sin(pi*t^a)^b com irregularidade.
 * a<1 desloca a parte mais larga para a base; b<1 arredonda os ombros.
 */
function leafShape(R, o) {
  const { len, wid, a = 0.85, b = 0.8, bend = 0, irr = 0.07, lobes = 0, lobeAmp = 0.5, asym = 0.1, n = 0 } = o;
  const N = n || Math.max(11, lobes * 5);
  const prof = (t) => {
    let p = Math.pow(Math.max(Math.sin(Math.PI * Math.pow(t, a)), 0), b);
    if (lobes) p *= 1 - lobeAmp + lobeAmp * Math.pow(Math.abs(Math.sin(Math.PI * lobes * t)), 0.55);
    return p;
  };
  const up = [[0, 0]];
  const lo = [[0, 0]];
  const mid = [[0, 0]];
  const side = 1 + asym * R.gauss() * 0.5;
  for (let i = 1; i < N; i++) {
    const t = i / N;
    const p = prof(t);
    const x = t * len;
    const by = bend * len * t * t;
    up.push([x + R.range(-1, 1) * len * 0.006, by - wid * p * (1 + irr * R.gauss()) * side]);
    lo.push([x + R.range(-1, 1) * len * 0.006, by + wid * p * (1 + irr * R.gauss()) / side]);
    mid.push([x, by]);
  }
  const tip = [len, bend * len];
  up.push(tip);
  lo.push(tip);
  mid.push(tip);
  const lowRev = lo.slice().reverse();
  const d = `M0 0${smoothOpen(up)}${smoothOpen(lowRev)}Z`;
  return { d, mid, prof, len, wid, bend };
}

/** Fita afilada ao longo de uma linha de pontos {x,y}. */
function ribbon(pts, w0, w1, R, wob = 0.12) {
  const L = [];
  const Rr = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(i - 1, 0)];
    const b = pts[Math.min(i + 1, n - 1)];
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const m = Math.hypot(dx, dy) || 1;
    dx /= m; dy /= m;
    const t = i / (n - 1);
    const w = (w0 + (w1 - w0) * Math.pow(t, 0.8)) * (1 + wob * (R.next() - 0.5)) * 0.5;
    L.push([pts[i].x - dy * w, pts[i].y + dx * w]);
    Rr.push([pts[i].x + dy * w, pts[i].y - dx * w]);
  }
  const poly = L.concat(Rr.reverse());
  return 'M' + poly.map((p) => `${f1(p[0])} ${f1(p[1])}`).join('L') + 'Z';
}

/**
 * Eixo de um ramo. theta em radianos medido da vertical (positivo = para a direita).
 * Devolve pontos {x,y,th,t}.
 */
function spine(R, { x = 0, y = 0, theta = 0, length, curve = 0, N = 48, wob = 0.05 }) {
  const pts = [];
  let px = x;
  let py = y;
  const ph = R.range(0, 6.28);
  const step = length / N;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const th = theta + curve * 1.15 * t * (0.6 + 0.6 * t) + wob * Math.sin(ph + t * 5);
    pts.push({ x: px, y: py, th, t });
    px += Math.sin(th) * step;
    py -= Math.cos(th) * step;
  }
  return pts;
}
function at(pts, t) {
  const f = clamp(t, 0, 1) * (pts.length - 1);
  const i = Math.min(Math.floor(f), pts.length - 2);
  const u = f - i;
  const a = pts[i];
  const b = pts[i + 1];
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, th: a.th + (b.th - a.th) * u, t };
}
const pathOf = (pts) => 'M' + pts.map((p) => `${f1(p.x)} ${f1(p.y)}`).join('L');

/* -------------------------------------------------- pintura aguarelada */
/** Filtro de aguarela aplicado ao conjunto: bordas irregulares, grão de pigmento, sombra leve. */
function waterFilter(ctx, size, o = {}) {
  const { disp = 5, freq = 0.03, grain = 0.8, shadow = 0.2, seed = 3 } = o;
  const id = ctx.id('wc');
  const k = size / 600;
  ctx.def(
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="${f1(-size * 1.3)}" y="${f1(-size * 1.35)}" width="${f1(size * 2.6)}" height="${f1(size * 1.8)}" color-interpolation-filters="sRGB">` +
      `<feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="${seed}" result="n1"/>` +
      `<feDisplacementMap in="SourceGraphic" in2="n1" scale="${f1(disp * Math.max(k, 0.6))}" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
      `<feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="${seed + 5}" result="n2"/>` +
      `<feColorMatrix in="n2" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${f1(grain * 0.5)} 0 0 0 ${f1(1 - grain * 0.25)}" result="g"/>` +
      `<feComposite in="d" in2="g" operator="in" result="grainy"/>` +
      `<feColorMatrix in="grainy" type="matrix" values="0 0 0 0 .18  0 0 0 0 .2  0 0 0 0 .16  0 0 0 ${shadow} 0" result="sh0"/>` +
      `<feGaussianBlur in="sh0" stdDeviation="${f1(3 * Math.max(k, 0.7))}" result="sh1"/>` +
      `<feOffset in="sh1" dx="${f1(2 * k + 1)}" dy="${f1(4 * k + 1)}" result="sh"/>` +
      `<feMerge><feMergeNode in="sh"/><feMergeNode in="grainy"/></feMerge>` +
      `</filter>`,
  );
  return id;
}

/** Cria N variantes de gradiente (matiz ligeiramente diferente) para folhas. */
function leafGradients(ctx, R, base, count = 6) {
  // base: { light, mid, dark }
  const variants = [];
  for (let i = 0; i < count; i++) {
    const dh = R.range(-9, 9);
    const dl = R.range(-0.04, 0.05);
    const light = shift(base.light, dh, R.range(0.9, 1.1), dl);
    const mid = shift(base.mid, dh, R.range(0.9, 1.15), dl);
    const dark = shift(base.dark, dh, R.range(0.95, 1.1), dl * 0.5);
    const rid = ctx.id('lf');
    ctx.def(
      `<radialGradient id="${rid}" cx="0.4" cy="0.5" r="0.68">` +
        `<stop offset="0" stop-color="${light}"/><stop offset="0.5" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></radialGradient>`,
    );
    variants.push({ id: rid, light, mid, dark });
  }
  const sh = [ctx.id('sh'), ctx.id('sh')];
  ctx.def(
    `<linearGradient id="${sh[0]}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${base.dark}" stop-opacity="0.34"/><stop offset="0.55" stop-color="${base.dark}" stop-opacity="0"/><stop offset="1" stop-color="#ffffff" stop-opacity="0.16"/></linearGradient>`,
  );
  ctx.def(
    `<linearGradient id="${sh[1]}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${base.dark}" stop-opacity="0.34"/><stop offset="0.55" stop-color="${base.dark}" stop-opacity="0"/><stop offset="1" stop-color="#ffffff" stop-opacity="0.16"/></linearGradient>`,
  );
  return { variants, sh };
}

/** Folha pintada. o: { x, y, ang (graus, direção da ponta), len, wid, shape:{...}, G, veins, opacity } */
function paintLeaf(R, o) {
  const { x, y, ang, len, wid, G, shape = {}, veins = 1, opacity, vein = 0.3 } = o;
  const s = leafShape(R, { len, wid, ...shape });
  const v = R.pick(G.variants);
  const op = opacity !== undefined ? opacity : R.range(0.74, 0.93);
  const sw = Math.max(0.5, wid / 38);
  let g = `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(ang)})" opacity="${f1(op * 100) / 100}">`;
  g += `<path d="${s.d}" fill="url(#${v.id})" stroke="${v.dark}" stroke-opacity="0.38" stroke-width="${f1(sw * 1.2)}"/>`;
  g += `<path d="${s.d}" fill="url(#${R.pick(G.sh)})"/>`;
  const rib = s.mid;
  const ribEnd = rib.slice(0, Math.max(2, Math.floor(rib.length * 0.9)));
  if (o.rib !== false) g += `<path d="M${ribEnd.map((p) => `${f1(p[0])} ${f1(p[1])}`).join('L')}" fill="none" stroke="${v.light}" stroke-opacity="0.55" stroke-width="${f1(sw * 1.5)}" stroke-linecap="round"/>`;
  if (o.rib !== false) g += `<path d="M${ribEnd.map((p) => `${f1(p[0])} ${f1(p[1] + sw * 0.9)}`).join('L')}" fill="none" stroke="${v.dark}" stroke-opacity="${vein + 0.12}" stroke-width="${f1(sw * 0.8)}" stroke-linecap="round"/>`;
  if (veins) {
    const nv = clamp(Math.round(len / (wid * 0.5 + 1)), 3, 9);
    let vd = '';
    for (let k = 0; k < nv; k++) {
      const t = 0.14 + (0.7 * k) / nv;
      const i = Math.round(t * (rib.length - 1));
      const p = rib[i];
      const half = wid * s.prof(t) * 0.82;
      const fwd = len * 0.15;
      for (const sd of [-1, 1]) {
        vd += `M${f1(p[0])} ${f1(p[1])}Q${f1(p[0] + fwd * 0.35)} ${f1(p[1] + sd * half * 0.75)} ${f1(p[0] + fwd)} ${f1(p[1] + sd * half)}`;
      }
    }
    g += `<path d="${vd}" fill="none" stroke="${v.dark}" stroke-opacity="${vein}" stroke-width="${f1(sw * 0.7)}" stroke-linecap="round"/>`;
  }
  return g + '</g>';
}

/* ----------------------------------------------- ramo genérico (folhas) */
/**
 * Faz crescer um ramo e acumula caules e folhas em acc.
 * c: { x,y,theta,length,curve, startT, endT, step (nº de nós por ramo), pairs (bool), baseLen, aspect,
 *      taper, off0, off1, shape, twigs, twigScale, depth, droop, stem:[w0,w1], tipLeaf }
 */
function grow(R, acc, c) {
  const sp = spine(R, { x: c.x, y: c.y, theta: c.theta, length: c.length, curve: c.curve, wob: c.wob === undefined ? 0.05 : c.wob });
  acc.stems.push({ d: ribbon(sp.filter((_, i) => i % 2 === 0 || i === sp.length - 1), c.stem[0], c.stem[1], R), z: c.depth || 0 });
  const nodes = Math.max(3, Math.round(c.step));
  const t0 = c.startT === undefined ? 0.14 : c.startT;
  const t1 = c.endT === undefined ? 0.97 : c.endT;
  for (let i = 0; i < nodes; i++) {
    const t = t0 + ((t1 - t0) * i) / Math.max(nodes - 1, 1);
    const p = at(sp, t);
    const sides = c.pairs ? [-1, 1] : [i % 2 ? -1 : 1];
    for (const sd of sides) {
      const tt = clamp(t + (c.pairs && sd > 0 ? R.range(0.005, 0.03) : 0) + R.range(-0.01, 0.01), 0, 1);
      const q = at(sp, tt);
      const taper = 1 - (c.taper === undefined ? 0.65 : c.taper) * Math.pow(tt, 1.25);
      const len = c.baseLen * taper * R.range(0.84, 1.16);
      const wid = len * c.aspect * R.range(0.9, 1.1);
      const off = (c.off0 + (c.off1 - c.off0) * tt) * R.range(0.85, 1.15);
      const th = q.th + sd * off + (c.droop || 0) * (1 - tt) * R.range(0, 1);
      const pet = len * (c.petiole === undefined ? 0.06 : c.petiole);
      const lx = q.x + Math.sin(th) * pet;
      const ly = q.y - Math.cos(th) * pet;
      if (pet > 1.5) acc.stems.push({ d: ribbon([{ x: q.x, y: q.y }, { x: lx, y: ly }], 1.6 * c.stemK, 1.1 * c.stemK, R, 0), z: c.depth || 0 });
      acc.leaves.push({
        x: lx, y: ly, ang: ((th - Math.PI / 2) * 180) / Math.PI, len, wid,
        shape: { ...c.shape, bend: (c.shape.bend || 0) + R.range(-0.08, 0.08) * (sd) },
        z: (c.depth || 0) + R.next() * 0.5,
        veins: c.veins,
      });
    }
  }
  if (c.tipLeaf !== false) {
    const p = at(sp, 1);
    const len = c.baseLen * (1 - (c.taper === undefined ? 0.65 : c.taper)) * 1.05;
    acc.leaves.push({
      x: p.x, y: p.y, ang: ((p.th - Math.PI / 2) * 180) / Math.PI, len, wid: len * c.aspect,
      shape: { ...c.shape }, z: (c.depth || 0) + 0.6, veins: c.veins,
    });
  }
  // ramos laterais
  const nt = c.twigs || 0;
  for (let k = 0; k < nt; k++) {
    const t = 0.28 + (0.45 * (k + R.range(0, 0.6))) / Math.max(nt, 1);
    const p = at(sp, t);
    const sd = k % 2 ? -1 : 1;
    const sc = (c.twigScale || 0.38) * R.range(0.85, 1.15);
    grow(R, acc, {
      ...c,
      x: p.x, y: p.y,
      theta: p.th + sd * R.range(0.5, 0.8),
      length: c.length * sc,
      curve: sd * R.range(0, 0.35) + c.curve * 0.3,
      baseLen: c.baseLen * (0.85 - 0.25 * t),
      step: c.step * sc * 1.2,
      twigs: 0,
      startT: 0.2,
      stem: [c.stem[0] * 0.55, c.stem[1] * 0.7],
      depth: (c.depth || 0) - 0.2,
    });
  }
}

/** Monta SVG: caules, depois folhas por z, tudo dentro do filtro de aguarela. */
function render(ctx, R, acc, G, size, o = {}) {
  const stemColor = mix(G.variants[0].dark, '#6b5640', 0.45);
  const fid = waterFilter(ctx, size, { seed: Math.floor(R.range(1, 90)), ...(o.filter || {}) });
  let out = '';
  const stems = acc.stems.slice().sort((a, b) => a.z - b.z);
  for (const s of stems) out += `<path d="${s.d}" fill="${stemColor}" fill-opacity="0.82"/>`;
  const leaves = acc.leaves.slice().sort((a, b) => a.z - b.z);
  for (const l of leaves) out += paintLeaf(R, { ...l, G: l.G || G });
  if (acc.extra) out += acc.extra;
  return `<g filter="url(#${fid})">${out}</g>`;
}

/** Cores base de folha a partir da paleta, com mistura opcional para tons azulados/prateados. */
function leafColors(pal, tint, amt = 0, extraDark = 0) {
  const [l0, l1, l2, l3] = pal.leaf;
  const m = (c) => (tint ? mix(c, tint, amt) : c);
  return { light: m(mix(l0, '#ffffff', 0.25)), mid: m(mix(l1, l2, 0.55)), dark: m(mix(l3, '#1f2a22', extraDark + 0.2)) };
}

/* ------------------------------------------------------------ catálogo */
const common = { size: 600, palette: 'sage', seed: 1, curve: 0.3, density: 1 };
const preview = { w: 360, h: 560, bg: '#fbf6f1' };
const prevLayer = { y: 520, size: 470 };
const catalog = {};

catalog.eucalyptus = {
  defaults: { ...common },
  preview: { ...preview, layer: { ...prevLayer, curve: 0.35 } },
  draw(ctx, { size, palette: pn, seed, curve, density }) {
    const R = ctx.rng(seed);
    const pal = palette(pn);
    const k = size / 600;
    const G = leafGradients(ctx, R, leafColors(pal, '#8fa9a8', 0.5, 0.1), 7);
    const acc = { stems: [], leaves: [] };
    grow(R, acc, {
      x: 0, y: 0, theta: R.range(-0.08, 0.08), length: size, curve,
      step: 10 * density, pairs: true, baseLen: 64 * k, aspect: 0.5, taper: 0.62,
      off0: 1.25, off1: 0.75, droop: 0.2, petiole: 0.1, stemK: k,
      shape: { a: 0.95, b: 0.62, irr: 0.05, asym: 0.12 }, stem: [3.4 * k, 1.1 * k],
      twigs: 2, twigScale: 0.36, veins: 1, startT: 0.1,
    });
    return render(ctx, R, acc, G, size);
  },
};

catalog.olive = {
  defaults: { ...common, curve: 0.4, fruit: false },
  preview: { ...preview, layer: { ...prevLayer, curve: 0.4 } },
  draw(ctx, { size, palette: pn, seed, curve, density, fruit }) {
    const R = ctx.rng(seed);
    const pal = palette(pn);
    const k = size / 600;
    const G = leafGradients(ctx, R, leafColors(pal, '#9aa68a', 0.45, 0.05), 7);
    const acc = { stems: [], leaves: [] };
    grow(R, acc, {
      x: 0, y: 0, theta: R.range(-0.08, 0.08), length: size, curve,
      step: 13 * density, pairs: true, baseLen: 84 * k, aspect: 0.17, taper: 0.5,
      off0: 0.95, off1: 0.55, droop: 0.1, petiole: 0.03, stemK: k,
      shape: { a: 0.8, b: 1.0, irr: 0.04, asym: 0.1, bend: 0.06 }, stem: [3 * k, 1 * k],
      twigs: 2, twigScale: 0.4, veins: 0, startT: 0.08,
    });
    return render(ctx, R, acc, G, size);
  },
};

catalog.fern = {
  defaults: { ...common, curve: 0.5 },
  preview: { ...preview, layer: { ...prevLayer, curve: 0.5 } },
  draw(ctx, { size, palette: pn, seed, curve, density }) {
    const R = ctx.rng(seed);
    const pal = palette(pn);
    const k = size / 600;
    const G = leafGradients(ctx, R, leafColors(pal, '#a9b86c', 0.22, 0.05), 7);
    const acc = { stems: [], leaves: [] };
    grow(R, acc, {
      x: 0, y: 0, theta: R.range(-0.05, 0.05), length: size, curve,
      step: 24 * density, pairs: true, baseLen: 160 * k, aspect: 0.17, taper: 0.93,
      off0: 1.3, off1: 0.7, droop: 0.25, petiole: 0.02, stemK: k, startT: 0.1, wob: 0.03,
      shape: { a: 0.95, b: 0.75, irr: 0.05, asym: 0.1, lobes: 8, lobeAmp: 0.6, bend: 0.1 },
      stem: [3.2 * k, 0.8 * k], twigs: 0, veins: 0,
    });
    return render(ctx, R, acc, G, size);
  },
};

catalog.palm = {
  defaults: { ...common, curve: 0.5 },
  preview: { w: 400, h: 560, bg: '#fbf6f1', layer: { y: 500, size: 470, curve: 0.5 } },
  draw(ctx, { size, palette: pn, seed, curve, density }) {
    const R = ctx.rng(seed);
    const pal = palette(pn);
    const k = size / 600;
    const G = leafGradients(ctx, R, leafColors(pal, '#7f9a6c', 0.15, 0.1), 7);
    const acc = { stems: [], leaves: [] };
    grow(R, acc, {
      x: 0, y: 0, theta: R.range(-0.05, 0.05), length: size, curve,
      step: 25 * density, pairs: true, baseLen: 175 * k, aspect: 0.075, taper: 0.72,
      off0: 0.95, off1: 0.55, droop: 0.3, petiole: 0.02, stemK: k, startT: 0.1, wob: 0.03,
      shape: { a: 0.7, b: 1.1, irr: 0.04, asym: 0.1, bend: 0.12 },
      stem: [4 * k, 1.1 * k], twigs: 0, veins: 0,
    });
    return render(ctx, R, acc, G, size);
  },
};

catalog.laurel = {
  defaults: { ...common, curve: 0.35 },
  preview: { ...preview, layer: { ...prevLayer, curve: 0.35 } },
  draw(ctx, { size, palette: pn, seed, curve, density }) {
    const R = ctx.rng(seed);
    const pal = palette(pn);
    const k = size / 600;
    const G = leafGradients(ctx, R, leafColors(pal, '#8aa05c', 0.2, 0.12), 7);
    const acc = { stems: [], leaves: [] };
    grow(R, acc, {
      x: 0, y: 0, theta: R.range(-0.08, 0.08), length: size, curve,
      step: 13 * density, pairs: false, baseLen: 112 * k, aspect: 0.27, taper: 0.5,
      off0: 0.95, off1: 0.55, droop: 0.12, petiole: 0.05, stemK: k, startT: 0.07,
      shape: { a: 0.72, b: 0.95, irr: 0.04, asym: 0.1, bend: 0.06 },
      stem: [3.2 * k, 1 * k], twigs: 2, twigScale: 0.38, veins: 1,
    });
    return render(ctx, R, acc, G, size);
  },
};

catalog.berries = {
  defaults: { ...common, curve: 0.35, berryColor: null },
  preview: { ...preview, layer: { ...prevLayer, curve: 0.35 } },
  draw(ctx, { size, palette: pn, seed, curve, density, berryColor }) {
    const R = ctx.rng(seed);
    const pal = palette(pn);
    const k = size / 600;
    const G = leafGradients(ctx, R, leafColors(pal, null, 0, 0.1), 6);
    const acc = { stems: [], leaves: [] };
    grow(R, acc, {
      x: 0, y: 0, theta: R.range(-0.06, 0.06), length: size, curve,
      step: 8 * density, pairs: false, baseLen: 72 * k, aspect: 0.36, taper: 0.45,
      off0: 0.9, off1: 0.6, droop: 0.1, petiole: 0.08, stemK: k, startT: 0.1,
      shape: { a: 0.8, b: 0.85, irr: 0.05, asym: 0.1, bend: 0.05 },
      stem: [3 * k, 1 * k], twigs: 0, veins: 1,
    });
    const main = spine(R, { x: 0, y: 0, theta: 0, length: 1, N: 2 });
    void main;
    // bagas: ramos curtos nos nós do ramo principal (recalculamos o eixo com a mesma semente do grow)
    const R2 = ctx.rng(seed);
    const sp = spine(R2, { theta: R2.range(-0.06, 0.06), length: size, curve, wob: 0.05 });
    const base = berryColor || pal.petals[4];
    const cols = [base, shift(base, 6, 1, 0.04), shift(base, -6, 1, -0.05), pal.accent];
    const bg = cols.map((c) => {
      const id = ctx.id('bb');
      ctx.def(
        `<radialGradient id="${id}" cx="0.35" cy="0.32" r="0.8"><stop offset="0" stop-color="${mix(c, '#ffffff', 0.55)}"/><stop offset="0.35" stop-color="${c}"/><stop offset="1" stop-color="${mix(c, '#1a1010', 0.45)}"/></radialGradient>`,
      );
      return id;
    });
    let extra = '';
    const nt = Math.round(5 * density);
    for (let i = 0; i < nt; i++) {
      const t = 0.3 + (0.62 * i) / Math.max(nt - 1, 1);
      const sd = i % 2 ? -1 : 1;
      const p = at(sp, t);
      const sub = spine(R, { x: p.x, y: p.y, theta: p.th + sd * R.range(0.55, 0.9), length: size * R.range(0.13, 0.2), curve: sd * R.range(0.3, 0.7), N: 14, wob: 0.03 });
      acc.stems.push({ d: ribbon(sub, 2.2 * k, 1.2 * k, R), z: -0.5 });
      const e = sub[sub.length - 1];
      const nb = R.int(3, 5);
      for (let b = 0; b < nb; b++) {
        const a = (b / nb) * 6.28 + R.range(0, 1);
        const rr = R.range(0.5, 1) * 15 * k;
        const bx = e.x + Math.cos(a) * rr * 1.1;
        const by = e.y + Math.sin(a) * rr * 1.1 + 4 * k;
        const br = R.range(10, 14) * k;
        acc.stems.push({ d: ribbon([{ x: e.x, y: e.y }, { x: bx, y: by }], 1.2 * k, 1 * k, R, 0), z: -0.4 });
        extra += `<circle cx="${f1(bx)}" cy="${f1(by)}" r="${f1(br)}" fill="url(#${bg[b === 0 && R.chance(0.3) ? 3 : R.int(0, 2)]})" opacity="0.92" stroke="${mix(base, '#000000', 0.4)}" stroke-opacity="0.35" stroke-width="0.7"/>`;
        extra += `<ellipse cx="${f1(bx - br * 0.3)}" cy="${f1(by - br * 0.35)}" rx="${f1(br * 0.22)}" ry="${f1(br * 0.14)}" fill="#fff" opacity="0.6" transform="rotate(-30 ${f1(bx - br * 0.3)} ${f1(by - br * 0.35)})"/>`;
      }
      acc.leaves.push({
        x: p.x, y: p.y, ang: ((p.th + sd * 1.0 - Math.PI / 2) * 180) / Math.PI, len: 60 * k, wid: 20 * k,
        shape: { a: 0.8, b: 0.85, bend: 0.06 }, z: -0.3, veins: 1,
      });
    }
    acc.extra = extra;
    return render(ctx, R, acc, G, size);
  },
};

catalog.pampas = {
  defaults: { ...common, curve: 0.25, size: 600, plumes: 3 },
  preview: { ...preview, layer: { ...prevLayer, curve: 0.25 } },
  draw(ctx, { size, palette: pn, seed, curve, density, plumes }) {
    const R = ctx.rng(seed);
    const pal = palette(pn);
    const k = size / 600;
    const G = leafGradients(ctx, R, leafColors(pal, '#b9b383', 0.3, 0), 5);
    const acc = { stems: [], leaves: [] };
    // folhas basais em fita fina
    const nb = Math.round(9 * density);
    for (let i = 0; i < nb; i++) {
      const side = i % 2 ? -1 : 1;
      const th = side * R.range(0.12, 0.85);
      acc.leaves.push({
        x: R.range(-8, 8) * k, y: 0, ang: ((th - Math.PI / 2) * 180) / Math.PI, len: size * R.range(0.32, 0.62), wid: size * R.range(0.008, 0.014),
        shape: { a: 0.35, b: 0.8, bend: side * R.range(0.12, 0.3), irr: 0.02, n: 14 }, z: -1 + R.next() * 0.2, veins: 0, rib: false, opacity: R.range(0.55, 0.85),
      });
    }
    const body = mix(pal.petals[1], '#e2d3b4', 0.55);
    const tint = [mix(pal.petals[2], '#d9c6a2', 0.5), body, mix(pal.petals[0], '#f4ead6', 0.5), mix(pal.petals[3], '#c9b690', 0.6)];
    let plumeSvg = '';
    const np = Math.max(1, plumes);
    for (let i = 0; i < np; i++) {
      const f = np === 1 ? 0 : i / (np - 1) - 0.5;
      const len = size * (0.92 - Math.abs(f) * 0.32) * R.range(0.95, 1.04);
      const sp = spine(R, { x: f * 14 * k, y: 0, theta: f * 0.5 + R.range(-0.05, 0.05), length: len, curve: curve * 0.9 + f * 0.5, wob: 0.03 });
      acc.stems.push({ d: ribbon(sp.filter((_, j) => j % 2 === 0), 2.6 * k, 1.2 * k, R), z: -0.5 });
      // penacho: pontos ao longo do último trecho do caule
      const pl = len * R.range(0.34, 0.42);
      const t0 = 1 - pl / len;
      const nstr = Math.round(520 * density);
      let strokes = '';
      let blob = '';
      for (let j = 0; j < nstr; j++) {
        const s = Math.pow(R.next(), 0.8);
        const p = at(sp, t0 + (1 - t0) * s * 0.96);
        const env = Math.sin(Math.PI * Math.pow(s, 0.65)) * 0.5 + 0.12 * (1 - s);
        const L = pl * R.range(0.3, 0.6) * (0.25 + env * 1.4);
        const side = R.chance(0.5) ? -1 : 1;
        const th = p.th + side * R.range(0.05, 0.75) * (0.6 + 0.7 * env);
        const ex = p.x + Math.sin(th) * L;
        const ey = p.y - Math.cos(th) * L;
        const bx = p.x + Math.sin(p.th) * L * 0.55 + side * L * 0.1 * Math.cos(p.th);
        const by = p.y - Math.cos(p.th) * L * 0.55 + side * L * 0.1 * Math.sin(p.th);
        strokes += `<path d="M${f1(p.x)} ${f1(p.y)}Q${f1(bx)} ${f1(by)} ${f1(ex)} ${f1(ey)}" fill="none" stroke="${R.pick(tint)}" stroke-opacity="${f1(R.range(0.3, 0.7) * 100) / 100}" stroke-width="${f1(R.range(0.8, 1.9) * k)}" stroke-linecap="round"/>`;
      }
      const tip = at(sp, 1);
      const mid = at(sp, t0 + (1 - t0) * 0.5);
      const ang = (Math.atan2(tip.y - mid.y, tip.x - mid.x) * 180) / Math.PI;
      blob = `<ellipse cx="${f1((mid.x + tip.x) / 2)}" cy="${f1((mid.y + tip.y) / 2)}" rx="${f1(pl * 0.5)}" ry="${f1(pl * 0.13)}" fill="${body}" opacity="0.38" transform="rotate(${f1(ang)} ${f1((mid.x + tip.x) / 2)} ${f1((mid.y + tip.y) / 2)})"/>`;
      plumeSvg += strokes;
    }
    acc.extra = plumeSvg;
    return render(ctx, R, acc, G, size, { filter: { disp: 3, freq: 0.05, grain: 0.35, shadow: 0.1 } });
  },
};

catalog.wildflowers = {
  defaults: { ...common, curve: 0.3 },
  preview: { ...preview, layer: { ...prevLayer, curve: 0.3 } },
  draw(ctx, { size, palette: pn, seed, curve, density }) {
    const R = ctx.rng(seed);
    const pal = palette(pn);
    const k = size / 600;
    const G = leafGradients(ctx, R, leafColors(pal, null, 0, 0.1), 5);
    const petalG = leafGradients(ctx, R, { light: pal.petals[0], mid: pal.petals[2], dark: pal.petals[3] }, 6);
    const petalG2 = leafGradients(ctx, R, { light: mix(pal.petals[0], '#ffffff', 0.5), mid: pal.petals[1], dark: pal.petals[2] }, 6);
    const centerId = ctx.id('wc');
    ctx.def(
      `<radialGradient id="${centerId}" cx="0.4" cy="0.35" r="0.75"><stop offset="0" stop-color="${mix(pal.accent, '#ffffff', 0.4)}"/><stop offset="1" stop-color="${mix(pal.accent, '#4a2f10', 0.35)}"/></radialGradient>`,
    );
    const acc = { stems: [], leaves: [] };
    let extra = '';
    const head = (x, y, th, rad, GG, n) => {
      const rot = R.range(0, 6.28);
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * 6.28 + R.range(-0.12, 0.12);
        const L = rad * R.range(0.88, 1.1);
        acc.leaves.push({
          x, y, ang: (a * 180) / Math.PI, len: L, wid: L * 0.34,
          shape: { a: 1.5, b: 0.6, irr: 0.06, bend: R.range(-0.08, 0.08) }, G: GG, z: 3 + R.next(), veins: 0, rib: false, opacity: R.range(0.72, 0.92),
        });
      }
      extra += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rad * 0.17)}" fill="url(#${centerId})" opacity="0.95"/>`;
      for (let j = 0; j < 5; j++) extra += `<circle cx="${f1(x + R.range(-1, 1) * rad * 0.22)}" cy="${f1(y + R.range(-1, 1) * rad * 0.22)}" r="${f1(rad * 0.04)}" fill="${mix(pal.accent, '#3a2308', 0.4)}" opacity="0.7"/>`;
    };
    const ns = Math.round(5 * density);
    for (let i = 0; i < ns; i++) {
      const f = ns === 1 ? 0 : i / (ns - 1) - 0.5;
      const len = size * R.range(0.55, 0.98) * (1 - Math.abs(f) * 0.25);
      const sp = spine(R, { x: f * 10 * k, y: 0, theta: f * 0.75 + R.range(-0.06, 0.06), length: len, curve: curve * 0.8 + f * 0.5 + R.range(-0.15, 0.15), wob: 0.05 });
      acc.stems.push({ d: ribbon(sp.filter((_, j) => j % 2 === 0), 2.2 * k, 1.1 * k, R), z: -0.5 });
      const GG = i % 2 ? petalG2 : petalG;
      const tip = sp[sp.length - 1];
      head(tip.x, tip.y, tip.th, R.range(30, 38) * k, GG, R.pick([5, 5, 6]));
      // folhas e botões ao longo do caule
      for (let j = 0; j < 4; j++) {
        const t = 0.15 + j * 0.17 + R.range(-0.03, 0.03);
        const p = at(sp, t);
        const sd = j % 2 ? -1 : 1;
        acc.leaves.push({
          x: p.x, y: p.y, ang: ((p.th + sd * 0.7 - Math.PI / 2) * 180) / Math.PI, len: R.range(34, 52) * k * (1 - t * 0.4), wid: 5 * k,
          shape: { a: 0.7, b: 1, bend: sd * 0.1 }, z: -0.2, veins: 0, opacity: 0.8,
        });
        if (j === 2) {
          const sub = spine(R, { x: p.x, y: p.y, theta: p.th + sd * 0.7, length: len * 0.22, curve: sd * 0.4, N: 10, wob: 0.02 });
          acc.stems.push({ d: ribbon(sub, 1.6 * k, 0.9 * k, R), z: -0.5 });
          const e = sub[sub.length - 1];
          if (R.chance(0.6)) head(e.x, e.y, e.th, R.range(16, 21) * k, GG, 5);
          else {
            acc.leaves.push({ x: e.x, y: e.y, ang: ((e.th - Math.PI / 2) * 180) / Math.PI, len: 15 * k, wid: 6 * k, shape: { a: 1, b: 0.7 }, G: GG, z: 3, veins: 0, rib: false });
          }
        }
      }
    }
    acc.extra = extra;
    return render(ctx, R, acc, G, size);
  },
};

module.exports = { catalog, _lib: { mix, shift, leafShape, ribbon, spine, at, paintLeaf, grow, render, leafGradients, leafColors, waterFilter, smoothOpen, pathOf, f1, clamp, preview, prevLayer, common } };
