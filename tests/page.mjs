// The parts of the page that work without a page: scenes, examples, files, colours, graphs, and both workers with all their commands.
//
//   node tests/page.mjs [group ...]

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { EXAMPLES } from '../docs/examples/index.js';
import { MOST, partners } from '../docs/js/partners.js';
import { REFERENCES } from '../docs/js/references.js';
import { Scan } from '../docs/js/scan.js';
import { GROUPS, SURFACES, chargeText, clone, defaultScene, isLattice, readScene, surfaceOf, withSettings } from '../docs/js/scene.js';
import { BODIES, TRANSITION, anglesBetween, jump, pairEnergy, ringOf } from '../docs/js/theory.js';
import { GRAPHS } from '../docs/js/ui/graphs.js';
import { QUANTITIES, turnOf } from '../docs/js/view/colour.js';
import { Engine, chargeOf, engineOf, go, near, ok, runGroups, sceneOf, settle, spotsOf, startWorker } from './common.mjs';

const TOOLS = ['look', 'loop', 'pair', 'move', 'comb', 'stir'];
const refusedBy = (promise) => promise.then(() => '', (error) => error.message);
const refused = (action) => { try { action(); } catch (error) { return error.message || String(error); } return ''; };
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
let shared = null;
/** The worker that owns the engine. Only one worker fits into one process. */
const owner = async () => (shared ??= await startWorker('worker.js'));
const triesOf = (e) => e.guide.sections.flatMap((s) => s.tries ?? []);
/** Scenes of an example: at the start, and after each button of its guide, one after the other as on the page */
function* scenesOf(e) {
  let scene = sceneOf({}, e.scene);
  yield ['the start', scene, {}];
  for (const t of triesOf(e)) yield [t.label, scene = sceneOf(t.set ?? {}, scene), t];
}

/** Every button of some guides leads to directions that move. */
async function buttons(from, to) {
  const { send } = await owner(), worker = shared;
  for (const e of EXAMPLES.slice(from, to)) for (const [label, scene] of scenesOf(e)) {
    const name = `${e.id}, ${label}`, show = { colour: scene.view.colour, loop: null, correlation: 1 };
    const problem = await refusedBy((async () => {
      await send('create', { scene, show });
      const { mesh } = worker.frame;
      ok(mesh && (surfaceOf(scene).flat || Math.abs(mesh.curvature.reduce((a, b) => a + b, 0) / (2 * Math.PI) - mesh.euler) < 1e-6 || surfaceOf(scene).wall), `${name}: the surface`);
      await send('step', { steps: 2 });
    })()), { frame } = worker;
    ok(!problem && Object.values(frame.status).every(Number.isFinite), `${name}: ${problem}`);
    ok(frame.model === scene.system.model && frame.symmetry === scene.system.symmetry, `${name}: the frame fits`);
    ok(scene.view.colour === 'plain' ? frame.values === null : frame.values.every(Number.isFinite), `${name}: colours`);
    ok(frame.angles.length > 100 && frame.angles.every(Number.isFinite), `${name}: directions`);
    ok(scene.view.graph === 'none' || GRAPHS[scene.view.graph].needs(scene), `${name}: the graph ${scene.view.graph} fits`);
    if (surfaceOf(scene).closed || surfaceOf(scene) === SURFACES.box) ok(frame.status.plus - frame.status.minus === surfaceOf(scene).euler * (isLattice(scene) ? 1 : scene.system.symmetry), `${name}: the sum of all charges`);
  }
}

/** The same surface with finer nets, and a core that keeps its part of the radius: energy and places of the two defects that are left */
function finer(name, set) {
  const energies = [], where = [];
  for (const [grid, core] of [[48, 1.5], [64, 2], [96, 3]]) {
    const engine = engineOf(sceneOf({ ...set, 'system.start': 'random', 'system.grid': grid, 'field.core': core })), { at } = engine.mesh();
    settle(engine, { most: 30000, part: 1e-6 });
    const spots = spotsOf(engine), radius = Math.max(...Array.from({ length: at.length / 3 }, (_, i) => Math.hypot(...at.subarray(3 * i, 3 * i + 3))));
    ok(spots.length === 2, `${name}, ${grid}: ${spots.length} defects`);
    energies.push(engine.status().energy);
    where.push(Math.max(...spots.map((s) => Math.hypot(...s.at))) / radius);
    engine.delete();
  }
  console.log(`  ${name}, with 48, 64 and 96: energy ${energies.map((e) => e.toFixed(4)).join(', ')}, place ${where.map((e) => e.toFixed(4)).join(', ')}`);
  near(energies[1] / energies[2], 1, 0.004, `${name}: the energy with 64 and with 96`);
  near(energies[0] / energies[2], 1, 0.01, `${name}: with 48 and with 96`);
  near(where[1], where[2], 0.01, `${name}: where the defects are`);
}

await runGroups({
  texts() {
    ok(new Set(EXAMPLES.map((e) => e.id)).size === EXAMPLES.length, 'examples have different names');
    for (const e of EXAMPLES) {
      ok(!refused(() => [...scenesOf(e)]), `${e.id}: ${refused(() => [...scenesOf(e)])}`);
      ok(e.label && e.guide.intro, `${e.id}: a name and a first sentence`);
      for (const { title, body = [], list = [], tries = [] } of e.guide.sections) ok(title && body.length + list.length + tries.length > 0, `${e.id}: a section with content`);
      for (const t of triesOf(e)) ok(t.label && (!t.tool || TOOLS.includes(t.tool)), `${e.id}: the tool ${t.tool}`);
    }
    // A guide only names what is on the page.
    const read = (path) => readFileSync(new URL(`../docs/js/${path}`, import.meta.url), 'utf8');
    const names = `${read('ui/panels.js')}${read('tools/index.js')}${Object.values(GRAPHS).map((g) => g.label ?? '').join()}`, guides = JSON.stringify(EXAMPLES);
    for (const [, name] of guides.matchAll(/(?:tool|graph|on the) <b>([^<]+)<\/b>/g)) ok(names.includes(name), `there is a "${name}"`);
    ok(chargeText(1, 2) === '+½' && chargeText(-4, 6) === '−⅔' && chargeText(6, 6) === '+1' && chargeText(3, 2) === '+1½' && chargeText(0, 4) === '0', 'charges as text');
    ok(turnOf(1).join() === '0°,180°,360°' && turnOf(6).join() === '0°,30°,60°', 'the colour bar ends where a direction looks the same again');
  },

  references() {
    const used = new Set(EXAMPLES.flatMap((e) => e.guide.references ?? [])), panels = readFileSync(new URL('../docs/js/ui/panels.js', import.meta.url), 'utf8');
    for (const key of used) ok(REFERENCES[key], `the reference ${key}`);
    for (const [key, value] of Object.entries(REFERENCES)) {
      const [text, link] = value;
      ok(text.length > 40 && /^10\.\d{4,}\/|^https:/.test(link), `reference ${key}`);
      ok(used.has(key) || panels.includes(`'${key}'`) || /Object\.(keys|entries|values)\(REFERENCES\)/.test(panels), `${key} is named somewhere`);
    }
  },

  async buttons_1() { await buttons(0, 5); },
  async buttons_2() { await buttons(5, 9); },
  async buttons_3() { await buttons(9, 99); },

  order() {                                                  // what a button makes does not depend on what was pressed before
    const idle = ({ system: y }) => new Set([
      ...['ring', 'ellipsoid', 'torus', 'bump', 'cone'].filter((k) => y.surface !== k), ...(['pair', 'twins'].includes(y.start) ? [] : ['distance']), ...(y.start === 'one' ? [] : ['turn']), ...(['pair', 'twins', 'one'].includes(y.start) ? [] : ['charge']),
      ...(y.start !== 'random' && y.model === 'field' ? ['seed'] : []), ...(['aligned', 'pair', 'twins'].includes(y.start) ? [] : ['angle']), ...(['disc', 'ring', 'bump', 'cone'].includes(y.surface) ? [] : ['walls']), ...(y.surface === 'ring' ? [] : ['inner']),
      ...(y.model === 'field' ? ['temperature', 'polar', 'moves'] : ['core', 'contrast']), ...(y.model === 'lattice' ? ['polar'] : []), 'colour',
    ]);
    for (const e of EXAMPLES) {
      const first = sceneOf({}, e.scene), all = triesOf(e).filter((t) => t.set), wrong = new Set();
      for (const b of all.filter((t) => 'system.start' in t.set)) for (const a of all) {
        const x = withSettings(first, b.set), y = withSettings(withSettings(first, a.set), b.set), off = idle(x);
        for (const g of GROUPS) for (const k of Object.keys(x[g])) if (!off.has(k) && x[g][k] !== y[g][k]) wrong.add(`"${b.label}" after "${a.label}": ${g}.${k}`);
      }
      ok(!wrong.size, `${e.id}: ${[...wrong].slice(0, 3)}`);
    }
  },

  charges() {                                                // Poincare and Hopf, on every closed surface, for every symmetry, at every moment
    for (const surface of ['box', 'sphere', 'ellipsoid', 'torus', 'pretzel']) for (const symmetry of [1, 2, 3, 4, 6]) {
      const engine = engineOf(sceneOf({ 'system.surface': surface, 'system.symmetry': symmetry, 'system.grid': 48, 'system.start': 'random' })), want = SURFACES[surface].euler * symmetry;
      let wrong = chargeOf(engine) !== want ? 1 : 0;
      for (let k = 0; k < 60; k++) { engine.run(k < 40 ? 1 : 40);  if (chargeOf(engine) !== want) wrong++; }
      ok(!wrong, `${surface}, p = ${symmetry}: the sum is always ${want}`);
      engine.delete();
    }
  },

  finer_sphere() { finer('sphere, p = 1', { 'system.surface': 'sphere', 'system.symmetry': 1 }); },
  finer_disc() { finer('disc, p = 2', { 'system.surface': 'disc', 'system.symmetry': 2, 'system.walls': 'along' }); },

  energy() {                                                 // energy never rises, whatever the surface, the symmetry and the contrast
    for (const [surface, symmetry, contrast] of [['box', 2, 0], ['disc', 1, 0.8], ['ring', 2, -0.8], ['sphere', 1, 0.8], ['ellipsoid', 6, 0], ['torus', 2, 0.8], ['bump', 4, 0], ['cone', 3, 0], ['pretzel', 2, -0.8]]) {
      const engine = engineOf(sceneOf({ 'system.surface': surface, 'system.symmetry': symmetry, 'system.grid': 48, 'system.start': 'random', 'field.contrast': contrast, ...(SURFACES[surface].wall ? { 'system.walls': 'along' } : {}) }));
      let last = Infinity, rises = 0;
      for (let k = 0; k < 1500; k++) { engine.run(1);  const { energy } = engine.status();  if (energy > last * (1 + 1e-12)) rises++;  last = energy; }
      ok(!rises, `${surface}, p = ${symmetry}, contrast ${contrast}: the energy went up ${rises} times`);
      engine.delete();
    }
  },

  theory() {                                                 // the exact results that are drawn into the graphs
    for (const q of Object.values(QUANTITIES)) ok(q.label && (q.map || q.plain), `the colours of ${q.label}`);
    near(pairEnergy(0.5, 20) - pairEnergy(0.5, 10), (Math.PI / 2) * Math.log(2), 1e-12, 'twice as far apart');
    // The bodies are the best ones: the sum of -ln(distance) does not get smaller when their corners move a little.
    const cost = (list) => { let sum = 0;  for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) sum -= Math.log(Math.hypot(...list[i].map((x, k) => x - list[j][k])));  return sum; };
    const unit = (a) => { const l = Math.hypot(...a);  return a.map((x) => x / l); };
    let seed = 1;
    const random = () => { seed = (seed * 16807) % 2147483647;  return seed / 2147483647 - 0.5; };
    for (const [p, count] of [[1, 2], [2, 4], [3, 6], [4, 8], [6, 12]]) {
      const corners = BODIES[p].corners.map(unit), best = cost(corners);
      ok(corners.length === count && anglesBetween(corners).length === (count * (count - 1)) / 2, `p = ${p}: ${count} corners`);
      let better = 0;
      for (const size of [0.3, 0.03, 0.01]) for (let k = 0; k < 300; k++) if (cost(corners.map((a) => unit(a.map((x) => x + size * random())))) < best - 1e-9) better++;
      ok(!better, `p = ${p}: ${BODIES[p].name} cannot be made better (${better})`);
    }
    // The ring of defects in a disc: the smallest sum of the energies with all images
    for (const p of [2, 3, 4, 6]) {
      const energy = (r) => { let sum = -p * Math.log(1 - r * r);  for (let k = 1; k < p; k++) { const a = (2 * Math.PI * k) / p;  sum -= 0.5 * p * (Math.log(2 * r * r * (1 - Math.cos(a))) + Math.log(1 + r ** 4 - 2 * r * r * Math.cos(a))); }  return sum; };
      const r = ringOf(p);
      ok(energy(r) < energy(r + 0.002) && energy(r) < energy(r - 0.002), `p = ${p}: the ring at ${r.toFixed(3)}`);
    }
    near(jump(TRANSITION), 0.568, 1e-3, 'the jump');
    near(jump(1, 0.5) / jump(1), 4, 1e-12, 'four times as large for halves');
  },

  async running() {
    const { send, until } = await owner(), worker = shared, status = () => worker.frame.status, show = { colour: 'energy', loop: null, correlation: 0 };
    const scene = sceneOf({ 'system.start': 'random', 'method.speed': 5 });
    await send('create', { scene, show });
    ok(!worker.frame.running && status().time === 0, 'it waits at the start');
    await send('run');
    await until((f) => f.status.steps >= 50);
    ok(status().steps % 5 === 0, `five steps for each frame: ${status().steps}`);
    await send('settings', { scene: sceneOf({ 'field.core': 3 }, scene) });
    ok(worker.frame.running, 'new settings do not stop it');
    const { steps } = status();
    await until((f) => f.status.steps > steps + 20);
    await send('pause');
    const now = status().steps;
    await pause(60);
    ok(status().steps === now, 'pause');
    await send('step', { steps: 7 });
    ok(status().steps === now + 7 && !worker.frame.running, 'a few steps');
    // How fast it runs has no influence on where it gets to.
    const ends = [];
    for (const speed of [1, 40]) {
      await send('create', { scene: sceneOf({ 'method.speed': speed }, scene), show });
      await send('run');
      await until((f) => f.status.steps >= 200);
      await send('pause');
      await send('create', { scene, show });
      await send('step', { steps: 200 });
      ends.push(status().energy);
    }
    ok(ends[0] === ends[1], 'the pace');
  },

  async commands() {
    const { send } = await owner(), worker = shared, status = () => worker.frame.status, show = { colour: 'angle', loop: null, correlation: 0 };
    await send('create', { scene: sceneOf({ 'system.start': 'aligned', 'system.symmetry': 4 }), show });
    ok(status().plus === 0 && worker.frame.undo === 0, 'nothing yet');
    await send('edit', { what: 'insert', from: [20, 20, 0], to: [40, 30, 0], charge: 1 });
    ok(status().plus === 1 && status().minus === 1 && worker.frame.undo === 1, 'a pair');
    const plus = spotsAt(worker.frame).find((s) => s.units > 0);
    near(Math.hypot(plus.at[0] - 20, plus.at[1] - 20), 0, 1.2, 'where it was put');
    await send('edit', { what: 'shift', from: [20, 20, 0], to: [30, 40, 0] });
    near(Math.hypot(...['0', '1'].map((k) => spotsAt(worker.frame).find((s) => s.units > 0).at[k] - [30, 40][k])), 0, 1.2, 'it moved');
    await send('show', { loop: Float64Array.from(Array.from({ length: 40 }, (_, k) => [30 + 7 * Math.cos((k * Math.PI) / 20), 40 + 7 * Math.sin((k * Math.PI) / 20), 0]).flat()) });
    ok(worker.frame.loop.closed && worker.frame.loop.inside === 1 && worker.frame.loop.plus === 1 && worker.frame.loop.minus === 0, 'a loop around it');
    await send('show', { loop: null });
    await send('edit', { what: 'stir', points: [[10, 50, 0]], radius: 6 });
    ok(status().plus > 1 && status().plus === status().minus, `stirred: ${status().plus}`);
    const before = status().energy;
    await send('edit', { what: 'comb', points: [[10, 50, 0, 1, 0, 0]], radius: 8 });
    ok(status().energy < before, 'the comb makes order');
    await send('edit', { what: 'comb', part: true, points: [[12, 50, 0, 1, 0, 0]], radius: 8 });
    ok(worker.frame.undo === 4, 'a drag is one change');
    for (let k = 0; k < 4; k++) await send('undo');
    ok(status().plus === 0 && status().energy < 1e-9 && worker.frame.undo === 0, `everything taken back: ${status().energy}`);
    await send('undo');
    ok(/no defect/i.test(await refusedBy(send('edit', { what: 'shift', from: [20, 20, 0], to: [30, 40, 0] }))) && worker.frame.undo === 0, 'nothing to move, and nothing to take back');
    for (let k = 0; k < 40; k++) await send('edit', { what: 'shake' });
    ok(worker.frame.undo === 30, 'thirty changes are kept');
    // A single defect needs a wall
    ok(await refusedBy(send('edit', { what: 'single', at: [20, 20, 0], charge: 1 })), 'not in a periodic box');
    await send('create', { scene: sceneOf({ 'system.surface': 'disc', 'system.start': 'aligned' }), show });
    await send('edit', { what: 'single', at: [3, 4, 0], charge: 1 });
    ok(status().plus === 1 && status().minus === 0, 'but in a disc with a free edge');
    // On the lattice, and with half charges
    for (const [model, units] of [['lattice', 1], ['mixed', 1]]) {
      await send('create', { scene: sceneOf({ 'system.model': model, 'system.symmetry': 1, 'system.start': 'aligned' }), show });
      await send('edit', { what: 'insert', from: [20.5, 20.5, 0], to: [40.5, 20.5, 0], charge: units });
      ok(status().plus === units && status().minus === units, `${model}: a pair`);
      if (model === 'mixed') ok(worker.frame.strings.length / 4 > 10, 'with a string in between');
    }
  },

  partners() {                                               // the lines between defects: the best way to join them, compared with all ways
    let seed = 5;
    const random = () => { seed = (seed * 16807) % 2147483647;  return seed / 2147483647; }, size = 20, fold = (d) => d - size * Math.round(d / size);
    const some = (n) => Float64Array.from(Array.from({ length: 2 * n }, (_, i) => [size * random(), size * random(), 0, 0, 0, 1, i % 2 ? -1 : 1]).flat());
    const lengths = (p) => Array.from({ length: p.length / 4 }, (_, i) => Math.hypot(p[4 * i + 2], p[4 * i + 3])), sum = (list) => list.reduce((a, b) => a + b, 0);
    let wrong = 0, open = 0;
    for (let k = 0; k < 200; k++) {
      const n = 1 + (k % 7), spots = some(n), p = partners(spots, size), far = (i, j) => Math.hypot(fold(spots[14 * i] - spots[14 * j + 7]), fold(spots[14 * i + 1] - spots[14 * j + 8]));
      const best = (i, free) => (free.length ? Math.min(...free.map((j) => far(i, j) + best(i + 1, free.filter((x) => x !== j)))) : 0);
      if (Math.abs(sum(lengths(p)) - best(0, Array.from({ length: n }, (_, j) => j))) > 1e-4) wrong++;
      // Each line begins at a positive defect and ends at a negative one, and none is used twice.
      const ends = new Set(Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => j).find((j) => Math.hypot(fold(p[4 * i] + p[4 * i + 2] - spots[14 * j + 7]), fold(p[4 * i + 1] + p[4 * i + 3] - spots[14 * j + 8])) < 1e-4)));
      if (ends.size !== n || ends.has(undefined)) open++;
    }
    ok(!wrong && !open, `not the shortest: ${wrong}, wrong ends: ${open}`);
    const many = some(MOST), before = performance.now();
    ok(partners(many, size).length === 4 * MOST, 'as many as are allowed');
    ok(performance.now() - before < 200, `not too slow: ${performance.now() - before} ms`);
    ok(partners(some(MOST + 1), size).length === 0 && partners(new Float64Array(0), size).length === 0, 'none for too many, and none for nothing');
  },

  async cooling() {                                          // without heat for a moment, as with the button in the guide
    const { send } = await owner(), worker = shared, status = () => worker.frame.status, scene = sceneOf({ 'lattice.temperature': 0.8 }, EXAMPLES.find((e) => e.id === 'heat').scene), show = { colour: 'plain', loop: null, correlation: 0, partners: true };
    await send('create', { scene, show });
    do await send('step', { steps: 50 }); while (status().plus < 4);
    const { energy, plus, time } = status();
    ok(worker.frame.partners.length === 4 * plus, 'a line for each pair');
    for (let k = 0; k < 10; k++) await send('edit', { what: 'cool', part: k > 0 });
    ok(status().plus <= 1 && status().energy < 0.5 * energy && worker.frame.undo === 1 && status().time === time + 10, `cold: ${status().plus} pairs, energy ${status().energy} after ${energy}`);
    await send('undo');
    near(status().energy, energy, 1e-6 * energy, 'the picture before it comes back');
    ok(status().plus === plus && worker.frame.undo === 0, 'with its defects');
    for (let k = 0; k < 10; k++) await send('edit', { what: 'cool', part: k > 0 });
    await send('step', { steps: 200 });
    ok(status().energy > 0.7 * energy, `and a run is as warm as before: ${status().energy}`);
    const last = status().energy;
    await send('edit', { what: 'cool', system: worker.frame.system - 1 });
    ok(status().energy === last, 'one that was meant for another system does nothing');
    await send('show', { partners: false });
    ok(!worker.frame.partners, 'no lines, no work');
  },

  scan() {                                                   // the measurement in the background, with few sizes and temperatures
    const scan = new Scan(Engine, { sizes: [16], temperatures: [0.4, 1.4] });
    for (let k = 0; k < 40; k++) scan.step(100);
    const [cold, hot] = scan.results;
    near(cold.stiffness, 0.89, 0.02, 'cold: nearly 1 - T/4');
    ok(Math.abs(hot.stiffness) < 0.06 && cold.sweeps === 2000, `hot: ${hot.stiffness}`);
    const mixed = new Scan(Engine, { polar: 0.3, sizes: [16], temperatures: [0.4] });
    for (let k = 0; k < 10; k++) mixed.step(100);
    ok(mixed.results[0].stiffness > 1.5, `with a part for rods the lattice is stiffer: ${mixed.results[0].stiffness}`);
    const source = readFileSync(new URL('../docs/js/scan.js', import.meta.url), 'utf8');
    ok(source.indexOf('onmessage =') < source.indexOf('await createWebDefects()'), 'the worker listens before it loads the engine');
    scan.delete();
    mixed.delete();
  },

  async refusals() {
    const { send } = await owner(), worker = shared, show = { colour: 'angle', loop: null, correlation: 0 };
    await send('create', { scene: sceneOf({ 'system.start': 'aligned' }), show });
    const broken = { ...sceneOf(), saved: { state: [1, 0, 0, 0], time: 0, steps: 0 } };
    broken.system.start = 'saved';
    const problem = await refusedBy(send('create', { scene: broken, show }));
    ok(/do not belong/.test(problem) && worker.frame.status.plus === 0, `directions of another surface, and the old ones stay: ${problem}`);
    for (const [what, change] of Object.entries({
      format: (x) => { x.format = 'x'; }, version: (x) => { x.version = 9; }, number: (x) => { x.field.core = -1; }, whole: (x) => { x.system.seed = 2.5; }, grid: (x) => { x.system.grid = 50; }, word: (x) => { x.system.surface = 'cube'; }, type: (x) => { x.view.defects = 'yes'; },
      unknown: (x) => { x.view.sound = true; }, group: (x) => { x.system = 7; }, symmetry: (x) => { x.system.symmetry = 5; }, contrast: (x) => { x.system.symmetry = 4;  x.field.contrast = 0.5; }, start: (x) => { x.system.surface = 'sphere';  x.system.start = 'one'; },
      colour: (x) => { x.system.surface = 'sphere';  x.system.start = 'random';  x.view.colour = 'angle'; }, state: (x) => { x.system.start = 'saved'; }, 'list of directions': (x) => { x.saved = { state: [1, 2, 'a'] }; }, 'curved lattice': (x) => { x.system.model = 'lattice';  x.system.surface = 'torus'; },
      'lattice with two energies': (x) => { x.system.model = 'mixed';  x.system.symmetry = 2; }, 'set of pictures': (x) => { x.view.four = true; },
    })) {
      const bad = clone(defaultScene());
      delete bad.saved;
      change(bad);
      ok(refused(() => readScene(bad)), `a scene with a wrong ${what} is refused`);
    }
    // Settings that do not go together are put right.
    const twist = sceneOf({ 'system.symmetry': 2, 'field.contrast': 0.5 });
    ok(sceneOf({ 'system.symmetry': 4 }, twist).field.contrast === 0, 'no contrast for crosses');
    ok(sceneOf({ 'system.model': 'mixed' }, twist).system.symmetry === 1, 'two energies are for arrows');
    ok(sceneOf({ 'system.surface': 'sphere', 'system.start': 'random' }).view.colour === 'energy', 'a sphere has no direction of 0 degrees');
  },

  async saving() {                                           // a file brings the same directions back, and the same run
    const { send } = await owner(), worker = shared, show = { colour: 'energy', loop: null, correlation: 0 };
    for (const set of [{ 'system.surface': 'pretzel', 'system.symmetry': 1 }, { 'system.surface': 'disc', 'system.walls': 'across', 'field.contrast': 0.4 }, { 'system.model': 'mixed', 'lattice.temperature': 0.5 }]) {
      const scene = sceneOf({ 'system.start': 'random', ...set }), name = `${scene.system.model} ${scene.system.surface}`;
      await send('create', { scene, show });
      await send('step', { steps: 30 });
      const { status } = worker.frame, saved = await send('state'), file = JSON.parse(JSON.stringify({ ...scene, saved, system: { ...scene.system, start: 'saved' } }));
      await send('step', { steps: 30 });
      const { energy } = worker.frame.status;
      await send('create', { scene: readScene(file), show });
      near(worker.frame.status.energy, status.energy, 1e-6 * status.energy, `${name}: energy`);
      ok(worker.frame.status.time === status.time && worker.frame.status.plus === status.plus, `${name}: time and defects`);
      await send('step', { steps: 30 });
      if (!isLattice(scene)) near(worker.frame.status.energy, energy, 1e-5 * energy, `${name}: and it goes on in the same way`);
      // and from the beginning
      const ends = [];
      for (let k = 0; k < 2; k++) { await send('create', { scene, show });  await send('step', { steps: 20 });  ends.push(worker.frame.status.energy); }
      ok(ends[0] === ends[1], `${name}: the same run once more`);
    }
    ok(go(engineOf(sceneOf()), 3).time > 2, 'engine');
  },

  files() {
    const root = new URL('../docs/', import.meta.url), html = readFileSync(new URL('index.html', root), 'utf8');
    for (const [, path] of html.matchAll(/(?:src|href)="(\.?\/?[^":#]+)"/g)) ok(existsSync(new URL(path, root)), path);
    ok(existsSync(new URL('assets/defects.py', root)) && existsSync(new URL('.nojekyll', root)), 'the script, and the file for GitHub Pages');
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1])), icons = readFileSync(new URL('js/ui/icons.js', root), 'utf8');
    for (const name of readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js'))) {
      const at = new URL(name, root), text = readFileSync(at, 'utf8');
      for (const [, names, path] of text.matchAll(/^import (?:\{([^}]*)\}|\w+) from '(\..*)';$/gm)) {
        const file = new URL(path, at);
        ok(existsSync(file), `${name} needs ${path}`);
        if (!names || !path.endsWith('.js')) continue;
        const source = readFileSync(file, 'utf8');
        for (const one of names.split(',').map((s) => s.trim())) {
          ok(new RegExp(`export (?:async )?(?:const|let|function\\*?|class) ${one.replace('$', '\\$')}(?![\\w$])|export \\{[^}]*\\b${one}\\b`).test(source), `${name} needs ${one} from ${path}`);
          ok(text.split(one).length > 2, `${name} uses ${one}`);
        }
      }
      for (const [, icon] of text.matchAll(/\bicon(?:\(|: )'([a-z-]+)'/g)) ok(icons.includes(`'${icon}':`) || icons.includes(`${icon}:`), `${name} needs the icon ${icon}`);
      for (const [, id] of text.matchAll(/\$\('([^']+)'\)/g)) ok(ids.has(id), `${name} needs #${id}`);
      if (name.endsWith('references.js')) continue;           // titles of papers
      const own = text.replace(/^\s*(\/\/|\*).*$/gm, '').replace(/(Shell|SAMoS|Vertex Model|Field|Swimmer|Membrane) Explorer|Web(DG|Fields|Shell|Swimmers|Membrane|Thomson)/g, '');
      ok(!/\bshells?\b.*Explorer|tissue|Fokker|swimmers?\b|vesicle|membrane|strokeOf|useKind/i.test(own), `${name} has nothing left from its siblings`);
    }
  },
});
process.exit();

/** Defects in a frame, as [{ at, units }] */
function spotsAt({ spots }) {
  return Array.from({ length: spots.length / 7 }, (_, i) => ({ at: Array.from(spots.slice(7 * i, 7 * i + 3)), units: spots[7 * i + 6] }));
}
