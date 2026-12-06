# Rubik's Cube Solver — make.fun bounty entry

[![make.fun bounty](https://img.shields.io/badge/make.fun-bounty-blue)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

Entry for make.fun's **"Build the best Rubik's Cube solver, 6 December 2026"** bounty ($150 USDC):
https://make.fun/bounty/rubiks-cube-solver-01-run-20261206

## Approach

Kociemba's two-phase algorithm (the kit's two-phase 1.0.0, MIT, derived from
cubejs — see `twophase.mjs`, `cube.mjs`, `NOTICE`) run under **all 24
whole-cube rotations and on the inverse cube** (`rotate.mjs`), keeping the
shortest solution found. Per cube:

1. **Probe** — every one of the 48 variants is solved once for a first
   solution (≤ 22 moves), which also ranks the variants by how short their
   first solution is.
2. **Deepen** — target lengths `best − 1, best − 2, …` are tried in turn,
   variants best-probe-first, until one fails. The best solution found is
   always kept.

Every search is cut off by a **node count, never by the clock**, so two runs
write byte-identical outputs. The whole set of 10 cubes runs in ~18 s
locally, well inside the 60 s wall budget, and the search is verified by
replaying each solution on the cube before writing it.

## Results (local, kit scorer)

| Set | Score (of 1,000,000) | Move counts |
| --- | --- | --- |
| Practice set | **706,394** | 19, 20, 19, 19, 19, 20, 20, 19, 19, 16 |
| Extra self-drawn set 1 | 711,747 | 20, 17, 19, 20, 19, 19, 19, 20, 20, 19 |
| Extra self-drawn set 2 | 715,535 | 21, 19, 20, 19, 19, 18, 19, 17, 20, 19 |

The extra sets were drawn from the kit's own generator
(`generator/draw.ts`) with fresh seeds, so the solver generalises to unseen
16–18-move scrambles — nothing here is tuned to the practice set.

For reference, the kit's baseline as shipped (`first` solution, ≤ 22 moves)
scores 585,405 on the practice set; the house baseline's published practice
score is 716,323. This entry beats the shipped baseline by ~121k but sits
just below the published house-baseline figure — reported honestly; a
follow-up entry would need a genuinely optimal (non-two-phase) search to
close that gap, since the shortest through-subgroup solutions for these
cubes were verified unreachable even with 200M-node searches on the best
variant.

## Layout

- `main.ts` — entry point: reads `/input/<id>/cube.txt`, writes
  `/output/<id>/solution.txt` (honours `MAKEFUN_INPUT_DIR` /
  `MAKEFUN_OUTPUT_DIR` outside the sandbox).
- `twophase.mjs`, `cube.mjs` — the two-phase solver and cubie model (kit,
  MIT; see `NOTICE`).
- `rotate.mjs` — whole-cube rotations (built from 3D coordinates) and cube
  inversion, the multi-axis machinery.
- `LICENSE` (MIT), `NOTICE` — kit starter licence and upstream attribution.

Pure Node.js standard library, no installs, no network, deterministic.
Repository total is far under the 1 MiB limit.
