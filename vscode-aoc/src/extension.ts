import * as vscode from 'vscode'
import * as fs from 'fs'
import * as path from 'path'
import { execFile, spawn } from 'child_process'

// Thin editor layer over the repo's run.ts: it shells out to `aoc … report` for Test Explorer and
// sends plain `npm start -- …` commands to a terminal for everything interactive.

const SOLVER_GLOB = '**/[0-9][0-9][0-9][0-9]/*/solver.ts'
const REPORT_PREFIX = '@@AOC_REPORT@@'
const UNLOCK_HOUR_UTC = 5 // midnight US Eastern = 07:00 Helsinki

interface PartReport {
  part: string
  mark: string
  detail: string
  actual: string | null
  expected: string | null
}
interface FileReport {
  file: string
  status: 'passed' | 'failed' | 'pending'
  ms: number
  error: string | null
  output: string[]
  parts: PartReport[]
}
interface Day {
  year: number
  day: number
  dir: string
}

let root: string

export function activate(context: vscode.ExtensionContext) {
  const folder = vscode.workspace.workspaceFolders?.find((f) => fs.existsSync(path.join(f.uri.fsPath, 'run.ts')))
  if (!folder) return
  root = folder.uri.fsPath

  context.subscriptions.push(
    ...registerCommands(),
    vscode.languages.registerCodeLensProvider({ pattern: SOLVER_GLOB }, new SolverLenses()),
    ...createTestController(),
    ...createCountdown(),
    ...refreshInstructionsPreview(),
  )
}

/** The markdown preview misses rewrites made by run.ts, so nudge it whenever instructions.md changes. */
function refreshInstructionsPreview(): vscode.Disposable[] {
  const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, '**/instructions.md'))
  const refresh = () => vscode.commands.executeCommand('markdown.preview.refresh')
  return [watcher, watcher.onDidChange(refresh), watcher.onDidCreate(refresh)]
}

export function deactivate() {}

// ---------- day / path helpers ----------

function dayFromPath(fsPath: string): Day | null {
  const m = path.relative(root, fsPath).match(/^(\d{4})[\\/](\d{1,2})(?:[\\/]|$)/)
  if (!m) return null
  return { year: Number(m[1]), day: Number(m[2]), dir: path.join(root, m[1], m[2]) }
}

function activeDay(): Day | null {
  const editor = vscode.window.activeTextEditor
  return editor ? dayFromPath(editor.document.uri.fsPath) : null
}

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

function answerStore(dir: string) {
  return readJson<{ correct?: Record<string, string>; examples?: Record<string, Record<string, string>> }>(
    path.join(dir, '.answers.json'),
    {},
  )
}

function inputFiles(dir: string) {
  const files = fs.existsSync(dir) ? fs.readdirSync(dir) : []
  const examples = files
    .filter((f) => /^input_example.*\.txt$/.test(f))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  return [...(files.includes('input.txt') ? ['input.txt'] : []), ...examples].filter(
    (f) => fs.readFileSync(path.join(dir, f), 'utf8').trim() !== '',
  )
}

// ---------- terminal commands ----------

function terminal() {
  const existing = vscode.window.terminals.find((t) => t.name === 'AoC')
  const t = existing ?? vscode.window.createTerminal({ name: 'AoC', cwd: root })
  t.show(true)
  return t
}

function aoc(day: Day | null, ...words: string[]) {
  const target = day ? [String(day.day), '--year', String(day.year)] : []
  terminal().sendText(['npm start --silent --', ...target, ...words].join(' '))
}

function registerCommands(): vscode.Disposable[] {
  const withDay = (fn: (day: Day) => unknown) => (day?: Day) => {
    const d = day ?? activeDay()
    if (!d) return vscode.window.showWarningMessage('Open a solver.ts (or any file in a day folder) first.')
    return fn(d)
  }
  return [
    vscode.commands.registerCommand(
      'aoc.run',
      withDay((d) => aoc(d)),
    ),
    vscode.commands.registerCommand(
      'aoc.examples',
      withDay((d) => aoc(d, 'examples')),
    ),
    vscode.commands.registerCommand(
      'aoc.watch',
      withDay((d) => aoc(d, '--watch')),
    ),
    vscode.commands.registerCommand(
      'aoc.refresh',
      withDay((d) => aoc(d, '--fetch', 'examples')),
    ),
    vscode.commands.registerCommand(
      'aoc.open',
      withDay((d) => aoc(d, 'open')),
    ),
    vscode.commands.registerCommand(
      'aoc.submit',
      withDay(async (d) => {
        const solved = Object.keys(answerStore(d.dir).correct ?? {}).length
        if (solved >= 2) return vscode.window.showInformationMessage(`${d.year} day ${d.day} is already solved ⭐⭐`)
        const choice = await vscode.window.showWarningMessage(
          `Submit part ${solved + 1} of ${d.year} day ${d.day}?`,
          { modal: true, detail: 'Runs the solver on input.txt and posts the answer to adventofcode.com.' },
          'Submit',
        )
        if (choice === 'Submit') aoc(d, 'submit')
      }),
    ),
    vscode.commands.registerCommand('aoc.today', async () => {
      const next = currentOrNextPuzzle()
      const dir = path.join(root, String(next.year), String(next.day))
      aoc({ year: next.year, day: next.day, dir })
      // run.ts scaffolds the folder; open the solver once it exists.
      for (let i = 0; i < 20 && !fs.existsSync(path.join(dir, 'solver.ts')); i++) await sleep(250)
      if (fs.existsSync(path.join(dir, 'solver.ts'))) {
        await vscode.window.showTextDocument(vscode.Uri.file(path.join(dir, 'solver.ts')))
      }
    }),
  ]
}

// ---------- CodeLens above the solver exports ----------

class SolverLenses implements vscode.CodeLensProvider {
  provideCodeLenses(doc: vscode.TextDocument): vscode.CodeLens[] {
    const day = dayFromPath(doc.uri.fsPath)
    if (!day) return []
    const lines = doc.getText().split('\n')
    const first = lines.findIndex((l) => /^export const (solver|solver1|solver2)\b/.test(l))
    if (first < 0) return []
    const range = new vscode.Range(first, 0, first, 0)
    const lens = (title: string, command: string) => new vscode.CodeLens(range, { title, command, arguments: [day] })
    return [
      lens('▶ Run', 'aoc.run'),
      lens('▶ Examples', 'aoc.examples'),
      lens('👀 Watch', 'aoc.watch'),
      lens('⬆ Submit', 'aoc.submit'),
      lens('⟳ Refresh', 'aoc.refresh'),
      lens('📖 Puzzle', 'aoc.open'),
    ]
  }
}

// ---------- Test Explorer ----------

function createTestController(): vscode.Disposable[] {
  const ctrl = vscode.tests.createTestController('aoc', 'Advent of Code')
  const dayItems = new Map<string, vscode.TestItem>()

  const fileLabel = (dir: string, file: string) => {
    if (file === 'input.txt') return 'actual input'
    const n = file.match(/^input_example(\d*)\.txt$/)?.[1]
    const parts = Object.keys(answerStore(dir).examples?.[file] ?? {})
    return `example ${n || 1}${parts.length ? ` (part ${parts.join(' & ')})` : ''}`
  }
  const fileDescription = (dir: string, file: string) => {
    const store = answerStore(dir)
    const expected = file === 'input.txt' ? store.correct : store.examples?.[file]
    const entries = Object.entries(expected ?? {})
    return entries.length ? entries.map(([p, v]) => `P${p} = ${v}`).join(', ') : ''
  }

  const resolveDay = (item: vscode.TestItem) => {
    const dir = item.uri!.fsPath.replace(/[\\/]solver\.ts$/, '')
    item.children.replace(
      inputFiles(dir).map((file) => {
        const child = ctrl.createTestItem(
          `${item.id}/${file}`,
          fileLabel(dir, file),
          vscode.Uri.file(path.join(dir, file)),
        )
        child.description = fileDescription(dir, file)
        return child
      }),
    )
  }

  const addSolver = (uri: vscode.Uri) => {
    const day = dayFromPath(uri.fsPath)
    if (!day) return
    let yearItem = ctrl.items.get(String(day.year))
    if (!yearItem) {
      yearItem = ctrl.createTestItem(String(day.year), String(day.year))
      yearItem.sortText = String(9999 - day.year) // newest year first
      ctrl.items.add(yearItem)
    }
    const id = `${day.year}/${day.day}`
    const item = ctrl.createTestItem(id, `Day ${day.day}`, uri)
    item.sortText = String(day.day).padStart(2, '0')
    item.canResolveChildren = true
    yearItem.children.add(item)
    dayItems.set(id, item)
  }

  ctrl.resolveHandler = async (item) => {
    if (!item) {
      for (const uri of await vscode.workspace.findFiles(SOLVER_GLOB, '**/node_modules/**')) addSolver(uri)
      return
    }
    if (dayItems.has(item.id)) resolveDay(item)
  }

  // Keep children fresh when inputs or answers change (fetch, new example, submit).
  const watcher = vscode.workspace.createFileSystemWatcher(
    '**/[0-9][0-9][0-9][0-9]/*/{input*.txt,.answers.json,solver.ts}',
  )
  const refresh = (uri: vscode.Uri) => {
    const day = dayFromPath(uri.fsPath)
    if (!day) return
    const item = dayItems.get(`${day.year}/${day.day}`)
    if (item) resolveDay(item)
    else if (uri.fsPath.endsWith('solver.ts')) addSolver(uri)
  }
  watcher.onDidCreate(refresh)
  watcher.onDidChange(refresh)
  watcher.onDidDelete(refresh)

  const runHandler = async (request: vscode.TestRunRequest, token: vscode.CancellationToken) => {
    if (request.continuous) {
      // Re-run the requested days whenever a file in them is saved.
      const sub = vscode.workspace.onDidSaveTextDocument((doc) => {
        const day = dayFromPath(doc.uri.fsPath)
        if (!day) return
        const dayItem = dayItems.get(`${day.year}/${day.day}`)
        const included =
          !request.include ||
          request.include.some((i) => i === dayItem || i.parent === dayItem || i.id === String(day.year))
        if (dayItem && included) runTests(new vscode.TestRunRequest([dayItem]), token)
      })
      token.onCancellationRequested(() => sub.dispose())
      return
    }
    await runTests(request, token)
  }

  const runTests = async (request: vscode.TestRunRequest, token: vscode.CancellationToken) => {
    const run = ctrl.createTestRun(request)
    // Group requested items by day; a day/year request runs every file of the day.
    const byDay = new Map<vscode.TestItem, Set<string> | null>()
    const addDay = (dayItem: vscode.TestItem, file: string | null) => {
      if (!dayItem.children.size) resolveDay(dayItem)
      const current = byDay.get(dayItem)
      if (file == null || current === null) byDay.set(dayItem, null)
      else byDay.set(dayItem, new Set([...(current ?? []), file]))
    }
    const queue = request.include ? [...request.include] : [...dayItems.values()]
    for (const item of queue) {
      if (dayItems.has(item.id)) addDay(item, null)
      else if (item.parent && dayItems.has(item.parent.id)) addDay(item.parent, item.id.split('/').pop()!)
      else item.children.forEach((child) => queue.push(child)) // year
    }

    for (const [dayItem, files] of byDay) {
      if (token.isCancellationRequested) break
      const children: vscode.TestItem[] = []
      dayItem.children.forEach((c) => (!files || files.has(c.id.split('/').pop()!)) && children.push(c))
      children.forEach((c) => run.started(c))
      const day = dayFromPath(dayItem.uri!.fsPath)!
      try {
        const reports = await report(day, files ? [...files] : null, token)
        for (const r of reports) {
          const item = dayItem.children.get(`${dayItem.id}/${r.file}`)
          if (!item) continue
          applyReport(run, item, r)
        }
      } catch (e) {
        const message = new vscode.TestMessage(e instanceof Error ? e.message : String(e))
        children.forEach((c) => run.errored(c, message))
      }
    }
    run.end()
  }

  const profile = ctrl.createRunProfile('Run', vscode.TestRunProfileKind.Run, runHandler, true)
  profile.supportsContinuousRun = true

  return [ctrl, watcher]
}

function applyReport(run: vscode.TestRun, item: vscode.TestItem, r: FileReport) {
  const summary = r.parts.map((p) => `P${p.part} ${p.mark} ${p.detail}`).join('   ')
  run.appendOutput(`${item.label}: ${summary}\r\n${r.output.map((l) => `  │ ${l}`).join('\r\n')}\r\n`, undefined, item)
  item.description = summary || 'no result() calls'

  if (r.error) {
    const message = new vscode.TestMessage(r.error)
    run.errored(item, message, r.ms)
  } else if (r.status === 'failed') {
    const messages = r.parts
      .filter((p) => p.mark === '✖')
      .map((p) =>
        p.expected != null && p.actual != null
          ? vscode.TestMessage.diff(`Part ${p.part}: ${p.detail}`, p.expected, p.actual)
          : new vscode.TestMessage(`Part ${p.part}: ${p.detail}`),
      )
    run.failed(item, messages, r.ms)
  } else if (r.status === 'pending') {
    run.skipped(item)
  } else {
    run.passed(item, r.ms)
  }
}

// ---------- running run.ts headlessly ----------

let nodePath: Promise<string> | null = null

function resolveNode(): Promise<string> {
  const configured = vscode.workspace.getConfiguration('aoc').get<string>('nodePath')
  if (configured) return Promise.resolve(configured)
  // VS Code launched from the Dock doesn't see nvm's PATH; ask an interactive login shell.
  nodePath ??= new Promise((resolve) => {
    const shell = process.env.SHELL || '/bin/zsh'
    execFile(shell, ['-ilc', 'command -v node'], { timeout: 10000 }, (err, stdout) => {
      const found = stdout?.trim().split('\n').pop()
      resolve(!err && found && fs.existsSync(found) ? found : 'node')
    })
  })
  return nodePath
}

async function report(day: Day, files: string[] | null, token: vscode.CancellationToken): Promise<FileReport[]> {
  const pkg = readJson<{ scripts?: { start?: string } }>(path.join(root, 'package.json'), {})
  const start = pkg.scripts?.start?.split(/\s+/)
  if (!start || start[0] !== 'node') throw new Error('package.json "start" script must start with `node`')
  const args = [...start.slice(1), String(day.day), '--year', String(day.year), 'report']
  if (files) args.push('--files', files.join(','))

  const node = await resolveNode()
  return new Promise((resolve, reject) => {
    const child = spawn(node, args, { cwd: root })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d) => (stdout += d))
    child.stderr.on('data', (d) => (stderr += d))
    token.onCancellationRequested(() => child.kill())
    child.on('error', reject)
    child.on('close', () => {
      const line = stdout.split('\n').find((l) => l.startsWith(REPORT_PREFIX))
      if (!line) return reject(new Error((stderr || stdout).trim() || 'run.ts produced no report'))
      resolve(JSON.parse(line.slice(REPORT_PREFIX.length)).files)
    })
  })
}

// ---------- unlock countdown ----------

function lastDayOf(year: number) {
  return year >= 2025 ? 12 : 25
}

/** Today's puzzle if it is unlocked, otherwise the next one to unlock (this or next December). */
function currentOrNextPuzzle(now = Date.now()) {
  const year = new Date(now).getUTCFullYear()
  for (const y of [year, year + 1]) {
    for (let d = 1; d <= lastDayOf(y); d++) {
      const unlock = Date.UTC(y, 11, d, UNLOCK_HOUR_UTC)
      const nextUnlock = d < lastDayOf(y) ? Date.UTC(y, 11, d + 1, UNLOCK_HOUR_UTC) : Infinity
      if (now < unlock) return { year: y, day: d, unlock, unlocked: false }
      if (now < nextUnlock && now - unlock < 24 * 3600 * 1000) return { year: y, day: d, unlock, unlocked: true }
    }
  }
  return { year: year + 1, day: 1, unlock: Date.UTC(year + 1, 11, 1, UNLOCK_HOUR_UTC), unlocked: false }
}

function createCountdown(): vscode.Disposable[] {
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50)
  item.command = 'aoc.today'

  const update = () => {
    const next = currentOrNextPuzzle()
    const remaining = next.unlock - Date.now()
    if (next.unlocked) {
      const exists = fs.existsSync(path.join(root, String(next.year), String(next.day), 'input.txt'))
      item.text = `$(star) AoC day ${next.day}`
      item.tooltip = exists ? 'Open today’s solver' : 'Unlocked — click to fetch the input and open the solver'
      item.show()
    } else if (remaining < 24 * 3600 * 1000) {
      item.text = `$(clock) AoC day ${next.day} in ${formatDuration(remaining)}`
      item.tooltip = 'Click to scaffold the day now; run.ts fetches the input at unlock'
      item.show()
    } else {
      item.hide()
    }
  }
  update()
  const timer = setInterval(update, 1000)
  return [item, { dispose: () => clearInterval(timer) }]
}

function formatDuration(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
