import fs from 'fs'
import path from 'path'
import { spawn, type ChildProcess } from 'child_process'
import { format } from 'util'
import 'dotenv/config'
import { results, setExample } from './shared/utils'
import {
  AocError,
  fetchInput,
  fetchPuzzlePage,
  looksLikeErrorPage,
  openInBrowser,
  puzzleUrl,
  submitAnswer,
  unlockTime,
} from './shared/aoc'
import yargs from 'yargs'
import { hideBin } from 'yargs/helpers'

interface AnswerStore {
  correct: Record<string, string>
  wrong: Record<string, { answer: string; hint: 'high' | 'low' | null }[]>
  /** Highlighted values per part from the puzzle text; fallback when an example has no paired answer. */
  example: Record<string, string[]>
  /** Expected answers per example file, as paired by the puzzle text. */
  examples: Record<string, Record<string, string>>
}

await run().catch((error) => {
  if (error instanceof AocError) fail(error.message)
  throw error
})

async function run() {
  const args = await yargs(hideBin(process.argv))
    .scriptName('aoc')
    .usage(
      [
        '$0 [day] [example|<suffix>|submit|open] [options]',
        '',
        '  aoc                 run today on input.txt',
        '  aoc example         run on input_example.txt',
        '  aoc 3 example2      day 3 on input_example2.txt',
        '  aoc examples        run the examples of the next unsolved part and check them',
        '  aoc examples -p 0   … of both parts (-p 1 / -p 2 for one part)',
        '  aoc submit          run, then submit the next unsolved part',
        '  aoc open            open the puzzle in the browser',
        '  aoc verify          run every solved day on input.txt and compare with accepted answers',
        '  aoc verify -y 2024  … one year; --sync first backfills missing accepted answers (throttled)',
        '  aoc --watch         re-run on save; keys: a actual, e all examples, 1-9 one example,',
        '                      p cycle example part, r re-run, s submit (asks first), q quit',
        '  aoc help            show this help',
      ].join('\n'),
    )
    .epilog(
      [
        'Fetched pages update instructions.md, input_example*.txt (when empty) and .answers.json.',
        "Results are checked against accepted answers, or the puzzle text's example answers.",
      ].join('\n'),
    )
    .wrap(null)
    .option('day', { alias: 'd', type: 'number', describe: 'Puzzle day (default: today in Helsinki)' })
    .option('year', { alias: 'y', type: 'number', describe: 'Puzzle year (default: current AoC year)' })
    .option('wait', { alias: 'w', type: 'boolean', describe: 'If locked, wait until unlock, then fetch and run' })
    .option('fetch', { alias: 'f', type: 'boolean', describe: 'Re-fetch input.txt and instructions.md' })
    .option('watch', { type: 'boolean', describe: 'Re-run on file changes' })
    .option('part', {
      alias: 'p',
      type: 'number',
      describe: 'Part to submit / examples to run, 0 = all (default: next unsolved)',
    })
    .option('force', { type: 'boolean', describe: 'Submit even if the answer looks bogus (0, known wrong)' })
    .option('files', { type: 'string', describe: 'report: comma-separated input files to run (default: all)' })
    .option('offline', { type: 'boolean', describe: 'Never fetch or rewrite instructions/examples' })
    .option('sync', { type: 'boolean', describe: 'verify: fetch accepted answers for days that have none stored' })
    .option('timeout', { type: 'number', default: 60, describe: 'verify: seconds per day before giving up' })
    .option('jobs', { alias: 'j', type: 'number', default: 6, describe: 'verify: days run in parallel' })
    .parse()

  // Positionals: a number is the day, `submit`/`open` are actions, anything else is the input suffix.
  const positionals = args._.map(String)
  const positionalDay = positionals.find((p) => /^\d+$/.test(p))
  const words = positionals.filter((p) => p !== positionalDay)
  const isSubmit = words.includes('submit')
  const isOpen = words.includes('open')
  const isAllExamples = words.includes('examples')
  const isReport = words.includes('report')
  if (words.includes('help')) {
    yargs(hideBin(process.argv)).showHelp()
    return
  }
  if (words.includes('verify')) {
    await verify(args.year, args.sync ?? false, args.timeout, args.jobs)
    return
  }
  const command = words.find((w) => !['submit', 'open', 'examples', 'report'].includes(w)) ?? ''

  const today = helsinkiDate()
  const year = args.year ?? (today.month === 12 ? today.year : today.year - 1)
  const day = args.day ?? (positionalDay ? Number(positionalDay) : defaultDay(today, year))
  const lastDay = year >= 2025 ? 12 : 25
  if (!Number.isInteger(day) || day < 1 || day > lastDay) {
    fail(`Day must be 1–${lastDay} for ${year}, got ${day}`)
  }

  const dir = relativePath(year.toString(), day.toString())
  const isExample = isAllExamples || command.startsWith('example')
  const inputFilePath = path.join(dir, ['input', command].filter(Boolean).join('_') + '.txt')
  const realInputPath = path.join(dir, 'input.txt')

  if (isOpen) {
    openInBrowser(puzzleUrl(year, day))
    return
  }
  if (isSubmit && (isExample || args.watch)) {
    fail('submit only works on the real input; in --watch, press s instead')
  }

  if (!fs.existsSync(dir)) {
    copyTemplate(dir)
    console.log(`Created ${dir} from template`)
  }

  if (args.watch) {
    watch(dir, isAllExamples ? 'examples' : command, args.part)
    return
  }

  let fetchedNow = false
  if (!args.offline && (args.fetch || !isValidInput(readIfExists(realInputPath)))) {
    const unlockAt = unlockTime(year, day)
    if (Date.now() < unlockAt.getTime() && !args.wait) {
      console.log(
        `⏳ ${year} day ${day} unlocks in ${formatDuration(unlockAt.getTime() - Date.now())} (${formatHelsinki(unlockAt)} Helsinki).`,
      )
      console.log('   Re-run with --wait to fetch automatically at unlock.')
      if (!isExample) return
    } else {
      await waitUntil(unlockAt)
      fs.writeFileSync(realInputPath, await fetchInput(year, day))
      console.log(`✔ Saved ${realInputPath}`)
      fetchedNow = true
    }
  }
  // Old days have empty instructions.md in git: only sync them when no accepted answers are stored yet,
  // so re-running a solved day doesn't rewrite its instructions or save new example files.
  const missingInstructions =
    isValidInput(readIfExists(realInputPath)) &&
    !readIfExists(path.join(dir, 'instructions.md'))?.trim() &&
    !loadStore(dir).correct[1]
  if (!args.offline && (fetchedNow || isSubmit || missingInstructions)) {
    await syncPuzzlePage(dir, year, day)
  }

  if (isAllExamples) {
    await runAllExamples(dir, year, day, args.part)
    return
  }
  if (isReport) {
    await report(dir, args.files?.split(',').filter(Boolean))
    return
  }

  const input = readIfExists(inputFilePath)
  if (input == null || input.trim() === '') {
    fail(`${inputFilePath} is missing or empty${isExample ? ' — paste the example from the puzzle page' : ''}`)
  }

  if (isExample) {
    setExample()
  }

  const solverModule = await import(relativePath(dir, 'solver.ts'))
  console.log(`▶ ${year} day ${day}${command ? ` (${command})` : ''}`)
  runSolvers(solverModule, input, isExample, true)

  const store = loadStore(dir)
  const file = path.basename(inputFilePath)
  const expectedParts = isExample ? Object.keys(store.examples[file] ?? {}) : []
  for (const [part, value] of Object.entries(results)) {
    if (expectedParts.length && !expectedParts.includes(part)) continue
    const v = verdict(store, isExample ? file : null, part, String(value))
    if (v.mark !== '·') console.log(`${v.mark} Part ${part}: ${v.detail}`)
  }

  if (isSubmit) {
    await submit(dir, year, day, args.part, args.force ?? false)
  }
}

/** Writes instructions.md, saves new examples as input_example*.txt, and records solved/example answers. */
async function syncPuzzlePage(dir: string, year: number, day: number) {
  const page = await fetchPuzzlePage(year, day, readIfExists(path.join(dir, 'input.txt')))
  fs.writeFileSync(path.join(dir, 'instructions.md'), page.markdown + '\n')

  const store = loadStore(dir)
  // The page is re-parsed whole each time, so earlier pairings (possibly from an older parser) are replaced.
  const previous = store.examples
  store.examples = {}
  for (const example of page.examples) {
    // Reuse a file that already holds this example (even if renamed), else the first free slot.
    let file = exampleFiles(dir).find((f) => readIfExists(path.join(dir, f))?.trim() === example.input.trim())
    if (!file) {
      for (let n = 1; !file; n++) {
        const candidate = `input_example${n === 1 ? '' : n}.txt`
        if (!readIfExists(path.join(dir, candidate))?.trim()) file = candidate
      }
      fs.writeFileSync(path.join(dir, file), example.input)
      console.log(`✔ Saved ${path.join(dir, file)}`)
    }
    store.examples[file] = example.answers
  }
  // Files no longer recognised as examples keep an empty entry, so they still run without a pairing.
  for (const file of Object.keys(previous)) store.examples[file] ??= {}
  page.solved.forEach((answer, i) => (store.correct[i + 1] = answer))
  page.exampleAnswers.forEach((answers, i) => (store.example[i + 1] = answers))
  saveStore(dir, store)
  console.log(`✔ Updated instructions.md (${page.solved.length}/2 solved)`)
}

function exampleFiles(dir: string) {
  return fs
    .readdirSync(dir)
    .filter((f) => /^input_example.*\.txt$/.test(f))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
}

function runSolvers(solverModule: any, input: string, isExample: boolean, timed: boolean) {
  const { solver, solver1, solver2, parser = defaultParser } = solverModule
  const parsedInput = parser(input)
  const solvers = [solver, solver1, solver2].filter((s) => typeof s === 'function')
  solvers.forEach((s, index) => {
    const msg = solvers.length > 1 ? `Part ${index + 1}` : 'Solution'
    if (timed) console.time(msg)
    s(parsedInput, isExample)
    if (timed) console.timeEnd(msg)
  })
}

/** ✔ correct, ✖ wrong, ~ only matches some highlighted value, · nothing to compare against. */
function verdict(store: AnswerStore, exampleFile: string | null, part: string, actual: string) {
  if (exampleFile == null) {
    const expected = store.correct[part]
    if (expected == null) return { mark: '·', detail: actual }
    return actual === expected
      ? { mark: '✔', detail: `${actual} matches the accepted answer` }
      : { mark: '✖', detail: `got ${actual}, accepted answer is ${expected}` }
  }
  const expected = store.examples[exampleFile]?.[part]
  if (expected != null) {
    return actual === expected
      ? { mark: '✔', detail: actual }
      : { mark: '✖', detail: `got ${actual}, expected ${expected}` }
  }
  const candidates = store.example[part]
  if (!Array.isArray(candidates) || candidates.length === 0) return { mark: '·', detail: actual }
  if (candidates.includes(actual)) return { mark: '~', detail: `${actual} (highlighted in the puzzle text)` }
  return { mark: '·', detail: `${actual} (no paired answer; text highlights ${candidates.join(', ')})` }
}

/** Runs every input_example*.txt in one go; solver output is streamed live under the file's name. */
async function runAllExamples(dir: string, year: number, day: number, partArg: number | undefined) {
  const store = loadStore(dir)
  const nonEmpty = exampleFiles(dir).filter((f) => readIfExists(path.join(dir, f))?.trim())
  if (nonEmpty.length === 0) fail(`No non-empty input_example*.txt in ${dir}`)
  // Default to the part being worked on; 0 = all. Files without paired answers are kept only for "all".
  const part = partArg ?? (store.correct[1] == null ? 1 : 2)
  const tagged = nonEmpty.filter((f) => store.examples[f]?.[part] != null)
  const files = part === 0 || tagged.length === 0 ? nonEmpty : tagged
  const shownParts = (file: string) => {
    if (part !== 0 && tagged.length) return [String(part)]
    const expected = Object.keys(store.examples[file] ?? {})
    return expected.length ? expected : null // null = show every result
  }

  setExample()
  const solverModule = await import(relativePath(dir, 'solver.ts'))
  const width = Math.max(...files.map((f) => f.length))
  console.log(
    `▶ ${year} day ${day}: ${files.length} examples${part === 0 || !tagged.length ? '' : ` for part ${part}`}`,
  )

  let failed = 0
  for (const file of files) {
    console.log(`  ${file}`)
    const r = evaluateFile(dir, solverModule, store, file, shownParts(file), true)
    if (r.status === 'failed') failed++
    const summary = r.parts.map((v) => `P${v.part} ${v.mark} ${v.detail}`).join('   ')
    const mark = r.status === 'failed' ? '✖' : r.status === 'pending' ? '…' : '✔'
    console.log(`${mark} ${file.padEnd(width)}  ${summary || '(no result() calls)'}  ${r.ms.toFixed(1)}ms`)
    if (r.error) console.log(`    │ ${r.error}`)
  }
  console.log(failed ? `${failed}/${files.length} examples failed` : `No failures in ${files.length} examples`)
  if (failed) process.exitCode = 1
}

interface FileReport {
  file: string
  status: 'passed' | 'failed' | 'pending'
  ms: number
  error: string | null
  output: string[]
  parts: { part: string; mark: string; detail: string; actual: string | null; expected: string | null }[]
}

/** Runs the solvers on one input file with console output captured. `parts` null = every reported part. */
function evaluateFile(
  dir: string,
  solverModule: unknown,
  store: AnswerStore,
  file: string,
  parts: string[] | null,
  live = false,
): FileReport {
  const isExampleFile = file !== 'input.txt'
  for (const key of Object.keys(results)) delete results[Number(key)]
  const output: string[] = []
  const original = { log: console.log, error: console.error }
  console.log = console.error = (...args: unknown[]) => {
    const lines = format(...args).split('\n')
    output.push(...lines)
    // Live mode shows solver logs as they happen, so long runs aren't silent.
    if (live) lines.forEach((line) => original.log(`    │ ${line}`))
  }
  const started = performance.now()
  let error: string | null = null
  try {
    runSolvers(solverModule, readIfExists(path.join(dir, file)) ?? '', isExampleFile, false)
  } catch (e) {
    error = e instanceof Error ? (e.stack ?? e.message) : String(e)
  } finally {
    Object.assign(console, original)
  }
  const ms = performance.now() - started

  const verdicts = (parts ?? Object.keys(results)).map((p) => {
    const value = results[Number(p)]
    const expected = isExampleFile ? (store.examples[file]?.[p] ?? null) : (store.correct[p] ?? null)
    if (value == null) return { part: p, mark: '…', detail: `no result(${p}, …) yet`, actual: null, expected }
    return { part: p, ...verdict(store, isExampleFile ? file : null, p, String(value)), actual: String(value), expected }
  })
  const failed = error != null || verdicts.some((v) => v.mark === '✖')
  const pending = verdicts.length === 0 || verdicts.some((v) => v.mark === '…')
  return { file, status: failed ? 'failed' : pending ? 'pending' : 'passed', ms, error, output, parts: verdicts }
}

/**
 * Machine-readable run for editor integrations: input.txt (if present) and every example, each with
 * the parts it has expectations for. Printed as one line prefixed with @@AOC_REPORT@@.
 */
async function report(dir: string, only: string[] | undefined) {
  const store = loadStore(dir)
  const candidates = [
    ...(readIfExists(path.join(dir, 'input.txt'))?.trim() ? ['input.txt'] : []),
    ...exampleFiles(dir).filter((f) => readIfExists(path.join(dir, f))?.trim()),
  ]
  const files = only ? candidates.filter((f) => only.includes(f)) : candidates
  const solverModule = await import(relativePath(dir, 'solver.ts'))
  const reports: FileReport[] = []
  // input.txt first: setExample() is global and one-way.
  for (const file of files) {
    if (file !== 'input.txt') setExample()
    const expected = file === 'input.txt' ? Object.keys(store.correct) : Object.keys(store.examples[file] ?? {})
    reports.push(evaluateFile(dir, solverModule, store, file, null))
    // Keep only parts with expectations when there are any, so part-1 examples don't show part-2 noise.
    const last = reports[reports.length - 1]
    if (file !== 'input.txt' && expected.length) last.parts = last.parts.filter((p) => expected.includes(p.part))
  }
  process.stdout.write(`@@AOC_REPORT@@${JSON.stringify({ dir, files: reports })}\n`)
}

async function submit(dir: string, year: number, day: number, partArg: number | undefined, force: boolean) {
  const store = loadStore(dir)
  const part = partArg ?? (store.correct[1] == null ? 1 : store.correct[2] == null ? 2 : null)
  if (part == null) {
    console.log('⭐⭐ Both parts already solved.')
    return
  }
  const value = results[part]
  if (value == null) fail(`Solver did not call result(${part}, …)`)
  const answer = String(value)

  const refusal = localRefusal(store, part, answer)
  if (refusal && !force) fail(`Not submitting part ${part} = ${answer}: ${refusal} (use --force to override)`)

  console.log(`Submitting part ${part}: ${answer}`)
  const outcome = await submitAnswer(year, day, part, answer)
  switch (outcome.kind) {
    case 'correct':
      store.correct[part] = answer
      saveStore(dir, store)
      console.log(`⭐ Part ${part} correct!`)
      if (part === 1) await syncPuzzlePage(dir, year, day)
      break
    case 'wrong':
      ;(store.wrong[part] ??= []).push({ answer, hint: outcome.hint })
      saveStore(dir, store)
      fail(outcome.message)
    case 'wait':
    case 'wrong-level':
      fail(outcome.message)
  }
}

/** Reasons not to spend a submission (and a wait penalty) on an answer we already know is wrong. */
function localRefusal(store: AnswerStore, part: number, answer: string) {
  if (store.correct[part] != null) return `part ${part} is already solved (${store.correct[part]})`
  if (answer === '' || answer === '0') return 'answer looks like the template default'
  const wrong = store.wrong[part] ?? []
  if (wrong.some((w) => w.answer === answer)) return 'this exact answer was already rejected'
  const n = Number(answer)
  if (Number.isFinite(n)) {
    const tooHigh = wrong.find((w) => w.hint === 'high' && n >= Number(w.answer))
    if (tooHigh) return `${tooHigh.answer} was already too high`
    const tooLow = wrong.find((w) => w.hint === 'low' && n <= Number(w.answer))
    if (tooLow) return `${tooLow.answer} was already too low`
  }
  return null
}

/**
 * Re-runs on file changes, with single-key controls to switch input without restarting:
 * a = actual input, e = all examples, 1–9 = input_example{N}.txt, r/enter = re-run, s = submit, q = quit.
 */
function watch(dir: string, initialMode: string, initialPart: number | undefined) {
  // Keep day/year/etc., drop the mode words and --part; those are managed here.
  const argv = process.argv.slice(2)
  const baseArgs = argv.filter((a, i) => {
    if (a === '--watch' || a === '-p' || a === '--part' || a.startsWith('--part=')) return false
    if (/^\d+$/.test(a) && (argv[i - 1] === '-p' || argv[i - 1] === '--part')) return false
    return a.startsWith('-') || /^\d+$/.test(a)
  })
  let mode = initialMode
  let part = initialPart // undefined = next unsolved, 0 = all
  let child: ChildProcess | null = null
  let timer: NodeJS.Timeout | undefined
  let confirmingSubmit = false
  let digits = ''
  let digitTimer: NodeJS.Timeout | undefined
  const interactive = process.stdin.isTTY

  const partLabel = () => (part == null ? 'current part' : part === 0 ? 'both parts' : `part ${part}`)
  const modeLabel = (m: string) =>
    m === '' ? 'actual input' : m === 'examples' ? `examples (${partLabel()})` : `input_${m}.txt`
  const footer = () =>
    console.log(
      `\n👀 ${modeLabel(mode)} — ` +
        (interactive ? '[a]ctual  [e]xamples  [p]art  [1-99] one example  [r]erun  [s]ubmit  [q]uit' : 'ctrl-c to quit'),
    )

  const start = (extraWords: string[] = []) => {
    child?.removeAllListeners('exit')
    child?.kill()
    console.clear()
    const words = [...(mode ? [mode] : []), ...extraWords]
    const partArgs = mode === 'examples' && part != null ? ['--part', String(part)] : []
    child = spawn(process.execPath, [...process.execArgv, process.argv[1], ...baseArgs, ...partArgs, ...words], {
      stdio: ['ignore', 'inherit', 'inherit'],
    })
    child.on('exit', footer)
  }
  const onChange = (_event: string, file: string | null) => {
    if (!file || !/\.(ts|txt)$/.test(file)) return
    clearTimeout(timer)
    timer = setTimeout(() => start(), 100)
  }
  fs.watch(dir, onChange)
  fs.watch('./shared', onChange)

  if (interactive) {
    process.stdin.setRawMode(true)
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', (key: string) => {
      if (key === '\u0003' || key === 'q') {
        child?.kill()
        process.exit(0)
      }
      if (confirmingSubmit) {
        confirmingSubmit = false
        if (key === 'y') {
          mode = ''
          start(['submit'])
        } else {
          console.log('Submit cancelled.')
        }
        return
      }
      if (key === 'a') mode = ''
      else if (key === 'e') mode = 'examples'
      else if (key === 'p') {
        // current part → 1 → 2 → both → current part
        part = part == null ? 1 : part === 1 ? 2 : part === 2 ? 0 : undefined
        mode = 'examples'
      } else if (/^[0-9]$/.test(key)) {
        // Collect digits briefly so two-digit examples (e.g. 11) can be typed.
        digits += key
        clearTimeout(digitTimer)
        digitTimer = setTimeout(() => {
          const n = Number(digits)
          digits = ''
          if (n < 1) return
          mode = n === 1 ? 'example' : `example${n}`
          start()
        }, 400)
        return
      }
      else if (key === 's') {
        confirmingSubmit = true
        console.log('\nSubmit the next unsolved part using the actual input? [y/N]')
        return
      } else if (key !== 'r' && key !== '\r') return
      start()
    })
  }
  start()
}

/**
 * Runs every day that has an input.txt in its own process (so module state, memory and hangs stay
 * contained) and compares the results with the accepted answers. Never fetches unless --sync.
 */
async function verify(onlyYear: number | undefined, sync: boolean, timeoutSec: number, jobs: number) {
  const years = fs
    .readdirSync('.')
    .filter((d) => /^\d{4}$/.test(d) && (onlyYear == null || Number(d) === onlyYear))
    .sort()
  const days = years.flatMap((y) =>
    fs
      .readdirSync(y)
      .filter((d) => /^\d+$/.test(d) && fs.existsSync(path.join(y, d, 'solver.ts')))
      .map(Number)
      .sort((a, b) => a - b)
      .map((d) => ({ year: Number(y), day: d, dir: path.join(y, String(d)) })),
  )

  if (sync) {
    const missing = days.filter((d) => isValidInput(readIfExists(path.join(d.dir, 'input.txt'))) && !loadStore(d.dir).correct[1])
    console.log(`Fetching accepted answers for ${missing.length} days (one request every 3 s)…`)
    for (const [i, d] of missing.entries()) {
      if (i > 0) await sleep(3000)
      const page = await fetchPuzzlePage(d.year, d.day, readIfExists(path.join(d.dir, 'input.txt')))
      const store = loadStore(d.dir)
      page.solved.forEach((answer, part) => (store.correct[part + 1] = answer))
      saveStore(d.dir, store)
      console.log(`  ${d.year}/${d.day}: ${page.solved.length}/2 accepted answers`)
    }
  }

  type Outcome = { year: number; day: number; mark: string; detail: string; ms: number }
  const runOne = (d: (typeof days)[number]) =>
    new Promise<Outcome>((resolve) => {
      const base = { year: d.year, day: d.day }
      if (!isValidInput(readIfExists(path.join(d.dir, 'input.txt')))) return resolve({ ...base, mark: '·', detail: 'no input.txt', ms: 0 })
      if (!loadStore(d.dir).correct[1]) return resolve({ ...base, mark: '·', detail: 'no accepted answers stored (try --sync)', ms: 0 })
      const started = performance.now()
      const child = spawn(
        process.execPath,
        [...process.execArgv, process.argv[1], String(d.day), '-y', String(d.year), 'report', '--files', 'input.txt', '--offline'],
        { env: { ...process.env, AOC_VERIFY: '1' }, stdio: ['ignore', 'pipe', 'pipe'] },
      )
      let out = ''
      let err = ''
      child.stdout!.on('data', (b) => (out += b))
      child.stderr!.on('data', (b) => (err += b))
      const timer = setTimeout(() => child.kill('SIGKILL'), timeoutSec * 1000)
      child.on('close', () => {
        clearTimeout(timer)
        const ms = performance.now() - started
        const line = out.split('\n').find((l) => l.startsWith('@@AOC_REPORT@@'))
        if (!line) {
          const timedOut = ms >= timeoutSec * 1000
          const firstError = err.split('\n').find((l) => /Error|error/.test(l))?.trim() ?? 'crashed'
          return resolve({ ...base, mark: timedOut ? '⏱' : '!', detail: timedOut ? `over ${timeoutSec}s` : firstError, ms })
        }
        const file = JSON.parse(line.slice('@@AOC_REPORT@@'.length)).files[0] as FileReport
        if (file.error) return resolve({ ...base, mark: '!', detail: file.error.split('\n')[0], ms })
        const checked = file.parts.filter((p) => p.expected != null)
        if (checked.length === 0) return resolve({ ...base, mark: '–', detail: 'solver reports no result() values', ms })
        const wrong = checked.filter((p) => p.actual !== p.expected)
        const missingParts = Object.keys(loadStore(d.dir).correct).filter((p) => !file.parts.some((r) => r.part === p))
        if (wrong.length) {
          return resolve({ ...base, mark: '✖', detail: wrong.map((p) => `P${p.part} got ${p.actual}, accepted ${p.expected}`).join('; '), ms })
        }
        const note = missingParts.length ? ` (part ${missingParts.join(', ')} not reported)` : ''
        resolve({ ...base, mark: '✔', detail: `${checked.length} part${checked.length > 1 ? 's' : ''}${note}`, ms })
      })
    })

  // Run in parallel, print in order as soon as each day's predecessors are done.
  const outcomes: Outcome[] = new Array(days.length)
  let printed = 0
  let next = 0
  const printReady = () => {
    while (printed < days.length && outcomes[printed]) {
      const o = outcomes[printed++]
      const time = o.ms ? `${(o.ms / 1000).toFixed(1)}s`.padStart(7) : ''.padStart(7)
      console.log(`${o.mark} ${o.year}/${String(o.day).padEnd(2)} ${time}  ${o.detail}`)
    }
  }
  await Promise.all(
    Array.from({ length: Math.max(1, jobs) }, async () => {
      while (next < days.length) {
        const i = next++
        outcomes[i] = await runOne(days[i])
        printReady()
      }
    }),
  )

  const count = (mark: string) => outcomes.filter((o) => o.mark === mark).length
  console.log(
    `\n${count('✔')} passed, ${count('✖')} wrong, ${count('!')} errors, ${count('⏱')} timeouts, ` +
      `${count('–')} without result(), ${count('·')} not checkable`,
  )
  if (count('✖') + count('!') + count('⏱')) process.exitCode = 1
}

function loadStore(dir: string): AnswerStore {
  const raw = readIfExists(path.join(dir, '.answers.json'))
  return { correct: {}, wrong: {}, example: {}, examples: {}, ...(raw ? JSON.parse(raw) : {}) }
}

function saveStore(dir: string, store: AnswerStore) {
  fs.writeFileSync(path.join(dir, '.answers.json'), JSON.stringify(store, null, 2) + '\n')
}

function helsinkiDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Helsinki',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(date)
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value)
  return { year: get('year'), month: get('month'), day: get('day') }
}

function defaultDay(today: ReturnType<typeof helsinkiDate>, year: number): number {
  if (today.month === 12 && today.year === year) return today.day
  fail(`Not December — pass a day, e.g. \`aoc 1\` or \`aoc 1 --year ${year}\``)
}

function isValidInput(text: string | null) {
  return text != null && text.trim() !== '' && !looksLikeErrorPage(text)
}

async function waitUntil(target: Date) {
  if (Date.now() >= target.getTime()) return
  while (Date.now() < target.getTime()) {
    const remaining = target.getTime() - Date.now()
    process.stdout.write(`\r⏳ Unlocks in ${formatDuration(remaining)}   `)
    await sleep(Math.min(1000, remaining))
  }
  process.stdout.write('\n')
  // Grace period so a slightly fast local clock never hits the endpoint before unlock.
  await sleep(2000)
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function formatDuration(ms: number) {
  const total = Math.ceil(ms / 1000)
  const d = Math.floor(total / 86400)
  const h = Math.floor((total % 86400) / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return [d && `${d}d`, (d || h) && `${h}h`, (d || h || m) && `${m}m`, `${s}s`].filter(Boolean).join(' ')
}

function formatHelsinki(date: Date) {
  return date.toLocaleString('fi-FI', { timeZone: 'Europe/Helsinki', dateStyle: 'short', timeStyle: 'short' })
}

function fail(message: string): never {
  console.error(`✖ ${message}`)
  process.exit(1)
}

function readIfExists(file: string) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : null
}

function copyTemplate(dir: string) {
  const templateDir = './template'
  fs.mkdirSync(dir, { recursive: true })
  for (const file of fs.readdirSync(templateDir)) {
    fs.copyFileSync(path.join(templateDir, file), path.join(dir, file))
  }
}

function defaultParser(inputStr: string) {
  return inputStr.trim()
}

function relativePath(...paths: string[]) {
  return `./${path.join(...paths)}`
}
