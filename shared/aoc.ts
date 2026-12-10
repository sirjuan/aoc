import { execFile } from 'child_process'

// Thin client for adventofcode.com. Puzzles unlock at midnight US Eastern (UTC-5) = 07:00 Helsinki.
const BASE = 'https://adventofcode.com'
const UNLOCK_HOUR_UTC = 5
const LOGIN_URL = `${BASE}/auth/login`
const USER_AGENT = process.env.AOC_USER_AGENT ?? 'personal aoc runner (node fetch)'

export class AocError extends Error {}

export function unlockTime(year: number, day: number) {
  return new Date(Date.UTC(year, 11, day, UNLOCK_HOUR_UTC))
}

export function puzzleUrl(year: number, day: number) {
  return `${BASE}/${year}/day/${day}`
}

export function openInBrowser(url: string) {
  if (process.platform === 'darwin') execFile('open', [url])
  else console.log(url)
}

export function looksLikeErrorPage(text: string) {
  const start = text.trimStart().slice(0, 200)
  return [
    "Please don't repeatedly request",
    'Puzzle inputs differ by user',
    '<!DOCTYPE',
    '<html',
    '404 Not Found',
    '500 Internal Server Error',
  ].some((prefix) => start.startsWith(prefix))
}

async function request(path: string, init: RequestInit = {}) {
  const session = process.env.SESSION_TOKEN
  if (!session) sessionHelp('SESSION_TOKEN is missing from .env')
  const headers = new Headers(init.headers)
  headers.set('cookie', `session=${session}`)
  headers.set('user-agent', USER_AGENT)
  const response = await fetch(`${BASE}${path}`, { ...init, redirect: 'manual', headers })
  const body = await response.text()
  // An expired/invalid cookie gets 500 (or 400 "Puzzle inputs differ by user. Please log in")
  // on authenticated endpoints, or a redirect to the login page.
  if ([302, 400, 401, 403, 500].includes(response.status)) {
    sessionHelp(`Session rejected (HTTP ${response.status}) — it has probably expired`)
  }
  return { status: response.status, ok: response.ok, body }
}

export async function fetchInput(year: number, day: number) {
  const { status, ok, body } = await request(`/${year}/day/${day}/input`)
  if (status === 404 || body.startsWith("Please don't repeatedly request")) {
    throw new AocError(`Puzzle ${year}/${day} is not available yet (HTTP ${status})`)
  }
  if (!ok || looksLikeErrorPage(body)) {
    throw new AocError(`Unexpected input response (HTTP ${status}): ${body.slice(0, 200)}`)
  }
  return body
}

export interface ExampleCase {
  input: string
  /** Expected answer per part, when the text pairs one with this example. */
  answers: Record<number, string>
}

export interface PuzzlePage {
  /** Markdown of all visible parts (part 2 appears once part 1 is solved). */
  markdown: string
  /** Example inputs in page order, each with the answers the text gives for it. */
  examples: ExampleCase[]
  /** Per part, every highlighted `code` value — a fallback when an example has no paired answer. */
  exampleAnswers: string[][]
  /** Accepted answers shown on the page, in part order. */
  solved: string[]
}

export async function fetchPuzzlePage(year: number, day: number, realInput?: string | null): Promise<PuzzlePage> {
  const { status, ok, body } = await request(`/${year}/day/${day}`)
  if (!ok) throw new AocError(`Unexpected puzzle page response (HTTP ${status})`)
  if (!body.includes('<div class="user">')) sessionHelp('Not logged in on the puzzle page')
  return parsePuzzlePage(body, realInput)
}

export function parsePuzzlePage(body: string, realInput?: string | null): PuzzlePage {
  const articles = [...body.matchAll(/<article class="day-desc">([\s\S]*?)<\/article>/g)].map((m) => m[1])
  // Walkthroughs and diagrams are full of markers and prose that never occur in the real input, so an
  // example must (nearly) only use characters the real input uses. Digits count as one class, and a
  // little slack covers noise like the random symbols in "corrupted memory" puzzles.
  const charClass = (c: string) => (/\d/.test(c) ? '0' : c)
  const inputChars = realInput ? new Set([...realInput.replace(/\s/g, '')].map(charClass)) : null
  const fitsInput = (text: string) => {
    if (!inputChars) return true
    const chars = [...text.replace(/\s/g, '')]
    const foreign = chars.filter((c) => !inputChars.has(charClass(c)))
    return chars.length > 0 && foreign.length <= chars.length * 0.25 && new Set(foreign).size <= 2
  }
  // Marked-up copies of an example ("…64 tiles that are part of a best path:" with O's) add marker
  // characters; examples recognised only by a stated answer must not contain any foreign character.
  const fitsInputStrictly = (text: string) =>
    !inputChars || [...text.replace(/\s/g, '')].every((c) => inputChars.has(charClass(c)))
  const singleLine = realInput != null && !realInput.trim().includes('\n')

  const HIGHLIGHT = /<(?:code><em|em><code)>([^<]*)<\/(?:em><\/code|code><\/em)>/g

  // 1. Example blocks: <pre> introduced by "For example:", "Here's a larger example:" etc. — but not
  //    "the larger example would now look like this:" (a derived view, not input). A block is also an
  //    example when its intro states the answer ("This map contains <em>5</em> squares:", "These maps each
  //    contain two squares:"), and blocks that directly follow an example block share its intro.
  //    Other derived views: "you would end up with this:", "can be repaired like this:", "where the first
  //    example left off:", "the above example unfolds into …:", "this resulting mainboard …:".
  //    "This larger mainboard has …:" introduces another example.
  const blockEvents = articles.map((article) => {
    const events: { pos: number; introPos: number; text: string; answer: string | null }[] = []
    let prevEnd = 0
    let prev: { accepted: boolean; answer: string | null; strict: boolean; introPos: number } | null = null
    for (const match of article.matchAll(/<pre><code>([\s\S]*?)<\/code><\/pre>/g)) {
      const betweenStart = prevEnd
      const between = article.slice(prevEnd, match.index)
      prevEnd = match.index! + match[0].length
      let accepted: boolean
      let answer: string | null
      let strict = false
      let introPos: number
      if (prev && stripTags(between).trim() === '') {
        ;({ accepted, answer, strict, introPos } = prev)
      } else {
        const introMatch = between.match(/<p>((?:(?!<p>)[\s\S])*)<\/p>\s*$/)
        const introHtml = introMatch?.[1] ?? ''
        introPos = introMatch ? betweenStart + introMatch.index! : match.index!
        const intro = decodeEntities(stripTags(introHtml)).replace(/\s+/g, ' ').trim()
        const lastSentence = intro.split(/[.!?)]\s/).pop() ?? ''
        answer = introAnswer(introHtml, lastSentence)
        const namesExample = /example|\b(?:larger|bigger|smaller)\b/i.test(lastSentence)
        accepted =
          lastSentence.endsWith(':') &&
          !/look like|would be|as follows|like this|end up with|left off|above|\bresult(?:ing)?\b/i.test(lastSentence) &&
          (namesExample || answer != null)
        strict = !/example/i.test(lastSentence)
      }
      prev = { accepted, answer, strict, introPos }
      if (!accepted) continue
      let text = decodeEntities(stripTags(match[1]))
      // AoC wraps long lines for display; a one-line input means a one-line example.
      if (singleLine) text = text.replace(/\n/g, '') + '\n'
      const clean = fitsInputStrictly(text)
      if (strict ? !clean : !fitsInput(text)) continue
      events.push({ pos: match.index!, introPos, text, answer: clean ? answer : null })
    }
    return events
  })

  // 2. Without blocks, short one-line inputs are given inline: "For example, suppose the robot had a
  //    program of <code>obbvb</code>:" or as list items "A robot with program <code>roygbv</code> … <em>11</em>".
  const useInline = singleLine && blockEvents.every((events) => events.length === 0)
  const inlineEvents = articles.map((article) => {
    const events: { pos: number; text: string }[] = []
    if (!useInline) return events
    for (const m of article.matchAll(/<(p|li)>([\s\S]*?)<\/\1>/g)) {
      const isListPair = m[1] === 'li' && m[2].search(HIGHLIGHT) >= 0
      if (!isListPair && !/for example|example[^.]*:/i.test(stripTags(m[2]))) continue
      for (const code of m[2].matchAll(/<code>([^<]+)<\/code>/g)) {
        const text = decodeEntities(code[1])
        if (text.length > 1 && fitsInput(text)) {
          events.push({ pos: m.index! + m[0].indexOf(code[0]), text: text + '\n' })
          // In "program X could be rearranged into Y, distance Z" only X is input.
          if (isListPair) break
        }
      }
    }
    return events
  })

  // 3. Pair answers with examples, only where the text makes it unambiguous enough:
  //    - a block whose intro states the answer ("This map contains 5 squares:"),
  //    - otherwise a block: the last highlight between it and the next example's intro (checked on 2024–2026),
  //    - a part without blocks of its own reuses a lone example: the part's last highlight,
  //    - an inline example: the first highlight after it ("…program of obbvb: … distance of 16"),
  //    - a list item: the highlight in the same item ("program roygbv would travel … 11").
  //    Other examples get no expected answer; they are only compared to the highlighted values.
  const examples: ExampleCase[] = []
  const add = (input: string) => {
    let c = examples.find((e) => e.input === input)
    if (!c) examples.push((c = { input, answers: {} }))
    return c
  }
  articles.forEach((article, i) => {
    const part = i + 1
    const highlights = [...article.matchAll(HIGHLIGHT)].map((m) => ({ pos: m.index!, value: decodeEntities(m[1]) }))
    const events = blockEvents[i]
    events.forEach((event, k) => {
      const c = add(event.text)
      if (event.answer != null) {
        c.answers[part] ??= event.answer
        return
      }
      if (useInline) return
      const until = events.slice(k + 1).find((e) => e.introPos !== event.introPos)?.introPos ?? Infinity
      const own = highlights.filter((h) => h.pos > event.pos && h.pos < until).at(-1)
      if (own) c.answers[part] ??= own.value
    })
    if (!events.length && examples.length === 1 && highlights.length && !useInline) {
      // Skip when that highlight answers only a piece of the example ("In the third region of the
      // example, … is 34"): the answer for the whole example is then not in the text.
      const last = highlights[highlights.length - 1]
      const sentenceStart = Math.max(article.lastIndexOf('<p>', last.pos), article.lastIndexOf('<li>', last.pos))
      const sentence = stripTags(article.slice(sentenceStart, last.pos)).split(/[.!?]\s/).pop() ?? ''
      if (!/\b(?:first|second|third|fourth|fifth|sixth|last|other|each)\b/i.test(sentence)) {
        examples[0].answers[part] ??= last.value
      }
    }
    inlineEvents[i].forEach((event) => {
      const c = add(event.text)
      const next = highlights.find((h) => h.pos > event.pos)
      if (next) c.answers[part] ??= next.value
    })
  })

  return {
    markdown: articles.map(htmlToMarkdown).join('\n\n'),
    examples,
    exampleAnswers: articles.map((a) => [...a.matchAll(HIGHLIGHT)].map((m) => decodeEntities(m[1]))),
    solved: [...body.matchAll(/Your puzzle answer was <code>([^<]*)<\/code>/g)].map((m) => decodeEntities(m[1])),
  }
}

export type SubmitResult =
  | { kind: 'correct' }
  | { kind: 'wrong'; hint: 'high' | 'low' | null; message: string }
  | { kind: 'wait'; message: string }
  | { kind: 'wrong-level'; message: string }

export async function submitAnswer(year: number, day: number, part: number, answer: string): Promise<SubmitResult> {
  const { status, body } = await request(`/${year}/day/${day}/answer`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ level: String(part), answer }).toString(),
  })
  const article = body.match(/<article>([\s\S]*?)<\/article>/)?.[1]
  if (!article) throw new AocError(`Unexpected answer response (HTTP ${status}): ${body.slice(0, 200)}`)
  const message = decodeEntities(stripTags(article)).replace(/\s+/g, ' ').trim()

  if (message.startsWith("That's the right answer")) return { kind: 'correct' }
  if (message.startsWith("That's not the right answer")) {
    const hint = /too high/.test(message) ? 'high' : /too low/.test(message) ? 'low' : null
    return { kind: 'wrong', hint, message }
  }
  if (message.startsWith('You gave an answer too recently')) return { kind: 'wait', message }
  return { kind: 'wrong-level', message }
}

function sessionHelp(reason: string): never {
  console.error(`✖ ${reason}.`)
  console.error(`  1. Log in at ${LOGIN_URL}${process.platform === 'darwin' ? ' (opening it now)' : ''}`)
  console.error('  2. DevTools → Application → Cookies → adventofcode.com → copy `session`')
  console.error('  3. Set SESSION_TOKEN=<value> in .env and re-run')
  openInBrowser(LOGIN_URL)
  process.exit(1)
}

// --- Minimal HTML → Markdown for AoC's very regular article markup ---

function htmlToMarkdown(html: string) {
  const blocks: string[] = []
  const stash = (text: string) => `\u0000${blocks.push(text) - 1}\u0000`

  const md = html
    .replace(/<pre><code>([\s\S]*?)<\/code><\/pre>/g, (_, code) =>
      stash('```\n' + decodeEntities(stripTags(code)).replace(/\n$/, '') + '\n```'),
    )
    .replace(/<(?:code><em|em><code)>([\s\S]*?)<\/(?:em><\/code|code><\/em)>/g, (_, c) =>
      stash(`**\`${decodeEntities(stripTags(c))}\`**`),
    )
    .replace(/<code>([\s\S]*?)<\/code>/g, (_, c) => stash(`\`${decodeEntities(stripTags(c))}\``))
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/g, '## $1\n\n')
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/g, '**$1**')
    .replace(
      /<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g,
      (_, href, text) => `[${text}](${href.startsWith('/') ? BASE + href : href})`,
    )
    .replace(/<li>([\s\S]*?)<\/li>/g, '- $1\n')
    .replace(/<\/?ul>/g, '\n')
    .replace(/<p>([\s\S]*?)<\/p>/g, '$1\n\n')

  return decodeEntities(stripTags(md))
    .replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)])
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const NUMBER_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
]

/**
 * The answer an intro sentence states for the block(s) after it: a highlighted value
 * ("This map contains <em>5</em> squares:") or a count ("each of these maps contains one square:").
 */
function introAnswer(introHtml: string, lastSentence: string): string | null {
  const highlighted = [...introHtml.matchAll(/<(?:code><em|em><code)>([^<]*)<\/(?:em><\/code|code><\/em)>/g)]
  if (highlighted.length && lastSentence.endsWith(':')) {
    const value = decodeEntities(highlighted[highlighted.length - 1][1])
    // "This map contains 5 squares", "has a total price of 368", "would take 50104 microseconds" — but
    // not "with as few as 3 presses".
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (new RegExp(`\\b(?:contains?|has|have|takes?)\\b[^:]{0,30}?(?<![\\w,])${escaped}(?![\\w,])`, 'i').test(lastSentence))
      return value
  }
  const count = lastSentence.match(/\b(?:contains?|has|have)\s+(\d+|[a-z]+)\b/i)?.[1].toLowerCase()
  if (count == null) return null
  if (/^\d+$/.test(count)) return count
  const index = NUMBER_WORDS.indexOf(count)
  return index >= 0 ? String(index) : null
}

function stripTags(html: string) {
  return html.replace(/<[^>]+>/g, '')
}

function decodeEntities(text: string) {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
}
