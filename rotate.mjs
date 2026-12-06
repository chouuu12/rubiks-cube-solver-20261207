// Whole-cube rotations and cube inversion for the multi-axis two-phase solver.
//
// A whole-cube rotation is a symmetry of the cube: conjugating a cube state by
// a rotation gives another valid cube state with the same solution length, but
// the two-phase algorithm (whose phase-1 subgroup singles out the UD axis)
// finds different-length solutions on different axes. So we solve the cube
// under all 24 rotations (and its inverse) and keep the shortest solution.
//
// Rotations are built from 3D coordinates: x = R, y = U, z = F. A facelet is
// a (position, normal) pair; a rotation matrix maps both. The rotated cube's
// facelet string is s''[j] = rho_letter(s[rho^-1(j)]): stickers move with the
// rotation, then colours are renamed so each face's centre again names that
// face. A move on the rotated cube maps back through the inverse rotation's
// face map. Everything here is verified against the kit's Cube class in the
// build notes (rotating the solved cube stays solved; mapped-back solutions
// solve the original cube).

import { Cube } from './cube.mjs';

export const FACES = 'URFDLB';
const NORM = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };

function faceletPos(face, r, c) {
  switch (face) {
    case 'U': return [c - 1, 1, r - 1];
    case 'D': return [c - 1, -1, 1 - r];
    case 'R': return [1, 1 - r, 1 - c];
    case 'L': return [-1, 1 - r, c - 1];
    case 'F': return [c - 1, 1 - r, 1];
    case 'B': return [1 - c, 1 - r, -1];
    default: throw new Error('bad face ' + face);
  }
}

const FL = [];
for (let f = 0; f < 6; f++) {
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      FL.push({ pos: faceletPos(FACES[f], r, c), n: NORM[FACES[f]], face: f });
    }
  }
}
const keyOf = (pos, n) => pos.join(',') + '|' + n.join(',');
const lookup = new Map(FL.map((x, i) => [keyOf(x.pos, x.n), i]));
const mul = (M, v) => [
  M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
  M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
  M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
];
const matMul = (A, B) => A.map((row, i) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
const transpose = (M) => M[0].map((_, i) => M.map((row) => row[i]));

// Quarter turns about the x (R), y (U) and z (F) axes, right-hand rule.
const X = [[1, 0, 0], [0, 0, -1], [0, 1, 0]];
const Y = [[0, 0, 1], [0, 1, 0], [-1, 0, 0]];
const Z = [[0, -1, 0], [1, 0, 0], [0, 0, 1]];

function faceMapFor(M) {
  const fm = new Array(6);
  for (let f = 0; f < 6; f++) {
    const n2 = mul(M, NORM[FACES[f]]);
    fm[f] = FACES.indexOf(Object.keys(NORM).find((k) => NORM[k].join() === n2.join()));
  }
  return fm;
}

function buildRotations() {
  const rots = [];
  const seen = new Set();
  const q = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]];
  while (q.length) {
    const M = q.shift();
    const k = JSON.stringify(M);
    if (seen.has(k)) continue;
    seen.add(k);
    rots.push(M);
    for (const G of [X, Y, Z]) q.push(matMul(G, M));
  }
  return rots.map((M) => {
    const perm = new Array(54);
    for (let i = 0; i < 54; i++) perm[i] = lookup.get(keyOf(mul(M, FL[i].pos), mul(M, FL[i].n)));
    const inv = new Array(54);
    for (let i = 0; i < 54; i++) inv[perm[i]] = i;
    return { perm, inv, faceMap: faceMapFor(M), invFaceMap: faceMapFor(transpose(M)) };
  });
}

/** The 24 whole-cube rotations; entry 0 is the identity. */
export const ROTATIONS = buildRotations();

/** The cube state after conjugating `facelets` by rotation `rd`. */
export function rotateFacelets(facelets, rd) {
  const o = new Array(54);
  for (let j = 0; j < 54; j++) o[j] = FACES[rd.faceMap[FACES.indexOf(facelets[rd.inv[j]])]];
  return o.join('');
}

/** Map a move number on the rotated cube back to a move number on the original cube. */
export function mapMoveBack(m, rd) {
  return rd.invFaceMap[(m / 3) | 0] * 3 + (m % 3);
}

/** The inverse cube state (swapping the roles of a state and its solution). */
export function invertCube(c) {
  const cp = new Array(8);
  const co = new Array(8);
  const ep = new Array(12);
  const eo = new Array(12);
  for (let i = 0; i < 8; i++) {
    cp[c.cp[i]] = i;
    co[c.cp[i]] = (3 - c.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    ep[c.ep[i]] = i;
    eo[c.ep[i]] = c.eo[i];
  }
  const inv = new Cube();
  inv.cp = cp;
  inv.co = co;
  inv.ep = ep;
  inv.eo = eo;
  return inv;
}

/** Invert a move list: reverse the order and invert each move. */
export function invertMoves(moves) {
  return moves.map((m) => ((m / 3) | 0) * 3 + (2 - (m % 3))).reverse();
}
