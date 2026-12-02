// Arco dourado sobre riscas de salva; eucalipto e oliveira a rodear o arco e a sair da página.
module.exports = {
  background: '#f1f2e8',
  layers: [
    { type: 'pattern-stripes', x: 0, y: 0, w: 1240, h: 1754, color: '#b9c9a8', gap: 30, width: 2.2, opacity: 0.85 },
    // atrás do arco
    { type: 'eucalyptus', x: -30, y: 1020, size: 760, rotate: 38, palette: 'sage', seed: 3, density: 1.1 },
    { type: 'eucalyptus', x: 1270, y: 760, size: 760, rotate: -40, palette: 'sage', seed: 7, density: 1.1 },
    { type: 'olive', x: 1260, y: 200, size: 620, rotate: -120, palette: 'sage', seed: 12 },
    { type: 'olive', x: -20, y: 520, size: 560, rotate: 112, palette: 'sage', seed: 15 },
    { type: 'arch-frame', x: 620, y: 970, w: 1060, h: 1700, fill: '#b09450' },
    // à frente: base do arco, cantos
    { type: 'eucalyptus', x: -40, y: 1790, size: 900, rotate: 30, palette: 'sage', seed: 21, density: 1.15 },
    { type: 'eucalyptus', x: 160, y: 1810, size: 560, rotate: -8, palette: 'sage', seed: 22, curve: -0.3 },
    { type: 'eucalyptus', x: 1290, y: 1800, size: 880, rotate: -34, palette: 'sage', seed: 24, density: 1.15 },
    { type: 'eucalyptus', x: 1080, y: 1815, size: 540, rotate: 6, palette: 'sage', seed: 26, curve: 0.3 },
    { type: 'olive', x: 40, y: 1770, size: 520, rotate: 62, palette: 'sage', seed: 28 },
    // topo
    { type: 'eucalyptus', x: -50, y: -30, size: 720, rotate: 128, palette: 'sage', seed: 41, density: 1.1 },
    { type: 'eucalyptus', x: 1290, y: -40, size: 700, rotate: -132, palette: 'sage', seed: 43, density: 1.1 },
    { type: 'olive', x: 1230, y: 40, size: 480, rotate: -150, palette: 'sage', seed: 45 },
  ],
};
