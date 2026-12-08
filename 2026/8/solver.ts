import { parseNumberFromStr, result, splitLines } from '../../shared/utils'

export const solver: Solver = (inputStr) => {
  const [seedStr, startStr, lengthStr] = splitLines(inputStr)

  let seed = seedStr.split(': ')[1]
  const passwordStart = parseNumberFromStr(startStr) - 1
  const passwordLength = parseNumberFromStr(lengthStr)
  const passwordEndIndex = passwordStart + passwordLength

  let index = 0
  let length = 1

  while (seed.length < passwordEndIndex) {
    let sub = ''
    for (let i = index + length - 1; i >= index; i--) {
      seed += seed[i]
      sub += seed[i]
    }

    index++
    length++
  }

  console.log(seed)

  const password = seed.slice(passwordStart, passwordEndIndex)

  result(1, password)
}

// This is default and not needed if you don't need some custom parsing
// export const parser: Parser = (inputStr) => inputStr.trim()
