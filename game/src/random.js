// A small seeded random number generator (mulberry32): the same seed always
// carves the same labyrinth, which makes screenshot scenes repeatable and lets
// a player share a maze by its seed number.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, bound). */
export function randomInt(random, bound) {
  return Math.floor(random() * bound);
}

/** Fisher-Yates shuffle in place, driven by the seeded generator. */
export function shuffle(random, list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = randomInt(random, i + 1);
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

/** One element of a non-empty list, chosen by the seeded generator. */
export function pick(random, list) {
  return list[randomInt(random, list.length)];
}

/** A fresh seed for a new maze when the player asks for one (N key). */
export function freshSeed() {
  return Math.floor(Math.random() * 4294967296);
}
