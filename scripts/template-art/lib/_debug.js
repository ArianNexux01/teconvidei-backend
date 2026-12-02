// Primitivas de teste e exemplo de como escrever um módulo: serve para confirmar que o compositor funciona.
const catalog = {
  'debug-circle': {
    defaults: { size: 200, color: '#c96' },
    preview: { w: 300, h: 300, bg: '#fbf6f1' },
    draw(ctx, { size, color }) {
      const grad = ctx.id('dbg');
      ctx.def(
        `<radialGradient id="${grad}"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="${color}"/></radialGradient>`,
      );
      return `<circle r="${size / 2}" fill="url(#${grad})"/>`;
    },
  },
};

module.exports = { catalog };
