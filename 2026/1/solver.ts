import { parseNumber, result, splitLines, sum } from '../../shared/utils'

export const solver: Solver = (inputStr) => {
  const numbers = splitLines(inputStr).map(parseNumber)

  const counts: Record<number, number> = {}

  for (const number of numbers) {
    counts[number] ??= 1
    counts[number]++;
  }

  const sortedCounts = Object.entries(counts).sort((a, b) => b[1] - a[1])
  const top3 = sortedCounts.slice(0, 3)
  const bottom3 = sortedCounts.slice(-3)

  result(1, multiplyCounts(top3))
  result(2, multiplyCounts(bottom3))
}

function multiplyCounts(counts: [string, number][]) {
  return counts.map(a => parseNumber(a[0])).reduce(((cur, next) => cur * next))
}