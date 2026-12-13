# Puzzle patterns

What a puzzle's wording usually means, and what to reach for. Snippets (type the prefix in a solver) live in `.vscode/aoc.code-snippets`; helpers are in `shared/`.

## Finding paths

| You read… | Reach for | Snippet / helper | Seen in |
|---|---|---|---|
| "fewest steps", every step costs the same | BFS | `aoc-bfs`, `bfs` | 2024/18, 2024/20, 2026/6 |
| steps cost different amounts (turning costs 1000) | Dijkstra | `aoc-dijkstra`, `search` | 2024/16, 2026/12 |
| a huge search space, but you can estimate the distance left without overshooting | A* | `aoc-astar`, `search` + `heuristic` | 2026/10 |
| "how many tiles are on any best path" | Dijkstra, keep every tied predecessor | `found.bestPathNodes()` | 2024/16 |
| "start on any tile of the left edge" | one search with many starts | `start: { all: [...] }` | 2026/12 |
| distance from one spot to everything | BFS without a target | `aoc-distances`, `found.distanceTo` | 2026/10 (shelter distances) |
| the map is too big to build (rooms inside rooms) | compute a small table per level from the level below | per-level door tables | 2026/12 |

Nodes can be anything. Strings and numbers work as they are; for objects and arrays pass `key`, because a `Map` compares objects by identity.

## Grids

| You read… | Reach for | Snippet / helper | Seen in |
|---|---|---|---|
| a map of characters | `parseMap`, flat index `i = y * width + x` | `aoc-grid`, `grid.neighborIndexes` | most grid days |
| "regions" / "plots" / connected areas | flood fill | `aoc-regions` | 2022/18, 2024/12 |
| area inside a loop you walk | shoelace + Pick's theorem | `aoc-area`, `shoelaceArea` | 2023/18 |
| every tile has exactly N connections, find the unique layout | constraint propagation: mark what's forced, repeat until nothing changes | doors with open / closed / unknown | 2026/9 |
| diagonals, columns | `transposeArray`, `rotateMatrix45deg` | | 2023/13, 2024/4 |

## Numbers and simulation

| You read… | Reach for | Snippet / helper | Seen in |
|---|---|---|---|
| a billion rounds of a simulation | detect the repeating state, skip ahead | `aoc-cycle` | 2023/14, 2022/17 |
| several things loop, "when do they all line up" | LCM of the loop lengths | `lcm` | 2023/8, 2023/20 |
| ranges of IDs / seeds / values pushed through rules | split ranges instead of single values | `aoc-ranges`, `shared/ranges` | 2023/5, 2023/19, 2026/11 |
| the same question asked again and again in recursion | memoize | `aoc-memo`, `memoize` | 2023/12, 2024/19, 2024/21 |
| "the first X that breaks it" | binary search | `aoc-binary-search` | 2024/18 |
| numbers past 2^53 (products, big counts) | `BigInt` (`123n`) | | |
| a system of linear equations / minimise with constraints | z3 | `z3-solver` | 2024/24, 2025/10 |

## Working style that helped

- Get the example passing first; `aoc examples` runs every example with its expected answer.
- When the answer is huge, check that the example's small levels match a brute force first (2026/12).
- `aoc verify` before committing a change to `shared/`: it runs every solved day against its accepted answer.
