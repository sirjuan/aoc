type ParserOpts<T> = {
  iterator?: ((char: T, x: number, y: number) => void) | ((char: T, x: number, y: number) => T)
  parser?: (char: string) => T
}

export const mapUtils = {
  moveLeft: ([x, y]: [x: number, y: number]): [x: number, y: number] => [x - 1, y],
  moveRight: ([x, y]: [x: number, y: number]): [x: number, y: number] => [x + 1, y],
  moveUp: ([x, y]: [x: number, y: number]): [x: number, y: number] => [x, y - 1],
  moveDown: ([x, y]: [x: number, y: number]): [x: number, y: number] => [x, y + 1],
}

export type CardinalDirection = 'S' | 'N' | 'E' | 'W'

export function parseMap<T = string>(inputStr: string, { iterator, parser = (char) => char as T }: ParserOpts<T> = {}) {
  const horizontalLines: string[] = []
  const verticalLines: string[] = []
  const lines = inputStr.split('\n')
  const height = lines.length
  const width = lines[0].length

  /** All tiles in one flat array, row by row: the tile at (x, y) is cells[y * width + x]. */
  const cells: T[] = Array.from({ length: width * height })

  lines.forEach((line, y) => {
    horizontalLines.push(line)
    line.split('').forEach((char, x) => {
      const parsed = parser(char)
      const iterated = iterator?.(parsed, x, y)
      const item = (iterated ?? parsed) as T
      verticalLines[x] ??= ''
      verticalLines[x] += item
      if (x < width) cells[y * width + x] = item
    })
  })

  // Index API: one number per tile, for fast searches. index(x, y) = y * width + x.

  /** Offsets to the neighbouring tile: up, down, left, right. Only safe without checks if the map has a wall border. */
  const steps = [-width, width, -1, 1] as const

  function index(x: number, y: number) {
    return y * width + x
  }

  function coord(i: number): [x: number, y: number] {
    return [i % width, Math.floor(i / width)]
  }

  function at(i: number): T | undefined {
    return cells[i]
  }

  function set(i: number, value: T) {
    cells[i] = value
  }

  /** In-bounds neighbours of tile i: up, down, left, right. Unlike plain steps, never wraps to another row. */
  function neighborIndexes(i: number): number[] {
    const x = i % width
    const result: number[] = []
    if (i >= width) result.push(i - width)
    if (i + width < cells.length) result.push(i + width)
    if (x > 0) result.push(i - 1)
    if (x < width - 1) result.push(i + 1)
    return result
  }

  // Coordinate API, kept for existing solvers: thin wrappers over the flat array.

  function getItem([x, y]: [x: number, y: number]): T {
    return (inBounds([x, y]) ? cells[y * width + x] : undefined) as T
  }

  function checkItem([x, y]: [x: number, y: number], val: T): boolean {
    return getItem([x, y]) === val
  }

  function inBounds([x, y]: [x: number, y: number]): boolean {
    return x >= 0 && y >= 0 && y < height && x < width
  }

  function setItem([x, y]: [x: number, y: number], value: T) {
    cells[y * width + x] = value
  }

  function getLine(y: number): T[] {
    return cells.slice(y * width, (y + 1) * width)
  }

  function iterate(callback: (item: T, x: number, y: number) => void) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        callback(cells[y * width + x], x, y)
      }
    }
  }

  function findFirst(target: T) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const item = cells[y * width + x]
        if (item === target) {
          return { item, x, y }
        }
      }
    }
  }

  interface Neighbors {
    S: T | undefined
    N: T | undefined
    E: T | undefined
    W: T | undefined
  }

  function getNeighborsWithCoords([x, y]: [x: number, y: number]): {
    direction: CardinalDirection
    x: number
    y: number
    item: T | undefined
  }[] {
    return [
      { direction: 'S', x, y: y + 1, item: getItem([x, y + 1]) },
      { direction: 'N', x, y: y - 1, item: getItem([x, y - 1]) },
      { direction: 'E', x: x + 1, y, item: getItem([x + 1, y]) },
      { direction: 'W', x: x - 1, y, item: getItem([x - 1, y]) },
    ]
  }

  function getNeighbors([x, y]: [x: number, y: number]): Neighbors {
    const neighbors: Neighbors = {
      S: getItem([x, y + 1]),
      N: getItem([x, y - 1]),
      E: getItem([x + 1, y]),
      W: getItem([x - 1, y]),
    }

    return neighbors
  }

  function getNeighborEntries([x, y]: [x: number, y: number]) {
    const neighbors = getNeighbors([x, y])
    return Object.entries(neighbors) as [CardinalDirection, T][]
  }

  function getNeighborCount([x, y]: [x: number, y: number], condition: (item: T | undefined) => boolean): number {
    const neighbors = getNeighbors([x, y])
    let count = 0
    for (const direction of Object.keys(neighbors) as (keyof Neighbors)[]) {
      if (condition(neighbors[direction])) {
        count++
      }
    }
    return count
  }

  interface AllNeighbors {
    NW: T | undefined
    N: T | undefined
    NE: T | undefined
    W: T | undefined
    E: T | undefined
    SW: T | undefined
    S: T | undefined
    SE: T | undefined
  }

  function getAllNeighbors([x, y]: [x: number, y: number]): AllNeighbors {
    const neighbors: AllNeighbors = {
      NW: getItem([x - 1, y - 1]),
      N: getItem([x, y - 1]),
      NE: getItem([x + 1, y - 1]),
      W: getItem([x - 1, y]),
      E: getItem([x + 1, y]),
      SW: getItem([x - 1, y + 1]),
      S: getItem([x, y + 1]),
      SE: getItem([x + 1, y + 1]),
    }

    return neighbors
  }

  function getAllNeighborsCount([x, y]: [x: number, y: number], condition: (item: T | undefined) => boolean): number {
    const neighbors = getAllNeighbors([x, y])
    let count = 0
    for (const direction of Object.keys(neighbors) as (keyof AllNeighbors)[]) {
      if (condition(neighbors[direction])) {
        count++
      }
    }
    return count
  }

  function print() {
    for (let y = 0; y < height; y++) {
      let line = ''
      for (let x = 0; x < width; x++) {
        line += getItem([x, y])
      }
      console.log(line)
    }
  }

  return {
    ...mapUtils,
    horizontalLines,
    verticalLines,
    /** A fresh 2D copy (map[y][x]) on each access; writes to it don't reach the grid, use setItem/set. */
    get map(): T[][] {
      return Array.from({ length: height }, (_, y) => getLine(y))
    },
    cells,
    steps,
    index,
    coord,
    at,
    set,
    neighborIndexes,
    getItem,
    setItem,
    checkItem,
    inBounds,
    stringifyCoord: coordToString,
    iterate,
    getLine,
    height,
    width,
    getNeighbors,
    getNeighborEntries,
    getNeighborCount,
    getAllNeighbors,
    getAllNeighborsCount,
    getNeighborsWithCoords,
    print,
    findFirst,
  }
}

export type GridMap<T> = ReturnType<typeof parseMap<T>>

export function coordToString([x, y]: [x: number, y: number]) {
  return `${x},${y}`
}

/** "3,4" → [3, 4]; the reverse of coordToString. */
export function stringToCoord(str: string): [x: number, y: number] {
  const [x, y] = str.split(',')
  return [Number(x), Number(y)]
}

/** Steps between two tiles when you can only move up, down, left or right. */
export function manhattan([x1, y1]: [number, number], [x2, y2]: [number, number]) {
  return Math.abs(x1 - x2) + Math.abs(y1 - y2)
}
