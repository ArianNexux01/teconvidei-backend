// Esmeralda profundo e ouro: mandala dourada recortada no topo e no fundo, damasco muito subtil ao fundo.
module.exports = {
  background: '#0a3b30',
  layers: [
    { type: 'paper', kind: 'linen', color: '#0a3b30', grain: 0.5 },
    { type: 'pattern-damask', x: 0, y: 0, w: 1240, h: 1754, tile: 1, color: '#12503f', opacity: 0.7 },
    { type: 'vignette', color: '#021a14', strength: 0.55, size: 0.75 },
    { type: 'mandala', x: 620, y: 40, size: 1060, petals: 16, rings: 6 },
    { type: 'mandala', x: 620, y: 1790, size: 720, petals: 14, rings: 5 },
  ],
};
