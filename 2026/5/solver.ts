import { parseNumber, parseNumberFromStr, parseNumbersFromStr, result, sum } from '../../shared/utils'

export const solver: Solver = (inputStr) => {
  const instructions = inputStr.split(' ')

  let results = new Set(['0'])

  const rounds = 3
  for (let i = 0; i < rounds; i++) {
    Array.from(results).forEach((val) => {
      instructions.forEach((instr) => {
        const processed = processInstruction(instr, val)
        results.add(processed)
      })
    })
  }

  result(1, sum(...Array.from(results).map(parseNumber)))
}

export const solver2: Solver = (inputStr) => {
  const instructions = inputStr.split(' ')

  let results = new Set(['0'])

  while (true) {
    let cantProceed = 0
    let count = 0
    Array.from(results).forEach((val) => {
      instructions.forEach((instr) => {
        const processed = processInstruction(instr, val)
        count++
        if (processed.length > 4 || results.has(processed)) {
          cantProceed++
        } else {
          results.add(processed)
        }
      })
    })

    if (cantProceed === count) {
      break
    }
  }

  result(2, sum(...Array.from(results).map(parseNumber)))
}

function processInstruction(instruction: string, value: string): string {
  if (instruction === 'bksp') {
    return value.length <= 1 ? '0' : value.slice(0, -1)
  }

  const numbervalue = parseNumber(value)

  if (instruction === 'oct') {
    return numbervalue.toString(8)
  }

  if (instruction.includes('->')) {
    const [target, replacement] = instruction.split('->')
    return value.replaceAll(target, replacement)
  }

  const instrNumber = parseNumberFromStr(instruction)

  if (instruction.includes('*')) {
    return (numbervalue * instrNumber).toString()
  }

  if (instruction.includes('/')) {
    return Math.floor(numbervalue / instrNumber).toString()
  }

  return value === '0' ? instruction : value + instruction
}

export const parser: Parser = (inputStr) => inputStr.trim().replace(/[[\]]/gi, '')
