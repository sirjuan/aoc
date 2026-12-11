/** Inclusive integer range: [lo, hi] contains lo, lo + 1, ..., hi. */
export type IntRange = [lo: number, hi: number]

/** How many integers the range contains. */
export function size([lo, hi]: IntRange) {
  return hi - lo + 1
}

/** How many integers the ranges contain together (assumes no overlap, e.g. after merge). */
export function count(ranges: IntRange[]) {
  return ranges.reduce((total, range) => total + size(range), 0)
}

/**
 * Cuts the range by the condition `value < y` or `value > y`.
 * `match` is the part where the condition holds, `rest` the part where it doesn't; either may be null.
 */
export function split([lo, hi]: IntRange, op: '<' | '>', y: number) {
  // first value of the upper part
  const cut = op === '<' ? y : y + 1
  const lower = lo < cut ? ([lo, Math.min(hi, cut - 1)] as IntRange) : null
  const upper = hi >= cut ? ([Math.max(lo, cut), hi] as IntRange) : null
  return op === '<' ? { match: lower, rest: upper } : { match: upper, rest: lower }
}

/** Every value v becomes v + d. */
export function shift([lo, hi]: IntRange, d: number): IntRange {
  return [lo + d, hi + d]
}

/** Every value v becomes x - v; the ends swap. */
export function reflect([lo, hi]: IntRange, x: number): IntRange {
  return [x - hi, x - lo]
}

/** Sorts and joins overlapping or touching ranges. Doesn't modify the input. */
export function merge(ranges: IntRange[]): IntRange[] {
  const sorted = ranges.toSorted(([a], [b]) => a - b)
  const merged: IntRange[] = []
  for (const [lo, hi] of sorted) {
    const last = merged.at(-1)
    if (last && lo <= last[1] + 1) last[1] = Math.max(last[1], hi)
    else merged.push([lo, hi])
  }
  return merged
}
