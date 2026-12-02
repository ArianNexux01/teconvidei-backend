// Gala bordeaux e ouro: peónias e ranúnculos em cantos opostos, cantos barrocos e medalhão oval central.
module.exports = {
  background: '#3b0f1c',
  layers: [
    { type: 'paper', kind: 'cream', color: '#3a0e1b', grain: 0.8, seed: 5 },
    { type: 'pattern-damask', color: '#5a1a2b', tile: 1, opacity: 0.35 },
    { type: 'vignette', color: '#10030a', strength: 0.55, size: 0.7 },
    // topo esquerdo
    { type: 'fern', x: -30, y: 540, size: 470, rotate: 62, palette: 'burgundy', seed: 4 },
    { type: 'eucalyptus', x: 20, y: -40, size: 640, rotate: 150, palette: 'burgundy', seed: 6 },
    { type: 'peony', x: 120, y: 140, size: 460, rotate: -15, palette: 'burgundy', seed: 11 },
    { type: 'ranunculus', x: 440, y: 40, size: 270, rotate: 20, palette: 'burgundy', seed: 13 },
    { type: 'ranunculus', x: 30, y: 500, size: 280, rotate: 40, palette: 'burgundy', seed: 15 },
    // fundo direito
    { type: 'fern', x: 1270, y: 1380, size: 640, rotate: -70, palette: 'burgundy', seed: 24 },
    { type: 'eucalyptus', x: 1250, y: 1800, size: 700, rotate: -35, palette: 'burgundy', seed: 26 },
    { type: 'peony', x: 1110, y: 1600, size: 480, rotate: 18, palette: 'burgundy', seed: 31 },
    { type: 'ranunculus', x: 800, y: 1740, size: 270, rotate: -20, palette: 'burgundy', seed: 33 },
    { type: 'ranunculus', x: 1230, y: 1290, size: 260, rotate: 30, palette: 'burgundy', seed: 35 },
    // cantos barrocos dourados
    { type: 'corner-baroque', x: 0, y: 0, size: 300, style: 1, fill: 'gold', rotate: 0 },
    { type: 'corner-baroque', x: 1240, y: 0, size: 300, style: 1, fill: 'gold', rotate: 90 },
    { type: 'corner-baroque', x: 0, y: 1754, size: 300, style: 1, fill: 'gold', rotate: -90 },
    { type: 'corner-baroque', x: 1240, y: 1754, size: 300, style: 1, fill: 'gold', rotate: 180 },
    // medalhão
    // acentos laterais
    { type: 'eucalyptus', x: -30, y: 1300, size: 520, rotate: 75, palette: 'burgundy', seed: 41 },
    { type: 'peony', x: -50, y: 1250, size: 330, rotate: 30, palette: 'burgundy', seed: 43, bloom: 0.8 },
    { type: 'eucalyptus', x: 1270, y: 640, size: 480, rotate: -80, palette: 'burgundy', seed: 45 },
    { type: 'ranunculus', x: 1230, y: 600, size: 250, rotate: 10, palette: 'burgundy', seed: 47 },
    { type: 'medallion-oval', x: 620, y: 485, w: 600, h: 620, style: 1, fill: 'gold' },
  ],
};
