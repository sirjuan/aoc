import { result, splitLines } from '../../shared/utils'

// Stuck? PATTERNS.md maps puzzle wording to techniques; snippets start with aoc- (aoc-bfs, aoc-memo, ...)

export const solver: Solver = (inputStr) => {
  const input = parse(inputStr)
  result(1, part1(input))
  // result(2, part2(input))
}

function parse(inputStr: string) {
  return splitLines(inputStr)
}

function part1(input: Input) {
  return 0
}

function part2(input: Input) {
  return 0
}

type Input = ReturnType<typeof parse>
