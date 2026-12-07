import { parseNumbersFromStr, result, splitLines } from '../../shared/utils'

export const solver1: Solver = (inputStr) => {
  const lines = splitLines(inputStr)

  const shovel = solveByPropagation(lines, 'SHOVEL')
  const crossCheck = solveByElimination(lines, 'SHOVEL')

  if (shovel !== crossCheck) {
    throw new Error('Results for part 1 do not match')
  }

  result(1, shovel)
  // Gaussian elimination: AI-assisted algebra crash course
  result(2, solveByElimination(lines, 'X'))
}
/**
 * Original solution for part 1
 */
function solveByPropagation(lines: string[], target: string) {
  type Location = {
    id: string
    dependants: Set<string>
    position: { x: number; y: number } | null
  }

  function parseGraph(instructions: Record<string, Instruction>) {
    const queue = [instructions[target]]

    const locations: Record<string, Location> = {}

    function getLocation(id: string) {
      const existing = locations[id]
      if (existing) return existing
      const location: Location = { id, dependants: new Set(), position: null }
      locations[id] = location
      return location
    }

    const anchors = new Set<Location>()

    while (queue.length > 0) {
      const instruction = queue.shift()!
      const location = getLocation(instruction.id)

      if (instruction.kind === 'at') {
        location.position = { x: instruction.x, y: instruction.y }
        anchors.add(location)
        continue
      }

      if (instruction.kind === 'between') {
        for (const endId of instruction.ends) {
          queue.push(instructions[endId])
          getLocation(endId).dependants.add(instruction.id)
        }
      }

      if (instruction.kind === 'from') {
        queue.push(instructions[instruction.origin])
        getLocation(instruction.origin).dependants.add(instruction.id)
      }
    }

    return { locations, anchors, getLocation }
  }

  const instructions: Record<string, Instruction> = {}

  lines.forEach((line) => {
    const instruction = parseInstruction(line)
    instructions[instruction.id] = instruction
  })

  const graph = parseGraph(instructions)

  const queue = Array.from(graph.anchors)

  while (queue.length > 0) {
    const location = queue.shift()!

    const instruction = instructions[location.id]

    if (instruction.kind === 'between' && location.position == null) {
      const [a, b] = instruction.ends.map(graph.getLocation)
      if (a.position == null || b.position == null) {
        // both are not processed yet, wait
        continue
      } else {
        location.position = {
          x: (a.position.x + b.position.x) / 2,
          y: (a.position.y + b.position.y) / 2,
        }
        for (const dependantId of location.dependants) {
          queue.push(graph.getLocation(dependantId))
        }
      }
    }

    for (const dependantId of location.dependants) {
      const dependantInstruction = instructions[dependantId]
      if (dependantInstruction.kind === 'from') {
        const dependant = graph.getLocation(dependantId)

        if (location.position === null) {
          // Wait
          continue
        }
        dependant.position = {
          x: location.position.x + dependantInstruction.offsetX,
          y: location.position.y + dependantInstruction.offsetY,
        }

        queue.push(dependant)
      }

      if (dependantInstruction.kind === 'between') {
        queue.push(graph.getLocation(dependantId))
      }
    }
  }

  const targetLocation = graph.getLocation(target)

  return `${targetLocation.position?.x},${targetLocation.position?.y}`
}

/**
 * Gaussian elimination: AI-assisted algebra crash course
 *
 * Each instruction is a linear equation. Each equation in `pivots` owns one variable that
 * appears in no other pivot equation. A variable is solved once its owner's equation
 * contains only that variable.
 */
function solveByElimination(lines: string[], target: string) {
  // Variables on the left, a plain number on the right. x and y share the coefficients:
  // `2·W − C − X = 0` is { coeffs: { W: 2, C: -1, X: -1 }, rhs: { x: 0, y: 0 } }
  type Equation = { coeffs: Map<string, number>; rhs: { x: number; y: number } }

  // at:      A is at x,y         → A = x
  // from:    B is dx,dy from A   → B − A = dx
  // between: Z is between X, Y   → 2·Z − X − Y = 0
  function toEquation(instruction: Instruction): Equation {
    if (instruction.kind === 'at') {
      return {
        coeffs: new Map([[instruction.id, 1]]),
        rhs: { x: instruction.x, y: instruction.y },
      }
    }
    if (instruction.kind === 'from') {
      return {
        coeffs: new Map([
          [instruction.id, 1],
          [instruction.origin, -1],
        ]),
        rhs: { x: instruction.offsetX, y: instruction.offsetY },
      }
    }
    return {
      coeffs: new Map([[instruction.id, 2], ...instruction.ends.map((endId) => [endId, -1] as const)]),
      rhs: { x: 0, y: 0 },
    }
  }

  // Floats can't hold most fractions exactly, so a coefficient that should cancel to zero
  // can come out as something like 1e-16. Treat anything below this as zero.
  // Not Number.EPSILON (~2e-16): that's the error of a single operation, and elimination
  // stacks hundreds of them.
  const ROUNDING_TOLERANCE = 0.000_000_001

  function eliminate(equation: Equation, pivotEquation: Equation, pivotVariable: string): Equation {
    const coeff = equation.coeffs.get(pivotVariable) ?? 0
    // pivotEquation always contains pivotVariable: it's the equation that owns it
    const pivotCoeff = pivotEquation.coeffs.get(pivotVariable)!
    const factor = coeff / pivotCoeff

    // Copy the existing coeffs as new map for new equation
    const coeffs = new Map(equation.coeffs)

    // Subtract the pivot equation `factor` times, letter by letter.
    // `factor` was chosen so that `pivotVariable` cancels to zero and disappears.
    for (const [variable, variableCoeff] of pivotEquation.coeffs) {
      const current = coeffs.get(variable) ?? 0
      const updated = current - factor * variableCoeff

      if (Math.abs(updated) < ROUNDING_TOLERANCE) {
        // This variable cancelled out, so remove it from the equation
        coeffs.delete(variable)
      } else {
        coeffs.set(variable, updated)
      }
    }

    // The right-hand side gets the same subtraction.
    const rhs = {
      x: equation.rhs.x - factor * pivotEquation.rhs.x,
      y: equation.rhs.y - factor * pivotEquation.rhs.y,
    }
    return { coeffs, rhs }
  }

  // variable → the equation that owns it
  const pivots = new Map<string, Equation>()

  lines.forEach((line) => {
    const instruction = parseInstruction(line)
    let equation = toEquation(instruction)

    // Find equation variable that already has owner in pivots
    let ownedVariable = Array.from(equation.coeffs.keys()).find((name) => pivots.has(name))

    while (ownedVariable) {
      // Eliminate variable from current equation
      equation = eliminate(equation, pivots.get(ownedVariable)!, ownedVariable)
      // Find another owned variable
      ownedVariable = Array.from(equation.coeffs.keys()).find((name) => pivots.has(name))
    }

    // Pick one of the variables in the resulting equation as the new pivot
    const [pivotVariable] = equation.coeffs.keys()
    if (!pivotVariable) {
      // Everything cancelled: this equation said nothing new (0 = 0)
      return
    }

    Array.from(pivots.entries())
      // Pick existing pivots whose equation has the new variable
      .filter(([, pivotEquation]) => pivotEquation.coeffs.has(pivotVariable))
      // Eliminate the variable from those pivots, so the new pivot variable
      // appears only in its own equation
      .forEach(([name, pivotEquation]) => {
        pivots.set(name, eliminate(pivotEquation, equation, pivotVariable))
      })

    // Set the new pivot
    pivots.set(pivotVariable, equation)
  })

  // Solved means the equation is just `coeff·target = rhs`
  const targetEquation = pivots.get(target)
  if (!targetEquation || targetEquation.coeffs.size > 1) {
    throw new Error(`${target} is not solved!`)
  }
  const coeff = targetEquation.coeffs.get(target)!
  return `${Math.round(targetEquation.rhs.x / coeff)},${Math.round(targetEquation.rhs.y / coeff)}`
}

type Instruction =
  | { kind: 'between'; id: string; ends: [string, string] }
  | { kind: 'from'; id: string; offsetX: number; offsetY: number; origin: string }
  | { kind: 'at'; id: string; x: number; y: number }

function parseInstruction(line: string): Instruction {
  const [id, ...rest] = line.split(' ')
  const numbers = parseNumbersFromStr(line)

  if (rest.includes('from')) {
    return {
      id,
      kind: 'from',
      offsetX: numbers[0],
      offsetY: numbers[1],
      origin: rest.at(-1)!,
    }
  }

  if (rest.includes('between')) {
    return {
      id,
      kind: 'between',
      ends: [rest.at(-1)!, rest.at(-3)!],
    }
  }

  return { id, kind: 'at', x: numbers[0]!, y: numbers[1]! }
}
