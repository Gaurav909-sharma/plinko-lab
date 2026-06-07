import { createPRNG } from "./prng";
import { sha256 } from "./hash";

export interface PathStep {
  row: number;
  pos: number; // position before choice
  dir: "L" | "R";
  posAfter: number;
}

export interface PlinkoEngineResult {
  pegMap: number[][]; // left bias arrays for each row
  pegMapHash: string;
  path: PathStep[];
  binIndex: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function runPlinkoEngine(
  combinedSeed: string,
  dropColumn: number,
  rows = 12
): PlinkoEngineResult {
  const rand = createPRNG(combinedSeed);
  
  // 2. Generate pegMap: rows arrays, row r has r+1 pegs
  const pegMap: number[][] = [];
  for (let r = 0; r < rows; r++) {
    const rowPegsCount = r + 1;
    const rowBiases: number[] = [];
    for (let p = 0; p < rowPegsCount; p++) {
      const leftBias = parseFloat((0.5 + (rand() - 0.5) * 0.2).toFixed(6));
      rowBiases.push(leftBias);
    }
    pegMap.push(rowBiases);
  }
  
  // 3. pegMapHash = sha256(JSON.stringify(pegMap))
  const pegMapHash = sha256(JSON.stringify(pegMap));
  
  // 4. adj = (dropColumn - Math.floor(rows/2)) * 0.01
  const adj = (dropColumn - Math.floor(rows / 2)) * 0.01;
  
  // 5. Simulate
  let pos = 0;
  const path: PathStep[] = [];
  for (let r = 0; r < rows; r++) {
    const pegIndex = Math.min(pos, r);
    const biasPrime = clamp(pegMap[r][pegIndex] + adj, 0, 1);
    const rnd = rand();
    
    let dir: "L" | "R";
    const posBefore = pos;
    if (rnd < biasPrime) {
      dir = "L";
    } else {
      dir = "R";
      pos++;
    }
    
    path.push({
      row: r,
      pos: posBefore,
      dir,
      posAfter: pos,
    });
  }
  
  return {
    pegMap,
    pegMapHash,
    path,
    binIndex: pos,
  };
}
