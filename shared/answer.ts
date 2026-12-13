import childProcess from 'child_process'
import 'colors'

export function toClipboard(data: any) {
  var proc = childProcess.spawn('pbcopy')
  proc.stdin.write(JSON.stringify(data))
  proc.stdin.end()
}

/** Latest value passed to result() per part; run.ts reads it for `aoc submit` and answer checks. */
export const results: Record<number, string | number> = {}

export function result<T extends number | string>(part: number, value: T, expected?: T) {
  results[part] = value
  if (expected == null || value === expected) {
    console.log(`\nPart ${part}`.green, value, '\n')
    // Only real answers are worth pasting; example runs would clobber them.
    if (!isExample && !process.env.AOC_VERIFY) toClipboard(value)
  } else {
    console.error('Incorrect!'.bgRed, 'Expected', expected, 'but got', value)
    if (typeof expected === 'number' && typeof value === 'number') {
      console.error('Diff:', expected - value)
    }
  }
}

export let isExample = false

export function setExample() {
  isExample = true
}
