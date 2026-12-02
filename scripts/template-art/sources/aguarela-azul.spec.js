// Papel branco com lavagens de aguarela azul-pó; peónias e ranúnculos em cantos opostos, ouro em salpicos.
module.exports = {
  background: '#fdfcfa',
  layers: [
    { type: 'paper', kind: 'cotton', grain: 0.6, seed: 2 },
    { type: 'wash', x: -200, y: -150, w: 1000, h: 900, palette: 'dusty-blue', seed: 3, opacity: 0.55, blobs: 6 },
    { type: 'wash', x: 640, y: 1150, w: 800, h: 750, palette: 'dusty-blue', seed: 8, opacity: 0.5, blobs: 6 },
    { type: 'wash', x: 760, y: -100, w: 600, h: 420, palette: 'dusty-blue', seed: 12, opacity: 0.35, blobs: 4 },
    { type: 'wash', x: -150, y: 1350, w: 560, h: 520, palette: 'dusty-blue', seed: 15, opacity: 0.35, blobs: 4 },
    { type: 'splatter', w: 1240, h: 1754, color: 'gold', count: 60, maxR: 4.5, clusters: 4, spread: 0.2, seed: 6 },
    // canto superior esquerdo
    { type: 'eucalyptus', x: -40, y: 80, size: 740, rotate: 122, palette: 'dusty-blue', seed: 3, density: 1.1 },
    { type: 'eucalyptus', x: 60, y: -60, size: 600, rotate: 158, palette: 'dusty-blue', seed: 8, curve: -0.3 },
    { type: 'olive', x: -50, y: 440, size: 540, rotate: 82, palette: 'dusty-blue', seed: 9, curve: 0.3 },
    { type: 'peony', x: 170, y: 170, size: 470, rotate: -12, palette: 'dusty-blue', seed: 11 },
    { type: 'ranunculus', x: 470, y: 60, size: 280, rotate: 24, palette: 'dusty-blue', seed: 14 },
    { type: 'peony', x: 40, y: 520, size: 320, rotate: 40, palette: 'dusty-blue', seed: 17, bloom: 0.75 },
    { type: 'ranunculus', x: 330, y: 330, size: 170, rotate: 112, palette: 'dusty-blue', seed: 5 },
    // canto inferior direito
    { type: 'eucalyptus', x: 1280, y: 1700, size: 760, rotate: -58, palette: 'dusty-blue', seed: 21, density: 1.1 },
    { type: 'eucalyptus', x: 1290, y: 1380, size: 520, rotate: -98, palette: 'dusty-blue', seed: 22, curve: 0.3 },
    { type: 'olive', x: 1180, y: 1810, size: 560, rotate: -32, palette: 'dusty-blue', seed: 25 },
    { type: 'peony', x: 1060, y: 1590, size: 440, rotate: 18, palette: 'dusty-blue', seed: 31 },
    { type: 'ranunculus', x: 790, y: 1715, size: 270, rotate: -30, palette: 'dusty-blue', seed: 33 },
    { type: 'peony', x: 1220, y: 1320, size: 300, rotate: 50, palette: 'dusty-blue', seed: 36, bloom: 0.75 },
    { type: 'ranunculus', x: 900, y: 1560, size: 160, rotate: 70, palette: 'dusty-blue', seed: 38 },
  ],
};
