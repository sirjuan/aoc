import { GridMap, parseMap, result } from '../../shared/utils'

export const solver2: Solver = (inputStr) => {
  const grid = parseMap(inputStr)
  result(1, findSquares(grid))
  result(2, findSkewedSquares(grid))
}

function findSquares(grid: GridMap<string>) {
  let count = 0

  for (let y = 0; y < grid.height; y++) {
    const trees: number[] = []

    for (let x = 0; x < grid.width; x++) {
      const item = grid.getItem([x, y])
      if (item !== '#') {
        continue
      }

      trees.forEach(treeX => {
        const distance = x - treeX
        const d = grid.checkItem([treeX, y + distance], '#')
        const c = grid.checkItem([x, y + distance], '#')

        if (d && c) {
          count++
        }
      })
      trees.push(x)
    }
  }

  return count
}

function findSkewedSquares(grid: GridMap<string>) {
  type Point = { x: number, y: number }
  const points: Point[] = [];
  const marked = new Set<string>();

  const squares = new Set<string>()

  grid.iterate((item, x, y) => {
    if (item === '#') {
      points.push({ x, y })
      marked.add(`${x},${y}`)
    }
  })

  for (const a of points) {
    for (const b of points) {
      if (a === b) {
        continue
      }

      const dx = b.x - a.x
      const dy = b.y - a.y

      const c = { x: a.x - dy, y: a.y + dx }
      const d = { x: b.x - dy, y: b.y + dx }

      const corners = [a, b, c, d].map(point => JSON.stringify(point)).sort().join('|')

      if (grid.checkItem([c.x, c.y], '#') && grid.checkItem([d.x, d.y], '#')) {
        squares.add(corners)
      }
    }
  }

  return squares.size;
}