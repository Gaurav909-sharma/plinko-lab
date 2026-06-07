import { sha256 as jsSha256 } from "js-sha256";

export function sha256(input: string): string {
  return jsSha256(input);
}

export function makeCommit(serverSeed: string, nonce: string): string {
  return sha256(`${serverSeed}:${nonce}`);
}

export function makeCombinedSeed(serverSeed: string, clientSeed: string, nonce: string): string {
  return sha256(`${serverSeed}:${clientSeed}:${nonce}`);
}
