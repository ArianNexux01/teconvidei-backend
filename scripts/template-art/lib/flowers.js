/**
 * Flores pintadas à aguarela (SVG procedural).
 *
 * Cada flor é um conjunto de CAMADAS (do fundo para a frente). Cada camada é um grupo de pétalas
 * (paths orgânicos gerados a partir de um perfil com harmónicos aleatórios) a que se aplica um filtro:
 * deslocamento por turbulência (borda irregular), desfoque ligeiro, granulação de pigmento (alfa
 * modulado por ruído) e sombra suave sobre a camada de trás. Cada pétala tem gradiente radial
 * (miolo claro, borda escura), sombra de base (pigmento concentrado junto ao centro), contorno
 * pigmentado e veios finos.
 *
 * Opções comuns: size (diâmetro, px), palette, seed, bloom (0..1, só nalgumas flores).
 */
const { palette } = require('./palettes');

// ---------------------------------------------------------------- cor
const hex2rgb = (h) => {
  const s = h.replace('#', '');
  const f = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
};
const rgb2hex = (r) => '#' + r.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => {
  const A = hex2rgb(a);
  const B = hex2rgb(b);
  return rgb2hex(A.map((v, i) => v + (B[i] - v) * t));
};
/** Cor da paleta numa posição fraccionária 0..n-1 (0 = mais claro). */
const pick = (list, f) => {
  const x = Math.max(0, Math.min(list.length - 1, f));
  const i = Math.floor(x);
  return mix(list[i], list[Math.min(list.length - 1, i + 1)], x - i);
};
const dark = (c, t, tone = '#2a1020') => mix(c, tone, t);
const light = (c, t) => mix(c, '#ffffff', t);
const f1 = (v) => Math.round(v * 10) / 10;

// ---------------------------------------------------------------- geometria
/** Catmull-Rom fechada -> path de Béziers cúbicas. */
function smoothClosed(pts, k = 0.5) {
  const n = pts.length;
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + ((p2[0] - p0[0]) * k) / 3 * 1, p1[1] + ((p2[1] - p0[1]) * k) / 3 * 1];
    const c2 = [p2[0] - ((p3[0] - p1[0]) * k) / 3 * 1, p2[1] - ((p3[1] - p1[1]) * k) / 3 * 1];
    d += `C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d + 'Z';
}

/**
 * Contorno de pétala: base em (0,0), ponta em (0,-L).
 * o: { widest (0..1), irr, ruffle, tip, notch, skew, round }
 */
function petalPath(r, L, W, o = {}) {
  const { widest = 0.55, irr = 0.05, ruffle = 0, tip = 0, notch = 0, skew = 0, base = 0.16, fullness = 1 } = o;
  const M = 44;
  const ph = [];
  for (let k = 2; k <= 5; k++) ph.push([k, r.range(-1, 1) * irr * (1 / (k * 0.55)), r.range(0, 6.28)]);
  const rph = [];
  for (let k = 5; k <= 9; k += 1) rph.push([k, r.range(0.4, 1) * ruffle * 0.8, r.range(0, 6.28)]);
  const pts = [];
  for (let i = 0; i < M; i++) {
    const th = (i / M) * Math.PI * 2 - Math.PI / 2; // 0 no topo, a rodar no sentido horário
    const ex = Math.cos(th);
    const ey = Math.sin(th); // -1 topo, +1 base
    const u = (1 - ey) / 2; // 0 base .. 1 topo
    let rad = 1;
    for (const [k, a, p] of ph) rad += a * Math.cos(k * th + p);
    const topW = Math.max(0, -ey); // 0 na base, 1 no topo
    for (const [k, a, p] of rph) rad += a * topW * Math.cos(k * th + p);
    rad += r.range(-0.012, 0.012);
    let x = (W / 2) * ex * rad * fullness;
    let y = -L / 2 + (L / 2) * ey * -1 * rad; // ey=-1 -> y=-L
    // y: ey=+1 => base (y = -L/2 + ... ) corrigir: base deve ser y=0
    y = -L * u * rad + (rad - 1) * 0;
    const wf = base + (1 - base) * Math.sin(Math.min(1, u / widest) * (Math.PI / 2));
    x *= wf;
    x += skew * (W / 2) * u * u;
    if (tip) {
      const g = Math.exp(-Math.pow(th + Math.PI / 2, 2) / 0.1);
      y -= tip * L * 0.22 * g;
      x *= 1 - tip * 0.5 * g;
    }
    if (notch) {
      const g = Math.exp(-Math.pow(th + Math.PI / 2, 2) / 0.018);
      y += notch * L * 0.12 * g;
    }
    pts.push([x, y]);
  }
  return smoothClosed(pts);
}

// ---------------------------------------------------------------- filtros
/** Filtro aguarela de camada: borda irregular + granulação + desfoque + sombra. */
function watercolorFilter(ctx, R, o = {}) {
  const { disp = 5, blur = 0.8, shadow = 0.28, shadowBlur = 5, shadowDy = 4, shadowColor = '#40182a', grain = 0.4, seed = 1, freq = 0.03 } = o;
  const s = R / 210; // escala relativa a size 420
  const id = ctx.id('wc');
  const reg = R * 1.35;
  ctx.def(
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="${-reg}" y="${-reg}" width="${reg * 2}" height="${reg * 2}" color-interpolation-filters="sRGB">` +
      `<feTurbulence type="fractalNoise" baseFrequency="${f1(freq / s * 1000) / 1000} ${f1(freq / s * 1200) / 1000}" numOctaves="3" seed="${seed}" result="n"/>` +
      `<feDisplacementMap in="SourceGraphic" in2="n" scale="${f1(disp * s)}" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
      `<feGaussianBlur in="d" stdDeviation="${f1(blur * Math.max(0.7, s))}" result="b"/>` +
      `<feTurbulence type="fractalNoise" baseFrequency="${f1(0.045 / s * 1000) / 1000}" numOctaves="2" seed="${seed + 11}" result="g"/>` +
      `<feColorMatrix in="g" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${f1(grain * 1.5)} 0 0 0 ${f1(1 - grain * 1.5 * 0.65)}" result="ga"/>` +
      `<feComposite in="b" in2="ga" operator="in" result="gr"/>` +
      `<feGaussianBlur in="d" stdDeviation="${f1(shadowBlur * s)}" result="sb"/>` +
      `<feOffset in="sb" dy="${f1(shadowDy * s)}" result="so"/>` +
      `<feFlood flood-color="${shadowColor}" flood-opacity="${shadow}"/>` +
      `<feComposite in2="so" operator="in" result="sh"/>` +
      `<feMerge><feMergeNode in="sh"/><feMergeNode in="gr"/></feMerge>` +
      `</filter>`,
  );
  return id;
}

// ---------------------------------------------------------------- pétala pintada
/**
 * Desenha uma pétala. Base em (x,y), a apontar para cima rodada `rot` graus.
 * o: { L, W, color, op, shape:{...}, veins, rim, baseShade, flipX }
 */
function paintPetal(ctx, r, o) {
  const { x = 0, y = 0, rot = 0, L, W, color, op = 0.85, shape = {}, veins = 5, rim = 0.7, baseShade = 0.5, squash = 1, veinColor, lip = 0, baseColor } = o;
  const d = petalPath(r, L, W, shape);
  const gid = ctx.id('pg');
  const bid = ctx.id('pb');
  const edge = dark(color, 0.4);
  const mid = color;
  const core = light(color, 0.38);
  ctx.def(
    `<radialGradient id="${gid}" cx="0.5" cy="0.6" r="0.62"><stop offset="0" stop-color="${core}"/><stop offset="0.5" stop-color="${mid}"/><stop offset="0.86" stop-color="${dark(color, 0.14)}"/><stop offset="1" stop-color="${edge}"/></radialGradient>` +
      `<linearGradient id="${bid}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${baseColor || dark(color, 0.5)}" stop-opacity="${baseShade}"/><stop offset="0.5" stop-color="${baseColor ? mix(baseColor, color, 0.4) : dark(color, 0.3)}" stop-opacity="${f1(baseShade * 0.3)}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>`,
  );
  let g = `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)})${squash !== 1 ? ` scale(1 ${squash})` : ''}">`;
  g += `<path d="${d}" fill="url(#${gid})" opacity="${op}"/>`;
  if (baseShade) g += `<path d="${d}" fill="url(#${bid})" opacity="${op}"/>`;
  if (rim) g += `<path d="${d}" fill="none" stroke="${dark(color, 0.45)}" stroke-width="${f1(Math.max(1, L * 0.012))}" stroke-opacity="${rim * 0.55}" stroke-linejoin="round"/>`;
  if (lip) g += `<path d="M${f1(-W * 0.3)} ${f1(-L * 0.7)}Q${f1(-W * 0.18)} ${f1(-L * 0.9)} ${f1(W * 0.04)} ${f1(-L * 0.9)}Q${f1(W * 0.24)} ${f1(-L * 0.88)} ${f1(W * 0.32)} ${f1(-L * 0.68)}" fill="none" stroke="${light(color, 0.7)}" stroke-width="${f1(L * 0.035)}" stroke-opacity="${lip}" stroke-linecap="round"/>`;
  const vc = veinColor || dark(color, 0.5);
  for (let i = 0; i < veins; i++) {
    const t = veins === 1 ? 0 : (i / (veins - 1)) * 2 - 1;
    const ex = t * W * 0.3 * (1 + r.range(-0.15, 0.15));
    const ey = -L * (0.72 + r.range(0, 0.18) - Math.abs(t) * 0.1);
    const bend = r.range(-0.1, 0.1) * W;
    g += `<path d="M${f1(t * W * 0.03)} ${f1(-L * 0.04)}Q${f1(ex * 0.4 + bend)} ${f1(ey * 0.5)} ${f1(ex)} ${f1(ey)}" fill="none" stroke="${vc}" stroke-width="${f1(Math.max(0.6, L * 0.0055))}" stroke-opacity="${f1(r.range(0.12, 0.26))}" stroke-linecap="round"/>`;
  }
  g += '</g>';
  return g;
}

/** Anel de pétalas à volta da origem. Devolve array de strings. */
function ring(ctx, r, pal, o) {
  const {
    n, r0 = 0, L, W, f, fj = 0.45, op = [0.7, 0.9], start = null, jit = 0.18, shape = {}, veins = 5, lenJ = 0.08, wJ = 0.08,
    tilt = 0, rim = 0.7, baseShade = 0.5, squash = 1, cool = 0.1, veinColor, lip = 0, baseColor,
  } = o;
  const out = [];
  const a0 = start === null ? r.range(0, 360) : start;
  for (let i = 0; i < n; i++) {
    const ang = a0 + (i / n) * 360 + r.range(-jit, jit) * (360 / n);
    const rad = (ang * Math.PI) / 180;
    const rr = r0 * (1 + r.range(-0.2, 0.2));
    let color = pick(pal.petals, f + r.range(-fj, fj));
    color = mix(color, '#7d6fb0', cool * r.range(0, 1)); // tom frio nas pétalas de trás
    out.push(
      paintPetal(ctx, r, {
        x: Math.sin(rad) * rr,
        y: -Math.cos(rad) * rr,
        rot: ang + r.range(-tilt, tilt),
        L: L * (1 + r.range(-lenJ, lenJ)),
        W: W * (1 + r.range(-wJ, wJ)),
        color,
        op: r.range(op[0], op[1]),
        shape: { ...shape, widest: (shape.widest || 0.55) + r.range(-0.06, 0.06) },
        veins,
        rim,
        baseShade,
        squash,
        veinColor,
        lip,
        baseColor,
      }),
    );
  }
  return out;
}

const wrap = (id, items) => `<g filter="url(#${id})">${items.join('')}</g>`;

/** Pontinhos de estames/pólen. */
function dots(ctx, r, { n, rMin, rMax, size = [0.8, 2.2], colors, op = [0.6, 0.95], angle = [0, 360] }) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = (r.range(angle[0], angle[1]) * Math.PI) / 180;
    const d = r.range(rMin, rMax);
    s += `<circle cx="${f1(Math.cos(a) * d)}" cy="${f1(Math.sin(a) * d)}" r="${f1(r.range(size[0], size[1]))}" fill="${r.pick(colors)}" opacity="${f1(r.range(op[0], op[1]))}"/>`;
  }
  return s;
}

/** Filamentos finos com antera: do centro para fora. */
function stamens(ctx, r, pal, { n, len, spread = 360, from = 0, thick = 0.9, anther = 2.2, dir = -90 }) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = ((dir + (i / n - 0.5) * spread + r.range(-8, 8)) * Math.PI) / 180;
    const l = len * r.range(0.6, 1);
    const bx = Math.cos(a) * from;
    const by = Math.sin(a) * from;
    const ex = Math.cos(a) * l;
    const ey = Math.sin(a) * l;
    const cx = (bx + ex) / 2 + r.range(-5, 5);
    const cy = (by + ey) / 2 + r.range(-5, 5);
    s += `<path d="M${f1(bx)} ${f1(by)}Q${f1(cx)} ${f1(cy)} ${f1(ex)} ${f1(ey)}" fill="none" stroke="${dark(pal.center[0], 0.15)}" stroke-width="${thick}" stroke-opacity=".75" stroke-linecap="round"/>`;
    s += `<circle cx="${f1(ex)}" cy="${f1(ey)}" r="${f1(anther * r.range(0.7, 1.2))}" fill="${r.pick(pal.center)}" opacity=".95"/>`;
  }
  return s;
}

/** Mancha de pigmento (halo suave) por baixo de uma flor. */
function pigmentPool(ctx, pal, rad, cy = 0, op = 0.35, idx = 3) {
  const id = ctx.id('pp');
  ctx.def(`<radialGradient id="${id}"><stop offset="0" stop-color="${pal.petals[idx]}" stop-opacity="${op}"/><stop offset="1" stop-color="${pal.petals[idx]}" stop-opacity="0"/></radialGradient>`);
  return `<circle cx="0" cy="${cy}" r="${f1(rad)}" fill="url(#${id})"/>`;
}

/** Sombra de profundidade no centro da flor (entre camadas). */
function centerDepth(ctx, pal, rad, op = 0.5) {
  const id = ctx.id('cd');
  ctx.def(
    `<radialGradient id="${id}"><stop offset="0" stop-color="${dark(pal.petals[4], 0.35)}" stop-opacity="${op}"/><stop offset="0.6" stop-color="${pal.petals[3]}" stop-opacity="${f1(op * 0.4)}"/><stop offset="1" stop-color="${pal.petals[3]}" stop-opacity="0"/></radialGradient>`,
  );
  return `<circle r="${f1(rad)}" fill="url(#${id})"/>`;
}

// ---------------------------------------------------------------- flores
function makeCtxFor(ctx, opts, extra = {}) {
  const pal = palette(opts.palette);
  const R = opts.size / 2;
  const r = ctx.rng(opts.seed);
  const tone = dark(pal.petals[4], 0.45, '#20101a');
  const filt = (n, o = {}) => watercolorFilter(ctx, R, { seed: Math.floor(opts.seed * 13) + n * 5 + 3, shadowColor: tone, ...extra, ...o });
  return { pal, R, r, filt, tone };
}

function peony(ctx, opts) {
  const { pal, R, r, filt, tone } = makeCtxFor(ctx, opts);
  const b = opts.bloom;
  const ls = (k) => 1 - (1 - b) * 0.3 * (k < 2 ? 1 : 0.4);
  const parts = [];
  parts.push(pigmentPool(ctx, pal, R * 1.05, 0, 0.28, 2));
  const sh = { irr: 0.05, ruffle: 0.03, notch: 0.12, widest: 0.6, tip: 0 };
  const layers = [
    { n: 9, r0: R * 0.06, L: R * 0.86, W: R * 0.7, f: 3.2, op: [0.6, 0.78], shape: { ...sh, ruffle: 0.04 }, cool: 0.22, veins: 7 },
    { n: 8, r0: R * 0.05, L: R * 0.76, W: R * 0.62, f: 2.6, op: [0.66, 0.84], shape: sh, cool: 0.14, veins: 7 },
    { n: 8, r0: R * 0.04, L: R * 0.63, W: R * 0.52, f: 2.0, op: [0.7, 0.88], shape: sh, cool: 0.08, veins: 6 },
    { n: 7, r0: R * 0.03, L: R * 0.5, W: R * 0.42, f: 1.5, op: [0.74, 0.9], shape: { ...sh, ruffle: 0.07 }, cool: 0.04, veins: 5 },
    { n: 6, r0: R * 0.02, L: R * 0.38, W: R * 0.33, f: 1.0, op: [0.78, 0.92], shape: { ...sh, ruffle: 0.09, notch: 0.2 }, cool: 0, veins: 4 },
  ];
  layers.forEach((l, k) => {
    const Lk = l.L * ls(k);
    const items = ring(ctx, r, pal, { ...l, L: Lk, start: r.range(0, 360), jit: 0.16, tilt: 6 });
    parts.push(wrap(filt(k, { disp: 5 + k * 0.5, shadow: 0.3 - k * 0.02 }), items));
    if (k === 2) parts.push(centerDepth(ctx, pal, R * 0.42, 0.4));
  });
  // coração: pétalas pequenas enrugadas e estames
  parts.push(centerDepth(ctx, pal, R * 0.22, 0.45));
  const core = [];
  for (let i = 0; i < 6; i++) {
    const a = r.range(0, 360);
    const rad = (a * Math.PI) / 180;
    core.push(
      paintPetal(ctx, r, {
        x: Math.sin(rad) * R * 0.04,
        y: -Math.cos(rad) * R * 0.04,
        rot: a,
        L: R * r.range(0.2, 0.3),
        W: R * r.range(0.16, 0.24),
        color: pick(pal.petals, r.range(0.0, 1.0)),
        op: 0.88,
        shape: { irr: 0.1, ruffle: 0.12, notch: 0.25, widest: 0.6 },
        veins: 3,
      }),
    );
  }
  parts.push(wrap(filt(7, { disp: 3.5, shadow: 0.3 }), core));
  if (b > 0.55) {
    parts.push(
      `<g opacity="${f1(Math.min(1, (b - 0.4) * 1.6))}">${stamens(ctx, r, pal, { n: 12, len: R * 0.17, from: R * 0.02, spread: 360, thick: 0.8, anther: 1.8 })}${dots(ctx, r, { n: 24, rMin: 0, rMax: R * 0.12, colors: pal.center })}</g>`,
    );
  }
  return parts.join('');
}

function rose(ctx, opts) {
  const { pal, R, r, filt } = makeCtxFor(ctx, opts);
  const parts = [pigmentPool(ctx, pal, R * 1.0, 0, 0.25, 2)];
  const sh = { irr: 0.045, ruffle: 0.02, widest: 0.62, base: 0.4, tip: 0, notch: 0.05 };
  const rings = [
    { n: 5, r0: R * 0.1, L: R * 0.78, W: R * 0.8, f: 3.0, op: [0.66, 0.84], cool: 0.2, lip: 0.22 },
    { n: 5, r0: R * 0.09, L: R * 0.66, W: R * 0.7, f: 2.4, op: [0.7, 0.88], cool: 0.12, lip: 0.22 },
    { n: 5, r0: R * 0.07, L: R * 0.56, W: R * 0.58, f: 1.9, op: [0.74, 0.9], cool: 0.06, lip: 0.22 },
    { n: 4, r0: R * 0.05, L: R * 0.42, W: R * 0.46, f: 1.5, op: [0.78, 0.92], cool: 0, lip: 0.22 },
  ];
  rings.forEach((l, k) => {
    parts.push(wrap(filt(k, { disp: 4.5, shadow: 0.32 }), ring(ctx, r, pal, { ...l, shape: sh, veins: 6, tilt: 5, start: r.range(0, 360) })));
    if (k === 2) parts.push(centerDepth(ctx, pal, R * 0.34, 0.35));
  });
  // espiral central: pétalas enroladas em ângulo de ouro
  const sp = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 137.5 + r.range(-6, 6);
    const rad = (a * Math.PI) / 180;
    const k = i / 8;
    const dist = R * 0.15 * (1 - k) + R * 0.012;
    const L = R * (0.3 - k * 0.2);
    sp.push(
      paintPetal(ctx, r, {
        x: Math.sin(rad) * dist,
        y: -Math.cos(rad) * dist,
        rot: a + 90 * (i % 2 ? 1 : -1) * 0.35,
        L,
        W: L * 1.05,
        color: pick(pal.petals, 2.0 - k * 1.1 + r.range(-0.2, 0.2)),
        op: 0.9,
        shape: { irr: 0.05, widest: 0.5, base: 0.5, notch: 0 },
        veins: 2,
        lip: 0.3,
        baseShade: 0.6,
      }),
    );
  }
  parts.push(wrap(filt(8, { disp: 3, shadow: 0.35, shadowDy: 2.5, shadowBlur: 3 }), sp));
  // sulcos em espiral
  let sw = '';
  for (let j = 0; j < 3; j++) {
    const off = j * 2.1 + r.range(0, 1);
    let d = '';
    for (let t = 0.2; t < 5.4; t += 0.25) {
      const rr = R * 0.01 + t * R * 0.026;
      d += `${d ? 'L' : 'M'}${f1(Math.cos(t * 1.6 + off) * rr)} ${f1(Math.sin(t * 1.6 + off) * rr)}`;
    }
    sw += `<path d="${d}" fill="none" stroke="${dark(pal.petals[4], 0.3)}" stroke-width="1.3" stroke-opacity="${f1(r.range(0.22, 0.4))}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  parts.push(`<g filter="url(#${filt(9, { disp: 2, shadow: 0 })})">${sw}</g>`);
  return parts.join('');
}

function tulip(ctx, opts) {
  const { pal, R, r, filt } = makeCtxFor(ctx, opts);
  const S = opts.size;
  const by = S * 0.46; // base do cálice
  const parts = [pigmentPool(ctx, pal, R * 0.8, -S * 0.05, 0.22, 2)];
  const bc = pal.petals[3];
  const mk = (rot, skew, L, W, f, tip, op, x = 0) =>
    paintPetal(ctx, r, {
      x,
      y: by,
      rot,
      L: L * S,
      W: W * S,
      color: pick(pal.petals, f + r.range(-0.2, 0.2)),
      op,
      shape: { widest: 0.45, base: 0.3, irr: 0.035, ruffle: 0.008, tip, skew, notch: 0 },
      veins: 8,
      baseShade: 0.6,
      baseColor: bc,
      lip: 0.15,
    });
  const back = [mk(-24, 0.75, 0.78, 0.36, 2.9, 0.3, 0.8, -S * 0.02), mk(24, -0.75, 0.78, 0.36, 2.8, 0.3, 0.8, S * 0.02), mk(0, 0, 0.82, 0.34, 3.1, 0.3, 0.82)];
  parts.push(wrap(filt(0, { disp: 4, shadow: 0.3 }), back));
  const mid = [mk(-12, 0.5, 0.8, 0.4, 2.1, 0.3, 0.86, -S * 0.012), mk(12, -0.5, 0.8, 0.4, 2.0, 0.3, 0.86, S * 0.012)];
  parts.push(wrap(filt(1, { disp: 4, shadow: 0.32 }), mid));
  const front = [mk(-3, 0.1, 0.78, 0.42, 1.2, 0.35, 0.9)];
  parts.push(wrap(filt(2, { disp: 4, shadow: 0.34 }), front));
  return parts.join('');
}

function ranunculus(ctx, opts) {
  const { pal, R, r, filt } = makeCtxFor(ctx, opts);
  const eye = !!opts.eye;
  const parts = [pigmentPool(ctx, pal, R * 1.0, 0, 0.25, 2)];
  const sh = { irr: 0.07, ruffle: 0.035, widest: 0.62, base: 0.32, notch: 0.03 };
  const cfg = eye
    ? [[7, 0.92, 0.7, 2.7], [7, 0.76, 0.62, 2.1], [6, 0.58, 0.52, 1.5]]
    : [[12, 0.9, 0.58, 3.0], [12, 0.8, 0.54, 2.7], [11, 0.69, 0.5, 2.3], [10, 0.58, 0.47, 1.9], [9, 0.47, 0.44, 1.5], [8, 0.36, 0.42, 1.2], [7, 0.25, 0.4, 0.9]];
  cfg.forEach(([n, lr, wr, f], k) => {
    parts.push(
      wrap(
        filt(k, { disp: 3.6, blur: 0.7, shadow: 0.3, shadowBlur: 3.5, shadowDy: 3 }),
        ring(ctx, r, pal, { n, r0: R * 0.01, L: R * lr, W: R * lr * wr * (eye ? 1 : 1.05), f, op: [0.7, 0.9], shape: sh, veins: 4, tilt: 7, start: r.range(0, 360), cool: 0.1 * (1 - k / cfg.length), lip: 0.18 }),
      ),
    );
    if (k === 2 && !eye) parts.push(centerDepth(ctx, pal, R * 0.34, 0.3));
  });
  if (eye) {
    const dk = dark(pal.leaf[3], 0.5, '#101820');
    const id = ctx.id('ey');
    ctx.def(`<radialGradient id="${id}" cx=".42" cy=".4"><stop offset="0" stop-color="${mix(dk, '#5a6a8a', 0.4)}"/><stop offset="1" stop-color="${dk}"/></radialGradient>`);
    parts.push(
      `<g filter="url(#${filt(9, { disp: 2, shadow: 0.3 })})"><circle r="${f1(R * 0.13)}" fill="url(#${id})"/>${stamens(ctx, r, pal, { n: 26, len: R * 0.24, from: R * 0.1, thick: 0.9, anther: 1.7 })}${dots(ctx, r, { n: 18, rMin: R * 0.02, rMax: R * 0.11, colors: [dk, '#0a1018', '#37445f'], size: [1, 2.6] })}</g>`,
    );
  } else {
    parts.push(`<g filter="url(#${filt(9, { disp: 1.5, shadow: 0.2 })})">${dots(ctx, r, { n: 10, rMin: 0, rMax: R * 0.07, colors: [dark(pal.petals[3], 0.3), pal.petals[4]], size: [0.8, 1.8] })}</g>`);
  }
  return parts.join('');
}

function hibiscus(ctx, opts) {
  const { pal, R, r, filt } = makeCtxFor(ctx, opts);
  const parts = [pigmentPool(ctx, pal, R * 1.0, 0, 0.22, 2)];
  const throat = dark(pal.petals[4], 0.3, '#5a0a22');
  const a0 = r.range(0, 72);
  const petals = [];
  for (let i = 0; i < 5; i++) petals.push({ a: a0 + i * 72 + r.range(-5, 5), i });
  // duas passagens: pétalas de trás mais escuras, depois as da frente (sobreposição em cata-vento)
  const mkp = (a, L, W, f, op, skew) =>
    paintPetal(ctx, r, {
      x: Math.sin((a * Math.PI) / 180) * R * 0.03,
      y: -Math.cos((a * Math.PI) / 180) * R * 0.03,
      rot: a,
      L,
      W,
      color: pick(pal.petals, f + r.range(-0.3, 0.3)),
      op,
      shape: { widest: 0.78, base: 0.1, irr: 0.04, ruffle: 0.06, skew, notch: 0.04 },
      veins: 11,
      baseShade: 0.75,
      baseColor: throat,
      lip: 0.15,
    });
  parts.push(wrap(filt(0, { disp: 5, shadow: 0.3 }), petals.filter((p) => p.i % 2 === 0).map((p) => mkp(p.a, R * 0.8, R * 0.88, 2.5, 0.78, 0.25))));
  parts.push(wrap(filt(1, { disp: 5, shadow: 0.32 }), petals.filter((p) => p.i % 2 === 1).map((p) => mkp(p.a, R * 0.84, R * 0.9, 1.7, 0.86, -0.25))));
  // garganta: estrela escura
  const id = ctx.id('th');
  ctx.def(`<radialGradient id="${id}"><stop offset="0" stop-color="${throat}" stop-opacity=".95"/><stop offset=".55" stop-color="${throat}" stop-opacity=".55"/><stop offset="1" stop-color="${throat}" stop-opacity="0"/></radialGradient>`);
  let star = `<circle r="${f1(R * 0.34)}" fill="url(#${id})"/>`;
  for (const p of petals) {
    const rad = (p.a * Math.PI) / 180;
    const sx = Math.sin(rad);
    const sy = -Math.cos(rad);
    star += `<path d="M${f1(-sy * R * 0.05)} ${f1(sx * R * 0.05)}Q${f1(sx * R * 0.2)} ${f1(sy * R * 0.2)} ${f1(sx * R * 0.4)} ${f1(sy * R * 0.4)}Q${f1(sx * R * 0.2)} ${f1(sy * R * 0.2)} ${f1(sy * R * 0.05)} ${f1(-sx * R * 0.05)}Z" fill="${throat}" opacity=".55"/>`;
  }
  parts.push(`<g filter="url(#${filt(2, { disp: 3, shadow: 0, blur: 1.2 })})">${star}</g>`);
  // coluna estaminal curva
  const dr = (r.range(-60, -20) * Math.PI) / 180;
  const Lc = R * 0.7;
  const ex = Math.cos(dr) * Lc;
  const ey = Math.sin(dr) * Lc;
  const cx = ex * 0.5 + Math.sin(dr) * R * 0.1;
  const cy = ey * 0.5 - Math.cos(dr) * R * 0.1;
  let col = `<path d="M0 0Q${f1(cx)} ${f1(cy)} ${f1(ex)} ${f1(ey)}" fill="none" stroke="${dark(pal.petals[3], 0.25)}" stroke-width="${f1(R * 0.035)}" stroke-linecap="round" stroke-opacity=".9"/>`;
  col += `<path d="M0 0Q${f1(cx)} ${f1(cy)} ${f1(ex)} ${f1(ey)}" fill="none" stroke="${light(pal.petals[2], 0.35)}" stroke-width="${f1(R * 0.012)}" stroke-linecap="round" stroke-opacity=".8" transform="translate(-1 -1)"/>`;
  for (let i = 0; i < 40; i++) {
    const t = r.range(0.45, 0.88);
    const px = 2 * (1 - t) * t * cx + t * t * ex;
    const py = 2 * (1 - t) * t * cy + t * t * ey;
    const a = r.range(0, 6.28);
    const d = r.range(2, R * 0.06);
    col += `<circle cx="${f1(px + Math.cos(a) * d)}" cy="${f1(py + Math.sin(a) * d)}" r="${f1(r.range(1.1, 2.4))}" fill="${r.pick(pal.center)}" opacity="${f1(r.range(0.75, 1))}"/>`;
  }
  for (let i = 0; i < 5; i++) {
    const a = dr + (i - 2) * 0.5;
    const sx = ex + Math.cos(a) * R * 0.07;
    const sy = ey + Math.sin(a) * R * 0.07;
    col += `<line x1="${f1(ex)}" y1="${f1(ey)}" x2="${f1(sx)}" y2="${f1(sy)}" stroke="${throat}" stroke-width="1.2"/><circle cx="${f1(sx)}" cy="${f1(sy)}" r="${f1(R * 0.018)}" fill="${dark(pal.petals[4], 0.2, '#7a0a22')}"/>`;
  }
  parts.push(`<g filter="url(#${filt(3, { disp: 1.5, shadow: 0.3, shadowDy: 3, shadowBlur: 3, blur: 0.5 })})">${col}</g>`);
  return parts.join('');
}

function magnolia(ctx, opts) {
  const { pal, R, r, filt } = makeCtxFor(ctx, opts);
  const b = opts.bloom;
  const parts = [pigmentPool(ctx, pal, R * 1.0, 0, 0.2, 1)];
  const sh = { irr: 0.04, ruffle: 0.012, widest: 0.5, base: 0.3, tip: 0.55, notch: 0 };
  const bc = pal.petals[3];
  const lay = [
    { n: 5, r0: R * 0.04, L: R * 0.84, W: R * 0.5, f: 2.1, op: [0.7, 0.86], cool: 0.14 },
    { n: 4, r0: R * 0.03, L: R * (0.7 + 0.12 * b), W: R * 0.46, f: 1.5, op: [0.74, 0.88], cool: 0.07 },
    { n: 3, r0: R * 0.02, L: R * (0.46 + 0.14 * b), W: R * 0.36, f: 0.8, op: [0.8, 0.92], cool: 0 },
  ];
  lay.forEach((l, k) => {
    parts.push(wrap(filt(k, { disp: 4.2, shadow: 0.3 }), ring(ctx, r, pal, { ...l, shape: sh, veins: 9, tilt: 5, start: r.range(0, 360), baseShade: 0.65, baseColor: bc, lip: 0.12 })));
    if (k === 1) parts.push(centerDepth(ctx, pal, R * 0.3, 0.22));
  });
  const cone = pal.leaf[1];
  const id = ctx.id('co');
  ctx.def(`<radialGradient id="${id}" cx=".4" cy=".35"><stop offset="0" stop-color="${light(cone, 0.4)}"/><stop offset="1" stop-color="${dark(cone, 0.3)}"/></radialGradient>`);
  const c = `<ellipse rx="${f1(R * 0.07)}" ry="${f1(R * 0.1)}" fill="url(#${id})"/>${dots(ctx, r, { n: 36, rMin: R * 0.03, rMax: R * 0.13, colors: [pal.center[1], pal.center[2], dark(cone, 0.3)], size: [0.9, 1.9] })}${stamens(ctx, r, pal, { n: 16, len: R * 0.17, from: R * 0.06, anther: 1.6, thick: 0.8 })}`;
  parts.push(`<g filter="url(#${filt(9, { disp: 1.8, shadow: 0.3, shadowDy: 2.5, shadowBlur: 3 })})">${c}</g>`);
  return parts.join('');
}

// ---------------------------------------------------------------- catálogo
const dflt = { size: 420, palette: 'blush', seed: 1 };
const pv = { w: 420, h: 420, bg: '#fbf6f1' };
const catalog = {
  peony: { defaults: { ...dflt, bloom: 0.85 }, preview: pv, draw: (ctx, o) => peony(ctx, o) },
  rose: { defaults: { ...dflt }, preview: pv, draw: (ctx, o) => rose(ctx, o) },
  tulip: { defaults: { ...dflt }, preview: pv, draw: (ctx, o) => tulip(ctx, o) },
  ranunculus: { defaults: { ...dflt, eye: false }, preview: pv, draw: (ctx, o) => ranunculus(ctx, o) },
  hibiscus: { defaults: { ...dflt }, preview: pv, draw: (ctx, o) => hibiscus(ctx, o) },
  magnolia: { defaults: { ...dflt, bloom: 0.8 }, preview: pv, draw: (ctx, o) => magnolia(ctx, o) },
};

module.exports = { catalog, helpers: { paintPetal, petalPath, ring, watercolorFilter, mix, pick, dark, light } };
