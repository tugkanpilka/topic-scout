import { oneLine } from './text';

// cyrb53 (public domain, by bryc): a fast 53-bit string hash. Not for
// security; only to tell a paragraph's words apart. It is synchronous and
// needs no crypto API, so it runs the same everywhere.
const SEED_A = 0xdeadbeef;
const SEED_B = 0x41c6ce57;
const MIX_A = 2654435761;
const MIX_B = 1597334677;
const FINAL_A = 2246822507;
const FINAL_B = 3266489909;
const HIGH_BITS = 0x1fffff;
const TWO_TO_32 = 4294967296;
const HEX = 16;
/** Hex digits a fingerprint has: 53 bits fit in 14. */
export const FINGERPRINT_LENGTH = 14;

/**
 * A short id for a paragraph's words. White space does not count, so a
 * paragraph re-wrapped keeps its id; any other change gives a new one.
 */
export function fingerprint(text: string): string {
  const words = oneLine(text);
  let a = SEED_A;
  let b = SEED_B;
  for (let index = 0; index < words.length; index++) {
    const code = words.charCodeAt(index);
    a = Math.imul(a ^ code, MIX_A);
    b = Math.imul(b ^ code, MIX_B);
  }
  return finish(a, b);
}

function finish(a: number, b: number): string {
  const high = Math.imul(b ^ (b >>> 16), FINAL_A) ^ Math.imul(a ^ (a >>> 13), FINAL_B);
  const low = Math.imul(a ^ (a >>> 16), FINAL_A) ^ Math.imul(b ^ (b >>> 13), FINAL_B);
  const value = TWO_TO_32 * (HIGH_BITS & high) + (low >>> 0);
  return value.toString(HEX).padStart(FINGERPRINT_LENGTH, '0');
}
