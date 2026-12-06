// Rubik's Cube solver for make.fun's "Build the best Rubik's Cube solver, 6 December 2026"
// (rubiks-cube-solver-01-run-20261206, $150 USDC).
//
// Strategy: Kociemba's two-phase algorithm (the kit's two-phase 1.0.0, MIT,
// derived from cubejs, in twophase.mjs + cube.mjs) run under all 24 whole-cube
// rotations and on the inverse cube (rotate.mjs), keeping the shortest
// solution found. The two-phase search is deterministic: every search is cut
// off by a node count, never by the clock, so two runs write the same bytes.
//
// Budgeting: each cube gets a fixed node budget (PER_CUBE_NODES). The probe
// pass finds a first solution per variant cheaply; the deepening pass then
// tries shorter and shorter target lengths, variants in order of how short
// their probe solution was, until the budget is spent or no variant can
// reach the next length. The best solution found is always kept and written.
//
// I/O: reads /input/<id>/cube.txt (or $MAKEFUN_INPUT_DIR), writes
// /output/<id>/solution.txt (or $MAKEFUN_OUTPUT_DIR), creating directories.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { ROTATIONS, invertCube, invertMoves, mapMoveBack, rotateFacelets } from './rotate.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---- deterministic node budgets (never the clock) ----
const PROBE_NODES = 200_000; // per variant, first solution of at most 22 moves
const DEEP_NODES = 12_000_000; // per variant per target length in the deepening pass
const TARGET_NODES = 25_000_000; // total per target length across variants (bounds a hopeless target)
const MAX_VARIANTS_PER_TARGET = 8; // variants tried per target length, best probe first
const PER_CUBE_NODES = 40_000_000; // total per cube, probe + deepening
const MIN_TARGET = 14; // never look for solutions shorter than this
const MAX_LEN = 22;

/** One search variant: a rotation (0 = identity) and whether to solve the inverse cube. */
function variantCube(cube, rd, invert) {
  let s = cube.toFacelets();
  if (invert) s = invertCube(cube).toFacelets();
  if (rd) s = rotateFacelets(s, rd);
  return Cube.fromFacelets(s);
}

/** Map a solution of the variant cube back to a solution of the original cube. */
function variantSolution(moves, rd, invert) {
  let out = moves;
  if (rd) out = out.map((m) => mapMoveBack(m, rd));
  if (invert) out = invertMoves(out);
  return out;
}

const DEBUG = process.env.RUBIKS_DEBUG === '1';
const dbg = (...a) => { if (DEBUG) console.error(...a); };

/** Solve one cube; returns the best move list found. */
function solveCube(cube, id) {
  let spent = 0;
  const budgetLeft = () => PER_CUBE_NODES - spent;
  let probeSpent = 0;

  // The 48 variants, identity first.
  const variants = [];
  for (let r = 0; r < ROTATIONS.length; r++) variants.push({ rd: ROTATIONS[r], invert: false, firstLen: Infinity });
  for (let r = 0; r < ROTATIONS.length; r++) variants.push({ rd: ROTATIONS[r], invert: true, firstLen: Infinity });

  let best = null;

  // ---- Phase A: probe every variant for a first solution (cheap) ----
  for (const v of variants) {
    if (budgetLeft() <= 0) break;
    const tc = variantCube(cube, v.rd, v.invert);
    const r = solve(tc, { maxLength: MAX_LEN, nodes: Math.min(PROBE_NODES, budgetLeft()), first: true });
    spent += r.nodes;
    probeSpent += r.nodes;
    if (r.moves) {
      v.firstLen = r.moves.length;
      const moves = variantSolution(r.moves, v.rd, v.invert);
      if (!best || moves.length < best.length) best = moves;
    }
  }
  dbg(`${id}: probe best=${best ? best.length : 'none'} probeNodes=${probeSpent}`);

  // Fallback: if the probe found nothing anywhere, spend the rest on the
  // identity cube with a longer allowance.
  if (!best) {
    const r = solve(cube, { maxLength: MAX_LEN, nodes: Math.max(budgetLeft(), 1), first: true });
    spent += r.nodes;
    if (r.moves) best = r.moves;
  }
  if (!best) return [];

  // ---- Phase B: deepen — try target lengths best-1, best-2, ... ----
  // Variants in order of probe length (shortest probe first); unprobed
  // variants (firstLen Infinity) go last.
  const ranked = variants.slice().sort((a, b) => a.firstLen - b.firstLen);
  for (let target = best.length - 1; target >= MIN_TARGET && budgetLeft() > 0; target--) {
    let found = null;
    const deepStart = spent;
    let tried = 0;
    for (const v of ranked) {
      if (budgetLeft() <= 0 || spent - deepStart >= TARGET_NODES || tried >= MAX_VARIANTS_PER_TARGET) break;
      tried++;
      const tc = variantCube(cube, v.rd, v.invert);
      const r = solve(tc, { maxLength: target, nodes: Math.min(DEEP_NODES, budgetLeft(), TARGET_NODES - (spent - deepStart)), first: true });
      spent += r.nodes;
      if (r.moves) {
        found = variantSolution(r.moves, v.rd, v.invert);
        break;
      }
    }
    dbg(`${id}: target=${target} ${found ? 'FOUND len=' + found.length : 'miss'} tried=${tried} deepNodes=${spent - deepStart} spent=${spent}`);
    if (!found) break;
    best = found;
  }
  dbg(`${id}: final best=${best.length} totalNodes=${spent}`);
  return best;
}

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solveCube(cube, id);
  // Safety net: never write a solution that does not solve the cube.
  if (moves.length > 0 && !cube.clone().apply(moves).isSolved()) throw new Error(`${id}: solution does not solve`);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
