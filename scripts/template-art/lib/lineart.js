/**
 * Botânica a traço fino de pena (estilo gravura): só linhas, preenchimento quase transparente.
 * Opções comuns: size, color (defeito '#6b6b5a'), strokeWidth, seed, curve, density.
 * O traço leva um filtro leve de rugosidade para não parecer vetorial.
 */
const { _lib: F } = require('./foliage');
const { f1, spine, at, smoothOpen } = F;

const PI = Math.PI;
const deg = (r) => (r * 180) / PI;

/** Traço de pena. */
const pen = (d, color, w, op = 1) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${f1(w * 100) / 100}" stroke-opacity="${op}" stroke-linecap="round" stroke-linejoin="round"/>`;
const poly = (pts) => `M${pts.map((p) => `${f1(p.x !== undefined ? p.x : p[0])} ${f1(p.y !== undefined ? p.y : p[1])}`).join('L')}`;

function penFilter(ctx, size) {
  const id = ctx.id('pen');
  ctx.def(
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="${f1(-size * 1.3)}" y="${f1(-size * 1.4)}" width="${f1(size * 2.6)}" height="${f1(size * 2.5)}">` +
      `<feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="4" result="n"/>` +
      `<feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G"/></filter>`,
  );
  return id;
}

/** Folha a traço: contorno, lado inferior mais grosso, nervura e veios. Base em (0,0), ponta em +x. */
function lineLeaf(R, { len, wid, a = 0.85, b = 0.8, bend = 0, color, w, veins = 5, fill = 0.07, serrate = 0 }) {
  const N = 14;
  const prof = (t) => {
    let p = Math.pow(Math.max(Math.sin(PI * Math.pow(t, a)), 0), b);
    if (serrate) p *= 1 + serrate * (Math.round(t * N * 1.5) % 2 ? 1 : -0.4);
    return p;
  };
  const up = [[0, 0]];
  const lo = [[0, 0]];
  const mid = [[0, 0]];
  const side = 1 + 0.06 * R.gauss();
  for (let i = 1; i < N; i++) {
    const t = i / N;
    const by = bend * len * t * t;
    up.push([t * len, by - wid * prof(t) * (1 + 0.04 * R.gauss()) * side]);
    lo.push([t * len, by + (wid * prof(t) * (1 + 0.04 * R.gauss())) / side]);
    mid.push([t * len, by]);
  }
  const tip = [len, bend * len];
  up.push(tip);
  lo.push(tip);
  mid.push(tip);
  const upD = `M0 0${smoothOpen(up)}`;
  const loD = `M0 0${smoothOpen(lo)}`;
  const outline = `${upD}${smoothOpen(lo.slice().reverse())}Z`;
  let g = `<path d="${outline}" fill="${color}" fill-opacity="${fill}" stroke="none"/>`;
  g += pen(upD, color, w);
  g += pen(loD, color, w * 1.7);
  g += pen(poly(mid), color, w * 0.9);
  let vd = '';
  for (let k = 0; k < veins; k++) {
    const t = 0.16 + (0.62 * k) / veins;
    const p = mid[Math.round(t * (mid.length - 1))];
    const half = wid * prof(t) * 0.78;
    for (const sd of [-1, 1]) vd += `M${f1(p[0])} ${f1(p[1])}Q${f1(p[0] + len * 0.05)} ${f1(p[1] + sd * half * 0.7)} ${f1(p[0] + len * 0.16)} ${f1(p[1] + sd * half)}`;
  }
  if (veins) g += pen(vd, color, w * 0.55, 0.8);
  return g;
}
const leafAt = (x, y, angDeg, inner) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(angDeg)})">${inner}</g>`;

/** Pétala em leque (aponta para +x). Margem franzida. */
function petal(R, { len, wid, color, w, ruffle = 0.05, tipW = 2.4, fill = 0.05, cup = 0, paper = null }) {
  const N = 22;
  const up = [[0, 0]];
  const lo = [[0, 0]];
  const ph = R.range(0, 6);
  for (let i = 1; i < N; i++) {
    const t = i / N;
    const hw = wid * Math.pow(Math.max(Math.sin(PI * Math.pow(t, tipW)), 0), 0.62);
    const rf = t > 0.55 ? ruffle * len * Math.sin(ph + t * 38) * (t - 0.4) : 0;
    const x = t * len + rf * 0.7 - cup * len * t * t * 0.2;
    up.push([x, -hw * (1 + 0.05 * R.gauss()) + rf]);
    lo.push([x, hw * (1 + 0.05 * R.gauss()) - rf * 0.6]);
  }
  const tip = [len * 0.99, 0];
  up.push(tip);
  lo.push(tip);
  const upD = `M0 0${smoothOpen(up)}`;
  const loD = `M0 0${smoothOpen(lo)}`;
  let shape = `${upD}${smoothOpen(lo.slice().reverse())}Z`;
  let g = paper ? `<path d="${shape}" fill="${paper}"/>` : "";
  g += `<path d="${shape}" fill="${color}" fill-opacity="${fill}"/>`;
  g += pen(upD, color, w) + pen(loD, color, w * 1.5);
  let vd = '';
  const nv = 5;
  for (let k = 0; k < nv; k++) {
    const f = (k / (nv - 1)) * 2 - 1;
    const e = len * (0.5 + 0.28 * (1 - Math.abs(f) * 0.55)) * R.range(0.92, 1.05);
    vd += `M${f1(len * 0.05)} 0Q${f1(len * 0.4)} ${f1(f * wid * 0.45)} ${f1(e)} ${f1(f * wid * 0.62 * (1 - Math.abs(f) * 0.25))}`;
  }
  g += pen(vd, color, w * 0.5, 0.6);
  return g;
}

const common = { size: 600, color: '#6b6b5a', strokeWidth: 1.4, seed: 1, curve: 0.3, density: 1 };
const preview = { w: 360, h: 560, bg: '#fbf6f1' };
const catalog = {};

catalog['line-branch'] = {
  defaults: { ...common, size: 560 },
  preview: { ...preview, layer: { y: 520, size: 470, curve: 0.35 } },
  draw(ctx, { size, color, strokeWidth, seed, curve, density }) {
    const R = ctx.rng(seed);
    const k = size / 600;
    const w = strokeWidth * Math.max(k, 0.7);
    const sp = spine(R, { theta: R.range(-0.06, 0.06), length: size, curve, wob: 0.06 });
    let out = pen(poly(sp), color, w * 1.5);
    const n = Math.round(11 * density);
    const draw = (p, sd, scale, th0) => {
      const len = 92 * k * scale * R.range(0.88, 1.12);
      const th = th0 !== undefined ? th0 : p.th + sd * (1.05 - 0.4 * p.t) * R.range(0.85, 1.15);
      const pet = len * 0.1;
      const lx = p.x + Math.sin(th) * pet;
      const ly = p.y - Math.cos(th) * pet;
      out += pen(`M${f1(p.x)} ${f1(p.y)}L${f1(lx)} ${f1(ly)}`, color, w);
      out += leafAt(lx, ly, deg(th - PI / 2), lineLeaf(R, { len, wid: len * 0.3, a: 0.8, b: 0.85, bend: sd * 0.07, color, w, veins: 5 }));
    };
    for (let i = 0; i < n; i++) {
      const t = 0.12 + (0.8 * i) / (n - 1);
      draw(at(sp, t), i % 2 ? -1 : 1, 1 - 0.6 * t);
    }
    const tp = at(sp, 1);
    draw(tp, 1, 0.42, tp.th);
    // dois raminhos laterais com folhas pequenas e uma baga
    for (const [t, sd] of [[0.36, -1], [0.58, 1]]) {
      const p = at(sp, t);
      const sub = spine(R, { x: p.x, y: p.y, theta: p.th + sd * 0.75, length: size * 0.22, curve: sd * 0.35, N: 20 });
      out += pen(poly(sub), color, w * 0.9);
      for (let j = 0; j < 3; j++) {
        const q = at(sub, 0.35 + 0.3 * j);
        const th = q.th + (j % 2 ? -1 : 1) * 0.9;
        out += leafAt(q.x, q.y, deg(th - PI / 2), lineLeaf(R, { len: 44 * k * (1 - j * 0.15), wid: 12 * k, color, w: w * 0.9, veins: 3 }));
      }
      const e = at(sub, 1);
      out += `<circle cx="${f1(e.x)}" cy="${f1(e.y - 5 * k)}" r="${f1(5.5 * k)}" fill="${color}" fill-opacity="0.1" stroke="${color}" stroke-width="${f1(w)}"/>`;
    }
    return `<g filter="url(#${penFilter(ctx, size)})">${out}</g>`;
  },
};

catalog['line-flower'] = {
  defaults: { ...common, size: 420, paper: "#fbf6f1" },
  preview: { w: 360, h: 360, bg: '#fbf6f1', layer: { y: 180, size: 320 } },
  draw(ctx, { size, color, strokeWidth, seed, density, paper }) {
    const R = ctx.rng(seed);
    const rad = size / 2;
    const w = strokeWidth * Math.max(size / 420, 0.7);
    const rings = [
      { n: 6, r: 1.0, wid: 0.36, rot: 0 },
      { n: 6, r: 0.82, wid: 0.34, rot: 30 },
      { n: 5, r: 0.62, wid: 0.34, rot: 12 },
      { n: 5, r: 0.42, wid: 0.32, rot: 48 },
    ];
    let out = '';
    for (const ring of rings) {
      for (let i = 0; i < ring.n; i++) {
        const ang = ring.rot + (360 / ring.n) * i + R.range(-7, 7);
        const len = rad * ring.r * R.range(0.92, 1.06);
        out += leafAt(0, 0, ang, petal(R, { len, wid: len * ring.wid * R.range(0.92, 1.08), color, w, ruffle: 0.03, cup: ring.r < 0.7 ? 0.5 : 0, paper }));
      }
    }
    const cr = rad * 0.11;
    out += `<circle r="${f1(cr)}" fill="${color}" fill-opacity="0.12" stroke="${color}" stroke-width="${f1(w * 1.2)}"/>`;
    let st = '';
    const ns = Math.round(34 * density);
    for (let i = 0; i < ns; i++) {
      const a = (i / ns) * 2 * PI + R.range(-0.08, 0.08);
      const r0 = cr * 1.05;
      const r1 = cr * R.range(1.9, 3.1);
      const mx = (r0 + r1) / 2 + R.range(-1.5, 1.5);
      st += `M${f1(Math.cos(a) * r0)} ${f1(Math.sin(a) * r0)}Q${f1(Math.cos(a + 0.12) * mx)} ${f1(Math.sin(a + 0.12) * mx)} ${f1(Math.cos(a) * r1)} ${f1(Math.sin(a) * r1)}`;
      out += `<circle cx="${f1(Math.cos(a) * r1)}" cy="${f1(Math.sin(a) * r1)}" r="${f1(w * 1.25)}" fill="${color}"/>`;
    }
    out += pen(st, color, w * 0.7);
    let ticks = '';
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 2 * PI;
      ticks += `M${f1(Math.cos(a) * cr * 0.25)} ${f1(Math.sin(a) * cr * 0.25)}L${f1(Math.cos(a) * cr * 0.85)} ${f1(Math.sin(a) * cr * 0.85)}`;
    }
    out += pen(ticks, color, w * 0.6, 0.8);
    return `<g filter="url(#${penFilter(ctx, size)})">${out}</g>`;
  },
};

/** Florzinha de contorno: 5 pétalas arredondadas e miolo pontilhado. Centrada na origem. */
function smallFlower(R, { r, color, w, n = 5, paper = null }) {
  let g = '';
  const rot = R.range(0, 360);
  for (let i = 0; i < n; i++) {
    g += leafAt(0, 0, rot + (360 / n) * i + R.range(-6, 6), petal(R, { len: r * R.range(0.92, 1.05), wid: r * 0.4, color, w: w * 0.9, ruffle: 0.0, tipW: 1.9, paper, fill: 0.06 }));
  }
  g += `<circle r="${f1(r * 0.16)}" fill="${color}" fill-opacity="0.15" stroke="${color}" stroke-width="${f1(w)}"/>`;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 2 * PI + R.range(-0.2, 0.2);
    const d = r * R.range(0.24, 0.34);
    g += `<circle cx="${f1(Math.cos(a) * d)}" cy="${f1(Math.sin(a) * d)}" r="${f1(w * 0.9)}" fill="${color}"/>`;
  }
  return g;
}

catalog['line-sprig'] = {
  defaults: { ...common, size: 420, curve: 0.45, paper: null },
  preview: { ...preview, layer: { y: 520, size: 440, curve: 0.45 } },
  draw(ctx, { size, color, strokeWidth, seed, curve, density, paper }) {
    const R = ctx.rng(seed);
    const k = size / 420;
    const w = strokeWidth * Math.max(k, 0.7);
    const sp = spine(R, { theta: R.range(-0.08, 0.08), length: size, curve, wob: 0.07 });
    let out = pen(poly(sp), color, w * 1.3);
    const nl = Math.round(9 * density);
    for (let i = 0; i < nl; i++) {
      const t = 0.08 + (0.55 * i) / nl;
      const p = at(sp, t);
      const sd = i % 2 ? -1 : 1;
      const th = p.th + sd * R.range(0.8, 1.1);
      out += leafAt(p.x, p.y, deg(th - PI / 2), lineLeaf(R, { len: 52 * k * (1 - t * 0.5), wid: 11 * k, a: 0.75, b: 0.95, bend: sd * 0.08, color, w: w * 0.9, veins: 3 }));
    }
    // flores em raminhos curtos
    const heads = [[0.5, -1, 0.22, 20], [0.68, 1, 0.2, 17], [0.82, -1, 0.14, 13]];
    for (const [t, sd, ln, rr] of heads) {
      const p = at(sp, t);
      const sub = spine(R, { x: p.x, y: p.y, theta: p.th + sd * 0.6, length: size * ln, curve: sd * 0.4, N: 12, wob: 0.03 });
      out += pen(poly(sub), color, w);
      const e = sub[sub.length - 1];
      out += `<g transform="translate(${f1(e.x)} ${f1(e.y)})">${smallFlower(R, { r: rr * k, color, w, paper })}</g>`;
    }
    const tp = at(sp, 1);
    out += `<g transform="translate(${f1(tp.x)} ${f1(tp.y)})">${smallFlower(R, { r: 24 * k, color, w, paper })}</g>`;
    // botões
    for (const [t, sd] of [[0.4, 1], [0.58, -1]]) {
      const p = at(sp, t);
      const th = p.th + sd * 0.5;
      const ex = p.x + Math.sin(th) * 26 * k;
      const ey = p.y - Math.cos(th) * 26 * k;
      out += pen(`M${f1(p.x)} ${f1(p.y)}L${f1(ex)} ${f1(ey)}`, color, w * 0.9);
      out += `<ellipse cx="${f1(ex)}" cy="${f1(ey)}" rx="${f1(5 * k)}" ry="${f1(7 * k)}" transform="rotate(${f1(deg(th))} ${f1(ex)} ${f1(ey)})" fill="${color}" fill-opacity="0.12" stroke="${color}" stroke-width="${f1(w)}"/>`;
    }
    return `<g filter="url(#${penFilter(ctx, size)})">${out}</g>`;
  },
};

catalog['line-laurel'] = {
  defaults: { ...common, size: 480, curve: 0.7 },
  preview: { ...preview, layer: { y: 520, size: 470, curve: 0.7 } },
  draw(ctx, { size, color, strokeWidth, seed, curve, density }) {
    const R = ctx.rng(seed);
    const k = size / 600;
    const w = strokeWidth * Math.max(k, 0.75);
    const sp = spine(R, { theta: R.range(-0.05, 0.05), length: size, curve, wob: 0.03 });
    let out = pen(poly(sp), color, w * 1.5);
    const n = Math.round(11 * density);
    for (let i = 0; i < n; i++) {
      const t = 0.08 + (0.84 * i) / (n - 1);
      const p = at(sp, t);
      for (const sd of [-1, 1]) {
        const len = 96 * k * (1 - 0.55 * t) * R.range(0.9, 1.08);
        const th = p.th + sd * (0.95 - 0.3 * t) * R.range(0.9, 1.1);
        out += leafAt(p.x, p.y, deg(th - PI / 2), lineLeaf(R, { len, wid: len * 0.22, a: 0.75, b: 0.95, bend: sd * 0.06, color, w, veins: 4 }));
      }
    }
    const tp = at(sp, 1);
    out += leafAt(tp.x, tp.y, deg(tp.th - PI / 2), lineLeaf(R, { len: 44 * k, wid: 10 * k, a: 0.75, b: 0.95, color, w, veins: 2 }));
    return `<g filter="url(#${penFilter(ctx, size)})">${out}</g>`;
  },
};

catalog['line-wreath'] = {
  defaults: { ...common, size: 760, strokeWidth: 1.4, span: 210, paper: null, flowers: 5 },
  preview: { w: 520, h: 420, bg: '#fbf6f1', layer: { x: 260, y: 130, size: 420 } },
  draw(ctx, { size, color, strokeWidth, seed, density, span, paper, flowers }) {
    const R = ctx.rng(seed);
    const rad = size / 2;
    const k = size / 760;
    const w = strokeWidth * Math.max(k, 0.7);
    const half = ((span / 2) * PI) / 180;
    const pos = (s, u, wob = 0) => {
      const ph = PI / 2 - s * u;
      const rr = rad * (1 + wob);
      return [Math.cos(ph) * rr, Math.sin(ph) * rr];
    };
    let out = '';
    const placed = [];
    for (const s of [1, -1]) {
      const wobPh = R.range(0, 6);
      const pts = [];
      for (let i = 0; i <= 60; i++) {
        const u = (half * i) / 60;
        pts.push(pos(s, u, 0.015 * Math.sin(wobPh + u * 5)));
      }
      out += pen(poly(pts), color, w * 1.4);
      const step = (half * 2 * 0.0) + half / Math.round(17 * density);
      let j = 0;
      for (let u = step * 0.6; u < half; u += step * R.range(0.85, 1.15)) {
        const a = pos(s, u);
        const b = pos(s, u + 0.02);
        const tan = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const f = u / half;
        const sd = j % 2 ? -1 : 1;
        const len = 108 * k * (1 - 0.45 * f) * R.range(0.85, 1.1);
        out += leafAt(a[0], a[1], deg(tan) + sd * R.range(30, 48), lineLeaf(R, { len, wid: len * 0.27, a: 0.75, b: 0.95, bend: sd * 0.07, color, w, veins: 4 }));
        if (j % 3 === 1) {
          const len2 = len * 0.55;
          out += leafAt(a[0], a[1], deg(tan) - sd * R.range(40, 60), lineLeaf(R, { len: len2, wid: len2 * 0.27, a: 0.75, b: 0.95, color, w: w * 0.9, veins: 2 }));
        }
        placed.push({ s, u, f });
        j++;
      }
      // flores ao longo do arco
      const nf = Math.max(1, Math.round(flowers / 2));
      for (let q = 0; q < nf; q++) {
        const u = half * (0.14 + (0.74 * (q + 0.3)) / nf);
        const a = pos(s, u);
        const off = (q % 2 ? 1 : -1) * 22 * k;
        const nx = Math.cos(PI / 2 - s * u);
        const ny = Math.sin(PI / 2 - s * u);
        const r = (40 - 12 * (u / half)) * k * R.range(0.9, 1.1);
        out += `<g transform="translate(${f1(a[0] + nx * off)} ${f1(a[1] + ny * off)})">${smallFlower(R, { r, color, w, paper })}</g>`;
      }
    }
    // flor central grande na base do arco
    const base = pos(1, 0);
    out += `<g transform="translate(${f1(base[0])} ${f1(base[1])})">${smallFlower(R, { r: 58 * k, color, w, paper })}</g>`;
    return `<g filter="url(#${penFilter(ctx, size)})">${out}</g>`;
  },
};

module.exports = { catalog, _lib: { pen, poly, penFilter, lineLeaf, leafAt, petal, common, preview, deg } };
