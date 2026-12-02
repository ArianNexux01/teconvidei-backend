// Preto e ouro: quatro cantos barrocos, medalhão oval a emoldurar os nomes e filigrana a separar blocos.
module.exports = {
  background: '#0c0c0c',
  layers: [
    { type: 'paper', kind: 'linen', color: '#0e0e0e', grain: 0.6 },
    { type: 'vignette', color: '#000000', strength: 0.5, size: 0.7 },
    { type: 'arch-frame', x: 620, y: 877, w: 1100, h: 1500, closed: true },
    { type: 'corner-baroque', x: 40, y: 40, style: 1, size: 340 },
    { type: 'corner-baroque', x: 1200, y: 40, style: 1, size: 340, flip: true },
    { type: 'corner-baroque', x: 40, y: 1714, style: 1, size: 260, rotate: -90 },
    { type: 'corner-baroque', x: 1200, y: 1714, style: 1, size: 260, rotate: 180 },
    { type: 'medallion-oval', x: 620, y: 485, w: 580, h: 620, style: 1 },
    { type: 'filigree-divider', x: 620, y: 1074, w: 640, scale: 0.8 },
  ],
};
