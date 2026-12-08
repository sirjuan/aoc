import { parseNumberFromStr, result, splitLines } from '../../shared/utils'

export const solver: Solver = (inputStr) => {
  result(1, part1(inputStr))
  result(2, part2(inputStr))
}

function part2(inputStr: string) {
  const OFFSET = 100000000000000

  let { seed, start, end } = parseInput(inputStr, OFFSET)

  let result = ''

  for (let i = start; i < end; i++) {
    result += seed[findIndex(i, seed.length)]
  }

  return result
}

function part1(inputStr: string) {
  let { seed, start, end } = parseInput(inputStr)

  let index = 0
  let length = 1

  while (seed.length < end) {
    for (let i = index + length - 1; i >= index; i--) {
      seed += seed[i]
    }

    index++
    length++
  }

  return seed.slice(start, end)
}

function findIndex(index: number, seedLength: number) {
  while (index >= seedLength) {
    let length = seedLength
    let step = 0

    while (length <= index) {
      step++
      length += step
    }

    index = step - 1 + (length - 1 - index)
  }

  return index
}

function parseInput(inputStr: string, offset = 0) {
  const [seedStr, startStr, lengthStr] = splitLines(inputStr)
  const start = parseNumberFromStr(startStr) - 1 + offset
  const length = parseNumberFromStr(lengthStr)
  const end = start + length
  return { seed: seedStr.split(': ')[1], start, end, length }
}
