import { describe, test, expect } from "vitest";
import { createPRNG } from "../src/lib/prng";

describe("xorshift32 PRNG", () => {
  test("seeded PRNG produces expected first 5 values within tolerance", () => {
    const seed = "e1dddf77de27d395ea2be2ed49aa2a59bd6bf12ee8d350c16c008abd406c07e0";
    const prng = createPRNG(seed);
    const expected = [0.1106166649, 0.7625129214, 0.0439292176, 0.4578678815, 0.3438999297];
    
    for (const val of expected) {
      const generated = prng();
      expect(Math.abs(generated - val)).toBeLessThan(0.000001);
    }
  });
});
