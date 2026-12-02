// Ornamentos desenhados por código: molduras, cantos, medalhões, mandalas, divisores e brasão.
// Cada ornamento calcula uma lista de formas preenchidas (tiras de espessura variável, espirais, folhas)
// e entrega-as a finish(), que aplica ouro/prata/rosé em folha metálica ou o efeito de relevo (emboss).
const TAU = Math.PI * 2;
const f = (n) => Math.round(n * 10) / 10;

// ------------------------------------------------------------------ geometria
/** Curva de Bézier cúbica amostrada. */
function bez(a, b, c, d, n = 32) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    pts.push([
      u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
      u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1],
    ]);
  }
  return pts;
}

/** Espiral logarítmica de dentro para fora invertida: começa no raio r0 e enrola para r1. dir=+1 horário (SVG). */
function spiral(cx, cy, r0, r1, a0, turns, dir = 1, n = 90) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = a0 + dir * turns * TAU * t;
    const r = r0 * Math.pow(r1 / r0, Math.pow(t, 0.85));
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

const concat = (...lists) => lists.reduce((acc, l) => acc.concat(acc.length ? l.slice(1) : l), []);
const place = (pts, { x = 0, y = 0, rot = 0, s = 1, mx = false } = {}) => {
  const c = Math.cos(rot), sn = Math.sin(rot);
  return pts.map(([px, py]) => {
    const qx = px * s * (mx ? -1 : 1), qy = py * s;
    return [x + qx * c - qy * sn, y + qx * sn + qy * c];
  });
};
const swapXY = (pts) => pts.map(([x, y]) => [y, x]);

/** Tira de espessura variável: wfn(t) é a meia-largura (t de 0 a 1). */
function ribbonPts(pts, wfn, side = 0, gap = 0) {
  const L = [], R = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    const nx = -ty, ny = tx, w = Math.max(0.05, wfn(i / (n - 1)));
    if (side === 0) {
      L.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
      R.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
    } else {
      // meia tira (para folhas com nervura central aberta)
      L.push([pts[i][0] + nx * side * gap, pts[i][1] + ny * side * gap]);
      R.push([pts[i][0] + nx * side * w, pts[i][1] + ny * side * w]);
    }
  }
  return L.concat(R.reverse());
}
const poly = (pts) => 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L') + 'Z';
const ribbon = (pts, wfn) => poly(ribbonPts(pts, wfn));
const circle = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
const taper = (w0, w1, peak = 0.3) => (t) => w1 + (w0 - w1) * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t), peak < 0.5 ? 0.55 : 0.8)), 1.1);

/** Voluta: fio que sai com tangente (cos a, sin a)... enrola em espiral e acaba numa bolinha. */
function volute(cx, cy, r0, startAngle, dir, w0, turns = 1.55, r1f = 0.12) {
  const pts = spiral(cx, cy, r0, r0 * r1f, startAngle, turns, dir);
  const shapes = [ribbon(pts, (t) => 0.5 + (w0 - 0.5) * Math.pow(1 - t, 0.8))];
  const e = pts[pts.length - 1];
  shapes.push(circle(e[0], e[1], Math.max(1.6, w0 * 0.62)));
  return { pts, shapes };
}

/** Folha de acanto: duas meias folhas com nervura aberta e dentes virados para a ponta. */
function leaf(len, wid, bend = 0.15, lobes = 4, tipCurl = 0) {
  const cl = [];
  for (let i = 0; i <= 36; i++) {
    const t = i / 36;
    cl.push([t * len, bend * len * t * t + tipCurl * len * Math.pow(t, 5)]);
  }
  const wfn = (t) => {
    const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.85);
    const saw = lobes ? 0.8 + 0.2 * ((t * lobes) % 1) : 1;
    return wid * env * saw;
  };
  return [poly(ribbonPts(cl, wfn, 1, 0.9)), poly(ribbonPts(cl, wfn, -1, 0.9))];
}
const leafAt = (len, wid, bend, lobes, tr, tipCurl) =>
  leaf(len, wid, bend, lobes, tipCurl).map((d) => d);

/** Transforma uma forma 'd' de SVG por transform, devolvendo <path> com transform. */
const T = (d, x, y, rotDeg, s = 1, mx = false) =>
  `<path d="${d}" transform="translate(${f(x)} ${f(y)}) rotate(${f(rotDeg)}) scale(${mx ? -s : s} ${s})"/>`;
const P = (d) => `<path d="${d}"/>`;

// ------------------------------------------------------------------ acabamentos
const METALS = {
  gold: ['#a97a26', '#e9c75f', '#fff3b8', '#c99530', '#8a5f1b', '#d9b04a', '#fff0b0', '#b0832a', '#7d5516', '#e9c75f', '#fff3b8'],
  'rose-gold': ['#6b362e', '#b87666', '#efc2ad', '#ffe9dc', '#c8826f', '#7e4337', '#e3a892', '#fff0e6', '#b06f5e', '#703a30'],
  silver: ['#50545c', '#9aa1ab', '#e6eaee', '#ffffff', '#a9b0ba', '#5f656e', '#d3d8de', '#ffffff', '#9199a3', '#575c65'],
};

/**
 * Aplica o acabamento a uma lista de <path> (sem fill) e devolve o SVG final.
 * bounds: {x,y,w,h} da caixa do ornamento no espaço local.
 */
function finish(ctx, shapes, bounds, o) {
  let body = Array.isArray(shapes) ? shapes.join('') : shapes;
  // mirror: espelha dentro do filtro (a opção flip do compositor inverte a iluminação do relevo)
  if (o.mirror) {
    body = `<g transform="scale(-1 1)">${body}</g>`;
    bounds = { x: -(bounds.x + bounds.w), y: bounds.y, w: bounds.w, h: bounds.h };
  }
  // lightRot: graus de rotate da camada, para a luz do relevo continuar a vir do canto superior esquerdo
  const lr = ((o.lightRot || 0) * Math.PI) / 180;
  const rot = (dx, dy) => [dx * Math.cos(-lr) - dy * Math.sin(-lr), dx * Math.sin(-lr) + dy * Math.cos(-lr)];
  const az = 225 - (o.lightRot || 0);
  const [sdx, sdy] = rot(1.6, 2), [hdx, hdy] = rot(-1.4, -1.6), [gdx, gdy] = rot(1.2, 1.8);
  const pad = 14;
  const bx = bounds.x - pad, by = bounds.y - pad, bw = bounds.w + pad * 2, bh = bounds.h + pad * 2;
  const region = `x="${f(bx)}" y="${f(by)}" width="${f(bw)}" height="${f(bh)}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"`;
  const fid = ctx.id('orn');
  const fillName = o.fill || 'gold';

  if (o.emboss) {
    const color = METALS[fillName] ? o.embossColor || '#fdfbf7' : fillName;
    const sh = o.embossShadow || '#6b5a45';
    ctx.def(
      `<filter id="${fid}" ${region}>` +
        `<feGaussianBlur in="SourceAlpha" stdDeviation="1.1" result="b"/>` +
        `<feDiffuseLighting in="b" surfaceScale="4.5" diffuseConstant="1" lighting-color="#fff" result="d"><feDistantLight azimuth="${az}" elevation="52"/></feDiffuseLighting>` +
        `<feComponentTransfer in="d" result="d2"><feFuncR type="linear" slope="1.27"/><feFuncG type="linear" slope="1.27"/><feFuncB type="linear" slope="1.27"/></feComponentTransfer>` +
        `<feFlood flood-color="${color}" result="c"/>` +
        `<feBlend in="c" in2="d2" mode="multiply" result="lit"/>` +
        `<feComposite in="lit" in2="SourceAlpha" operator="in" result="body"/>` +
        `<feOffset in="SourceAlpha" dx="${f(sdx)}" dy="${f(sdy)}" result="so"/><feGaussianBlur in="so" stdDeviation="1.5" result="sb"/>` +
        `<feFlood flood-color="${sh}" flood-opacity=".5"/><feComposite in2="sb" operator="in" result="shadow"/>` +
        `<feOffset in="SourceAlpha" dx="${f(hdx)}" dy="${f(hdy)}" result="ho"/><feGaussianBlur in="ho" stdDeviation="1" result="hb"/>` +
        `<feFlood flood-color="#fff" flood-opacity="1"/><feComposite in2="hb" operator="in" result="hi"/>` +
        `<feMerge><feMergeNode in="shadow"/><feMergeNode in="hi"/><feMergeNode in="body"/></feMerge></filter>`,
    );
    return `<g filter="url(#${fid})" fill="${color}">${body}</g>`;
  }

  let fill;
  const stops = METALS[fillName];
  if (stops) {
    const gid = ctx.id('metal');
    const diag = Math.hypot(bw, bh) * 0.55;
    const ang = (o.sheen === undefined ? 35 : o.sheen) * (Math.PI / 180);
    const x1 = bx + bw * 0.1, y1 = by + bh * 0.1;
    ctx.def(
      `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x1 + Math.cos(ang) * diag)}" y2="${f(y1 + Math.sin(ang) * diag)}" spreadMethod="reflect">` +
        stops.map((c, i) => `<stop offset="${f((i / (stops.length - 1)) * 100)}%" stop-color="${c}"/>`).join('') +
        `</linearGradient>`,
    );
    fill = `url(#${gid})`;
    // relevo especular: desfoque do alfa + ruído de folha amarrotada
    ctx.def(
      `<filter id="${fid}" ${region}>` +
        `<feGaussianBlur in="SourceAlpha" stdDeviation="1.2" result="b"/>` +
        `<feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="3" seed="4" result="n"/>` +
        `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  .7 0 0 0 0" result="na"/>` +
        `<feComposite in="b" in2="na" operator="arithmetic" k2="1" k3=".45" result="h"/>` +
        `<feSpecularLighting in="h" surfaceScale="5" specularConstant=".9" specularExponent="26" lighting-color="#fffbe6" result="s"><feDistantLight azimuth="${az + 10}" elevation="46"/></feSpecularLighting>` +
        `<feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/>` +
        `<feComposite in="SourceGraphic" in2="s2" operator="arithmetic" k2="1" k3=".6" result="m"/>` +
        `<feDropShadow in="m" dx="${f(gdx)}" dy="${f(gdy)}" stdDeviation="1.6" flood-color="#000" flood-opacity=".35"/></filter>`,
    );
  } else {
    fill = fillName;
    ctx.def(
      `<filter id="${fid}" ${region}><feDropShadow dx="1" dy="1.4" stdDeviation="1.2" flood-color="#000" flood-opacity=".22"/></filter>`,
    );
  }
  return `<g filter="url(#${fid})" fill="${fill}">${body}</g>`;
}

const catalog = {};

// ------------------------------------------------------------------ corner-baroque
/** Tira com meia-largura diferente em cada lado (lado esquerdo = exterior da curva, com dentes de acanto). */
function ribbonLR(pts, wl, wr) {
  const L = [], R = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    const t = i / (n - 1);
    L.push([pts[i][0] - ty * wl(t), pts[i][1] + tx * wl(t)]);
    R.push([pts[i][0] + ty * wr(t), pts[i][1] - tx * wr(t)]);
  }
  return L.concat(R.reverse());
}

/**
 * Voluta de acanto: espiral grossa com folhinhas viradas para fora, a decrescer, e bolinha final.
 * Devolve lista de <path>. dir=+1 horário.
 */
function leafScroll(cx, cy, r0, a0, dir, w0, o = {}) {
  const turns = o.turns || 1.6;
  const pts = spiral(cx, cy, r0, r0 * (o.r1f || 0.1), a0, turns, dir, 110);
  const out = [];
  const wf = (t) => 0.55 + (w0 - 0.55) * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.82 + 0.18), 0.9)), 0.9) * Math.pow(1 - t, 0.55);
  out.push(poly(ribbonLR(pts, wf, wf)));
  const e = pts[pts.length - 1];
  out.push(circle(e[0], e[1], Math.max(1.7, w0 * 0.55)));
  if (o.leaflets !== false) {
    const count = o.count || 6;
    for (let k = 0; k < count; k++) {
      const t = 0.1 + (k / count) * 0.72;
      const i = Math.round(t * (pts.length - 1));
      const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)];
      const a = Math.atan2(p[1] - cy, p[0] - cx);
      const rl = Math.hypot(p[0] - cx, p[1] - cy);
      const tau = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const alpha = 0.95;
      const dir2 = tau + (dir > 0 ? -alpha : alpha); // para fora da curva
      const len = Math.max(r0 * 0.2, rl * (o.leafK || 0.62));
      const lf = leaf(len, len * 0.27, 0, 3);
      // curvar a folha para o lado da espiral (concavidade)
      const localY = [-Math.sin(dir2), Math.cos(dir2)];
      const inward = [-Math.cos(a), -Math.sin(a)];
      const sgn = localY[0] * inward[0] + localY[1] * inward[1] > 0 ? 1 : -1;
      const lf2 = leaf(len, len * 0.36, 0.3 * sgn, 3);
      lf2.forEach((d) => out.push(T(d, p[0], p[1], (dir2 * 180) / Math.PI, 1)));
    }
  }
  return out;
}

function cornerBaroque(ctx, o) {
  const st = Math.max(1, Math.min(3, Math.round(o.style || 1)));
  const S = (o.size || 420) / 420;
  const W = st === 3 ? 0.62 : 1;
  const shapes = [];

  const arm = () => {
    const A = [];
    const radii = st === 1 ? [78, 46, 27] : st === 2 ? [90, 54, 32, 18] : [52, 32, 52, 30, 18];
    const yb = 16 * S;
    let cx = (st === 3 ? 150 : 210) * S;
    radii.forEach((rr, i) => {
      const r = rr * S;
      const cy = yb + r;
      const w0 = (st === 3 ? 4 : 8.5) * S * Math.pow(r / (78 * S), 0.45) * (st === 3 ? 1 : 1);
      const lo = { turns: 1.62, count: st === 3 ? 0 : i === 0 ? 4 : 3, leaflets: st !== 3, leafK: 0.95 };
      A.push(...leafScroll(cx, cy, r, -Math.PI / 2, 1, w0, lo));
      if (i === 0) {
        // haste de entrada a partir do canto, com espessura a crescer até à voluta
        const lead = bez([26 * S, 26 * S], [40 * S, 4 * S], [cx - 110 * S, yb + 14 * S], [cx, yb], 40);
        A.push(poly(ribbonLR(lead, (t) => 1 + (w0 * 0.55 - 1) * Math.pow(Math.sin(Math.PI * t), 1.2) + (w0 - w0 * 0.55) * Math.pow(t, 6), (t) => 1 + (w0 * 0.55 - 1) * Math.pow(Math.sin(Math.PI * t), 1.2) + (w0 - w0 * 0.55) * Math.pow(t, 6))));
      }
      // haste para a próxima voluta, com pérola
      const nextR = (radii[i + 1] || 0) * S;
      const nx = cx + r + (nextR ? nextR + 6 * S : 30 * S);
      const link = bez([cx, yb], [cx + r * 0.8, yb - 3 * S], [nx - nextR * 0.9 - 8 * S, yb + 3 * S], [nx, yb], 30);
      const lw = 3.6 * S * W;
      A.push(poly(ribbonLR(link, (t) => 0.55 + lw * Math.pow(Math.sin(Math.PI * t), 0.7), (t) => 0.55 + lw * Math.pow(Math.sin(Math.PI * t), 0.7))));
      if (nextR) A.push(circle(cx + r + 3 * S, yb + 1 * S, 2.4 * S * W + 0.6));
      cx = nx;
    });
    // folhas de acanto penduradas da haste para o interior, entre o canto e a primeira voluta
    if (st !== 3) {
      const l1 = leaf(92 * S, 17 * S, 0.2, 4);
      l1.forEach((d) => A.push(T(d, 96 * S, yb + 3 * S, 62, 1)));
      if (st === 2) leaf(64 * S, 12 * S, -0.22, 3).forEach((d) => A.push(T(d, 60 * S, yb + 3 * S, 80, 1)));
    } else {
      leaf(64 * S, 8 * S, 0.2, 3).forEach((d) => A.push(T(d, 98 * S, yb + 3 * S, 64, 1)));
    }
    return A;
  };
  arm().forEach((el) => {
    const x = el.startsWith('<') ? el : P(el);
    shapes.push(x, `<g transform="matrix(0 1 1 0 0 0)">${x}</g>`);
  });

  // leque de acanto na diagonal (simétrico por construção)
  const fan = st === 1 ? [-42, 42, 0] : st === 2 ? [-60, 60, -30, 30, 0] : [-34, 0, 34];
  const lens = st === 1 ? [118, 118, 160] : st === 2 ? [96, 96, 130, 130, 170] : [100, 150, 100];
  fan.forEach((deg, i) => {
    const wid = (st === 3 ? 9 : 19) * S * (1 - Math.abs(deg) / 200);
    leaf(lens[i] * S, wid, -deg * 0.003, 3).forEach((d) => shapes.push(T(d, 30 * S, 30 * S, 45 + deg, 1)));
  });
  shapes.push(P(circle(26 * S, 26 * S, 9 * S)), P(circle(26 * S, 26 * S, 4.5 * S) + circle(26 * S, 26 * S, 6.6 * S)));
  const ext = 640 * S;
  return finish(ctx, shapes, { x: 0, y: 0, w: ext, h: ext }, o);
}

catalog['corner-baroque'] = {
  defaults: { style: 1, size: 420, fill: 'gold', emboss: false },
  preview: { w: 520, h: 520, bg: '#1a1a1a', layer: { x: 30, y: 30 } },
  draw: (ctx, o) => cornerBaroque(ctx, o),
};

// ------------------------------------------------------------------ medallion-oval
const ellPts = (a, b, n = 200, rev = false) => {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = ((rev ? -i : i) / n) * TAU;
    pts.push([Math.cos(t) * a, Math.sin(t) * b]);
  }
  return pts;
};
/** Anel elíptico (furo no meio) como um único caminho. */
const ellRing = (a, b, th) => poly(ellPts(a + th / 2, b + th / 2)) + poly(ellPts(a - th / 2, b - th / 2, 200, true));
const ellBeads = (a, b, r, count) => {
  let d = '';
  // espaçamento uniforme ao longo do perímetro (aproximado por amostragem densa)
  const dense = ellPts(a, b, 1600), cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const p = dense[i - 1], q = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const total = cum[cum.length - 1];
  for (let k = 0; k < count; k++) {
    const target = (k / count) * total;
    let i = 0;
    while (cum[i + 1] < target) i++;
    d += circle(dense[i][0], dense[i][1], r);
  }
  return d;
};

function medallionOval(ctx, o) {
  const st = Math.max(1, Math.min(2, Math.round(o.style || 1)));
  const a = (o.w || 420) / 2, b = (o.h || 580) / 2;
  const k = Math.min(a, b) / 220; // escala dos adornos
  const shapes = [];
  // anéis: fio exterior, banda, fio interior e fiada de pérolas
  shapes.push(P(ellRing(a, b, 6.5 * k)));
  shapes.push(P(ellRing(a - 15 * k, b - 15 * k, 2.2 * k)));
  shapes.push(P(ellRing(a - 40 * k, b - 40 * k, 3 * k)));
  const perim = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
  const beadR = 3.1 * k;
  shapes.push(P(ellBeads(a - 27.5 * k, b - 27.5 * k, beadR, Math.round(perim / (13 * k)))));

  // quadrante superior direito, depois espelhado nos quatro cantos
  const Q = [];
  const q = (el) => Q.push(el.startsWith('<') ? el : P(el));
  // voluta superior: sai do anel perto do topo e enrola para cima/fora
  const topX = a * 0.3, topY = -b * Math.sqrt(1 - 0.09) - 1 * k;
  const r1 = (st === 1 ? 54 : 44) * k;
  leafScroll(topX, topY - r1, r1, Math.PI / 2, -1, 6.2 * k, { turns: 1.55, count: 3, leafK: 0.85 }).forEach(q);
  // haste do topo ao longo do anel para ligar a voluta ao eixo
  const topLink = bez([0, -b - 2 * k], [topX * 0.35, -b - 14 * k], [topX * 0.7, topY + 8 * k], [topX, topY], 20);
  q(poly(ribbonLR(topLink, (t) => 1.2 * k + 2 * k * Math.sin(Math.PI * t), (t) => 1.2 * k + 2 * k * Math.sin(Math.PI * t))));
  // voluta lateral: sai do anel perto do equador e sobe, enrolando para fora
  if (st === 1) {
    const r2 = 48 * k;
    const sy = -b * 0.34;
    const sx0 = a * Math.sqrt(1 - 0.34 * 0.34) - 1 * k;
    leafScroll(sx0 + r2, sy, r2, Math.PI, 1, 6.5 * k, { turns: 1.55, count: 3, leafK: 0.85 }).forEach(q);
  }
  // leque de acanto no ângulo diagonal da elipse
  const ang = Math.atan2(b * 0.68, a * 0.68);
  const px = Math.cos(ang) * (a + 3 * k), py = -Math.sin(ang) * (b + 3 * k);
  const outDeg = (Math.atan2(py / (b * b), px / (a * a)) * 180) / Math.PI; // normal exterior
  const fanDegs = st === 1 ? [-32, 0, 32] : [-48, -24, 0, 24, 48];
  fanDegs.forEach((dg) => {
    const len = (dg === 0 ? 82 : 62) * k * (st === 2 ? 0.95 : 1);
    leaf(len, len * 0.2, -dg * 0.004, 4).forEach((d) => q(T(d, px, py, outDeg + dg, 1)));
  });
  // folhas ao longo do anel (grinalda), viradas para o equador
  const nLeaves = st === 1 ? 3 : 5;
  for (let i = 0; i < nLeaves; i++) {
    const t = (st === 1 ? 0.28 + i * 0.12 : 0.1 + i * 0.1) * Math.PI;
    if (st === 1 && i === 2) continue;
    const ex = Math.cos(Math.PI / 2 - t) * (a - 1), ey = -Math.sin(Math.PI / 2 - t) * (b - 1);
    const tang = Math.atan2(-Math.cos(t) * b * -1, Math.sin(t) * a); // direção ao longo do anel
    const along = Math.atan2(Math.sin(t - 0.001) * b - Math.sin(t) * b, 0);
    void tang; void along;
    const nrm = Math.atan2(ey / (b * b), ex / (a * a));
    const dir = nrm + (st === 1 ? 0.75 : 0.9);
    leaf(34 * k, 8.5 * k, 0.15, 3).forEach((d) => q(T(d, ex, ey, (dir * 180) / Math.PI, 1)));
    leaf(34 * k, 8.5 * k, -0.15, 3).forEach((d) => q(T(d, ex, ey, ((nrm - (st === 1 ? 0.75 : 0.9)) * 180) / Math.PI, 1)));
  }
  const quad = Q.join('');
  shapes.push(quad, `<g transform="scale(-1 1)">${quad}</g>`, `<g transform="scale(1 -1)">${quad}</g>`, `<g transform="scale(-1 -1)">${quad}</g>`);

  // coroa/botão no topo e na base
  const crown = (sgn) => {
    const g = [];
    leaf(52 * k, 13 * k, 0, 4).forEach((d) => g.push(T(d, 0, -(b + 2 * k), -90, 1)));
    g.push(P(circle(0, -(b + 58 * k), 4.2 * k)));
    g.push(P(circle(0, -(b - 1 * k), 5.5 * k)));
    return g.join('');
  };
  shapes.push(`<g>${crown()}</g>`, `<g transform="scale(1 -1)">${crown()}</g>`);
  const ex = a + 90 * k, ey = b + 90 * k;
  return finish(ctx, shapes, { x: -ex, y: -ey, w: ex * 2, h: ey * 2 }, o);
}

catalog['medallion-oval'] = {
  defaults: { style: 1, w: 420, h: 580, fill: 'gold', emboss: false },
  preview: { w: 640, h: 800, bg: '#1a1a1a' },
  draw: (ctx, o) => medallionOval(ctx, o),
};

// ------------------------------------------------------------------ arch-frame
/** Percurso do arco (esquerda de baixo, sobe, semicírculo, desce); inset encolhe-o. closed fecha com a base. */
function archPath(w, h, inset, closed, step = 3) {
  const a = w / 2 - inset, top = -h / 2 + inset, spring = -h / 2 + w / 2, bottom = h / 2 - inset;
  const pts = [];
  const line = (x0, y0, x1, y1) => {
    const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let i = 0; i < n; i++) pts.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
  };
  line(-a, bottom, -a, spring);
  const n = Math.ceil((Math.PI * a) / step);
  for (let i = 0; i < n; i++) {
    const t = Math.PI + (i / n) * Math.PI;
    pts.push([Math.cos(t) * a, spring + Math.sin(t) * a]);
  }
  line(a, spring, a, bottom);
  if (closed) {
    line(a, bottom, -a, bottom);
    pts.push([-a, bottom]);
  } else pts.push([a, bottom]);
  void top;
  return pts;
}
const along = (pts, spacing) => {
  const out = [];
  let acc = spacing / 2;
  for (let i = 1; i < pts.length; i++) {
    acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc >= spacing) { out.push(pts[i]); acc = 0; }
  }
  return out;
};

function archFrame(ctx, o) {
  const w = o.w || 560, h = o.h || 900;
  const k = Math.min(1.4, w / 560);
  const closed = o.closed !== false;
  const gap = 20 * k;
  const shapes = [];
  const thick = 5.5 * k, thin = 2.2 * k;
  const outer = archPath(w, h, 0, closed), inner = archPath(w, h, gap, closed), core = archPath(w, h, gap / 2, closed);
  const lineD = (pts, hw) => poly(ribbonPts(pts, () => hw));
  if (closed) {
    // anéis fechados com furo
    ['outer', 'inner'].forEach((nm) => void nm);
  }
  shapes.push(P(lineD(outer, thick / 2)), P(lineD(inner, thin / 2)));
  // pérolas entre as linhas
  shapes.push(P(along(core, 15 * k).map((p) => circle(p[0], p[1], 2.4 * k)).join('')));
  // linha exterior fina a mais
  shapes.push(P(lineD(archPath(w, h, -9 * k, closed), 1.1 * k)));

  const spring = -h / 2 + w / 2, a = w / 2;
  // topo: leque de folhas, botão e volutas
  const crown = [];
  [-28, 0, 28].forEach((dg) => leaf((dg ? 62 : 88) * k, (dg ? 12 : 15) * k, -dg * 0.004, 4).forEach((d) => crown.push(T(d, 0, -h / 2 - 8 * k, -90 + dg, 1))));
  crown.push(P(circle(0, -h / 2 - 8 * k, 6 * k)));
  crown.push(P(circle(0, -h / 2 - 112 * k, 3.6 * k)));
  const half = [];
  leafScroll(44 * k, -h / 2 + 1 * k - 38 * k, 38 * k, Math.PI / 2, -1, 6 * k, { turns: 1.5, count: 3, leafK: 0.85 }).forEach((e) => half.push(e.startsWith('<') ? e : P(e)));
  const hs = half.join('');
  shapes.push(crown.join(''), hs, `<g transform="scale(-1 1)">${hs}</g>`);
  // pontos de arranque do arco e cantos da base: volutas para fora
  [[-1], [1]].forEach(([sx]) => {
    const g = [];
    leafScroll(a + 6 * k + 40 * k, spring + 40 * k, 40 * k, Math.PI, 1, 6 * k, { turns: 1.55, count: 3, leafK: 0.85 }).forEach((e) => g.push(e.startsWith('<') ? e : P(e)));
    shapes.push(sx > 0 ? g.join('') : `<g transform="scale(-1 1)">${g.join('')}</g>`);
  });
  const ex = w / 2 + 90 * k, ey = h / 2 + 110 * k;
  return finish(ctx, shapes, { x: -ex, y: -ey, w: ex * 2, h: ey * 2 }, o);
}

catalog['arch-frame'] = {
  defaults: { w: 560, h: 900, fill: 'gold', emboss: false, closed: true },
  preview: { w: 720, h: 1040, bg: '#1a1a1a' },
  draw: (ctx, o) => archFrame(ctx, o),
};

// ------------------------------------------------------------------ mandala
const circleRev = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 1 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 1 ${f(-2 * r)} 0Z`;
const discRing = (x, y, r, th) => circle(x, y, r) + circleRev(x, y, Math.max(0.3, r - th));
/** Pétala pontuda (ogiva) a partir do raio r0, comprimento len, meia-largura wid; hole abre um miolo. */
function petalD(r0, len, wid, hole = true) {
  const mk = (a, l, wd) => {
    const cl = [];
    for (let i = 0; i <= 28; i++) cl.push([a + (i / 28) * l, 0]);
    return ribbonPts(cl, (t) => wd * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.95));
  };
  let d = poly(mk(r0, len, wid));
  if (hole) d += poly(mk(r0 + len * 0.16, len * 0.66, wid * 0.52).reverse());
  return d;
}

function mandala(ctx, o) {
  const R = (o.size || 420) / 2;
  const petals = Math.max(5, o.petals || 12);
  const rings = Math.max(1, Math.min(7, o.rings || 4));
  const shapes = [];
  const rot = (d, deg) => `<path d="${d}" transform="rotate(${f(deg)})"/>`;
  const spin = (n, mk, offset = 0) => {
    for (let i = 0; i < n; i++) shapes.push(rot(mk(i), ((i + offset) / n) * 360));
  };
  const seq = ['petals', 'beads', 'petals2', 'drops', 'scallop', 'rays', 'lines'];
  // distribuir os raios das camadas entre o miolo e a borda
  const inner = R * 0.16;
  const span = R - inner;
  const weights = { petals: 1.5, beads: 0.35, petals2: 1.6, drops: 0.9, scallop: 0.8, rays: 0.8, lines: 0.2 };
  const use = seq.slice(0, rings);
  const totalW = use.reduce((a, t) => a + weights[t], 0);
  // miolo
  shapes.push(P(discRing(0, 0, R * 0.075, R * 0.02) + circle(0, 0, R * 0.04)));
  shapes.push(P(discRing(0, 0, R * 0.115, R * 0.012)));
  spin(petals, () => petalD(R * 0.115, R * 0.1, R * 0.034, false));
  let r = inner;
  use.forEach((type, idx) => {
    const L = (span * weights[type]) / totalW;
    const rin = r, rout = r + L;
    if (type === 'petals') {
      spin(petals, () => petalD(rin, L * 0.98, (Math.PI * rin * 1.05) / petals + L * 0.12));
    } else if (type === 'petals2') {
      spin(petals, () => petalD(rin, L * 0.98, (Math.PI * (rin + L * 0.25)) / petals + L * 0.08), 0.5);
    } else if (type === 'beads') {
      shapes.push(P(discRing(0, 0, rin, R * 0.008)));
      let d = '';
      const n = petals * 3;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        d += circle(Math.cos(a) * (rin + L / 2), Math.sin(a) * (rin + L / 2), Math.max(1.6, L * 0.28));
      }
      shapes.push(P(d));
    } else if (type === 'drops') {
      spin(petals * 2, () => petalD(rin + L * 0.1, L * 0.82, (Math.PI * (rin + L * 0.4)) / (petals * 2) * 0.62, false));
      shapes.push(P(discRing(0, 0, rin, R * 0.008)));
    } else if (type === 'scallop') {
      const n = petals * 2, rr = Math.max(4, (Math.PI * (rin + L * 0.5)) / n * 0.95);
      let d = '';
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        d += discRing(Math.cos(a) * (rin + rr), Math.sin(a) * (rin + rr), rr, Math.max(1.4, R * 0.007));
      }
      shapes.push(P(d));
    } else if (type === 'rays') {
      spin(petals * 4, (i) => petalD(rin, L * (i % 2 ? 0.7 : 1), R * 0.012 + (i % 2 ? 0 : R * 0.008), false));
    } else if (type === 'lines') {
      shapes.push(P(discRing(0, 0, rout, R * 0.012)));
    }
    r = rout + R * 0.012;
  });
  shapes.push(P(discRing(0, 0, R, R * 0.016)));
  return finish(ctx, shapes, { x: -R * 1.2, y: -R * 1.2, w: R * 2.4, h: R * 2.4 }, o);
}

catalog.mandala = {
  defaults: { size: 420, petals: 12, rings: 4, fill: 'gold', emboss: false },
  preview: { w: 520, h: 520, bg: '#1a1a1a' },
  draw: (ctx, o) => mandala(ctx, o),
};

// ------------------------------------------------------------------ filigree-divider
function filigreeDivider(ctx, o) {
  const W = o.w || 620;
  const k = Math.max(0.5, W / 620);
  const hw = W / 2;
  const half = [];
  const add = (e) => half.push(e.startsWith('<') ? e : P(e));
  const stem = (pts, w) => add(poly(ribbonLR(pts, (t) => 0.5 * k + w * Math.sin(Math.PI * t) ** 0.8, (t) => 0.5 * k + w * Math.sin(Math.PI * t) ** 0.8)));
  // fio central com duas volutas opostas (S): uma sobe e outra desce
  stem(bez([14 * k, 0], [50 * k, -2 * k], [100 * k, 2 * k], [172 * k, 0], 36), 3.8 * k);
  const r1 = 34 * k, r2 = 26 * k;
  leafScroll(66 * k, -r1, r1, Math.PI / 2, -1, 6.4 * k, { turns: 1.5, count: 3, leafK: 0.85 }).forEach(add);
  leafScroll(138 * k, -r2, r2, Math.PI / 2, -1, 5.2 * k, { turns: 1.5, count: 2, leafK: 0.85 }).forEach((e) =>
    half.push(`<g transform="scale(1 -1)">${e.startsWith('<') ? e : P(e)}</g>`),
  );
  // fio longo que afina até uma pérola
  const tail = bez([172 * k, 0], [215 * k, -5 * k], [hw * 0.75, 5 * k], [hw - 8 * k, 0], 40);
  add(poly(ribbonLR(tail, (t) => 0.5 * k + 2.4 * k * Math.pow(1 - t, 1.2), (t) => 0.5 * k + 2.4 * k * Math.pow(1 - t, 1.2))));
  add(circle(hw, 0, 3.6 * k));
  add(circle(hw - 24 * k, 0, 2 * k));
  add(circle(hw - 42 * k, 0, 1.4 * k));
  leaf(46 * k, 9 * k, 0.2, 3).forEach((d) => add(T(d, 196 * k, -1 * k, -16, 1)));
  leaf(46 * k, 9 * k, -0.2, 3).forEach((d) => add(T(d, 196 * k, 1 * k, 16, 1)));
  const hs = half.join('');
  const shapes = [hs, `<g transform="scale(-1 1)">${hs}</g>`];
  // motivo central: losango com botão e folhas
  shapes.push(P(poly([[0, -22 * k], [15 * k, 0], [0, 22 * k], [-15 * k, 0]]) + poly([[0, -10 * k], [-6.5 * k, 0], [0, 10 * k], [6.5 * k, 0]])));
  shapes.push(P(circle(0, 0, 3.1 * k)));
  [-1, 1].forEach((sy) => leaf(40 * k, 9 * k, 0, 3).forEach((d) => shapes.push(T(d, 0, sy * 21 * k, sy * -90, 1))));
  return finish(ctx, shapes, { x: -hw - 6, y: -76 * k, w: W + 12, h: 152 * k }, o);
}

catalog['filigree-divider'] = {
  defaults: { w: 620, fill: 'gold', emboss: false },
  preview: { w: 700, h: 190, bg: '#1a1a1a' },
  draw: (ctx, o) => filigreeDivider(ctx, o),
};

// ------------------------------------------------------------------ crest
function crest(ctx, o) {
  const k = (o.size || 360) / 360;
  const shapes = [];
  const add = (d) => shapes.push(d.startsWith('<') ? d : P(d));
  // escudo (metade desenhada e espelhada por pontos)
  const half = [].concat(
    [[-74, -86], [-40, -92], [-14, -86], [0, -94]].map(([x, y]) => [x, y]),
  );
  const rightSide = concat(
    bez([0, -94], [20, -84], [50, -96], [74, -86], 14),
    bez([74, -86], [80, -40], [80, -6], [72, 24], 14),
    bez([72, 24], [60, 66], [30, 86], [0, 106], 20),
  );
  const outline = rightSide.concat(rightSide.slice(0, -1).reverse().map(([x, y]) => [-x, y]));
  void half;
  const sc = (pts, s) => pts.map(([x, y]) => [x * s, (y - 6) * s + 6]);
  const ringD = (pts, hw) => poly(ribbonPts(pts.concat([pts[0]]), () => hw));
  add(ringD(outline.map(([x, y]) => [x * k, y * k]), 3.2 * k));
  add(ringD(sc(outline, 0.88).map(([x, y]) => [x * k, y * k]), 1.2 * k));
  // emblema dentro do escudo: losango com botão e folhas
  add(poly([[0, -52 * k], [16 * k, -22 * k], [0, 8 * k], [-16 * k, -22 * k]]) + poly([[0, -40 * k], [-7 * k, -22 * k], [0, -4 * k], [7 * k, -22 * k]].reverse()));
  [-1, 1].forEach((sx) => leaf(38 * k, 9 * k, 0.12 * sx, 3).forEach((d) => add(T(d, 0, 12 * k, sx > 0 ? 38 : 142, 1))));
  // coroa
  const crownPts = [[-58, -112], [-62, -154], [-38, -134], [-29, -164], [-14, -136], [0, -178], [14, -136], [29, -164], [38, -134], [62, -154], [58, -112]];
  const cp = crownPts.map(([x, y]) => [x * k, y * k]);
  add(poly(cp) + poly([[-48, -118], [48, -118], [48, -128], [-48, -128]].map(([x, y]) => [x * k, y * k]).reverse()));
  [[-62, -158], [-29, -168], [0, -183], [29, -168], [62, -158]].forEach(([x, y]) => add(circle(x * k, y * k, 4.2 * k)));
  add(poly([[-60, -106], [60, -106], [60, -111], [-60, -111]].map(([x, y]) => [x * k, y * k])));
  // louros dos dois lados
  const branch = (sx) => {
    const g = [];
    const cx = 0, cy = -8 * k, R = 128 * k;
    const stem = [];
    for (let i = 0; i <= 50; i++) {
      const a = (Math.PI / 180) * (100 - (i / 50) * 150); // de baixo (100°) até ao alto (-50°)
      stem.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]);
    }
    g.push(poly(ribbonPts(stem, (t) => 0.6 * k + 1.6 * k * (1 - t))));
    for (let i = 1; i <= 10; i++) {
      const t = i / 11, idx = Math.round(t * 50);
      const p = stem[idx], q = stem[Math.min(50, idx + 1)];
      const tan = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const len = (40 - 18 * t) * k;
      [0.7, -0.7].forEach((off, j) => {
        leaf(len, len * 0.3, 0.1, 0).forEach((d) => g.push(T(d, p[0], p[1], ((tan + off) * 180) / Math.PI, 1)));
        void j;
      });
    }
    leaf(30 * k, 8 * k, 0, 0).forEach((d) => g.push(T(d, stem[50][0], stem[50][1], -50 - 20, 1)));
    return sx > 0 ? g.join('') : `<g transform="scale(-1 1)">${g.join('')}</g>`;
  };
  shapes.push(branch(1), branch(-1));
  // nó/laço na base
  add(circle(0, 120 * k, 6 * k));
  [-1, 1].forEach((sx) => leaf(40 * k, 9 * k, 0.2 * sx, 3).forEach((d) => add(T(d, sx * 6 * k, 120 * k, sx > 0 ? 28 : 152, 1))));
  return finish(ctx, shapes, { x: -190 * k, y: -200 * k, w: 380 * k, h: 350 * k }, o);
}

catalog.crest = {
  defaults: { size: 360, fill: 'gold', emboss: false },
  preview: { w: 460, h: 460, bg: '#1a1a1a', layer: { y: 250 } },
  draw: (ctx, o) => crest(ctx, o),
};

// @@APPEND

module.exports = { catalog, finish, METALS, leafScroll, ribbonLR, bez, spiral, ribbon, ribbonPts, poly, circle, leaf, volute, T, P, concat, place, swapXY, taper, f, TAU };
