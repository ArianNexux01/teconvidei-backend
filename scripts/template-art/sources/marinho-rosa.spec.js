// Painel em arco azul-marinho sobre blush; peónias blush a sair do canto superior direito e do canto inferior esquerdo.
const NAVY = '#15244d';
const CX = 620, R = 440, TOP = 150, BOTTOM = 1604, SPRING = TOP + R;
const layers = [
  { type: 'paper', kind: 'cotton', color: '#f6dedd', grain: 0.5, seed: 4 },
  { type: 'wash', x: 0, y: 0, w: 1240, h: 700, palette: 'blush', seed: 7, opacity: 0.5 },
  { type: 'wash', x: 0, y: 1100, w: 1240, h: 654, palette: 'blush', seed: 9, opacity: 0.5 },
];
// painel: retângulo + semicírculo feito de faixas finas (a moldura dourada por cima esconde o serrilhado)
layers.push({ type: 'pattern-stripes', x: CX - R, y: SPRING, w: R * 2, h: BOTTOM - SPRING, color: NAVY, bg: NAVY, width: 0, gap: 400 });
const step = 1;
for (let y = TOP; y < SPRING; y += step) {
  const dy = SPRING - (y + step / 2);
  const half = Math.sqrt(Math.max(0, R * R - dy * dy));
  layers.push({ type: 'pattern-stripes', x: CX - half, y, w: half * 2, h: step + 0.5, color: NAVY, bg: NAVY, width: 0, gap: 400 });
}
layers.push({ type: 'pattern-damask', x: CX - R + 40, y: SPRING - 120, w: R * 2 - 80, h: BOTTOM - SPRING + 80, color: '#1e3163', tile: 1, opacity: 0.4 });
layers.push({ type: 'arch-frame', x: CX, y: (TOP + BOTTOM) / 2 + 6, w: R * 2 - 44, h: BOTTOM - TOP - 40, fill: 'gold', closed: true });
module.exports = {
  background: '#f6dedd',
  layers: layers.concat([
    // canto superior direito, sobre o arco
    { type: 'eucalyptus', x: 1290, y: 40, size: 620, rotate: -150, palette: 'blush', seed: 3, density: 1.1 },
    { type: 'eucalyptus', x: 1180, y: -50, size: 520, rotate: -170, palette: 'blush', seed: 8 },
    { type: 'peony', x: 1100, y: 150, size: 520, rotate: 15, palette: 'blush', seed: 11 },
    { type: 'peony', x: 780, y: 90, size: 300, rotate: -20, palette: 'blush', seed: 14, bloom: 0.7 },
    { type: 'peony', x: 1250, y: 520, size: 340, rotate: 40, palette: 'blush', seed: 17, bloom: 0.75 },
    { type: 'ranunculus', x: 1020, y: 500, size: 200, rotate: 10, palette: 'blush', seed: 19 },
    // canto inferior esquerdo
    { type: 'eucalyptus', x: -40, y: 1760, size: 640, rotate: 40, palette: 'blush', seed: 21, density: 1.1 },
    { type: 'eucalyptus', x: -40, y: 1450, size: 500, rotate: 80, palette: 'blush', seed: 22 },
    { type: 'peony', x: 120, y: 1620, size: 420, rotate: -10, palette: 'blush', seed: 31 },
    { type: 'peony', x: 400, y: 1730, size: 260, rotate: 30, palette: 'blush', seed: 33, bloom: 0.7 },
    { type: 'peony', x: 0, y: 1330, size: 280, rotate: -40, palette: 'blush', seed: 36, bloom: 0.75 },
    { type: 'splatter', x: 0, y: 0, w: 1240, h: 1754, color: 'gold', count: 70, maxR: 6, clusters: 3, seed: 5 },
  ]),
};
