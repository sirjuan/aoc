import { isExample, parseNumbersFromStr, result, splitLines } from '../../shared/utils'

/**
 * Code cleaned up by AI without changing functionality
 */

type Node = { id: number; neighbors: Set<Node> }

type Position = { x: number; y: number }

type Target = Position & { id: number }

const SETUPS = {
  real: {
    query: 2026,
    targets: [
      { id: 1, x: 47, y: 30 },
      { id: 2, x: 29, y: 59 },
      { id: 3, x: 56, y: 35 },
    ],
  },
  example: {
    query: 7,
    targets: [
      { id: 1, x: 11, y: 20 },
      { id: 2, x: 10, y: 22 },
      { id: 3, x: 12, y: 20 },
    ],
  },
}

export const solver1: Solver = (inputStr) => {
  const solution1 = findDiagonalPathsCenter(inputStr)
  const solution2 = peel(inputStr)
  const solution3 = diagonalWalk(inputStr)
  const solutions = new Set([solution1, solution2, solution3])
  if (solutions.size > 1) {
    throw new Error("Solutions don't match")
  }
  result(1, solution1)
}

function findDiagonalPathsCenter(inputStr: string) {
  const { corners } = parseGraph(inputStr)

  // Diagonal paths between opposite corners both cross the middle.
  const counts = new Map<number, number>()
  corners.forEach((c1, i) => {
    corners.slice(i + 1).forEach((c2) => {
      const path = shortestPath(c1, c2, findDiagonalNeighbors)
      if (path) {
        const middle = path[path.length >> 1]
        counts.set(middle, (counts.get(middle) ?? 0) + 1)
      }
    })
  })

  const [middle] = [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best))
  return middle
}

/**
 * AI suggestion of most elegant solution for part 1: Peeling layers until only one node is left
 */
function peel(inputStr: string) {
  const graph = parseGraph(inputStr)
  let nodes = Array.from(graph.nodes.values())

  while (nodes.length > 1) {
    const ringNodes: Node[] = []
    const remainingNodes: Node[] = []
    for (const node of nodes) {
      if (node.neighbors.size < 4) {
        ringNodes.push(node)
      } else {
        remainingNodes.push(node)
      }
    }

    for (const node of ringNodes) {
      for (const neighbor of node.neighbors) {
        neighbor.neighbors.delete(node)
      }
    }

    nodes = remainingNodes
  }
  return nodes[0]!.id
}

const sharesNeighbor = (a: Node, b: Node) => [...a.neighbors].some((n) => b.neighbors.has(n))

/**
 * AI assisted solution for improving the original diagonal walk idea
 */
function diagonalWalk(inputStr: string) {
  const { corners } = parseGraph(inputStr)
  const corner = corners[0]
  const path = [corner]
  let next: Node | undefined = findDiagonalNeighbors(corner)[0]
  while (next) {
    const prev = path.at(-1)!
    path.push(next)
    next = findDiagonalNeighbors(next).find((n) => n !== prev && !sharesNeighbor(n, prev))
  }
  return path[path.length >> 1].id
}

export const solver2: Solver = (inputStr) => {
  const { nodes, corners } = parseGraph(inputStr)
  const side = Math.sqrt(nodes.size)
  // Read at call time: the runner flags examples after this module is imported.
  const { query, targets } = isExample ? SETUPS.example : SETUPS.real

  // A path along one edge, taken as the top row, fixes one of the 8 orientations.
  for (const c1 of corners) {
    for (const c2 of corners) {
      if (c1 === c2) continue
      const path = shortestPath(c1, c2)
      if (path?.length !== side) continue

      const positions = layOut(nodes, path)
      const offset = findOffset(positions, targets)
      if (offset) {
        const { x, y } = positions.get(query)!
        result(2, `${x - offset.x},${y - offset.y}`)
        return
      }
    }
  }
}

function parseGraph(inputStr: string) {
  const nodes = new Map<number, Node>()

  function getNode(id: number) {
    let node = nodes.get(id)
    if (!node) {
      node = { id, neighbors: new Set() }
      nodes.set(id, node)
    }
    return node
  }

  splitLines(inputStr).forEach((line) => {
    const [id, ...neighborIds] = parseNumbersFromStr(line.replace('-', ','))
    const node = getNode(id)
    neighborIds.forEach((neighborId) => {
      const neighbor = getNode(neighborId)
      neighbor.neighbors.add(node)
      node.neighbors.add(neighbor)
    })
  })

  const corners = [...nodes.values()].filter((node) => node.neighbors.size === 2)
  return { nodes, corners }
}

/** Builds the grid row by row: each node's one unplaced neighbor sits directly below it. */
function layOut(nodes: Map<number, Node>, topRow: number[]) {
  const placed = new Set(topRow)
  const positions = new Map<number, Position>()
  let row = topRow
  for (let y = 0; y < topRow.length; y++) {
    const nextRow: number[] = []
    row.forEach((id, x) => {
      positions.set(id, { x, y })
      for (const neighbor of nodes.get(id)!.neighbors) {
        if (!placed.has(neighbor.id)) nextRow[x] = neighbor.id
        placed.add(neighbor.id)
      }
    })
    row = nextRow
  }
  return positions
}

/** The translation that puts every target light in place, or null if this orientation is wrong. */
function findOffset(positions: Map<number, Position>, targets: Target[]) {
  const first = positions.get(targets[0].id)!
  const offset = { x: first.x - targets[0].x, y: first.y - targets[0].y }
  const fits = targets.every(({ id, x, y }) => {
    const p = positions.get(id)!
    return p.x - offset.x === x && p.y - offset.y === y
  })
  return fits ? offset : null
}

function shortestPath(
  start: Node,
  target: Node,
  getNeighbors: (node: Node) => Iterable<Node> = (node) => node.neighbors,
) {
  const queue = [{ node: start, path: [start.id] }]
  const visited = new Set([start.id])

  while (queue.length > 0) {
    const { node, path } = queue.shift()!
    for (const n of getNeighbors(node)) {
      if (n === target) return [...path, n.id]
      if (!visited.has(n.id)) {
        visited.add(n.id)
        queue.push({ node: n, path: [...path, n.id] })
      }
    }
  }
}

function findDiagonalNeighbors(node: Node) {
  const diagonalNeighbors: Node[] = []
  const seen = new Set<number>()
  for (const directNeighbor of node.neighbors) {
    directNeighbor.neighbors.forEach((n) => {
      if (seen.has(n.id) && n !== node) {
        diagonalNeighbors.push(n)
      }
      seen.add(n.id)
    })
  }
  return diagonalNeighbors
}
