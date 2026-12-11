// Seeded randomness for When the Mountain Calls. One small generator (mulberry32)
// plus the helpers the world builder uses, so the same seed always builds the same pass.
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] inclusive. */
export function randInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** One element of `items`, uniformly. */
export function randPick(random, items) {
  return items[Math.floor(random() * items.length)];
}

/** A new array with `items` shuffled (Fisher-Yates). */
export function randShuffle(random, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/** True with probability `p`. */
export function randChance(random, p) {
  return random() < p;
}
