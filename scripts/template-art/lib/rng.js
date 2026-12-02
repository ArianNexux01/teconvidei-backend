// Gerador pseudo-aleatório com semente: a mesma semente dá sempre a mesma ilustração.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** rng(seed) -> { next, range(a,b), int(a,b), pick(array), jitter(v,j), chance(p), gauss() } */
function rng(seed = 1) {
  const next = mulberry32(Math.floor(seed * 7919) + 13);
  return {
    next,
    range: (a, b) => a + (b - a) * next(),
    int: (a, b) => Math.floor(a + (b - a + 1) * next()),
    pick: (list) => list[Math.floor(next() * list.length)],
    jitter: (v, j) => v + (next() * 2 - 1) * j,
    chance: (p) => next() < p,
    // distribuição aproximadamente normal (soma de uniformes), média 0 e desvio ~1
    gauss: () => (next() + next() + next() + next() - 2) * 1.7,
  };
}

module.exports = { rng };
