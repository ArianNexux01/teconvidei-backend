// Boho de campo: erva-das-pampas e flores silvestres a subir pelo lado direito; aguarela terracota atrás dos nomes.
module.exports = {
  background: '#f7ece0',
  layers: [
    { type: 'paper', kind: 'cream', color: '#f8eee3', grain: 0.8, seed: 4 },
    { type: 'wash', x: -260, y: 60, w: 1180, h: 800, palette: 'terracotta', seed: 12, opacity: 0.42, strength: 0.7, blobs: 3 },
    // lado direito: de baixo para cima
    { type: 'fern', x: 1250, y: 1820, size: 820, rotate: -14, palette: 'sage', seed: 14 },
    { type: 'wildflowers', x: 1120, y: 1820, size: 1000, rotate: -9, palette: 'terracotta', seed: 11 },
    { type: 'pampas', x: 1290, y: 1800, size: 1420, rotate: -5, palette: 'terracotta', seed: 3, plumes: 4 },
    { type: 'pampas', x: 1130, y: 1815, size: 1180, rotate: -13, palette: 'terracotta', seed: 5, plumes: 3 },
    { type: 'wildflowers', x: 1250, y: 1800, size: 760, rotate: -20, palette: 'sage', seed: 19 },
    { type: 'pampas', x: 1000, y: 1830, size: 820, rotate: -24, palette: 'terracotta', seed: 9, plumes: 3 },
    { type: 'pampas', x: 1275, y: 1790, size: 1000, rotate: 2, palette: 'terracotta', seed: 8, plumes: 3 },
    { type: 'wildflowers', x: 1215, y: 1790, size: 1250, rotate: -2, palette: 'terracotta', seed: 17 },
    // equilíbrio: tufo no canto inferior esquerdo e ramo a cair do canto superior direito
    { type: 'pampas', x: -20, y: 1810, size: 480, rotate: 14, palette: 'terracotta', seed: 23, plumes: 3 },
    { type: 'wildflowers', x: 30, y: 1800, size: 400, rotate: 22, palette: 'sage', seed: 25 },
    { type: 'pampas', x: 1270, y: -20, size: 560, rotate: 198, palette: 'terracotta', seed: 29, plumes: 3 },
  ],
};
