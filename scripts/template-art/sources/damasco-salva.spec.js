// Padrão ornamental verde-salva a rodear um medalhão oval em marfim, com moldura verde
module.exports = {
  "background": "#dfe7d2",
  "layers": [
    {
      "type": "paper",
      "kind": "linen",
      "color": "#dfe7d2",
      "grain": 0.4,
      "seed": 4
    },
    {
      "type": "pattern-damask",
      "x": 0,
      "y": 0,
      "w": 1240,
      "h": 1754,
      "tile": 1.1,
      "color": "#8fa87f",
      "opacity": 0.9
    },
    {
      "type": "vignette",
      "color": "#51644a",
      "strength": 0.25,
      "size": 0.8
    }
  ]
};
