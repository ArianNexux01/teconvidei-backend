// Superfícies e texturas de página: papel, aguarela, salpicos, vinheta e padrões repetíveis.
// Todas usam canvas.w / canvas.h (ignoram a origem) e aceitam região x, y, w, h quando faz sentido.
const { palettes } = require('./palettes');

const f = (n) => Math.round(n * 10) / 10;
// O compositor consome x e y da camada (translate), por isso a região desenha-se sempre em (0,0,w,h).
const region = (o, canvas) => ({
  x: 0,
  y: 0,
  w: Number.isFinite(o.w) ? o.w : canvas.w,
  h: Number.isFinite(o.h) ? o.h : canvas.h,
});

/** Contorno fechado suave (Catmull-Rom -> Bézier) por uma lista de pontos. */
function smoothClosed(pts) {
  const n = pts.length;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + 'Z';
}
/** Mancha irregular em torno de (cx,cy) com raios rx, ry. */
function blobPath(rnd, cx, cy, rx, ry, n = 13, rough = 0.28) {
  const pts = [];
  const phase = rnd.range(0, Math.PI * 2);
  for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * Math.PI * 2;
    const k = 1 - rough + rnd.next() * rough * 1.6;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return smoothClosed(pts);
}

const catalog = {};

// ---------------------------------------------------------------- paper
const PAPER = {
  cream: { base: '#f7efe0', tooth: 0.55, freq: 0.7 },
  cotton: { base: '#fbfaf6', tooth: 0.5, freq: 0.55 },
  linen: { base: '#f4efe6', tooth: 0.55, freq: 0.6 },
  parchment: { base: '#ebd8ae', tooth: 0.6, freq: 0.5 },
};

catalog.paper = {
  defaults: { kind: 'cream', grain: 1, seed: 3, color: null },
  preview: { w: 420, h: 560, bg: '#fff' },
  draw(ctx, o, canvas) {
    const k = PAPER[o.kind] || PAPER.cream;
    const { w, h } = canvas;
    const base = o.color || k.base;
    const rnd = ctx.rng(o.seed);
    const out = [`<rect width="${w}" height="${h}" fill="${base}"/>`];
    const g = Math.max(0, o.grain);

    // "dente" do papel: iluminação rasante sobre ruído fino, multiplicada sobre a cor
    const tid = ctx.id('tooth');
    const lightFreq = o.kind === 'linen' ? '0.018 0.9' : k.freq;
    ctx.def(
      `<filter id="${tid}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
        `<feTurbulence type="fractalNoise" baseFrequency="${lightFreq}" numOctaves="4" seed="${o.seed}" result="n"/>` +
        (o.kind === 'linen'
          ? `<feTurbulence type="fractalNoise" baseFrequency="0.9 0.018" numOctaves="3" seed="${o.seed + 5}" result="n2"/><feComposite in="n" in2="n2" operator="arithmetic" k2=".5" k3=".5" result="n"/>`
          : '') +
        `<feGaussianBlur in="n" stdDeviation="0.6" result="n"/><feDiffuseLighting in="n" surfaceScale="${f(k.tooth * 0.9)}" diffuseConstant="1" lighting-color="#fff" result="l"><feDistantLight azimuth="50" elevation="62"/></feDiffuseLighting>` +
        `<feComponentTransfer><feFuncR type="linear" slope="1.07"/><feFuncG type="linear" slope="1.07"/><feFuncB type="linear" slope="1.07"/></feComponentTransfer></filter>`,
    );
    out.push(
      `<rect width="${w}" height="${h}" filter="url(#${tid})" style="mix-blend-mode:multiply" opacity="${f(Math.min(1, 0.8 * g))}"/>`,
    );

    // mancha larga e suave (variação de tom do papel)
    const mid = ctx.id('mott');
    const mottle = o.kind === "parchment" ? 0.35 : o.kind === "cotton" ? 0.05 : 0.08;
    const bf = o.kind === "parchment" ? 0.0028 : 0.0018;
    ctx.def(
      `<filter id="${mid}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
        `<feTurbulence type="fractalNoise" baseFrequency="${bf}" numOctaves="${o.kind === 'parchment' ? 5 : 3}" seed="${o.seed + 11}"/>` +
        `<feColorMatrix type="matrix" values="0 0 0 0 .45  0 0 0 0 .3  0 0 0 0 .1  0 0 0 ${o.kind === 'parchment' ? 2.2 : 1.5} -${o.kind === 'parchment' ? 0.85 : 0.55}"/></filter>`,
    );
    out.push(`<rect width="${w}" height="${h}" filter="url(#${mid})" style="mix-blend-mode:multiply" opacity="${f(mottle * 1.6)}"/>`);

    // fibras (algodão) e fios (linho)
    if (o.kind === 'cotton') {
      const fib = [];
      for (let i = 0; i < 520; i++) {
        const x = rnd.range(0, w), y = rnd.range(0, h), a = rnd.range(0, Math.PI * 2), l = rnd.range(6, 22);
        const cx = x + Math.cos(a) * l * 0.5 + rnd.range(-4, 4), cy = y + Math.sin(a) * l * 0.5 + rnd.range(-4, 4);
        fib.push(`<path d="M${f(x)} ${f(y)}Q${f(cx)} ${f(cy)} ${f(x + Math.cos(a) * l)} ${f(y + Math.sin(a) * l)}" stroke="${rnd.chance(0.5) ? '#c9bfae' : '#ffffff'}" stroke-opacity="${f(rnd.range(0.15, 0.5))}" stroke-width="${f(rnd.range(0.4, 0.9))}" fill="none"/>`);
      }
      out.push(`<g opacity="${f(Math.min(1, g))}">${fib.join('')}</g>`);
    }
    if (o.kind === 'linen') {
      const pid = ctx.id('weave');
      ctx.def(
        `<pattern id="${pid}" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="1.1" fill="#8a7a62" opacity=".13"/><rect width="1.1" height="5" fill="#8a7a62" opacity=".1"/><rect y="2.5" width="5" height=".7" fill="#fff" opacity=".35"/><rect x="2.5" width=".7" height="5" fill="#fff" opacity=".3"/></pattern>`,
      );
      out.push(`<rect width="${w}" height="${h}" fill="url(#${pid})" opacity="${f(Math.min(1, g * 0.55))}"/>`);
    }

    // escurecimento suave nas margens
    const rid = ctx.id('edge');
    const edge = o.kind === 'parchment' ? 0.5 : 0.07;
    const edgeColor = o.kind === 'parchment' ? '#6b4a1c' : '#8a7455';
    ctx.def(
      `<radialGradient id="${rid}" gradientUnits="userSpaceOnUse" cx="${w / 2}" cy="${h / 2}" r="${f(Math.hypot(w, h) / 2)}"><stop offset=".55" stop-color="${edgeColor}" stop-opacity="0"/><stop offset="1" stop-color="${edgeColor}" stop-opacity="${edge}"/></radialGradient>`,
    );
    out.push(`<rect width="${w}" height="${h}" fill="url(#${rid})"/>`);
    return out.join('');
  },
};

// ---------------------------------------------------------------- wash
catalog.wash = {
  defaults: { w: null, h: null, palette: 'blush', seed: 1, opacity: 1, strength: 1, blobs: 5 },
  preview: { w: 460, h: 360, bg: '#fbf8f2', layer: { w: 380, h: 280, x: 40, y: 40, palette: 'blush' } },
  draw(ctx, o, canvas) {
    const { w, h } = region(o, canvas);
    const rnd = ctx.rng(o.seed);
    const pal = palettes[o.palette] || palettes.blush;
    const colors = pal.petals.slice(1, 4).concat(o.palette === 'sage' || o.palette === 'emerald' ? [] : []);
    const fid = ctx.id('wash');
    const pad = Math.max(w, h) * 0.25;
    const disp = Math.max(30, Math.min(w, h) * 0.14);
    const edgeW = Math.max(3, Math.min(w, h) * 0.012);
    ctx.def(
      `<filter id="${fid}" x="${f(-pad)}" y="${f(-pad)}" width="${f(w + pad * 2)}" height="${f(h + pad * 2)}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
        `<feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="5" seed="${Math.floor(o.seed * 3) + 2}" result="t"/>` +
        `<feDisplacementMap in="SourceGraphic" in2="t" scale="${f(disp)}" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
        // pigmento acumulado na margem: o que sobra depois de apagar o interior
        `<feMorphology in="d" operator="erode" radius="${f(edgeW)}" result="er"/>` +
        `<feGaussianBlur in="er" stdDeviation="${f(edgeW * 0.9)}" result="erb"/>` +
        `<feComposite in="d" in2="erb" operator="out" result="ring"/>` +
        `<feColorMatrix in="ring" type="matrix" values=".62 0 0 0 0  0 .62 0 0 0  0 0 .62 0 0  0 0 0 1.9 0" result="ringDark"/>` +
        // granulação do papel no pigmento
        `<feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="3" seed="9" result="g"/>` +
        `<feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.1 1.35" result="ga"/>` +
        `<feComposite in="d" in2="ga" operator="in" result="dg"/>` +
        `<feMerge result="mm"><feMergeNode in="dg"/><feMergeNode in="ringDark"/></feMerge><feGaussianBlur in="mm" stdDeviation="0.9"/></filter>`,
    );
    const parts = [];
    for (let i = 0; i < o.blobs; i++) {
      const col = colors[i % colors.length];
      const cx = w * rnd.range(0.35, 0.65), cy = h * rnd.range(0.35, 0.65);
      const rx = w * rnd.range(0.3, 0.42), ry = h * rnd.range(0.3, 0.42);
      parts.push(`<path d="${blobPath(rnd, cx, cy, rx, ry, 11, 0.18)}" fill="${col}" fill-opacity="${f(0.24 * o.strength)}"/>`);
    }
    return `<g filter="url(#${fid})" opacity="${o.opacity}">${parts.join('')}</g>`;
  },
};

// ---------------------------------------------------------------- pattern-geometric
const GEO_PALETTES = {
  african: ['#c8693f', '#1b1410', '#e8b64b', '#f4ead7', '#2f6b50'],
  kente: ['#d9a521', '#1b1410', '#b3262e', '#2f6b50', '#f4ead7'],
  deco: ['#c9a24b', '#0f0f0f', '#f1dc9c', '#7d5a1b', '#c9a24b'],
  'deco-light': ['#b89443', '#f6f1e6', '#1f2a44', '#e3d3a1', '#b89443'],
  earth: ['#9a4425', '#f1e3cf', '#c8693f', '#556838', '#3b2418'],
};
function geoColors(p) {
  if (Array.isArray(p)) return p.length >= 3 ? p : p.concat(['#fff', '#000', '#888']).slice(0, 5);
  if (GEO_PALETTES[p]) return GEO_PALETTES[p];
  if (palettes[p]) {
    const q = palettes[p];
    return [q.accent, q.ink, q.petals[1], q.petals[3], q.leaf[2]];
  }
  return GEO_PALETTES.african;
}
/** Uma faixa horizontal de largura W a partir de y; devolve { svg, h }. c = [fundo, forma 1, forma 2, forma 3]. */
function geoBand(type, y, W, s, c) {
  const out = [];
  let h;
  const rect = (x, yy, ww, hh, fill) => `<rect x="${f(x)}" y="${f(yy)}" width="${f(ww)}" height="${f(hh)}" fill="${fill}"/>`;
  if (type === 'line') {
    h = s * 0.5;
    out.push(rect(0, y, W, h * 0.55, c[1]), rect(0, y + h * 0.75, W, h * 0.25, c[1]));
  } else if (type === 'tri') {
    h = s * 0.9;
    out.push(rect(0, y, W, h, c[0]));
    let d1 = '', d2 = '';
    for (let x = -s; x < W + s; x += s) {
      d1 += `M${f(x)} ${f(y + h)}L${f(x + s)} ${f(y + h)}L${f(x + s / 2)} ${f(y)}Z`;
      d2 += `M${f(x + s / 2)} ${f(y)}L${f(x + s * 1.5)} ${f(y)}L${f(x + s)} ${f(y + h)}Z`;
    }
    out.push(`<path d="${d1}" fill="${c[1]}"/><path d="${d2}" fill="${c[2]}"/>`);
  } else if (type === 'diam') {
    h = s * 1.3;
    out.push(rect(0, y, W, h, c[0]));
    let d1 = '', d2 = '', d3 = '';
    for (let x = 0; x < W + s * 1.4; x += s * 1.4) {
      const cx = x, cy = y + h / 2, rx = s * 0.7, ry = h / 2;
      d1 += `M${f(cx - rx)} ${f(cy)}L${f(cx)} ${f(cy - ry)}L${f(cx + rx)} ${f(cy)}L${f(cx)} ${f(cy + ry)}Z`;
      d2 += `M${f(cx - rx * 0.55)} ${f(cy)}L${f(cx)} ${f(cy - ry * 0.55)}L${f(cx + rx * 0.55)} ${f(cy)}L${f(cx)} ${f(cy + ry * 0.55)}Z`;
      d3 += `M${f(cx + rx)} ${f(y)}L${f(cx + rx * 2)} ${f(y)}L${f(cx + rx)} ${f(cy - 0.0)}Z M${f(cx + rx)} ${f(y + h)}L${f(cx + rx * 2)} ${f(y + h)}L${f(cx + rx)} ${f(cy)}Z`;
    }
    out.push(`<path d="${d1}" fill="${c[1]}"/><path d="${d2}" fill="${c[2]}"/>`);
    void d3;
  } else if (type === 'zig') {
    h = s * 0.9;
    out.push(rect(0, y, W, h, c[0]));
    const sw = h * 0.2;
    for (let k = 0; k < 2; k++) {
      let d = '';
      for (let x = -s; x < W + s; x += s) d += `${x === -s ? 'M' : 'L'}${f(x)} ${f(y + h * (k ? 0.72 : 0.28))}L${f(x + s / 2)} ${f(y + h * (k ? 0.28 : 0.72))}`;
      d += `L${f(W + s * 2)} ${f(y + h * (k ? 0.72 : 0.28))}`;
      out.push(`<path d="${d}" fill="none" stroke="${c[k ? 2 : 1]}" stroke-width="${f(sw)}" stroke-linejoin="miter"/>`);
    }
  } else if (type === 'check') {
    h = s * 0.6;
    out.push(rect(0, y, W, h, c[0]));
    let d = '';
    const q = h / 2;
    for (let i = 0, x = 0; x < W; x += q, i++) d += rect(x, y + (i % 2 ? q : 0), q, q, c[1]);
    out.push(d);
  } else if (type === 'dots') {
    h = s * 0.55;
    out.push(rect(0, y, W, h, c[0]));
    let d = '';
    for (let x = s * 0.3; x < W; x += s * 0.6) d += `<circle cx="${f(x)}" cy="${f(y + h / 2)}" r="${f(s * 0.12)}" fill="${c[2]}"/>`;
    out.push(d);
  } else {
    h = s * 0.4;
  }
  return { svg: out.join(''), h };
}

catalog['pattern-geometric'] = {
  defaults: { w: null, h: 220, tile: 1, palette: 'african', bands: null, gap: 0.12 },
  preview: { w: 520, h: 300, bg: '#f4ead7', layer: { w: 520, h: 240, x: 0, y: 30 } },
  draw(ctx, o, canvas) {
    const { w, h } = region(o, canvas);
    const c = geoColors(o.palette);
    const s = 34 * o.tile;
    const seq = o.bands || ['line', 'tri', 'zig', 'diam', 'zig', 'tri', 'line'];
    const cid = ctx.id('geoclip');
    ctx.def(`<clipPath id="${cid}"><rect width="${w}" height="${h}"/></clipPath>`);
    const parts = [];
    let y = 0, i = 0;
    while (y < h && i < 200) {
      const type = seq[i % seq.length];
      const b = geoBand(type, y, w, s, c);
      parts.push(b.svg);
      y += b.h + s * o.gap;
      i++;
    }
    return `<g clip-path="url(#${cid})">${parts.join('')}</g>`;
  },
};

// ---------------------------------------------------------------- splatter
catalog.splatter = {
  defaults: { w: null, h: null, color: '#2a2a2a', count: 160, seed: 1, maxR: 9, clusters: 4, spread: 0.22 },
  preview: { w: 520, h: 400, bg: '#f7f2e8', layer: { w: 520, h: 400, color: '#2a2a2a' } },
  draw(ctx, o, canvas) {
    const { w, h } = region(o, canvas);
    const rnd = ctx.rng(o.seed);
    const centers = [];
    for (let i = 0; i < o.clusters; i++) centers.push([w * rnd.range(0.15, 0.85), h * rnd.range(0.15, 0.85)]);
    const shapes = [];
    for (let i = 0; i < o.count; i++) {
      const c = centers[i % centers.length];
      const x = c[0] + rnd.gauss() * w * o.spread, y = c[1] + rnd.gauss() * h * o.spread;
      if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue;
      const r = 1 + (o.maxR - 1) * Math.pow(rnd.next(), 3.2);
      if (rnd.chance(0.16) && r > 2.5) {
        // gota alongada, apontada para fora do centro do aglomerado
        const ang = Math.atan2(y - c[1], x - c[0]);
        const len = r * rnd.range(1.8, 3.4);
        shapes.push(
          `<path d="${blobPath(rnd, 0, 0, len, r * 0.7, 8, 0.12)}" transform="translate(${f(x)} ${f(y)}) rotate(${f((ang * 180) / Math.PI)})"/>`,
        );
      } else if (r < 2.6) {
        shapes.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`);
      } else {
        shapes.push(`<path d="${blobPath(rnd, x, y, r, r, 8, 0.14)}"/>`);
      }
    }
    // algumas manchas maiores com "coroa" de gotas pequenas
    for (let i = 0; i < Math.max(1, Math.round(o.count / 60)); i++) {
      const c = centers[i % centers.length];
      const R = o.maxR * rnd.range(1.4, 2.4);
      shapes.push(`<path d="${blobPath(rnd, c[0] + rnd.gauss() * 10, c[1] + rnd.gauss() * 10, R, R, 12, 0.3)}"/>`);
    }
    const metals = { gold: 1, silver: 1, 'rose-gold': 1 };
    if (metals[o.color]) {
      const { finish } = require('./ornaments');
      return finish(ctx, shapes, { x: 0, y: 0, w, h }, { fill: o.color });
    }
    const fid = ctx.id('splat');
    ctx.def(
      `<filter id="${fid}" x="-20" y="-20" width="${w + 40}" height="${h + 40}" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency=".12" numOctaves="2" seed="${o.seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.6"/></filter>`,
    );
    return `<g fill="${o.color}" filter="url(#${fid})">${shapes.join('')}</g>`;
  },
};

// ---------------------------------------------------------------- vignette
catalog.vignette = {
  defaults: { color: '#2b1d10', strength: 0.35, size: 0.62 },
  preview: { w: 420, h: 560, bg: '#f7f2e8' },
  draw(ctx, o, canvas) {
    const { w, h } = canvas;
    const gid = ctx.id('vig');
    const r = Math.hypot(w, h) / 2;
    ctx.def(
      `<radialGradient id="${gid}" gradientUnits="userSpaceOnUse" cx="${w / 2}" cy="${h / 2}" r="${f(r)}" gradientTransform="translate(${w / 2} ${h / 2}) scale(${f(w / Math.hypot(w, h) * 1.55)} ${f(h / Math.hypot(w, h) * 1.55)}) translate(${-w / 2} ${-h / 2})">` +
        `<stop offset="${o.size}" stop-color="${o.color}" stop-opacity="0"/><stop offset=".85" stop-color="${o.color}" stop-opacity="${f(o.strength * 0.55)}"/><stop offset="1" stop-color="${o.color}" stop-opacity="${o.strength}"/></radialGradient>`,
    );
    return `<rect width="${w}" height="${h}" fill="url(#${gid})"/>`;
  },
};

// ---------------------------------------------------------------- padrões repetíveis (damasco, renda, riscas)
/** Preenche a região (0,0,w,h) com um <pattern>; content desenha-se numa célula tw x th. */
function tiled(ctx, o, canvas, tw, th, content, name) {
  const { w, h } = region(o, canvas);
  const pid = ctx.id(name);
  ctx.def(`<pattern id="${pid}" width="${f(tw)}" height="${f(th)}" patternUnits="userSpaceOnUse">${content}</pattern>`);
  return `<rect width="${w}" height="${h}" fill="url(#${pid})"/>`;
}

function damaskMotif(ornaments) {
  const { leaf, ribbonLR, ribbonPts, poly, circle, bez, T, P, spiral } = ornaments;
  const half = [];
  const add = (e) => half.push(e.startsWith('<') ? e : P(e));
  const tap = (w) => (t) => 0.5 + w * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)), 0.8) * (1 - t * 0.55);
  // braços em lira que sobem e descem a partir da cintura da flor
  [[-8, 14, 46, -28, 40, -84, 3.6], [-8, 70, 40, 24, 30, 78, 3]].forEach(([y0, ya, xa, yb, xb, yc, w], i) => {
    void ya; void yb;
    const p = bez([6, y0 + (i ? 22 : 0)], [58, y0 + (i ? 22 : 0)], [xa + 14, i ? 56 : -46], [xb, i ? 86 : -88], 36);
    add(poly(ribbonLR(p, tap(w), tap(w))));
    const e = p[p.length - 1];
    leaf(i ? 40 : 46, i ? 10 : 11, i ? -0.25 : 0.25, 3).forEach((d) => add(T(d, e[0], e[1], i ? 100 : -100, 1)));
    // pequena voluta interior
    const sp = spiral(e[0] - 14, i ? 60 : -62, 12, 2.2, i ? -0.4 : 0.4, 1.4, i ? 1 : -1, 40);
    add(poly(ribbonLR(sp, (t) => 0.5 + 1.8 * (1 - t), (t) => 0.5 + 1.8 * (1 - t))));
  });
  leaf(52, 12, 0.2, 4).forEach((d) => add(T(d, 5, 44, 55, 1)));
  const hs = half.join('');
  // flor central: ogiva com miolo aberto e botão
  const cl = [];
  for (let i = 0; i <= 40; i++) cl.push([0, -96 + (i / 40) * 130]);
  const fl = (t) => 30 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.66)), 0.95);
  const outer = ribbonPts(cl, fl);
  const inner = ribbonPts(cl.map(([x, y]) => [x, y * 0.7 - 6]), (t) => fl(t) * 0.5).reverse();
  const core = ribbonPts(cl.map(([x, y]) => [x, y * 0.32 - 4]), (t) => fl(t) * 0.55);
  return `<path d="${poly(outer)}${poly(inner)}"/><path d="${poly(core)}"/>${hs}<g transform="scale(-1 1)">${hs}</g>` +
    leaf(66, 13, 0, 4).map((d) => T(d, 0, 36, 90, 1)).join('') +
    `<path d="${circle(0, -108, 4.5)}"/>`;
}

catalog['pattern-damask'] = {
  defaults: { w: null, h: null, tile: 1, color: '#c9b48a', bg: null, emboss: false },
  preview: { w: 520, h: 420, bg: '#f4ece0', layer: { w: 520, h: 420, opacity: 0.9 } },
  draw(ctx, o, canvas) {
    const orn = require('./ornaments');
    const t = o.tile;
    const tw = 190 * t, th = 250 * t;
    const m = damaskMotif(orn);
    const cell = (x, y) => `<g transform="translate(${f(x)} ${f(y)}) scale(${f(t * 0.8)})" fill="${o.color}">${m}</g>`;
    // meio-salto: um motivo no centro da célula e quatro nos cantos
    const content =
      (o.bg ? `<rect width="${tw}" height="${th}" fill="${o.bg}"/>` : '') +
      cell(tw / 2, th / 2) + cell(0, 0) + cell(tw, 0) + cell(0, th) + cell(tw, th);
    return tiled(ctx, o, canvas, tw, th, content, 'damask');
  },
};

catalog['pattern-lace'] = {
  defaults: { w: null, h: null, tile: 1, color: '#bfae8e', bg: null, weight: 1.5 },
  preview: { w: 520, h: 420, bg: '#f6f0e6', layer: { w: 520, h: 420, opacity: 0.9 } },
  draw(ctx, o, canvas) {
    const s = 96 * o.tile, sw = o.weight * o.tile;
    const rosette = (cx, cy, k) => {
      let d = `<circle cx="${cx}" cy="${cy}" r="${f(s * 0.045 * k)}" fill="${o.color}"/>`;
      d += `<circle cx="${cx}" cy="${cy}" r="${f(s * 0.1 * k)}" fill="none" stroke="${o.color}" stroke-width="${f(sw)}"/>`;
      for (let i = 0; i < 8; i++) {
        d += `<ellipse cx="${cx}" cy="${f(cy - s * 0.2 * k)}" rx="${f(s * 0.075 * k)}" ry="${f(s * 0.115 * k)}" transform="rotate(${i * 45} ${cx} ${cy})" fill="${o.color}" fill-opacity=".28" stroke="${o.color}" stroke-width="${f(sw)}"/>`;
      }
      return d;
    };
    let c = o.bg ? `<rect width="${s}" height="${s}" fill="${o.bg}"/>` : '';
    // rede de arcos: círculos grandes nos cantos e no centro
    [[0, 0], [s, 0], [0, s], [s, s]].forEach(([x, y]) => (c += `<circle cx="${x}" cy="${y}" r="${f(s * 0.5)}" fill="none" stroke="${o.color}" stroke-width="${f(sw * 0.8)}"/>`));
    c += `<circle cx="${s / 2}" cy="${s / 2}" r="${f(s * 0.35)}" fill="none" stroke="${o.color}" stroke-width="${f(sw * 0.8)}" stroke-dasharray="${f(sw * 0.1)} ${f(sw * 3.2)}" stroke-linecap="round"/>`;
    c += rosette(s / 2, s / 2, 1);
    [[0, 0], [s, 0], [0, s], [s, s]].forEach(([x, y]) => (c += rosette(x, y, 0.8)));
    [[s / 2, 0], [s / 2, s], [0, s / 2], [s, s / 2]].forEach(([x, y]) => (c += `<circle cx="${x}" cy="${y}" r="${f(s * 0.03)}" fill="${o.color}"/>`));
    return tiled(ctx, o, canvas, s, s, c, 'lace');
  },
};

catalog['pattern-stripes'] = {
  defaults: { w: null, h: null, tile: 1, color: '#c9a24b', color2: null, gap: 22, width: 1.4, bg: null },
  preview: { w: 520, h: 320, bg: '#f6f0e6', layer: { w: 520, h: 320 } },
  draw(ctx, o, canvas) {
    const gap = o.gap * o.tile;
    const thin = o.width * o.tile;
    // par de riscas: uma fina e uma ainda mais fina, para um ritmo mais fino
    const tw = gap * 2;
    let c = o.bg ? `<rect width="${tw}" height="${gap}" fill="${o.bg}"/>` : '';
    c += `<rect x="0" width="${f(thin * 1.8)}" height="${gap}" fill="${o.color}"/>`;
    c += `<rect x="${f(gap)}" width="${f(thin)}" height="${gap}" fill="${o.color2 || o.color}" opacity="${o.color2 ? 1 : 0.7}"/>`;
    return tiled(ctx, o, canvas, tw, gap, c, 'stripes');
  },
};

// @@APPEND

module.exports = { catalog, region, palettes };
