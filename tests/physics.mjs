// What the guides say, checked with the engine of the page: one group for each example.
//
//   node tests/physics.mjs [group ...]

import { EXAMPLES } from '../docs/examples/index.js';
import { Scan } from '../docs/js/scan.js';
import { surfaceOf } from '../docs/js/scene.js';
import { FAR, partners } from '../docs/js/partners.js';
import { BODIES, TRANSITION, anglesBetween, jump, pairEnergy, ringOf } from '../docs/js/theory.js';
import { Engine, apply, chargeOf, check, engineOf, go, near, ok, runGroups, sceneOf, settle, spotsOf } from './common.mjs';

const DEGREE = Math.PI / 180, size = (a) => Math.hypot(...a);
/** The scene of an example: at the start, or after a button of its guide */
export function sceneAfter(id, label) {
  const e = EXAMPLES.find((x) => x.id === id), start = sceneOf({}, e.scene);
  if (!label) return start;
  const t = e.guide.sections.flatMap((s) => s.tries ?? []).find((x) => x.label === label);
  if (!t) throw new Error(`${id} has no button ${label}`);
  return sceneOf(t.set, start);
}
const start = (id, label, more = {}) => engineOf(sceneOf(more, sceneAfter(id, label)));
const between = (x, low, high, what) => ok(x >= low && x <= high, `${what}: ${x} is not between ${low} and ${high}`);
/** Run and check at every look that the energy does not grow and that the charges add up to the same number */
function calm(engine, scene, time, what, every = 20) {
  const { closed, wall, euler } = surfaceOf(scene), p = scene.system.symmetry, held = scene.system.walls !== 'free' && (scene.system.surface !== 'ring' || scene.system.inner !== 'free');
  let last = engine.status().energy, up = 0, wrong = 0;
  const look = (s) => {
    if (s.energy > last + 1e-9 * Math.abs(last) + 1e-12) up++;
    if ((closed || !wall || held) && s.plus - s.minus !== euler * p) wrong++;
    last = s.energy;
    return false;
  };
  look(engine.status());
  const s = go(engine, time, look, every);
  ok(up === 0, `${what}: the energy grew ${up} times`);
  ok(wrong === 0, `${what}: the charges added up to something else ${wrong} times`);
  return s;
}
/** Run an example to a time. Returns { engine, scene, status, spots } */
function after(id, label, time, every = 20) {
  const scene = sceneAfter(id, label), engine = engineOf(scene), status = calm(engine, scene, time, `${id}, ${label ?? 'start'}`, every);
  return { engine, scene, ...status, spots: spotsOf(engine) };
}
/** Time at which a pair is gone */
const gone = (engine, most = 3000, every = 1) => { const s = go(engine, most, ({ plus }) => plus === 0, every);  return s.plus ? Infinity : s.time; };
const circle = ([x, y], r) => Float64Array.from({ length: 144 }, (_, i) => [x + r * Math.cos((2 * Math.PI * Math.floor(i / 3)) / 48), y + r * Math.sin((2 * Math.PI * Math.floor(i / 3)) / 48), 0][i % 3]);
const meanCount = (engine, from, to) => { let n = 0, k = 0;  go(engine, from);  go(engine, to, (s) => { n += s.plus;  k++;  return false; }, 10);  return n / k; };

function stiffnessAt(size, temperatures, sweeps, rounds) {
  const scan = new Scan(Engine, { sizes: [size], temperatures });
  for (let k = 0; k < temperatures.length * rounds; k++) scan.step(sweeps);
  const { results } = scan;
  scan.delete();
  return results.map((r) => r.stiffness);
}
/** Temperature at which a lattice crosses the line 2T/pi */
function crossing(size, sweeps) {
  const ts = [0.9, 0.915, 0.93, 0.945], d = stiffnessAt(size, ts, sweeps, 30).map((s, i) => s - jump(ts[i])), i = d.findIndex((x) => x < 0);
  return ts[i - 1] + ((ts[i] - ts[i - 1]) * d[i - 1]) / (d[i - 1] - d[i]);
}

await runGroups({
  hands() {
    const engine = start('hands'), [a, b] = spotsOf(engine).sort((x, y) => y.units - x.units), inside = (at, r) => engine.loop(circle(at, r)).inside;
    ok(a.units === 1 && b.units === -1, 'one red and one blue defect');
    ok(inside(a.at, 6) === 1 && inside(b.at, 6) === -1, 'the charge in a loop around each');
    near(engine.loop(circle(a.at, 6)).turning / 2, 0.5, 1e-9, 'half a turn');
    ok(inside(a.at, 4) === 1 && inside(a.at, 9) === 1, 'the size of the loop does not matter');
    ok(inside([(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2], 16) === 0, 'nothing around both');
    ok(inside([a.at[0] + 10, a.at[1] + 24], 6) === 0, 'nothing around nothing');
    for (const p of [1, 2, 3, 4, 6]) { const e = start('hands', undefined, { 'system.symmetry': p }), [c] = spotsOf(e).sort((x, y) => y.units - x.units);  near(e.loop(circle(c.at, 6)).turning / p, 1 / p, 1e-9, `the turn for p = ${p}`); }
    // Combing pushes a defect, but does not take it away
    for (let k = 0; k < 30; k++) engine.comb(a.at[0] - 6 + 0.4 * k, a.at[1] + 3, 0, 1, 0.3, 0, 4);
    ok(chargeOf(engine) === 0 && engine.status().plus >= 1, 'combing does not remove a defect');
    const again = start('hands');
    again.shift(...a.at, ...b.at);
    ok(again.status().plus === 0, 'dropped on each other, both are gone');
    between(gone(start('hands')), 60, 110, 'they find each other');
  },

  pair() {
    const engine = start('pair', 'From 30'), rows = [];
    const time = go(engine, 1000, (s) => { const d = spotsOf(engine);  if (d.length === 2) rows.push([size([0, 1].map((k) => d[1].at[k] - d[0].at[k])), s.energy, s.time]);  return s.plus === 0; }, 1).time;
    near(time, 215, 4, 'they meet');
    near(gone(start('pair', 'From 15')), 39, 2, 'from half the distance');
    ok(39 / 215 < 1 / 5, 'less than a fifth');
    const speed = (i) => (rows[i - 5][0] - rows[i + 5][0]) / 10;
    ok([10, 50, 100, 150, 180].every((i) => speed(i) < speed(rows.length - 7)), 'they are fastest at the end');
    const at = (t) => rows.find((r) => r[2] >= t)[0] ** 2, fall = (t) => (at(t) - at(t + 30)) / 30;
    ok(fall(5) > 1.3 * fall(60) && fall(60) > 1.1 * fall(150), 'the square of the distance is steep at first and then gets flatter');
    // The energy is a logarithm for a pair at rest, and a bit less steep for one that moves. The box is periodic, so the distances are small compared to it.
    const some = rows.filter(([d]) => d < 22 && d > 8), slope = (some[0][1] - some.at(-1)[1]) / Math.log(some[0][0] / some.at(-1)[0]) / (2 * Math.PI * 0.25);
    between(slope, 0.75, 0.93, 'the slope for a pair that moves');
    const rest = [12, 16, 24].map((d) => { const e = start('pair', undefined, { 'system.grid': 192, 'system.distance': d }), { energy } = go(e, 4), q = spotsOf(e);  return [size([0, 1].map((k) => q[1].at[k] - q[0].at[k])), energy]; });
    for (const k of [1, 2]) near((rest[k][1] - rest[k - 1][1]) / Math.log(rest[k][0] / rest[k - 1][0]) / (2 * Math.PI * 0.25), 1, 0.06, 'energy = 2 pi K s^2 ln r at rest');
    near(pairEnergy(0.5, Math.E), Math.PI / 2, 1e-12, 'the line in the graph');
    const others = ['Arrows', 'Six arms'].map((label) => { const e = start('pair', label);  return [e.status().energy, gone(e)]; });
    ok(others.every(([, t]) => Math.abs(t - time) < 1e-9), 'exactly the same time for arrows and stars');
    near(others[0][0] / others[1][0], 36, 1e-6, 'the energy is 36 times smaller');
    // Equal ones
    const scene = sceneAfter('pair', 'Two equal ones'), twins = engineOf(scene), far = () => { const [p, q] = spotsOf(twins);  return size([0, 1].map((k) => p.at[k] - q.at[k])); }, d0 = far();
    go(twins, 100);
    const d1 = far();
    go(twins, 300);
    ok(d1 > d0 + 5 && far() > d1 + 5, 'equal charges move apart');
    ok(go(twins, 3000, (s) => s.plus === 0, 20).plus === 0, 'and leave');
    near(go(twins, twins.status().time + 500).energy, 0, 1e-3, 'then all rods agree');
    ok(gone(start('pair', 'Lattice, T = 0'), 20000, 100) === Infinity, 'without temperature the lattice holds a pair');
    for (const seed of [1, 2, 3, 4]) between(gone(start('pair', 'Lattice, T = 0.2', { 'system.seed': seed }), 20000, 10), 200, 1500, 'with a little heat it is gone');
  },

  same() {
    // The page draws one state for all p. The engine gets the same energies for every p, because p is not in it.
    const runs = [1, 2, 4, 6].map((p) => { const e = start('same', undefined, { 'system.symmetry': p, 'system.start': 'random' });  e.run(200);  return [...e.state()]; });
    ok(runs.every((r) => r.every((x, i) => x === runs[0][i])), 'the same run for every p');
    // On the smooth model it is not built in, but true: the same course for all p on a flat surface
    const smooth = [1, 2, 3, 4, 6].map((p) => { const e = start('quench', undefined, { 'system.grid': 64, 'system.symmetry': p });  e.run(300);  const { plus, energy } = e.status();  return [plus, energy * p * p]; });
    ok(smooth.every(([n, e]) => n === smooth[0][0] && Math.abs(e / smooth[0][1] - 1) < 1e-9), `smooth model, all p: ${smooth}`);
    // ... and not on a sphere
    ok(new Set([1, 2, 6].map((p) => go(start('sphere', undefined, { 'system.symmetry': p }), 1000).plus / 1)).size === 3, 'on a sphere p matters');
    between(meanCount(start('same', 'Hot: T = 1.2'), 200, 1000), 60, 110, 'free defects at T = 1.2');
    ok(start('same', 'One pair').status().plus === 1, 'one pair');
  },

  sphere() {
    const energies = [];
    for (const [label, p, energy] of [['Arrows', 1, 13.9], ['Rods again', 2, 5.8], ['Three arms', 3, 3.5], ['Crosses', 4, 2.4], ['Six arms', 6, 1.4]]) {
      const x = after('sphere', label, 6000, 100), found = anglesBetween(x.spots.map((s) => s.at)), best = anglesBetween(BODIES[p].corners);
      ok(x.plus === 2 * p && x.minus === 0 && x.spots.length === 2 * p, `${label}: ${2 * p} positive defects`);
      ok(found.length === best.length && found.every((a, i) => Math.abs(a - best[i]) < 1.5), `${label}: ${BODIES[p].name}: ${found.map((a) => a.toFixed(1))}`);
      near(x.energy, energy, 0.05, `${label}: energy`);
      energies.push(x.energy);
    }
    const first = start('sphere').status();
    ok(first.plus > 200 && first.minus > 200, 'hundreds of defects at first');
    near(anglesBetween(BODIES[2].corners)[0], 109.47, 0.01, 'the angle in a tetrahedron');
    // The twisted cube is better than the cube
    const spread = (corners) => { let e = 0;  for (let i = 0; i < corners.length; i++) for (let j = i + 1; j < corners.length; j++) e -= Math.log(size(corners[i].map((x, k) => x - corners[j][k])));  return e; };
    const cube = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z].map((v) => v / Math.sqrt(3)))));
    ok(spread(BODIES[4].corners) < spread(cube) - 0.03, 'a cube is worse');
    ok(anglesBetween(BODIES[4].corners)[0] > anglesBetween(cube)[0] + 0.5, 'corners of the twisted cube are farther apart');
    const stuck = after('sphere', 'Crosses that get stuck', 5000, 100), wrong = anglesBetween(stuck.spots.map((s) => s.at)), best = anglesBetween(BODIES[4].corners);
    ok(stuck.plus === 8 && stuck.minus === 0 && wrong.some((a, i) => Math.abs(a - best[i]) > 5), 'eight crosses in another arrangement');
    between(stuck.energy - energies[3], 0.0005, 0.02, 'with a slightly higher energy');
  },

  holes() {
    for (const [label, p, sum] of [['Two holes', 2, -2], ['One hole', 2, 0], ['No hole', 2, 2], ['No hole, but long', 2, 2], ['Arrows', 1, -2], ['Six arms', 6, -2]]) {
      const x = after('holes', label, 2000, 20), first = start('holes', label).status();
      ok(chargeOf(x.engine) === sum * p, `${label}: the sum is ${sum}`);
      if (label === 'Two holes') ok(x.minus === 4 && x.plus === 0, `four blue ones are left: ${x.plus}, ${x.minus}`);
      if (label === 'Arrows') ok(x.minus === 2 && x.plus === 0, 'two blue ones with arrows');
      if (label === 'Six arms') ok(x.minus - x.plus === 12 && x.plus > 0, `more of both with six arms: ${x.plus}, ${x.minus}`);
      if (label === 'Two holes') ok(first.plus > 800 && first.plus < 1300, 'about a thousand at the start');
    }
    // By hand
    const e = start('holes'), { at } = e.mesh();
    const place = (k) => [at[3 * k], at[3 * k + 1], at[3 * k + 2]], n = at.length / 3;
    for (let k = 0; k < 20; k++) {
      e.stir(...place((97 * k) % n), 6);
      e.comb(...place((389 * k) % n), 1, 0.4, 0.2, 5);
      e.insert(...place((211 * k) % n), ...place((503 * k + 40) % n), 1);
      ok(chargeOf(e) === -4, 'stirring, combing and new defects do not change the sum');
      e.run(10);
    }
    ok(e.insert_single(...place(5), 1) !== '', 'a single defect is refused');
    // The curvature is that of two turns for each unit of the Euler characteristic
    for (const [surface, euler] of [['sphere', 2], ['torus', 0], ['pretzel', -2], ['ellipsoid', 2]]) {
      const m = start('holes', undefined, { 'system.surface': surface }).mesh();
      near(m.curvature.reduce((a, b) => a + b, 0), 2 * Math.PI * euler, 1e-6, `${surface}: all curvature`);
    }
    // On a loop: turn + curvature = charge
    const ball = start('holes', 'No hole'), r = ball.mesh().extent, loop = ball.loop(Float64Array.from({ length: 180 }, (_, i) => { const a = (2 * Math.PI * Math.floor(i / 3)) / 60;  return r * [Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.6][i % 3]; }));
    near(loop.turning + loop.bending, loop.inside, 1e-6, 'the turn along a loop and the curvature inside make the charge');
    ok(Math.abs(loop.bending) > 0.1, 'and the curvature counts');
  },

  curvature() {
    const x = after('curvature', 'Random start', 3000), top = (s) => size(s.at.slice(0, 2));
    ok(x.plus === 2 && x.minus === 2, 'two red ones and two blue ones stay');
    ok(x.spots.every((s) => (s.units > 0 ? top(s) < 4 : top(s) > 10)), 'red near the top, blue on the slope');
    ok(x.bend_plus > 0.01 && x.bend_minus < 0, 'positive and negative curvature');
    const smooth = after('curvature', 'Start without defects', 3000);
    ok(smooth.plus === 0, 'without defects it stays so');
    near(smooth.energy, 0.65, 0.01, 'its energy');
    near(x.energy, 0.54, 0.01, 'the energy with four defects');
    const others = [2, 5].map((seed) => { const e = start('curvature', 'Random start', { 'system.seed': seed }), s = go(e, 3000);  return [s.plus, s.minus, s.energy]; });
    ok(others[0][1] === 1 && others[1][1] === 0 && others.every((o) => o[0] === 2 && o[2] < x.energy - 0.05), `other starts: ${others.join(' | ')}`);
    ok(after('curvature', 'Half as high', 3000).plus === 0, 'half as high: none left');
    ok(after('curvature', 'High, with rods', 3000).plus === 0, 'rods: none left');
    const trapped = after('curvature', 'One on a bump', 5000), flat = after('curvature', 'One on a flat disc', 5000);
    ok(trapped.plus === 1 && top(trapped.spots[0]) < 1, 'on a bump it stays');
    ok(flat.plus === 0, 'on a flat disc it leaves');
    const ring = after('curvature', 'Ring, six arms', 3000), around = ring.spots.map((s) => [s.units, top(s)]);
    ok(ring.plus === 10 && ring.minus === 10, 'ten of each on the ring');
    ok(Math.min(...around.filter((a) => a[0] > 0).map((a) => a[1])) > 2 * Math.max(...around.filter((a) => a[0] < 0).map((a) => a[1])), 'red outside, blue around the hole');
    const rods = after('curvature', 'Ring, rods', 3000);
    ok(rods.plus === 2 && rods.minus === 2, 'two of each with rods');
    const more = [1, 7, 8].map((seed) => go(start('curvature', 'Ring, rods', { 'system.seed': seed }), 3000));
    ok(more.map((s) => s.plus).join() === '3,4,2' && more[0].energy > rods.energy && more[1].energy > more[0].energy, 'or three or four, with more energy');
    const egg = after('curvature', 'Long egg', 6000), tall = Math.max(...egg.engine.mesh().at.filter((_, i) => i % 3 === 2));
    ok(egg.spots.filter((s) => s.at[2] > 0.75 * tall).length === 2 && egg.spots.filter((s) => s.at[2] < -0.75 * tall).length === 2, 'two at each end of a long egg');
    const coin = after('curvature', 'Flat egg', 6000), wide = Math.max(...coin.engine.mesh().at);
    ok(coin.plus === 4 && coin.spots.every((s) => top(s) > 0.95 * wide), 'all four at the rim of a flat one');
    // Negative curvature exists only where the guide says
    const { at, gauss } = x.engine.mesh();
    let highest = 0, lowest = 0;
    for (let v = 0; v < gauss.length; v++) { if (at[3 * v + 2] > at[3 * highest + 2]) highest = v;  if (gauss[v] < gauss[lowest]) lowest = v; }
    ok(gauss[highest] > 0.8 * Math.max(...gauss) && size([at[3 * lowest], at[3 * lowest + 1]]) > 8, 'the top is positive, the slope negative');
  },

  cone() {
    const tip = (x) => x.spots.filter((s) => size(s.at.slice(0, 2)) < 1).reduce((n, s) => n + s.units, 0), away = (x) => x.spots.map((s) => size(s.at.slice(0, 2)) / x.engine.mesh().extent).filter((r) => r > 0.1);
    for (const [label, inside, all] of [['A sixth cut out', 1, 6], ['Nothing cut out', 0, 6], ['A third', 2, 6], ['A half', 3, 6], ['Crosses, a quarter', 1, 4], ['Rods, a half', 1, 2]]) {
      const x = after('cone', label, 3000);
      ok(x.plus === all && x.minus === 0, `${label}: ${all} defects`);
      ok(tip(x) === inside, `${label}: ${tip(x)} at the tip`);
      if (label === 'Nothing cut out') ok(away(x).every((r) => Math.abs(r - 0.9) < 0.01), 'the ring without a cut');
      if (label === 'A sixth cut out') near(x.energy, 1.2, 0.01, 'one at the tip');
    }
    const finds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((seed) => { const e = start('cone', 'A sixth cut out', { 'system.seed': seed });  go(e, 1500);  return spotsOf(e).some((s) => size(s.at.slice(0, 2)) < 1); }).length;
    ok(finds === 9, `${finds} of 10 runs find the tip`);
    const missed = after('cone', 'A start that misses', 3000);
    ok(tip(missed) === 0, 'the tip is empty');
    near(missed.energy, 1.45, 0.01, 'and this costs more');
    const free = after('cone', 'Free edge', 3000), flat = after('cone', 'Free edge, flat', 3000);
    ok(free.plus === 1 && tip(free) === 1, 'one stays at the tip');
    near(free.energy, 0.06, 0.006, 'almost no energy');
    ok(flat.plus === 0 && flat.minus === 0, 'on a flat disc all go');
  },

  split() {
    const final = {};
    for (const [label, p, r] of [['Rods again', 2, 0.67], ['Three arms', 3, 0.8], ['Crosses', 4, 0.85], ['Six arms', 6, 0.9]]) {
      const first = start('split', label), x = after('split', label, 6000, 50), R = x.engine.mesh().extent, away = x.spots.map((s) => size(s.at) / R);
      ok(chargeOf(first) === p && spotsOf(first)[0].units >= Math.min(p, 4), `${label}: one large charge at first`);
      ok(x.spots.length === p && x.spots.every((s) => s.units === 1), `${label}: it splits into ${p}`);
      ok(away.every((a) => Math.abs(a - r) < 0.006), `${label}: ${away.map((a) => a.toFixed(3))} of the radius`);
      ok(away.every((a) => Math.abs(a - ringOf(p)) < 0.006), `${label}: as the exact formula says, ${ringOf(p).toFixed(3)}`);
      final[p] = [first.status().energy, x.energy];
    }
    near(final[2][0], 8.6, 0.1, 'the energy at first');
    near(final[2][1], 5.4, 0.1, 'the energy at the end');
    const arrows = after('split', 'Arrows', 3000);
    ok(arrows.spots.length === 1 && size(arrows.spots[0].at) < 3, 'arrows stay as they are');
    ok(after('split', 'Free wall', 2000).plus === 0, 'at a free wall the halves leave');
  },

  walls() {
    for (const label of ['Along the wall', 'Across the wall']) { const x = after('walls', label, 3000), R = x.engine.mesh().extent;  ok(x.plus === 2 && x.minus === 0 && x.spots.every((s) => Math.abs(size(s.at) / R - 0.67) < 0.006), `${label}: two halves`); }
    const free = after('walls', 'Free', 3000);
    ok(free.plus === 0 && free.energy < 1e-3, 'free: none');
    const both = after('walls', 'Along both walls', 3000);
    ok(both.plus === 0 && both.minus === 0, 'ring: none');
    near(both.energy, Math.PI * Math.log(1 / 0.35), 0.06, 'one turn around costs pi ln(R / r)');
    near(both.energy, 3.3, 0.05, 'as the guide says');
    const hole = after('walls', 'Free at the hole', 3000), small = after('walls', 'Free at a small hole', 3000), two = after('walls', 'Free at the hole, another start', 3000);
    ok(two.plus === 0 && two.energy < hole.energy, 'with another start it takes both, and that is better');
    ok(hole.plus === 1 && hole.minus === 0, 'the hole takes one half');
    ok(small.plus === 2 && small.minus === 0, 'the small hole takes none');
    const stars = after('walls', 'Six arms, along both', 3000), R = stars.engine.mesh().extent, r = (sign) => stars.spots.filter((s) => s.units * sign > 0).map((s) => size(s.at) / R);
    ok(r(1).length === 6 && r(-1).length === 6 && Math.min(...r(1)) > 0.85 && Math.max(...r(-1)) < 0.5, 'six red ones outside, six blue ones inside');
    near(stars.energy, 2.4, 0.05, 'their energy');
  },

  aster() {
    /** Mean angle between the arrow and the way out, around the middle */
    const tilt = (engine) => {
      const m = engine.mesh(), a = engine.state(), n = a.length / 2;
      let c = 0, s = 0;
      for (let v = 0; v < n; v++) {
        const x = m.at[3 * v], y = m.at[3 * v + 1], r = Math.hypot(x, y);
        if (r < 8 || r > 22) continue;
        const d = [0, 1].map((k) => a[v] * m.first[3 * v + k] + a[n + v] * m.second[3 * v + k]);
        c += (d[0] * x + d[1] * y) / r;
        s += (d[1] * x - d[0] * y) / r;
      }
      return Math.atan2(s, c) / DEGREE;
    };
    for (const [label, angle] of [['Both cost the same', 45], ['Bend is expensive', 0], ['Splay is expensive', 90]]) near(tilt(after('aster', label, 2000).engine), angle, 1.5, label);
    near(tilt(start('aster')), 45, 1, 'a spiral at first');
    const energies = [0, 45, 90].map((turn) => settle(start('aster', undefined, { 'system.turn': turn }), { most: 200 }).energy);
    ok(Math.max(...energies) - Math.min(...energies) < 0.01, `aster, spiral and vortex cost the same: ${energies}`);
    for (const [label, far] of [['Rods, both the same', 0.67], ['Rods, splay is expensive', 0.22], ['Rods, bend is expensive', 0.93]]) {
      const x = after('aster', label, 3000), R = x.engine.mesh().extent;
      ok(x.plus === 2 && x.spots.every((s) => Math.abs(size(s.at) / R - far) < 0.01), `${label}: ${x.spots.map((s) => (size(s.at) / R).toFixed(3))}`);
    }
    let refused = false;
    try { sceneOf({ 'system.symmetry': 1 }, { system: { symmetry: 4 }, field: { contrast: 0.5 } }); } catch { refused = true; }
    ok(refused, 'no contrast for crosses');
    // Splay and bend are the same for p >= 3: turning every star by a fixed angle does not change the energy of anything in a flat box
    const e = start('quench', undefined, { 'system.symmetry': 4, 'system.grid': 48 });
    e.run(200);
    const a = [...e.state()], n = a.length / 2, c = Math.cos(1), s = Math.sin(1), before = e.status().energy;
    e.load(Float64Array.from(a, (_, i) => (i < n ? c * a[i] - s * a[n + i] : s * a[i - n] + c * a[i])), 0, 0);
    near(e.status().energy, before, 1e-9 * before, 'turning all crosses together costs nothing');
  },

  strings() {
    for (const seed of [1, 2, 3]) between(gone(start('strings', 'With a string', { 'system.seed': seed }), 8000, 20), 600, 2600, `seed ${seed}: the string pulls them together`);
    for (const seed of [1, 2, 3]) ok(go(start('strings', 'Without cost', { 'system.seed': seed }), 4000).plus === 1, `seed ${seed}: without cost the pair is still there`);
    // How far the two halves of a whole one are apart, averaged over some time
    const apart = (label) => {
      let sum = 0, n = 0;
      for (const seed of [1, 2, 3, 4]) {
        const e = start('strings', label, { 'system.seed': seed });
        go(e, 1000);
        go(e, 2000, () => {
          const s = spotsOf(e), red = s.filter((x) => x.units > 0);
          if (red.length === 2) { sum += size([0, 1].map((k) => red[0].at[k] - red[1].at[k]));  n++; }
          return false;
        }, 20);
      }
      return sum / n;
    };
    near(apart('Whole ones'), 9, 1.5, 'how far halves on a string are apart');
    near(apart('Whole ones, cheaper string'), 17, 3, 'and on a cheaper string');
    const run = (label, time) => { const e = start('strings', label), o = [];  for (const t of time) o.push(go(e, t));  return o; };
    const [c1, c2] = run('Cold', [100, 4000]), [, w2] = run('Warm', [100, 4000]), [, h2] = run('Hot', [100, 2000]);
    ok(c2.strings < 0.4 * c1.strings && c2.order > 0.5, `cold: lines ${c1.strings}, ${c2.strings}, arrows ${c2.order}`);
    ok(w2.strings > 3000 && w2.order < 0.15 && w2.plus < 30, `warm: lines ${w2.strings}, arrows ${w2.order}, defects ${w2.plus}`);
    ok(h2.plus > 200 && h2.order < 0.1 && h2.nematic < 0.15, `hot: defects ${h2.plus}`);
    // In equilibrium: start in order and wait
    const rest = (t) => { const e = start('strings', 'Cold', { 'system.start': 'aligned', 'lattice.temperature': t, 'lattice.moves': 'clusters', 'system.grid': 64 });  let a = 0, n = 0, k = 0;  go(e, 300);  go(e, 2000, (s) => { a += s.order;  n += s.nematic;  k++;  return false; }, 10);  return [a / k, n / k]; };
    const cold = rest(0.2), warm = rest(0.6), hot = rest(1);
    ok(cold[0] > 0.8 && warm[0] < 0.15 && warm[1] > 0.5 && hot[1] < 0.15, `arrows and axes: ${cold}; ${warm}; ${hot}`);
  },

  quench() {
    const counts = (times, seeds) => times.map((_, i) => seeds.map((seed) => runs.get(seed)[i]).reduce((a, b) => a + b, 0) / seeds.length), times = [10, 20, 40, 80, 160, 320], runs = new Map();
    for (const seed of [1, 2, 3]) { const scene = sceneOf({ 'system.seed': seed }, sceneAfter('quench', 'Rods')), e = engineOf(scene);  runs.set(seed, times.map((t) => calm(e, scene, t, `quench, seed ${seed}`, 5).plus)); }
    const n = counts(times, [1, 2, 3]);
    for (const [i, about, part] of [[0, 70, 0.15], [2, 27, 0.2], [4, 11, 0.3]]) near(n[i] / about, 1, part, `pairs at t = ${times[i]}`);
    // N t / ln t is flat, and N t is not
    const flat = n.map((x, i) => (x * times[i]) / Math.log(times[i])), slope = (y) => { const a = times.map(Math.log), b = y.map(Math.log), ma = a.reduce((p, q) => p + q) / a.length, mb = b.reduce((p, q) => p + q) / b.length;  return a.reduce((p, q, i) => p + (q - ma) * (b[i] - mb), 0) / a.reduce((p, q) => p + (q - ma) ** 2, 0); };
    ok(Math.abs(slope(flat)) < 0.12, `N t / ln t is nearly constant: ${flat.map((x) => x.toFixed(0))}`);
    between(slope(n), -0.95, -0.65, 'the number falls more slowly than 1/t');
    const arrows = start('quench', 'Arrows'), stars = start('quench', 'Six arms'), rods = start('quench', 'Rods');
    for (let k = 0; k < 10; k++) { for (const e of [arrows, stars, rods]) e.run(40);  ok(arrows.status().plus === stars.status().plus && rods.status().plus === stars.status().plus, 'the same number at every moment'); }
    near(go(start('quench', 'Lattice, T = 0'), 5000).plus, 25, 8, 'caught without temperature');
    ok(go(start('quench', 'Lattice, T = 0.2'), 5000).plus <= 6, 'at T = 0.2 only a few');
  },

  heat_partners() {                                          // tight pairs in the cold, and some that are far apart in the heat
    const look = (label) => {
      const e = start('heat', label), all = [];
      go(e, 500);
      go(e, 2500, () => { const p = partners(e.spots(), 64), far = [];  for (let i = 0; i < p.length; i += 4) far.push(Math.hypot(p[i + 2], p[i + 3]));  all.push(far);  return false; }, 20);
      return { count: all.flat().length / all.length, far: all.flat().filter((d) => d > FAR).length / all.length, next: all.flat().filter((d) => d < 1.5).length / all.flat().length };
    };
    const [low, below, above, hot] = ['Cold: T = 0.6', 'Below the transition: T = 0.8', 'Above it: T = 1', 'Hot: T = 1.2'].map(look);
    between(low.count, 0.05, 0.8, 'T = 0.6: now and then a pair');
    near(below.count, 6.4, 1.2, 'T = 0.8: pairs');
    ok(below.next > 0.88 && below.far < 0.15, `T = 0.8: nearly all right next to each other: ${below.next}, far apart: ${below.far}`);
    near(above.count, 48, 5, 'T = 1: pairs');
    between(above.far, 2, 7, 'T = 1: some are far apart');
    near(hot.count, 153, 10, 'T = 1.2: pairs');
    near(hot.far, 20, 5, 'T = 1.2: far apart');
  },
  heat_taken_away() {                                        // ten sweeps without heat leave only those that had no partner nearby
    const left = (label, from = 1000, seeds = [1, 2], looks = 50) => {
      let sum = 0;
      for (const seed of seeds) {
        const scene = sceneAfter('heat', label), e = engineOf(sceneOf({ 'system.seed': seed }, scene)), cold = engineOf(scene);
        go(e, from);
        for (let k = 0; k < looks; k++) {
          e.run(40);
          check(cold.load(e.state(), 0, 0));
          check(cold.settings({ temperature: 0 }));
          cold.run(10);
          sum += cold.status().plus / looks / seeds.length;
        }
      }
      return sum;
    };
    ok(left('Below the transition: T = 0.8') < 0.2, 'nothing is left from T = 0.8');
    between(left('Above it: T = 1', 1000, [1, 2, 3, 4, 5, 6]), 1, 4, 'T = 1: a few');
    const hot = left('Hot: T = 1.2'), early = left('Hot: T = 1.2', 10, [1, 2, 3, 4, 5, 6], 1), late = left('Hot: T = 1.2', 4000);
    near(hot, 16, 2.5, 'T = 1.2');
    ok(early < 0.6 * hot, `free ones need time: ${early} after 50 sweeps, ${hot} after 1000`);
    near(late, hot, 2, 'after 1000 sweeps, waiting longer changes little');
  },
  heat() {
    const pairs = (t) => meanCount(start('heat', undefined, { 'lattice.temperature': t }), 500, 4000);
    between(pairs(0.6), 0.05, 0.6, 'T = 0.6');
    near(pairs(0.8), 6.3, 1.2, 'T = 0.8');
    near(pairs(1.2), 152, 12, 'T = 1.2');
    near(Math.PI / 2, 1.57, 1e-3, 'the simple estimate');
    // Agreement: a power law below, an exponential above
    const list = (t) => { const x = start('heat', undefined, { 'lattice.temperature': t, 'lattice.moves': 'clusters' }), sum = new Float64Array(33);  go(x, 300);  for (let k = 0; k < 300; k++) { x.run(3);  x.correlation(1).forEach((v, i) => { sum[i] += v / 300; }); }  return sum; };
    const cold = list(0.6), hot = list(1.2);
    near(Math.log(cold[4] / cold[8]) / Math.log(cold[8] / cold[16]), 1, 0.25, 'a straight line with two logarithmic axes');
    ok(hot[16] < 0.05 * cold[16] && Math.log(hot[4] / hot[8]) < 0.75 * Math.log(hot[8] / hot[12]) * 2, 'much faster above');
  },

  // The graph of the stiffness, one group for each size
  stiffness_16() { near(crossing(16, 1000), 0.936, 0.004, '16 x 16 crosses the line'); },
  stiffness_32() { near(crossing(32, 500), 0.923, 0.004, '32 x 32 crosses the line'); },
  stiffness_64() {
    near(crossing(64, 250), 0.916, 0.004, '64 x 64 crosses the line');
    ok(TRANSITION < 0.91 && TRANSITION < Math.PI / 2, 'the transition of an infinite lattice is lower than all of them, and than the simple estimate');
    near(TRANSITION, 0.893, 1e-3, 'its temperature');
    const [cold, hot] = stiffnessAt(64, [0.6, 1.2], 250, 8);
    ok(hot < 0.03 && cold > 0.7, `stiff below, soft above: ${cold}, ${hot}`);
  },

  free() {
    const x = after('free', undefined, 500);
    ok(x.plus === x.minus, 'a ring with crosses');
    // Settings that change while it runs
    const scene = sceneAfter('free'), e = engineOf(scene);
    e.run(100);
    scene.field.core = 3;
    apply(e, scene);
    e.run(100);
    ok(Number.isFinite(e.status().energy), 'a larger core');
  },
});
