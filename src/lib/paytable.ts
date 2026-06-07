export const paytable: Record<number, number> = {
  0: 16.0,
  1: 9.0,
  2: 4.0,
  3: 2.0,
  4: 1.5,
  5: 1.2,
  6: 1.0,
  7: 1.2,
  8: 1.5,
  9: 2.0,
  10: 4.0,
  11: 9.0,
  12: 16.0
};

export function getPayoutMultiplier(binIndex: number): number {
  return paytable[binIndex] ?? 1.0;
}
