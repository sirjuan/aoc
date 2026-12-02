import { result, splitChars } from '../../shared/utils'

export const solver1: Solver = (inputStr) => {
  const instructions = splitChars(inputStr)
  result(1, calculateDistance(instructions))
}

export const solver2: Solver = (inputStr) => {
  const instructions = splitChars(inputStr)

  const greedyOrder = 'rvbgyo'
  const rearranged = instructions.sort((a, b) => greedyOrder.indexOf(a) - greedyOrder.indexOf(b))

  result(2, calculateDistance(rearranged))
}

function calculateDistance(instructions: string[]) {
  const waypoints = 'roygbv'

  let pointer = 0
  let totalDistance = 0

  for (const instruction of instructions) {
    const index = waypoints.indexOf(instruction)
    let distance = index - pointer

    if (distance <= 0) {
      distance += waypoints.length
    }

    pointer = index
    totalDistance += distance
  }

  return totalDistance
}

