import { search } from '../../shared/search'
import { parseMap, parseNumber, result } from '../../shared/utils'

type Direction = 'N' | 'E' | 'S' | 'W'
type Coord = [number, number]

export const solver: Solver = (inputStr) => {
  let initial: string
  let endPosition = ''
  const map = parseMap(inputStr, {
    iterator: (char, x, y) => {
      if (char === 'S') {
        initial = stringify([x, y], 'E')
        return '.'
      }
      if (char === 'E') {
        endPosition = stringify([x, y])
        return '.'
      }
    },
  })

  const found = search({
    start: initial!,
    isTarget: (node) => endPosition === node.split('-')[0],
    edges: (node: string): [string, number][] => {
      const [coord, direction] = parse(node)
      const delta = getDelta(direction)
      const next = addCoords(coord, delta)
      const edges: [string, number][] = []

      if (map.getItem(next) === '.') {
        edges.push([stringify(next, direction), 1])
      }

      for (const [delta, turn] of getTurnsWithDelta(direction)) {
        if (map.getItem(addCoords(coord, delta)) === '.') {
          edges.push([stringify(coord, turn), 1000])
        }
      }

      return edges
    },
  })

  // Tiles on any best path; a node is "x,y-direction", so drop the direction
  const points = new Set(found.bestPathNodes().map((node) => node.split('-')[0]))

  result(1, found.distance)
  result(2, points.size)
}

function getTurns(direction: Direction): [Direction, Direction] {
  switch (direction) {
    case 'N':
      return ['W', 'E']
    case 'E':
      return ['N', 'S']
    case 'S':
      return ['E', 'W']
    case 'W':
      return ['S', 'N']
  }
}

function getDelta(direction: Direction): Coord {
  return (
    {
      N: [0, -1],
      E: [1, 0],
      S: [0, 1],
      W: [-1, 0],
    } satisfies Record<Direction, Coord>
  )[direction as Direction]
}

function getTurnsWithDelta(direction: Direction): [Coord, Direction][] {
  return getTurns(direction).map((turn) => [getDelta(turn), turn])
}

function addCoords(a: Coord, b: Coord): Coord {
  return [a[0] + b[0], a[1] + b[1]]
}

function stringify(coord: Coord, direction?: Direction): string {
  return [coord.join(','), direction].filter(Boolean).join('-')
}

function parse(node: string): [Coord, Direction] {
  const [pos, dir] = node.split('-')
  return [pos.split(',').map(parseNumber) as Coord, dir as Direction]
}

