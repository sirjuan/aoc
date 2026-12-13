import { PriorityQueue } from '../../shared/queue'
import { parseMap, repeat, result, splitLines } from '../../shared/utils'

const EXPANSIONS = 8
const DOORS = ['top', 'bottom', 'left', 'right'] as const
/** Every pair of different doors once: [top, bottom], [top, left], ... */
const DOOR_PAIRS = DOORS.flatMap((from, i) => DOORS.slice(i + 1).map((to) => [from, to] as const))

type Door = (typeof DOORS)[number]
type DoorDistances = Record<Door, Record<Door, number>>
type DoorDistancesByRoom = Record<string, DoorDistances>
type Node = { x: number; y: number; door: Door }
type Room = { id: string; layout: string[]; doorDistances: DoorDistances }

const opposite = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const
const moves = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] } as const

function move({ x, y, door }: Node): [number, number] {
  return [x + moves[door][0], y + moves[door][1]]
}

export const solver: Solver = (inputStr) => {
  const rooms = parseRooms(inputStr)

  let doorDistancesByRoom = Object.fromEntries(rooms.map((room) => [room.id, room.doorDistances]))

  repeat(() => {
    doorDistancesByRoom = expandLevel(doorDistancesByRoom, rooms)
  }, EXPANSIONS + 1)

  result(1, doorDistancesByRoom['T'].left.right)
}

function expandLevel(previousLevel: DoorDistancesByRoom, rooms: Room[]) {
  const size = rooms[0]!.layout[0].length
  const mid = (size - 1) / 2

  // Step through to next map
  function stepThrough(node: Node): Node | null {
    const [x, y] = move(node)
    if (x < 0 || y < 0 || x >= size || y >= size) {
      return null
    }
    return { x, y, door: opposite[node.door] }
  }

  function edges(node: Node, layout: string[]): [Node, number][] {
    const roomId = layout[node.y][node.x]
    const doorDistances = previousLevel[roomId]
    const fromHere = doorDistances[node.door]
    const result: [Node, number][] = []

    // doors for this map
    for (const otherDoor of DOORS) {
      if (otherDoor === node.door) continue
      const cost = fromHere[otherDoor]
      if (cost !== Infinity) {
        result.push([{ x: node.x, y: node.y, door: otherDoor }, cost])
      }
    }

    const stepped = stepThrough(node)
    if (stepped) {
      result.push([stepped, 1])
    }

    return result
  }

  // The 4 doors of a whole room: the outer door of the middle box on each side
  const roomDoors: Record<Door, Node> = {
    top: { x: mid, y: 0, door: 'top' },
    bottom: { x: mid, y: size - 1, door: 'bottom' },
    left: { x: 0, y: mid, door: 'left' },
    right: { x: size - 1, y: mid, door: 'right' },
  }

  const nextLevel: DoorDistancesByRoom = {}

  const key = (s: Node) => `${s.x},${s.y},${s.door}`

  for (const room of rooms) {
    const doorDistances = createInitialDoorDistances()
    nextLevel[room.id] = doorDistances
    for (const [from, to] of DOOR_PAIRS) {
      const initial = roomDoors[from]
      const target = roomDoors[to]
      const targetKey = key(target)
      const distance = shortestPath({
        initial,
        isTarget: (node) => key(node) === targetKey,
        edges: (node) => edges(node, room.layout),
        key,
      })
      doorDistances[from][to] = distance
      doorDistances[to][from] = distance
    }
  }

  return nextLevel
}

function parseRooms(inputStr: string) {
  return inputStr.split('\nRoom').map((r) => {
    const [nameStr, layout, mundaneDiagram] = r.split('\n\n')
    const name = /"(.)"/gi.exec(nameStr)?.[1] ?? ''

    const grid = parseMap(mundaneDiagram)

    const room: Room = {
      id: name,
      layout: splitLines(layout),
      doorDistances: createInitialDoorDistances(),
    }

    const mid = (grid.width - 1) / 2
    const doorPositions = {
      top: grid.index(mid, 0),
      bottom: grid.index(mid, grid.width - 1),
      left: grid.index(0, mid),
      right: grid.index(grid.width - 1, mid),
    }

    for (const [from, to] of DOOR_PAIRS) {
      const distance = shortestPath({
        initial: doorPositions[from]!,
        isTarget: (node) => node === doorPositions[to]!,
        edges: (node) =>
          grid
            .neighborIndexes(node)
            .filter((i) => grid.at(i) === '.')
            .map((i) => [i, 1]),
      })

      room.doorDistances[from][to] = distance
      room.doorDistances[to][from] = distance
    }

    return room
  })
}

function shortestPath<T>({
  initial,
  isTarget,
  edges,
  key = (node) => node,
}: {
  initial: T
  isTarget: (node: T) => boolean
  edges: (node: T) => [T, number][]
  key?: (node: T) => any
}): number {
  const distances = new Map<T, number>()

  function getDistance(node: T) {
    return distances.get(key(node))
  }

  function setDistance(node: T, value: number) {
    return distances.set(key(node), value)
  }

  setDistance(initial, 0)

  const queue = new PriorityQueue({
    initial: [initial],
    comparator: (a: T, b: T) => getDistance(a)! - getDistance(b)!,
  })

  while (!queue.isEmpty()) {
    const current = queue.pop()

    if (isTarget(current)) {
      return getDistance(current)!
    }

    for (const [point, distance] of edges(current)) {
      const dist = getDistance(current)! + distance
      const existing = getDistance(point)

      if (existing == null || dist < existing) {
        setDistance(point, dist)
        queue.push(point)
      }
    }
  }

  return Infinity
}

function createInitialDoorDistances(): DoorDistances {
  return {
    top: { top: 0, bottom: 0, left: 0, right: 0 },
    bottom: { top: 0, bottom: 0, left: 0, right: 0 },
    left: { top: 0, bottom: 0, left: 0, right: 0 },
    right: { top: 0, bottom: 0, left: 0, right: 0 },
  }
}
