import { confidenceScore, hotScore } from '../src/common/ranking';

describe('Ranking', () => {
  it('ranks a newer post above an older one with the same score', () => {
    const now = new Date();
    const older = new Date(now.getTime() - 12 * 3600_000);
    expect(hotScore(10, now)).toBeGreaterThan(hotScore(10, older));
  });

  it('ranks a higher score above a lower one at the same age', () => {
    const now = new Date();
    expect(hotScore(100, now)).toBeGreaterThan(hotScore(10, now));
  });

  it('lets age eventually outweigh a modest score advantage', () => {
    const now = new Date();
    const twoDaysOld = new Date(now.getTime() - 48 * 3600_000);
    expect(hotScore(5, now)).toBeGreaterThan(hotScore(500, twoDaysOld));
  });

  it('treats a heavily downvoted post as worse than an unvoted one', () => {
    const now = new Date();
    expect(hotScore(-50, now)).toBeLessThan(hotScore(0, now));
  });

  it('discounts a small sample in the confidence score', () => {
    expect(confidenceScore(1, 0)).toBeLessThan(confidenceScore(100, 0));
    expect(confidenceScore(0, 0)).toBe(0);
    expect(confidenceScore(10, 10)).toBeLessThan(confidenceScore(20, 0));
  });
});
