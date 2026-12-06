import { parseNumber, parseNumbersFromStr, result, splitLines } from '../../shared/utils'

type Node = {
  id: number
  neighbors: Set<Node>
}

export const solver1: Solver = (inputStr) => {
  const nodes = new Map<number, Node>()
  const allIds = new Set<number>()

  function getNode(id: number) {
    const existingNode = nodes.get(id)
    if (existingNode != null) {
      return existingNode
    }
    const node: Node = { id, neighbors: new Set() }
    nodes.set(id, node)
    return node
  }

  splitLines(inputStr).forEach((line) => {
    const [id, ...neigbors] = parseNumbersFromStr(line.replace('-', ','))
    const item = getNode(id)
    allIds.add(id)
    neigbors.forEach((neighborId) => {
      const conItem = getNode(neighborId)
      conItem.neighbors.add(item)
      item.neighbors.add(conItem)
      allIds.add(neighborId)
    })
  })

  const corners: Node[] = []
  nodes.forEach((node) => {
    if (node.neighbors.size === 2) {
      corners.push(node)
    }
  })

  const counts: Record<string, number> = {}

  corners.forEach((n1) => {
    corners.forEach((n2) => {
      if (n1.id !== n2.id) {
        const path = findPath(n1, n2, findDiagonalNeighbors)
        if (path) {
          const middle = getMiddleFromArr(path)
          counts[middle] ??= 0
          counts[middle]++
        }
      }
    })
  })

  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1])

  result(1, parseNumber(entries[0][0]))

  const targets = {
    1: { x: 47, y: 30 },
    2: { x: 29, y: 59 },
    3: { x: 56, y: 35 },
  }

  function checkGrid(map: Record<string, { x: number; y: number }>) {
    const first = map[1]!
    const offsetX = first.x - targets['1'].x
    const offsetY = first.y - targets['1'].y

    const second = map[2]!
    const third = map[3]!

    if (
      second.x - offsetX === targets['2'].x &&
      second.y - offsetY === targets['2'].y &&
      third.x - offsetX === targets['3'].x &&
      third.y - offsetY === targets['3'].y
    ) {
      return { x: offsetX, y: offsetY }
    }

    return false
  }

  function createGrid(path: number[]) {
    const seen = new Set(path)
    const grid: number[][] = [path.slice()]
    const map: Record<string, { x: number; y: number }> = {}
    for (let y = 0; y < path.length; y++) {
      grid[y + 1] = []
      for (let x = 0; x < path.length; x++) {
        const current = getNode(grid[y][x])
        map[current.id] = { x, y }
        for (const neighbor of current.neighbors) {
          if (!seen.has(neighbor.id)) {
            grid[y + 1][x] = neighbor.id
          }
          seen.add(neighbor.id)
        }
      }
    }
    return { grid, map }
  }

  main: for (const c1 of corners) {
    for (const c2 of corners) {
      if (c1.id === c2.id) {
        continue
      }
      const path = findPath(c1, c2)
      if (!path || path.length > 41) {
        continue
      }
      const grid = createGrid(path)
      const offsets = checkGrid(grid.map)
      if (offsets) {
        const item = grid.map[2026]!
        const coordinates = `${item.x - offsets.x},${item.y - offsets.y}`
        result(2, coordinates)
        break main
      }
    }
  }
}

function findPath(
  node: Node,
  target: Node,
  getNeigbors: (node: Node) => Node[] = (node) => Array.from(node.neighbors),
) {
  type PathNode = Node & {
    path: number[]
    seen: Set<number>
  }
  const queue: PathNode[] = [{ ...node, path: [node.id], seen: new Set([node.id]) }]

  let currentDepth = Infinity
  const visited = new Set<number>()

  while (queue.length > 0) {
    const cur = queue.shift()!

    const neighbors = getNeigbors(cur)

    for (const n of neighbors) {
      const path = cur.path.concat(n.id)
      const seen = new Set(path)
      const newNode = { ...n, path, seen }

      if (path.length > currentDepth) {
        continue
      }

      if (n.id === target.id) {
        return path
      } else if (!cur.seen.has(n.id)) {
        if (!visited.has(newNode.id)) {
          queue.push(newNode)
        }
        visited.add(newNode.id)
      }
    }
  }
}

function findDiagonalNeighbors(node: Node) {
  const diagonalNeighbors: Node[] = []
  const seen = new Set<number>()
  for (const directNeighbor of node.neighbors) {
    directNeighbor.neighbors.forEach((n) => {
      if (seen.has(n.id) && n.id !== node.id) {
        diagonalNeighbors.push(n)
      }
      seen.add(n.id)
    })
  }
  return diagonalNeighbors
}

function getMiddleFromArr(arr: number[]) {
  const index = Math.floor(arr.length / 2)
  return arr[index]!
}
