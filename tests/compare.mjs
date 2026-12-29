// Runs a scene with the engine of the page and writes it to a file, for tests/compare.py to do the same with NumPy.
//
//   node tests/compare.mjs folder group

import { mkdirSync, writeFileSync } from 'node:fs';
import { directionsOf } from '../docs/js/build.js';
import { chargeOf, engineOf, sceneOf } from './common.mjs';

const field = (surface, symmetry, set = {}) => ({ 'system.surface': surface, 'system.symmetry': symmetry, 'system.grid': 32, 'system.start': 'random', 'system.seed': 3, ...set });
const lattice = (model, symmetry, set) => ({ 'system.model': model, 'system.surface': 'square', 'system.symmetry': symmetry, 'system.grid': 32, 'system.start': 'aligned', ...set });
// Every surface, every symmetry and every wall at least once, and the contrast on flat and on curved surfaces: [settings, steps before, steps to compare]
const GROUPS = {
  box: [field('box', 2), 40, 400],
  disc: [field('disc', 2, { 'system.walls': 'along' }), 40, 400],
  ring: [field('ring', 4, { 'system.walls': 'across', 'system.inner': 'along' }), 40, 400],
  sphere: [field('sphere', 6), 40, 400],
  ellipsoid: [field('ellipsoid', 3), 40, 400],
  torus: [field('torus', 4), 40, 400],
  bump: [field('bump', 6), 40, 400],
  cone: [field('cone', 6, { 'system.walls': 'along' }), 40, 400],
  pretzel: [field('pretzel', 1), 40, 400],
  splay_flat: [field('disc', 1, { 'field.contrast': 0.6, 'system.walls': 'free' }), 40, 400],
  bend_flat: [field('box', 2, { 'field.contrast': -0.5 }), 40, 400],
  splay_curved: [field('sphere', 2, { 'field.contrast': 0.5 }), 40, 400],
  bend_curved: [field('ellipsoid', 1, { 'field.contrast': -0.6 }), 40, 400],
  lattice: [lattice('lattice', 4, { 'lattice.temperature': 0.95 }), 1000, 40000],
  mixed: [lattice('mixed', 1, { 'lattice.temperature': 0.8, 'lattice.polar': 0.3 }), 1000, 40000],
};

const [, , folder, name] = process.argv, [set, before, steps] = GROUPS[name], scene = sceneOf(set), engine = engineOf(scene), mesh = engine.mesh();
const state = () => ({ state: engine.state(), time: engine.status().time });
engine.run(before);
const from = directionsOf(scene, mesh, state()), { energy } = engine.status(), charge = chargeOf(engine);
let after;
if (scene.system.model === 'field') {
  engine.run(steps);
  after = { ...directionsOf(scene, mesh, state()), energy: engine.status().energy, charge: chargeOf(engine) };
  delete after.points;
  delete after.triangles;
} else {
  // Averages: energy, defects of one sign. Twenty parts, for the error
  after = Array.from({ length: 20 }, () => {
    let e = 0, d = 0;
    for (let k = 0; k < steps / 20; k += 5) { engine.run(5);  const s = engine.status();  e += s.energy;  d += s.plus; }
    return [e / (steps / 100), d / (steps / 100)];
  });
}
mkdirSync(folder, { recursive: true });
writeFileSync(`${folder}/${name}.json`, JSON.stringify({ ...from, engine: { energy, charge, euler: mesh.euler, steps, after } }));
