export function createPRNG(seedHex: string): () => number {
  const first8Chars = seedHex.substring(0, 8);
  let state = parseInt(first8Chars, 16) >>> 0;
  if (state === 0) {
    state = 1; // xorshift32 initial state must be non-zero
  }

  return () => {
    state ^= (state << 13);
    state ^= (state >>> 17);
    state ^= (state << 5);
    state = state >>> 0;
    return state / 4294967296;
  };
}
