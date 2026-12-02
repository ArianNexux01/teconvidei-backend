// Faixas geométricas originais em terracota, ocre, índigo e verde-floresta: topo, fundo e colunas laterais.
const TERRA = '#b5482a', INDIGO = '#1f2f5c', OCRE = '#e0a83a', FLOR = '#2b5a3f', CREME = '#f3e6cc';
const side = { type: 'pattern-geometric', w: 1429, h: 62, palette: [INDIGO, OCRE, TERRA, FLOR, CREME], tile: 0.9, bands: ['tri', 'line', 'dots', 'line', 'tri'], y: 175, rotate: 90 };
module.exports = {
  background: CREME,
  layers: [
    { type: 'paper', kind: 'cream', seed: 5, grain: 0.8 },
    { ...side, x: 62 },
    { ...side, x: 1240 },
    { type: 'pattern-geometric', w: 1240, h: 178, x: 0, y: 0, palette: [TERRA, INDIGO, OCRE, FLOR, CREME], tile: 1.0, bands: ['line', 'tri', 'diam', 'tri', 'line'] },
    { type: 'pattern-geometric', w: 1240, h: 150, x: 0, y: 1604, palette: [FLOR, TERRA, OCRE, INDIGO, CREME], tile: 1.0, bands: ['line', 'tri', 'diam', 'tri', 'line'] },
  ],
};
