// From a scene to an engine. The worker uses this, and so do the tests.

import { partsOf } from './scene.js';

/** Functions of the engine that can fail return what went wrong, or an empty text. */
export const check = (problem) => { if (problem) throw new Error(problem); };
const radians = (degrees) => (degrees * Math.PI) / 180;
const HOLDS = { free: 0, along: 1, across: 2 };

/** Give an engine the settings of a scene that can change while it runs. */
export function apply(engine, { system, field, lattice }) {
  if (system.model === 'field') check(engine.settings({ core: field.core, contrast: field.contrast }));
  else check(engine.settings({ temperature: lattice.temperature, clusters: lattice.moves === 'clusters', ...(system.model === 'mixed' ? { mix: lattice.polar } : {}) }));
}

/** Give an engine the model, the settings and the start of a scene. */
export function make(engine, scene) {
  const { model, surface, symmetry, grid, seed, start, walls, inner, angle, distance, charge, turn } = scene.system, { saved } = scene, parts = partsOf(scene);
  check(engine.make(model, surface, grid, scene.system[surface] ?? 0, symmetry, seed));
  apply(engine, scene);
  if (model === 'field') check(engine.settings({ walls: [HOLDS[walls], HOLDS[inner]] }));
  const units = charge === 'full' ? parts : 1, direction = radians(angle) * (model === 'field' ? 1 : symmetry);          // on the lattice, p times the angle
  if (start === 'random') check(engine.random());
  else if (start === 'aligned') check(engine.aligned(direction));
  else if (start === 'pair' || start === 'twins') {
    check(engine.aligned(direction));
    check(engine[start](distance, units));
  } else if (start === 'one') check(engine.one(units, radians(turn)));
  else check(engine.load(saved.state, saved.time, saved.steps));
}

/** A state as plain numbers that do not need the frames of the engine: for each point one of its directions, as an arrow in space.
    mesh and saved: what the engine says about its surface and its state */
export function directionsOf({ system, field, lattice }, mesh, { state, time }) {
  const n = state.length / 2, short = (x) => Number(x.toPrecision(12)), three = (list) => Array.from({ length: list.length / 3 }, (_, i) => [...list.subarray(3 * i, 3 * i + 3)]);
  const arrow = (v) => {
    const theta = Math.atan2(state[n + v], state[v]) / system.symmetry, c = Math.cos(theta), s = Math.sin(theta);
    return [0, 1, 2].map((k) => short(c * mesh.first[3 * v + k] + s * mesh.second[3 * v + k]));
  };
  return {
    format: 'webdefects-directions', symmetry: system.symmetry, model: system.model, time, box: mesh.length > 0 ? [mesh.length, mesh.height] : null,
    points: three(mesh.at), triangles: three(mesh.triangles), directions: Array.from({ length: n }, (_, v) => arrow(v)), order: Array.from({ length: n }, (_, v) => short(Math.hypot(state[v], state[n + v]))),
    held: Array.from(mesh.wall, (w) => (w === 1 && system.walls !== 'free') || (w === 2 && system.inner !== 'free')),
    ...(system.model === 'field' ? { core: field.core, contrast: field.contrast } : { temperature: lattice.temperature, polar: system.model === 'mixed' ? lattice.polar : 1 }),
  };
}
