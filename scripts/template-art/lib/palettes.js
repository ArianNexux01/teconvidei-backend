// Paletas nomeadas. Cada lista vai do tom mais claro ao mais escuro.
//   petals: pétalas (claro -> escuro)     center: miolo / estames
//   leaf:   folhagem (claro -> escuro)    accent: destaque (ouro, bagas, ...)
//   ink:    cor de traço fino / texto     paper:  fundo sugerido
const palettes = {
  blush: {
    petals: ['#fdeeee', '#f9d3d6', '#f2b3bb', '#e48c9b', '#c9667c'],
    center: ['#f6d68a', '#e3a94b', '#b97a2c'],
    leaf: ['#d9e6cf', '#a9c496', '#7a9f6b', '#4f7a4a'],
    accent: '#c9a24b',
    ink: '#6b4a4f',
    paper: '#fbf6f1',
  },
  burgundy: {
    petals: ['#e9c9c9', '#c98b93', '#a14656', '#7a2338', '#4f1224'],
    center: ['#f1d49a', '#c99a4a', '#8a5a1f'],
    leaf: ['#9db28a', '#6d8a5e', '#466040', '#2c4228'],
    accent: '#d4af6a',
    ink: '#f3e3d0',
    paper: '#3b0f1c',
  },
  navy: {
    petals: ['#eef1f8', '#c9d3ea', '#8ea3cf', '#5470a8', '#2d4378'],
    center: ['#f3e0a8', '#d9b565', '#a07c2f'],
    leaf: ['#b9cdb4', '#86a783', '#5a7f5a', '#365a3c'],
    accent: '#d9b565',
    ink: '#f4ecd8',
    paper: '#0f1b3d',
  },
  sage: {
    petals: ['#f4f7ef', '#dfe8d3', '#bccfa8', '#93b07f', '#6b8e5a'],
    center: ['#f5e2a1', '#d9b865', '#a98338'],
    leaf: ['#d3e0c6', '#a3bd8f', '#74935f', '#4a6d3f'],
    accent: '#b99a4b',
    ink: '#4a5b45',
    paper: '#f6f5ee',
  },
  terracotta: {
    petals: ['#fbe9dd', '#f2c5a6', '#e39b73', '#c8693f', '#9a4425'],
    center: ['#f6dc9a', '#dba24c', '#a86f25'],
    leaf: ['#d6d9b5', '#a8b17f', '#7a8a55', '#556838'],
    accent: '#c8693f',
    ink: '#6e3a24',
    paper: '#f7ebe0',
  },
  'dusty-blue': {
    petals: ['#f3f6fa', '#d6e1ee', '#a9bfd8', '#7b99bd', '#52749f'],
    center: ['#f1e3b5', '#d8bb72', '#a88a3d'],
    leaf: ['#cfdccb', '#9fb79b', '#6f8f6d', '#486a4c'],
    accent: '#c9a96a',
    ink: '#40546f',
    paper: '#f4f7fb',
  },
  lavender: {
    petals: ['#f6f1fb', '#e3d6f2', '#c7aee3', '#a384cc', '#7a58ab'],
    center: ['#f3e6a7', '#d8bd63', '#a8883a'],
    leaf: ['#d3e2c7', '#a7c192', '#76975f', '#4d703e'],
    accent: '#c9a54b',
    ink: '#5a4672',
    paper: '#f9f6fc',
  },
  'mustard-gold': {
    petals: ['#fdf3cf', '#f6dd88', '#e9bf47', '#c99a1f', '#9a7010'],
    center: ['#8a5a1f', '#5e3a10', '#3a2208'],
    leaf: ['#cfd69b', '#a3ae66', '#76843f', '#4f5e27'],
    accent: '#c99a1f',
    ink: '#5b4210',
    paper: '#fbf6e6',
  },
  'ivory-gold': {
    petals: ['#fffdf8', '#f7efe0', '#ead9bd', '#d8bf94', '#bfa06d'],
    center: ['#f1dc9c', '#d4b165', '#a07f35'],
    leaf: ['#d9dcc0', '#b0b88f', '#8a9568', '#646f46'],
    accent: '#c9a24b',
    ink: '#6e5a35',
    paper: '#fbf8f0',
  },
  emerald: {
    petals: ['#e4f1ea', '#b4d9c6', '#6fb394', '#2f8a68', '#0f5e47'],
    center: ['#f1dc9c', '#d4b165', '#a07f35'],
    leaf: ['#8fb89c', '#5a9272', '#2f6b50', '#164a37'],
    accent: '#d4b165',
    ink: '#f1e8d0',
    paper: '#0d3b30',
  },
  coral: {
    petals: ['#fff0e8', '#ffcdb8', '#fb9b80', '#ee6b52', '#c94430'],
    center: ['#f9e39b', '#e8b64b', '#b6842a'],
    leaf: ['#b8d8a4', '#7fb56e', '#4d9150', '#2d6b3b'],
    accent: '#ee6b52',
    ink: '#7a2f22',
    paper: '#fff8ef',
  },
  'black-gold': {
    petals: ['#f6e7b4', '#e4c46c', '#c9a24b', '#a07a2a', '#6e5016'],
    center: ['#f6e7b4', '#c9a24b', '#8a6a22'],
    leaf: ['#e4c46c', '#c9a24b', '#a07a2a', '#6e5016'],
    accent: '#d4af37',
    ink: '#e8cf86',
    paper: '#101010',
  },
};

function palette(name) {
  const p = palettes[name];
  if (!p) throw new Error(`Paleta desconhecida: ${name}. Disponíveis: ${Object.keys(palettes).join(', ')}`);
  return p;
}

module.exports = { palettes, palette };
