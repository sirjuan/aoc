import { GridMap, parseMap, parseNumber, result, sum } from '../../shared/utils'
import { PriorityQueue } from '../../shared/queue'

export const solver: Solver = (inputStr) => {
  const maps = inputStr.split('\n\n')
  const res1 = maps.reduce((res, map) => res * part1(map), 1)
  result(1, res1)
  const res2 = maps.reduce((res, map) => res * part2(map), 1)
  result(2, res2)
}

function part1(mapStr: string) {
  const { robots, grid } = parseInput(mapStr)

  function findShortestPath(initial: string) {
    const visited = new Set([initial])
    return shortestPath({
      initial,
      isTarget: (node) => grid.checkItem(parseCoord(node), 'S'),
      edges: (node) => {
        const edges: [string, number][] = []
        const coord = parseCoord(node)

        grid.getNeighborsWithCoords(coord).forEach((n) => {
          if ((n.item === '.' || n.item === 'S') && !visited.has(stringifyCoord([n.x, n.y]))) {
            edges.push([stringifyCoord([n.x, n.y]), 1])
          }
        })

        return edges
      },
    })
  }

  return sum(...robots.map(findShortestPath))
}

function part2(mapStr: string) {
  const { robots, targets, grid } = parseInput(mapStr)

  const maxDistance = getDistances(targets, grid)

  const targetSet = new Set(targets)
  const initial = stringifyId(robots)
  const path = shortestPath({
    initial,
    isTarget: (node) => parseId(node).every((point) => targetSet.has(point)),
    comparator: (a, b) => a[1] + maxDistance(a[0]) - (b[1] + maxDistance(b[0])),
    edges: (node) => {
      const edges: [string, number][] = []

      moves.forEach((moveFn) => {
        let newPoints: string[] = []

        parseId(node).forEach((point) => {
          const coord = parseCoord(point)
          const newCoord = moveFn(coord)
          const item = grid.getItem(newCoord)
          const newPoint = stringifyCoord(newCoord)

          if (validMoves.has(item)) {
            newPoints.push(newPoint)
          } else {
            newPoints.push(point)
          }
        })

        edges.push([stringifyId(newPoints), 1])
      })

      return edges
    },
  })

  return path
}

function getDistances(targets: string[], grid: Grid) {
  const distanceMap: Record<string, number> = {}

  // Gather distances from each waypoint to shelter
  targets.forEach((target) => {
    const queue = [{ id: target, distance: 0 }]

    while (queue.length > 0) {
      const item = queue.shift()!
      const [x, y] = parseCoord(item.id)

      for (const n of grid.getNeighborsWithCoords([x, y])) {
        const nId = stringifyCoord([n.x, n.y])
        if (n.item != null && validMoves.has(n.item) && distanceMap[nId] == null) {
          queue.push({ id: nId, distance: item.distance + 1 })
          distanceMap[nId] = item.distance + 1
        }
      }
    }
  })

  /**
   * Distance of the slowest robot to the shelter
   */
  function maxDistance(id: string) {
    return Math.max(...parseId(id).map((coord) => distanceMap[coord] ?? 0))
  }

  return maxDistance
}

function shortestPath<T>({
  initial,
  isTarget,
  edges,
  comparator,
}: {
  initial: T
  isTarget: (node: T) => boolean
  edges: (node: T) => [T, number][]
  comparator?: (a: [T, number], b: [T, number]) => number
}): number {
  const distances = new Map<T, number>()
  distances.set(initial, 0)

  const queue = new PriorityQueue({
    initial: [initial],
    comparator: (a: T, b: T) =>
      comparator == null
        ? distances.get(a)! - distances.get(b)!
        : comparator?.([a, distances.get(a)!], [b, distances.get(b)!]),
  })

  const targets = new Set<T>()
  let target = Infinity

  main: while (!queue.isEmpty()) {
    const current = queue.pop()

    for (const [point, distance] of edges(current)) {
      const dist = distances.get(current)! + distance

      if (dist > target) {
        continue
      }

      if (isTarget(point)) {
        if (dist > target) {
          break main
        }
        targets.add(point)
        target = dist
        break main
      }

      const existing = distances.get(point)

      if (existing == null || dist < existing) {
        distances.set(point, dist)
        queue.push(point)
      }
    }
  }

  return target
}

function parseInput(mapStr: string) {
  const robots: string[] = []
  const targets: string[] = []
  const grid = parseMap(mapStr, {
    iterator(char, x, y) {
      if (char === '@') {
        robots.push(stringifyCoord([x, y]))
      }
      if (char === 'S') {
        targets.push(stringifyCoord([x, y]))
      }
    },
  })
  return { grid, robots, targets }
}

type Grid = GridMap<string>
type Coord = [x: number, y: number]

const validMoves = new Set(['.', 'S', '@'])

const idCache: Record<string, string[]> = {}
const coordCache: Record<string, Coord> = {}

function stringifyId(arr: string[]) {
  const id = arr.join('|')
  idCache[id] = arr
  return id
}

function parseId(id: string) {
  const cached = idCache[id]
  if (cached) {
    return cached
  }
  const parsed = id.split('|')
  idCache[id] = parsed
  return parsed
}

function stringifyCoord(coord: Coord) {
  const coordString = `${coord[0]},${coord[1]}`
  coordCache[coordString] = coord
  return coordString
}

function parseCoord(str: string): Coord {
  const cached = coordCache[str]
  if (cached) {
    return cached
  }
  const coord = str.split(',').map(parseNumber) as Coord
  coordCache[str] = coord
  return coord
}

function up([x, y]: [x: number, y: number]): Coord {
  return [x, y - 1]
}

function down([x, y]: [x: number, y: number]): Coord {
  return [x, y + 1]
}

function left([x, y]: [x: number, y: number]): Coord {
  return [x - 1, y]
}

function right([x, y]: [x: number, y: number]): Coord {
  return [x + 1, y]
}

const moves = [up, down, left, right]
