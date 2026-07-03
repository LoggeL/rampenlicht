// Deterministischer, immutabler PRNG (mulberry32).
// Der RNG-Zustand lebt im GameState – kein Math.random in der Engine.

export type RngState = number;

export function rngSeed(seed: number): RngState {
  return seed >>> 0;
}

/** Liefert [Zufallszahl in [0,1), neuer Zustand] */
export function rngNext(state: RngState): [number, RngState] {
  let a = (state + 0x6d2b79f5) >>> 0;
  const next = a;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, next];
}

/** Ganzzahl in [0, maxExclusive) */
export function rngInt(state: RngState, maxExclusive: number): [number, RngState] {
  const [v, next] = rngNext(state);
  return [Math.floor(v * maxExclusive), next];
}

/** Fisher-Yates, liefert neues Array */
export function rngShuffle<T>(arr: readonly T[], state: RngState): [T[], RngState] {
  const out = [...arr];
  let s = state;
  for (let i = out.length - 1; i > 0; i--) {
    const [j, next] = rngInt(s, i + 1);
    s = next;
    [out[i], out[j]] = [out[j], out[i]];
  }
  return [out, s];
}
