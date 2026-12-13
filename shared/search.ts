import { PriorityQueue } from './queue'

/**
 * Shortest paths over any graph: you describe where you can go from a node, it finds the cheapest way.
 *
 * - `search` takes steps with costs: Dijkstra, or A* when you pass a `heuristic`.
 * - `bfs` is for graphs where every step costs 1: same answer as `search`, just faster.
 *
 * Nodes can be anything. Strings and numbers work as they are; for objects or arrays pass `key`,
 * because a Map compares objects by identity: `key: ({ x, y }) => `${x},${y}``.
 */

export type Key = string | number | bigint

interface Common<T> {
  /** Where the search starts. Several starts all begin at distance 0 ("from any empty tile in the left column"). */
  start: T | { all: T[] }
  /** Stop when one of these is reached. Leave it out to measure the distance to every reachable node. */
  isTarget?: (node: T) => boolean
  /** Turns a node into a Map key. Needed when nodes are objects or arrays. */
  key?: (node: T) => Key
  /** Ignore anything farther than this. */
  maxDistance?: number
}

export interface SearchOptions<T> extends Common<T> {
  /** Where you can go from `node`, and what each step costs: `[[next, cost], ...]`. */
  edges: (node: T) => Iterable<[T, number]>
  /**
   * A*: a guess of the remaining distance to the target. It must never guess more than the real
   * distance (Manhattan distance on a grid is a safe choice), or the answer can be wrong.
   */
  heuristic?: (node: T) => number
}

export interface BfsOptions<T> extends Common<T> {
  /** Where you can go from `node` in one step. */
  neighbors: (node: T) => Iterable<T>
}

export interface Found<T> {
  /** Distance to the nearest target; Infinity when none was reached (or no isTarget was given). */
  distance: number
  /** The target that was reached first, if any. */
  target: T | undefined
  /** One shortest path, start first and target last ([] when no target was reached). */
  path: () => T[]
  /** Every node on any shortest path to any nearest target (for "all tiles on a best path" puzzles). */
  bestPathNodes: () => T[]
  /** Distance from the start to `node`, if the search got there. */
  distanceTo: (node: T) => number | undefined
}

export function search<T>(options: SearchOptions<T>): Found<T> {
  const { edges, heuristic = () => 0 } = options
  const state = createState(options)
  const queue = new PriorityQueue<[T, number, number]>({ comparator: (a, b) => a[2] - b[2] })
  for (const s of state.starts) queue.push([s, 0, heuristic(s)])

  while (!queue.isEmpty()) {
    const [node, dist, priority] = queue.pop()
    // An older, longer entry for a node that has been reached more cheaply since: skip it.
    if (dist > state.distanceOf(node)) continue
    // Every target at the best distance is found; nothing left in the queue can beat it.
    if (priority > state.best) break
    if (state.arrive(node, dist)) continue

    for (const [next, cost] of edges(node)) {
      const nextDist = dist + cost
      if (state.relax(node, next, nextDist)) queue.push([next, nextDist, nextDist + heuristic(next)])
    }
  }
  return state.found()
}

export function bfs<T>(options: BfsOptions<T>): Found<T> {
  const state = createState(options)
  const queue: [T, number][] = state.starts.map((s) => [s, 0])
  // A moving head instead of queue.shift(), which copies the whole array every time.
  for (let head = 0; head < queue.length; head++) {
    const [node, dist] = queue[head]
    if (dist > state.best) break
    if (state.arrive(node, dist)) continue

    for (const next of options.neighbors(node)) {
      if (state.relax(node, next, dist + 1)) queue.push([next, dist + 1])
    }
  }
  return state.found()
}

/** Bookkeeping shared by search and bfs: distances, predecessors and the targets found. */
function createState<T>({ start, isTarget, key = (node) => node as Key, maxDistance = Infinity }: Common<T>) {
  const starts = typeof start === 'object' && start != null && 'all' in start ? start.all : [start as T]
  const distances = new Map<Key, number>()
  // All predecessors that reach a node at its best distance; more than one when paths tie.
  const previous = new Map<Key, T[]>()
  const nodes = new Map<Key, T>()
  const targets: T[] = []
  let best = Infinity

  for (const s of starts) {
    distances.set(key(s), 0)
    nodes.set(key(s), s)
  }

  return {
    starts,
    get best() {
      return best
    },
    distanceOf: (node: T) => distances.get(key(node)) ?? Infinity,

    /** Called when a node is taken from the queue; true means don't expand it. */
    arrive(node: T, dist: number) {
      if (isTarget?.(node)) {
        if (dist <= best && !targets.some((t) => key(t) === key(node))) targets.push(node)
        best = Math.min(best, dist)
        return true
      }
      return false
    },

    /** Records reaching `next` from `node` at `dist`; true when it's new or shorter, so it needs queueing. */
    relax(node: T, next: T, dist: number) {
      if (dist > maxDistance) return false
      const k = key(next)
      const known = distances.get(k)
      if (known != null && dist > known) return false
      if (known === dist) {
        previous.get(k)?.push(node)
        return false
      }
      distances.set(k, dist)
      previous.set(k, [node])
      nodes.set(k, next)
      return true
    },

    found(): Found<T> {
      const target = targets[0]
      return {
        distance: target == null ? Infinity : best,
        target,
        path: () => {
          if (target == null) return []
          const path = [target]
          for (let p = previous.get(key(target))?.[0]; p != null; p = previous.get(key(p))?.[0]) path.unshift(p)
          return path
        },
        bestPathNodes: () => {
          const seen = new Map<Key, T>(targets.map((t) => [key(t), t]))
          const stack = [...targets]
          while (stack.length) {
            for (const p of previous.get(key(stack.pop()!)) ?? []) {
              if (!seen.has(key(p))) {
                seen.set(key(p), p)
                stack.push(p)
              }
            }
          }
          return [...seen.values()]
        },
        distanceTo: (node: T) => distances.get(key(node)),
      }
    },
  }
}
