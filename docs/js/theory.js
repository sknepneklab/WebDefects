// Exact results that the page draws next to what it measures. The tests check them against the engine.

/** Energy to pull a pair of defects with charges +s and -s apart, in units of the stiffness K: 2 pi s^2 ln r, without the constant */
export const pairEnergy = (s, r) => 2 * Math.PI * s * s * Math.log(r);

/** Where defects on a sphere sit in the best state: the angles between all pairs of them, seen from the centre */
const G = (1 + Math.sqrt(5)) / 2, TWIST = 0.564617, unit = (a) => { const l = Math.hypot(...a);  return a.map((x) => x / l); };
export const BODIES = {
  1: { name: 'the two ends of an axis', corners: [[0, 0, 1], [0, 0, -1]] },
  2: { name: 'the corners of a tetrahedron', corners: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]] },
  3: { name: 'the corners of an octahedron', corners: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] },
  // TWIST: height of both squares, for the smallest sum of -ln(distance)
  4: { name: 'the corners of a twisted cube', corners: Array.from({ length: 8 }, (_, k) => { const a = (Math.PI / 4) * k, r = Math.sqrt(1 - TWIST * TWIST);  return [r * Math.cos(a), r * Math.sin(a), k % 2 ? TWIST : -TWIST]; }) },
  6: { name: 'the corners of an icosahedron', corners: [-1, 1].flatMap((s) => [-G, G].flatMap((g) => [[0, s, g], [s, g, 0], [g, 0, s]])) },
};
/** All angles between pairs of directions, in degrees, the smallest first */
export function anglesBetween(places) {
  const u = places.map(unit), out = [];
  for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) out.push((180 / Math.PI) * Math.acos(Math.max(-1, Math.min(1, u[i][0] * u[j][0] + u[i][1] * u[j][1] + u[i][2] * u[j][2]))));
  return out.sort((a, b) => a - b);
}

/** Radius of the ring of p defects of charge 1/p in a disc whose wall holds the directions, as a part of the radius of the disc */
export const ringOf = (p) => ((p - 1) / (3 * p - 1)) ** (1 / (2 * p));

/** Temperature of the transition of the XY model on the square lattice (Hasenbusch 2005) */
export const TRANSITION = 0.8929;
/** Smallest stiffness at which defects of this charge stay in pairs */
export const jump = (t, charge = 1) => (2 * t) / (Math.PI * charge * charge);
