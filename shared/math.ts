export function sum(...vals: number[]) {
  return vals.reduce((total, item) => total + item, 0)
}

export function multiply(...vals: number[]) {
  return vals.reduce((total, item) => total * item)
}

export function leastCommonMultiple(a: number, b: number): number {
  return (a * b) / greatestCommonDivisor(a, b)
}

export function greatestCommonDivisor(a: number, b: number): number {
  return !b ? a : greatestCommonDivisor(b, a % b)
}

export function concatenateNumbers(a: number, b: number): number {
  let multiplier = 1
  while (multiplier <= b) {
    multiplier *= 10
  }
  return a * multiplier + b
}

/** Least common multiple of any amount of numbers: when do several loops line up again? */
export function lcm(...vals: number[]) {
  return vals.reduce((total, item) => leastCommonMultiple(total, item))
}

/**
 * Area inside a closed polygon, from its corners in order (shoelace formula).
 * For tiles: interior tiles = area - boundary / 2 + 1 (Pick's theorem), all tiles = area + boundary / 2 + 1.
 */
export function shoelaceArea(corners: [number, number][]) {
  let twice = 0
  for (let i = 0; i < corners.length; i++) {
    const [x1, y1] = corners[i]
    const [x2, y2] = corners[(i + 1) % corners.length]
    twice += x1 * y2 - x2 * y1
  }
  return Math.abs(twice) / 2
}
