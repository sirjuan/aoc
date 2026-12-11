import { parseNumber, result, splitLines } from '../../shared/utils'
import * as Range from '../../shared/ranges'

export const solver: Solver = (inputStr) => {
  const ops = splitLines(inputStr).map(parseOp)
  const part1EvalVal = part1Eval(inputStr)
  const part1OpsVal = part1Ops(ops)
  if (part1EvalVal !== part1OpsVal) {
    throw new Error("Part 1 results don't match")
  }
  result(1, part1EvalVal)
  result(2, part2(ops))
}

function part1Eval(inputStr: string) {
  const instructions = splitLines(inputStr).map((line) => {
    const [instruction, condition = ''] = line.split(' = ')[1].split(' if ')
    return { instruction, condition }
  })
  let acc = 2026
  for (const instruction of instructions) {
    if (!instruction.condition || eval(instruction.condition)) {
      acc = eval(instruction.instruction)
    }
  }
  return acc
}

type Comparator = '<' | '>'

type Cond = { op: Comparator; y: number }

type Op = {
  kind: 'add' | 'sub'
  x: number
  cond?: Cond
}

function part1Ops(ops: Op[]) {
  return ops.reduce((acc, op) => calc(op, acc), 2026)
}

function part2(ops: Op[]) {
  let ranges: Range.IntRange[] = [[2026, 2026]]

  for (const op of ops.toReversed()) {
    ranges = Range.merge(ranges.flatMap((range) => previousRanges(op, range)))
  }

  return Range.count(ranges)
}

function previousRanges(op: Op, range: Range.IntRange): Range.IntRange[] {
  const ranges: Range.IntRange[] = []

  if (op.cond) {
    const { rest } = Range.split(range, op.cond.op, op.cond.y)
    if (rest) {
      ranges.push(rest)
    }
  }

  const undone = op.kind === 'add' ? Range.shift(range, -op.x) : Range.reflect(range, op.x)

  if (op.cond) {
    const { match } = Range.split(undone, op.cond.op, op.cond.y)
    if (match) {
      ranges.push(match)
    }
  } else {
    ranges.push(undone)
  }

  return ranges
}

function calc(op: Op, num: number) {
  if (op.cond && !passesCond(op.cond, num)) {
    return num
  }
  return op.kind === 'add' ? num + op.x : op.x - num
}

function passesCond(cond: Cond, num: number) {
  return cond.op === '<' ? num < cond.y : num > cond.y
}

function parseOp(line: string): Op {
  const [instrStr, condStr] = line.split(' = ')[1].split(' if ')
  const [left, op, right] = instrStr.split(' ')

  return {
    kind: op === '+' ? 'add' : 'sub',
    x: parseNumber(left === 'acc' ? right : left),
    cond: condStr == null ? undefined : parseCond(condStr),
  }
}

function parseCond(str: string): Cond {
  const [, op, y] = str.split(' ')

  if (op !== '<' && op !== '>') {
    throw new Error('invalid condition')
  }

  return {
    op: op as Comparator,
    y: parseNumber(y),
  }
}
