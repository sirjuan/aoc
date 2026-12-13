/**
 * Caches a function's results by its arguments (compared as JSON), for recursion that keeps
 * asking the same question: counting arrangements, paths through a DAG, splitting stones.
 * Cached falsy results (0, '', false) count as hits too.
 */
export function memoize<Params extends unknown[], Output>(fn: (...args: Params) => Output) {
  const cache = new Map<string, Output>()
  return (...args: Params): Output => {
    const key = JSON.stringify(args)
    if (cache.has(key)) return cache.get(key)!
    const result = fn(...args)
    cache.set(key, result)
    return result
  }
}

/** Same as memoize. */
export const memo = memoize
