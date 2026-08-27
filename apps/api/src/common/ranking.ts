const EPOCH = Date.UTC(2025, 0, 1) / 1000;

/**
 * Time-decayed "hot" rank. Score dominates early, age wins eventually —
 * 45000s (~12.5h) is the half-life that keeps a Saudi-timezone feed moving
 * across a full day without burying the previous evening's discussion.
 */
export function hotScore(score: number, createdAt: Date): number {
  const order = Math.log10(Math.max(Math.abs(score), 1));
  const sign = score > 0 ? 1 : score < 0 ? -1 : 0;
  const seconds = createdAt.getTime() / 1000 - EPOCH;
  return Number((sign * order + seconds / 45000).toFixed(7));
}

/** Wilson-ish confidence used for "top" within a window; simple and stable. */
export function confidenceScore(ups: number, downs: number): number {
  const n = ups + downs;
  if (n === 0) return 0;
  const z = 1.281551565545;
  const p = ups / n;
  const left = p + (z * z) / (2 * n);
  const right = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return Number(((left - right) / (1 + (z * z) / n)).toFixed(7));
}
