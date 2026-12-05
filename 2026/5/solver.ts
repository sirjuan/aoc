import { parseNumber, parseNumberFromStr, result, sum } from '../../shared/utils'

export const solver: Solver = (inputStr) => {
  const instructions = inputStr.split(' ')

  let results = new Set(['0'])

  for (let i = 0; i < 3; i++) {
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

function processInstruction(instr: string, value: string): string {
  if (instr === 'bksp') {
    return value.length <= 1 ? '0' : value.slice(0, -1)
  }

  const numValue = parseNumber(value)

  if (instr === 'oct') {
    return numValue.toString(8)
  }

  if (instr.includes('->')) {
    const [target, replacement] = instr.split('->')
    return value.replaceAll(target, replacement)
  }

  const numInstruction = parseNumberFromStr(instr)

  if (instr.includes('*')) {
    return (numValue * numInstruction).toString()
  }

  if (instr.includes('/')) {
    return Math.floor(numValue / numInstruction).toString()
  }

  return value === '0' ? instr : value + instr
}

export const parser: Parser = (inputStr) => inputStr.trim().replace(/[[\]]/gi, '')
