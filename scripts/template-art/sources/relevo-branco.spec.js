// Branco sobre branco: papel de algodão com medalhão oval e divisores em relevo. Quase só luz e sombra.
module.exports = {
  background: '#fbfaf6',
  layers: [
    { type: 'paper', kind: 'cotton', color: '#fdfcf9', grain: 0.5 },
    { type: 'medallion-oval', x: 620, y: 485, w: 580, h: 620, style: 2, emboss: true },
    { type: 'corner-baroque', x: 60, y: 60, style: 3, size: 260, emboss: true },
    { type: 'corner-baroque', x: 1180, y: 60, style: 3, size: 260, emboss: true, mirror: true },
    { type: 'corner-baroque', x: 60, y: 1694, style: 3, size: 260, emboss: true, rotate: -90, lightRot: -90 },
    { type: 'corner-baroque', x: 1180, y: 1694, style: 3, size: 260, emboss: true, rotate: 179.9, lightRot: 179.9 },
  ],
};
