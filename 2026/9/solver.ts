import { connect } from 'http2'
import { Direction } from 'readline'
import { CardinalDirection, parseMap, parseNumber, parseNumbersFromStr, result, sum } from '../../shared/utils'

const printTimes = {
  '|': 2,
  '-': 3,
  F: 5,
  '7': 7,
  L: 11,
  J: 13,
}

export const solver: Solver = (inputStr) => {
  const grid = parseGrid(inputStr)
  result(1, part1(grid))
  result(2, part2(grid))
}

function stringifyId(x: number, y: number) {
  return `${x},${y}`
}

function parseId(id: string) {
  const [x, y] = parseNumbersFromStr(id)
  return { x, y }
}

function part1(grid: Grid) {
  const values: Record<string, number> = {}

  // console.log(grid.print())

  while (true) {
    let changed = 0

    grid.iterate((item, x, y) => {
      if (item !== '.') {
        processPrintTime(item, x, y)
        return
      }

      const neighborEntries = grid.getNeighborEntries([x, y])

      const connectable: [CardinalDirection, string][] = []
      const walls: CardinalDirection[] = []
      const unknowns: CardinalDirection[] = []

      for (const [direction, neighbor] of neighborEntries) {
        if (neighbor === '.') {
          unknowns.push(direction)
          continue
        }
        if (canConnect(neighbor, direction as Direction)) {
          connectable.push([direction, neighbor])
        } else {
          walls.push(direction)
        }
      }

      if (connectable.length === 2) {
        const connection = connect(connectable[0][0], connectable[1][0])
        addItem(connection, x, y)
        changed++
      } else if (connectable.length === 1 && unknowns.length === 1) {
        const connection = connect(connectable[0][0], unknowns[0])
        addItem(connection, x, y)
        changed++
      } else if (connectable.length === 0 && unknowns.length === 2) {
        const connection = connect(unknowns[0], unknowns[1])
        addItem(connection, x, y)
        changed++
      }
    })

    if (changed === 0) {
      break
    }

    function addItem(item: string, x: number, y: number) {
      grid.setItem([x, y], item)
      processPrintTime(item, x, y)
    }
  }

  function processPrintTime(item: string, x: number, y: number) {
    const printTime = printTimes[item]

    if (printTime) {
      const id = stringifyId(x, y)

      if (!values[id]) {
        let positionFactor = 1
        positionFactor += x * 1000
        positionFactor += y
        values[id] = printTime * positionFactor
      }
    }
  }

  // console.log(grid.print())

  return sum(...Object.values(values))
}

function part2(grid: Grid) {
  type Section = {
    parts: Set<string>
    ends: [string, string]
  }

  const sectionsByJunction: Record<string, Section> = {}
  const sections = new Set<Section>()

  function processSection(id: string, x: number, y: number) {
    sectionsByJunction[id] = {
      parts: new Set(),
      ends: [id, id],
    }
    const section = sectionsByJunction[id]!
    sections.add(section)

    function processNeighbors(currentId: string, x: number, y: number, forcedIndex?: number) {
      section.parts.add(currentId)

      const filteredNeighbors = grid.getNeighborCoords([x, y]).filter((neighbor) => {
        const hasParent = !section.parts.has(stringifyId(neighbor.x, neighbor.y))
        const connectable = canConnect(grid.getItem([neighbor.x, neighbor.y]), neighbor.direction)
        return hasParent && connectable
      })

      filteredNeighbors.forEach((neighbor, index) => {
        const neighborId = stringifyId(neighbor.x, neighbor.y)
        const effectiveIndex = forcedIndex ?? index
        section.ends[effectiveIndex] = neighborId

        processNeighbors(neighborId, neighbor.x, neighbor.y, effectiveIndex)
      })
    }

    processNeighbors(id, x, y)
  }

  grid.iterate((item, x, y) => {
    if (item === '#' || item === '.') {
      return
    }
    const id = stringifyId(x, y)
    if (sectionsByJunction[id] == null) {
      processSection(id, x, y)
    }
  })

  console.log(sections)

  for (const section of sections) {
    for (const [index, end] of section.ends.entries()) {
      const id = parseId(end)
      const neigbors = grid.getNeighborCoords([id.x, id.y])
      for (const neighbor of neigbors) {
        const connectable = canConnect(grid.getItem([id.x, id.y]), neighbor.direction)
        const neighborId = stringifyId(neighbor.x, neighbor.y)
        const isPart = section.parts.has(neighborId)
        if (connectable && !isPart) {
          section.ends[index] = neighborId
        }
      }
    }
  }

  console.log(sections)

  return 234234
}

type Direction = 'S' | 'N' | 'E' | 'W'

const verticals = new Set(['S', 'N'])
const horizontal = new Set(['E', 'W'])

const connectionMap = {
  W: new Set(['F', 'L', '-']),
  E: new Set(['7', 'J', '-']),
  N: new Set(['7', 'F', '|']),
  S: new Set(['L', 'J', '|']),
}

function canConnect(to: string, direction: Direction) {
  return connectionMap[direction]?.has(to)
}

function connect(first: CardinalDirection, second: CardinalDirection) {
  if (horizontal.has(first) && horizontal.has(second)) {
    return '-'
  }
  if (verticals.has(first) && verticals.has(second)) {
    return '|'
  }

  const [d1, d2] = [first, second].sort()

  if (d1 === 'E') {
    return d2 === 'S' ? 'F' : 'L'
  }

  if (d2 === 'W') {
    return d1 === 'S' ? '7' : 'J'
  }

  throw new Error(`Could not connect ${first} to ${second}`)
}

type Grid = ReturnType<typeof parseGrid>

function parseGrid(inputStr: string) {
  return parseMap(inputStr)
}
