import { describe, expect, it } from 'bun:test';
import { hasValidProof } from '../src/http/session-proof';

const PROOF = 'q3Xk9vYw2mTt0aBcDeFgHiJkLmNoPqRsTuVwXyZ0123';

describe('hasValidProof', () => {
  it('should accept the same value', () => {
    expect(hasValidProof(PROOF, PROOF)).toBe(true);
  });

  it.each([
    ['another value of the same length', PROOF.replace('q', 'r')],
    ['a prefix', PROOF.slice(0, 20)],
    ['a longer value', `${PROOF}x`],
    ['an empty value', ''],
    ['whitespace', ' '],
    ['the value with surrounding whitespace', ` ${PROOF} `],
  ])('should reject %s', (_case, provided) => {
    expect(hasValidProof(PROOF, provided)).toBe(false);
  });

  it('should reject a missing header', () => {
    expect(hasValidProof(PROOF, undefined)).toBe(false);
  });

  it('should reject when the session has no proof to compare with', () => {
    expect(hasValidProof('', '')).toBe(false);
  });
});
