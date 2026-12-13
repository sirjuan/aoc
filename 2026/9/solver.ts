import { parseMap, result } from '../../shared/utils'

const printTimes = {
  '|': 2,
  '-': 3,
  F: 5,
  '7': 7,
  L: 11,
  J: 13,
}

type Door = 'open' | 'closed' | 'unknown'
type Dir = 'up' | 'down' | 'right' | 'left'

function createDoors(grid: Grid) {
  const right: ('open' | 'closed' | 'unknown')[][] = []
  const down: ('open' | 'closed' | 'unknown')[][] = []

  function setDoor(x: number, y: number, dir: Dir, value: 'open' | 'closed') {
    if (
      (dir === 'up' && y === 0) ||
      (dir === 'left' && x === 0) ||
      (dir === 'down' && y === grid.height - 1) ||
      (dir === 'right' && x === grid.width - 1)
    )
      return
    if (dir === 'up') down[y - 1][x] = value
    if (dir === 'down') down[y][x] = value
    if (dir === 'left') right[y][x - 1] = value
    if (dir === 'right') right[y][x] = value
  }

  function doorsOf(x: number, y: number) {
    return {
      up: down[y - 1]?.[x] ?? 'closed', // tile above's bottom door
      down: down[y]?.[x] ?? 'closed',
      left: right[y]?.[x - 1] ?? 'closed', // left neighbour's right door
      right: right[y]?.[x] ?? 'closed',
    } as const
  }

  function walk(x: number, y: number, dir: Dir): [number, number] {
    switch (dir) {
      case 'up':
        return [x, y - 1]
      case 'down':
        return [x, y + 1]
      case 'left':
        return [x - 1, y]
      case 'right':
        return [x + 1, y]
    }
  }

  function doorsStatuses(x: number, y: number) {
    const statuses: Record<Door | 'nonOpen', Dir[]> = {
      open: [],
      closed: [],
      unknown: [],
      nonOpen: [],
    }

    for (const [direction, door] of Object.entries(doorsOf(x, y))) {
      const dir = direction as Dir
      statuses[door as Door].push(dir)
      if (door !== 'open') {
        statuses.nonOpen.push(dir)
      }
    }

    return statuses
  }

  function symbolOf(x: number, y: number) {
    const d = doorsOf(x, y)
    if (d.up === 'open' && d.down === 'open') return '|'
    if (d.left === 'open' && d.right === 'open') return '-'
    if (d.right === 'open' && d.down === 'open') return 'F'
    if (d.left === 'open' && d.down === 'open') return '7'
    if (d.up === 'open' && d.right === 'open') return 'L'
    if (d.up === 'open' && d.left === 'open') return 'J'
    return null // '#', or not solved yet
  }

  function opposite(dir: Dir) {
    switch (dir) {
      case 'up':
        return 'down'
      case 'down':
        return 'up'
      case 'left':
        return 'right'
      case 'right':
        return 'left'
    }
  }

  function hasLoop(x: number, y: number, direction: Dir): boolean {
    if (doorsStatuses(x, y).open.length !== 1) return false
    let [cx, cy] = walk(x, y, direction) // step through the unknown door to Y
    let cameFrom = opposite(direction)
    if (doorsStatuses(cx, cy).open.length !== 1) return false
    let tiles = 2
    while (true) {
      const next = doorsStatuses(cx, cy).open.find((d) => d !== cameFrom)
      if (!next)
        return false // wire ended somewhere other than X
      ;[cx, cy] = walk(cx, cy, next)
      tiles++
      cameFrom = opposite(next)
      if (cx === x && cy === y) return tiles - 1 < totalTiles
    }
  }

  /** The board as the doors describe it: a symbol where two doors are open, otherwise the original tile. */
  function print() {
    const lines: string[] = []
    for (let y = 0; y < grid.height; y++) {
      let line = ''
      for (let x = 0; x < grid.width; x++) {
        const item = grid.getItem([x, y])
        line += item === '#' ? '#' : (symbolOf(x, y) ?? '.')
      }
      lines.push(line)
    }
    console.log(lines.join('\n'))
  }

  function calculatePrintTime() {
    let total = 0
    grid.iterate((item, x, y) => {
      const symbol = symbolOf(x, y)
      if (symbol) total += printTimes[symbol] * (1 + y + 1000 * x)
    })
    return total
  }

  let totalTiles = 0

  grid.iterate((item, x, y) => {
    if (item !== '#') {
      totalTiles++
    }
    down[y] ??= []
    right[y] ??= []
    if (x < grid.width - 1) {
      right[y][x] = 'unknown'
    }
    if (y < grid.height - 1) {
      down[y][x] = 'unknown'
    }
  })

  grid.iterate((item, x, y) => {
    if (item === '#') {
      setDoor(x, y, 'up', 'closed')
      setDoor(x, y, 'down', 'closed')
      setDoor(x, y, 'left', 'closed')
      setDoor(x, y, 'right', 'closed')
    }
    if (item === 'J') {
      setDoor(x, y, 'up', 'open')
      setDoor(x, y, 'down', 'closed')
      setDoor(x, y, 'left', 'open')
      setDoor(x, y, 'right', 'closed')
    }
    if (item === 'L') {
      setDoor(x, y, 'up', 'open')
      setDoor(x, y, 'down', 'closed')
      setDoor(x, y, 'left', 'closed')
      setDoor(x, y, 'right', 'open')
    }
    if (item === '7') {
      setDoor(x, y, 'up', 'closed')
      setDoor(x, y, 'down', 'open')
      setDoor(x, y, 'left', 'open')
      setDoor(x, y, 'right', 'closed')
    }
    if (item === 'F') {
      setDoor(x, y, 'up', 'closed')
      setDoor(x, y, 'down', 'open')
      setDoor(x, y, 'left', 'closed')
      setDoor(x, y, 'right', 'open')
    }
    if (item === '|') {
      setDoor(x, y, 'up', 'open')
      setDoor(x, y, 'down', 'open')
      setDoor(x, y, 'left', 'closed')
      setDoor(x, y, 'right', 'closed')
    }
    if (item === '-') {
      setDoor(x, y, 'up', 'closed')
      setDoor(x, y, 'down', 'closed')
      setDoor(x, y, 'left', 'open')
      setDoor(x, y, 'right', 'open')
    }
  })

  return { of: doorsOf, setDoor, getStatus: doorsStatuses, calculatePrintTime, print, hasLoop }
}
type Doors = ReturnType<typeof createDoors>

export const solver: Solver = (inputStr) => {
  const grid = parseGrid(inputStr)

  const doors = createDoors(grid)

  result(1, part1(grid, doors))
  result(2, part2(grid, doors))
}

function deduceDoors(grid: Grid, doors: Doors, part: 1 | 2) {
  let wasSomethingChanged = false
  while (true) {
    let changed = 0

    grid.iterate((item, x, y) => {
      if (item === '#') {
        return
      }

      const status = doors.getStatus(x, y)
      if (status.open.length === 2) {
        status.unknown.forEach((dir) => {
          doors.setDoor(x, y, dir, 'closed')
          changed++
          wasSomethingChanged = true
        })
        return
      }
      if (status.open.length + status.unknown.length === 2) {
        status.unknown.forEach((dir) => {
          doors.setDoor(x, y, dir, 'open')
          changed++
          wasSomethingChanged = true
        })
        return
      }

      if (part === 2) {
        for (const dir of status.unknown) {
          if (doors.hasLoop(x, y, dir)) {
            doors.setDoor(x, y, dir, 'closed')
            changed++
            wasSomethingChanged = true
          }
        }
      }
    })
    if (changed === 0) {
      break
    }
  }
  return wasSomethingChanged
}

function part1(grid: Grid, doors: Doors) {
  deduceDoors(grid, doors, 1)
  return doors.calculatePrintTime()
}

function part2(grid: Grid, doors: Doors) {
  deduceDoors(grid, doors, 2)
  doors.print()
  return doors.calculatePrintTime()
}

type Grid = ReturnType<typeof parseGrid>

function parseGrid(inputStr: string) {
  return parseMap(inputStr)
}
