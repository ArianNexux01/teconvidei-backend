// Parte de baixo do convite (a parte de cima é o bloco terracota em CSS): papel creme, mancha e ramos a traço.
module.exports = {
  background: '#f4e9dc',
  layers: [
    { type: 'paper', kind: 'cream', seed: 7, grain: 0.7 },
    { type: 'wash', x: -200, y: 1000, w: 900, h: 800, palette: 'terracotta', seed: 12, opacity: 0.2 },
    { type: 'wash', x: 760, y: 1050, w: 700, h: 700, palette: 'terracotta', seed: 15, opacity: 0.15 },
    { type: 'line-branch', x: 40, y: 1790, size: 430, rotate: 10, color: '#a8472a', strokeWidth: 2, seed: 4 },
    { type: 'line-branch', x: 1210, y: 1790, size: 400, rotate: -12, color: '#a8472a', strokeWidth: 2, seed: 9, curve: -0.3 },
    { type: 'line-sprig', x: 150, y: 1800, size: 300, rotate: 30, color: '#a8472a', strokeWidth: 1.6, seed: 2 },
  ],
};
