// Palmas, eucalipto e hibiscos coral em cantos opostos; papel creme quente.
module.exports = {
  background: '#fbf3e4',
  layers: [
    { type: 'paper', kind: 'cream', seed: 4, grain: 0.6 },
    { type: 'wash', x: -120, y: -100, w: 860, h: 700, palette: 'coral', seed: 4, opacity: 0.3 },
    { type: 'wash', x: 640, y: 1220, w: 760, h: 640, palette: 'sage', seed: 6, opacity: 0.45 },
    // canto superior esquerdo
    { type: 'palm', x: -40, y: -30, size: 940, rotate: 122, palette: 'emerald', seed: 3 },
    { type: 'palm', x: 20, y: -40, size: 760, rotate: 150, palette: 'emerald', seed: 7 },
    { type: 'palm', x: -50, y: 300, size: 600, rotate: 78, palette: 'emerald', seed: 8 },
    { type: 'eucalyptus', x: -40, y: 460, size: 520, rotate: 92, palette: 'sage', seed: 9, curve: 0.3 },
    { type: 'eucalyptus', x: 60, y: -50, size: 640, rotate: 140, palette: 'sage', seed: 10, curve: -0.3 },
    { type: 'laurel', x: 20, y: 120, size: 500, rotate: 112, palette: 'emerald', seed: 12 },
    { type: 'hibiscus', x: 150, y: 170, size: 430, rotate: -18, palette: 'coral', seed: 11 },
    { type: 'hibiscus', x: 460, y: 30, size: 270, rotate: 30, palette: 'coral', seed: 15 },
    { type: 'hibiscus', x: 40, y: 540, size: 290, rotate: 70, palette: 'coral', seed: 19 },
    { type: 'hibiscus', x: 330, y: 380, size: 180, rotate: -60, palette: 'coral', seed: 41, bloom: 0.7 },
    // canto inferior direito
    { type: 'palm', x: 1280, y: 1790, size: 940, rotate: -56, palette: 'emerald', seed: 21 },
    { type: 'palm', x: 1230, y: 1800, size: 740, rotate: -24, palette: 'emerald', seed: 24 },
    { type: 'palm', x: 1290, y: 1500, size: 560, rotate: -100, palette: 'emerald', seed: 28 },
    { type: 'eucalyptus', x: 1290, y: 1380, size: 520, rotate: -96, palette: 'sage', seed: 22, curve: 0.3 },
    { type: 'eucalyptus', x: 1200, y: 1800, size: 620, rotate: -40, palette: 'sage', seed: 23, curve: -0.3 },
    { type: 'laurel', x: 1230, y: 1700, size: 500, rotate: -70, palette: 'emerald', seed: 26 },
    { type: 'hibiscus', x: 1100, y: 1600, size: 420, rotate: 20, palette: 'coral', seed: 31 },
    { type: 'hibiscus', x: 820, y: 1730, size: 270, rotate: -40, palette: 'coral', seed: 34 },
    { type: 'hibiscus', x: 1210, y: 1320, size: 280, rotate: 50, palette: 'coral', seed: 37 },
    { type: 'hibiscus', x: 900, y: 1500, size: 170, rotate: 10, palette: 'coral', seed: 42, bloom: 0.7 },
  ],
};
