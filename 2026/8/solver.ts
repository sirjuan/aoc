import { parseNumberFromStr, result, splitLines } from '../../shared/utils'

export const solver: Solver = (inputStr) => {
  result(1, part1(inputStr))
  result(2, part2(inputStr))
}

function part2(inputStr: string) {
  const OFFSET = 100000000000000

  let { seed, start, last } = parseInput(inputStr, OFFSET)

  let result = ''

  for (let position = start; position <= last; position++) {
    result += seed[backtrackPosition(position, seed.length) - 1]
  }

  return result
}

function part1(inputStr: string) {
  let { seed, start, last } = parseInput(inputStr)

  let index = 0
  let length = 1

  while (seed.length < last) {
    for (let i = index + length - 1; i >= index; i--) {
      seed += seed[i]
    }

    index++
    length++
  }

  return seed.slice(start - 1, last)
}

function backtrackPosition(position: number, seedLength: number) {
  // Follow copies back until the letter is in the seed
  while (position > seedLength) {
    let length = seedLength
    let step = 0

    // Which step added this letter and how long is the string after that step?
    while (length < position) {
      step++
      length += step
    }

    // Which letter is this a copy of? The step copied its letters in reverse order.
    const firstCopied = step // step N copies starting from the Nth letter
    const fromEnd = length - position // 0 = last letter added, 1 = second to last, …
    position = firstCopied + fromEnd
  }

  // Position of the original letter in the seed
  return position
}

function parseInput(inputStr: string, offset = 0) {
  const [seedStr, startStr, lengthStr] = splitLines(inputStr)
  const start = parseNumberFromStr(startStr) + offset
  const last = start + parseNumberFromStr(lengthStr) - 1
  return { seed: seedStr.split(': ')[1], start, last }
}
