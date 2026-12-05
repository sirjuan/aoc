import { result, splitLines } from '../../shared/utils'

export const solver: Solver = (inputStr) => {
  const barcodes = splitLines(inputStr)
  result(1, checkData(barcodes))
  result(2, checkData([barcodes.join('')]))
}

function checkData(lines: string[]) {
  let result = 0

  for (const line of lines) {
    for (let i = 1; i <= line.length; i++) {
      // processing one length at a time
      if (canRepeat(line, i)) {
        // matches for line this length
        result += i
        break
      }
    }
  }

  return result
}

function canRepeat(barcode: string, length: number) {
  const positions: (string | undefined)[] = []

  for (let i = 0; i < barcode.length; i++) {
    const position = i % length
    if (barcode[i] === '?') {
      // Ignore question mark, that can be anything
      continue
    }
    const cur = positions[position]
    if (cur === undefined) {
      // First encounter, assign to position
      positions[position] = barcode[i]
      continue
    }

    if (cur !== undefined && cur !== barcode[i]) {
      // Different character on that position, can't have that
      return false
    }
  }

  return true
}
