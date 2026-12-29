// Engines for the tests, made from scenes in the same way as on the page. Mostly copied from WebMembrane.

import { setImmediate } from 'node:timers';
import createWebDefects from '../docs/engine/webdefects.mjs';
import { apply, check, make } from '../docs/js/build.js';
import { FORMAT, VERSION, partsOf, readScene, withSettings } from '../docs/js/scene.js';

export const { Engine } = await createWebDefects();
export { apply, check };

/** A scene from a few settings: { 'system.surface': 'torus', ... } on top of another scene, in the same way as the buttons of a guide */
export const sceneOf = (set = {}, base = {}) => withSettings(readScene({ format: FORMAT, version: VERSION, ...base }), set);

export function engineOf(scene) {
  const engine = new Engine();
  make(engine, scene);
  return engine;
}

/** Defects as [{ at, units }], as on the page */
export function spotsOf(engine) {
  const s = engine.spots(), out = [];
  for (let i = 0; i < s.length; i += 7) out.push({ at: [s[i], s[i + 1], s[i + 2]], units: s[i + 6] });
  return out;
}
export const chargeOf = (engine) => { const { plus, minus } = engine.status();  return plus - minus; };

/** Run until the time is reached, or until look(status) returns true. It looks after every `every`. */
export function go(engine, until, look = null, every = 1) {
  let s = engine.status();
  engine.run(1);
  const dt = engine.status().time - s.time, steps = Math.max(1, Math.round(every / dt));
  while ((s = engine.status()).time < until - 0.5 * dt) {
    engine.run(look ? steps : Math.max(1, Math.min(4000, Math.round((until - s.time) / dt))));
    if (look?.(engine.status())) break;
  }
  return engine.status();
}

/** Run until the energy hardly falls any more. */
export function settle(engine, { most = 1e4, part = 1e-6, every = 100 } = {}) {
  let last = engine.status().energy;
  return go(engine, engine.status().time + most, ({ energy }) => { const done = last - energy < part * Math.abs(energy) * every / 100;  last = energy;  return done; }, every);
}

export const units = (scene) => 1 / partsOf(scene);

/** One of the page's workers, without a page. send() answers like the page's engine client. Every frame counts as drawn. */
export async function startWorker(file) {
  const pending = new Map();
  let next = 1, frame = null, frames = 0, ready, listener = () => {};
  const started = new Promise((resolve) => { ready = resolve; });
  globalThis.postMessage = (data) => {
    if (data.type === 'ready') ready();
    else if (data.type === 'frame') {
      frame = data;
      frames++;
      listener(data);
      setImmediate(() => onmessage({ data: { type: 'drawn' } }));
    } else {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(data.error));
      else resolve(data.value);
    }
  };
  globalThis.onmessage = null;
  await import(`../docs/js/${file}`);
  await started;
  const send = (type, payload) => new Promise((resolve, reject) => {
    pending.set(next, { resolve, reject });
    onmessage({ data: { type, id: next++, payload: structuredClone(payload) } });
  });
  const until = async (condition, seconds = 30) => {
    for (const start = performance.now(); !condition(frame); await new Promise((r) => { setTimeout(r, 1); })) if (performance.now() - start > 1000 * seconds) throw new Error('this took too long');
    return frame;
  };
  return { send, until, listen(f) { listener = f; }, get frame() { return frame; }, get frames() { return frames; } };
}

let failed = 0, passed = 0;
export function ok(condition, what) {
  if (condition) passed++;
  else {
    failed++;
    console.log(`  FAILED ${what}`);
  }
}
export const near = (a, b, within, what) => ok(Math.abs(a - b) <= within, `${what}: ${a} instead of ${b}`);

/** groups: { name: function }. Runs those named on the command line, or all. */
export async function runGroups(groups) {
  const wanted = process.argv.slice(2);
  for (const name of wanted) ok(groups[name], `there is a group ${name}`);
  for (const [name, run] of Object.entries(groups)) {
    if (wanted.length && !wanted.includes(name)) continue;
    const before = failed;
    try { await run(); } catch (error) { ok(false, `${name}: ${error.stack || error}`); }
    console.log(`${failed === before ? 'ok     ' : 'FAILED '} ${name}`);
  }
  console.log(`${passed} checks passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}
