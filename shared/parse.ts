export function splitChars(str: string) {
  return str.split('')
}

export function splitWords(str: string) {
  return str.split(' ')
}

export function splitLines(str: string) {
  return str.split('\n')
}

export function splitList(str: string) {
  return str.split(',')
}

export function parseNumber(str: string) {
  return parseInt(str, 10)
}

export function parseNumberFromStr(str: string) {
  // The first number in the string, minus sign included: 'acc < -41' → -41
  return parseNumber(str.match(/-?\d+/)![0])
}

export function parseNumbersFromStr(str: string) {
  return Array.from(str.matchAll(/(-)?\d+/g)).map((match) => parseNumber(match[0]))
}

export function chunkString(str: string, length: number) {
  return str.match(new RegExp('.{1,' + length + '}', 'g')) as string[]
}
