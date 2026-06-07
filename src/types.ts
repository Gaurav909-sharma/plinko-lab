export interface Round {
  id: string;
  createdAt: string;
  status: "CREATED" | "STARTED" | "REVEALED";
  nonce: string;
  commitHex: string;
  serverSeed: string | null;
  clientSeed: string;
  combinedSeed: string;
  pegMapHash: string;
  rows: number;
  dropColumn: number;
  binIndex: number;
  payoutMultiplier: number;
  betCents: number;
  pathJson: string;
  revealedAt: string | null;
}

export interface PathStep {
  row: number;
  pos: number;
  dir: "L" | "R";
  posAfter: number;
}
