import { describe, test, expect } from "vitest";
import { runPlinkoEngine } from "../src/lib/engine";
import { makeCombinedSeed } from "../src/lib/hash";

describe("Plinko Simulation Engine", () => {
  const serverSeed = "b2a5f3f32a4d9c6ee7a8c1d33456677890abcdeffedcba0987654321ffeeddcc";
  const clientSeed = "candidate-hello";
  const nonce = "42";
  const combinedSeed = makeCombinedSeed(serverSeed, clientSeed, nonce);

  test("Test vector inputs with dropColumn=6 leads to binIndex === 6", () => {
    const result = runPlinkoEngine(combinedSeed, 6);
    expect(result.binIndex).toBe(6);
  });

  test("Running Plinko engine twice with identical parameters is fully deterministic", () => {
    const result1 = runPlinkoEngine(combinedSeed, 6);
    const result2 = runPlinkoEngine(combinedSeed, 6);
    
    expect(result1.binIndex).toBe(result2.binIndex);
    expect(result1.pegMapHash).toBe(result2.pegMapHash);
    expect(result1.path).toEqual(result2.path);
    expect(result1.pegMap).toEqual(result2.pegMap);
  });

  test("pegMapHash is a 64-character lowercase hexadecimal hash", () => {
    const result = runPlinkoEngine(combinedSeed, 4);
    expect(result.pegMapHash).toMatch(/^[a-f0-9]{64}$/);
  });
});
