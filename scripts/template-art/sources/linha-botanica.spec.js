// Botânica a traço fino em verde-oliva: um canto (superior esquerdo) e a margem esquerda. Pouco no resto: galeria.
const ink = '#6f7553';
const warm = '#8a8070';
const paper = '#faf6ee';
module.exports = {
  background: paper,
  layers: [
    { type: 'paper', kind: 'cotton', color: '#fdfaf3', grain: 0.5, seed: 5 },
    // margem esquerda: ramos longos a subir
    { type: 'line-branch', x: 70, y: 1790, size: 1150, rotate: 6, color: ink, strokeWidth: 1.5, seed: 4, curve: 0.25 },
    { type: 'line-branch', x: 150, y: 1800, size: 700, rotate: 17, color: warm, strokeWidth: 1.3, seed: 9, curve: -0.3 },
    { type: 'line-sprig', x: 40, y: 1500, size: 380, rotate: 40, color: ink, strokeWidth: 1.3, seed: 12 },
    // canto superior esquerdo
    { type: 'line-wreath', x: 110, y: 150, size: 660, rotate: 14, color: ink, strokeWidth: 1.4, seed: 7, paper, flowers: 5 },
    { type: 'line-branch', x: -30, y: 520, size: 620, rotate: 104, color: warm, strokeWidth: 1.3, seed: 15, curve: 0.3 },
    { type: 'line-flower', x: 240, y: 330, size: 250, rotate: -15, color: ink, strokeWidth: 1.5, seed: 21, paper },
    { type: 'line-flower', x: 80, y: 470, size: 170, rotate: 25, color: warm, strokeWidth: 1.4, seed: 23, paper },
    // eco discreto no canto inferior direito
    { type: 'line-branch', x: 1250, y: 1790, size: 560, rotate: -22, color: warm, strokeWidth: 1.3, seed: 31, curve: 0.3 },
    { type: 'line-sprig', x: 1190, y: 1760, size: 300, rotate: -8, color: ink, strokeWidth: 1.3, seed: 33 },
  ],
};
