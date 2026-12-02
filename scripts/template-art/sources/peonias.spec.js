// Peónias blush e eucalipto em cantos opostos, a sair da página. A folhagem fica nas margens.
module.exports = {
  background: '#fbf7f0',
  layers: [
    // canto superior esquerdo
    { type: 'eucalyptus', x: -40, y: 60, size: 760, rotate: 122, palette: 'sage', seed: 3, density: 1.1 },
    { type: 'eucalyptus', x: 60, y: -60, size: 600, rotate: 158, palette: 'sage', seed: 8, curve: -0.3 },
    { type: 'eucalyptus', x: -50, y: 420, size: 560, rotate: 82, palette: 'sage', seed: 9, curve: 0.3 },
    { type: 'peony', x: 180, y: 180, size: 480, rotate: -12, palette: 'blush', seed: 11 },
    { type: 'peony', x: 470, y: 60, size: 300, rotate: 24, palette: 'blush', seed: 14, bloom: 0.7 },
    { type: 'peony', x: 40, y: 520, size: 330, rotate: 40, palette: 'blush', seed: 17, bloom: 0.75 },
    { type: 'wildflowers', x: 260, y: 330, size: 260, rotate: 112, palette: 'blush', seed: 5 },
    // canto inferior direito
    { type: 'eucalyptus', x: 1280, y: 1700, size: 780, rotate: -58, palette: 'sage', seed: 21, density: 1.1 },
    { type: 'eucalyptus', x: 1290, y: 1380, size: 520, rotate: -98, palette: 'sage', seed: 22, curve: 0.3 },
    { type: 'olive', x: 1180, y: 1810, size: 560, rotate: -32, palette: 'sage', seed: 25 },
    { type: 'peony', x: 1060, y: 1590, size: 450, rotate: 18, palette: 'blush', seed: 31 },
    { type: 'peony', x: 780, y: 1720, size: 290, rotate: -30, palette: 'blush', seed: 33, bloom: 0.7 },
    { type: 'peony', x: 1220, y: 1320, size: 300, rotate: 50, palette: 'blush', seed: 36, bloom: 0.75 },
  ],
};
