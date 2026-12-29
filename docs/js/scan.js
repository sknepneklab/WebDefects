// Measures the stiffness of the lattice at many temperatures, in the background. Each round makes all averages better.
//
// This is for equilibrium only, so it turns whole clusters. The picture on screen moves site by site.

import createWebDefects from '../engine/webdefects.mjs';
import { SIZES, TEMPERATURES } from './scan-client.js';

/** One engine for each size and temperature. sweeps: the first ones are not counted. */
export class Scan {
  constructor(Engine, { polar = null, sizes = SIZES, temperatures = TEMPERATURES } = {}) {
    this.points = [];
    for (const size of sizes) for (const t of temperatures) this.points.push({ size, t, polar, sweeps: 0, engine: null, sum: null });
    this.Engine = Engine;
    this.next = 0;
  }

  /** Go on with one point. */
  step(sweeps) {
    const point = this.points[this.next];
    this.next = (this.next + 1) % this.points.length;
    if (!point.engine) {
      point.engine = new this.Engine();
      const problem = point.engine.make(point.polar === null ? 'lattice' : 'mixed', 'box', point.size, 0, 1, 7 + this.next) || point.engine.settings({ temperature: point.t, ...(point.polar === null ? {} : { mix: point.polar }) }) || point.engine.aligned(0);
      if (problem) throw new Error(problem);
      point.engine.measure(100);
    }
    const m = point.engine.measure(sweeps), sum = (point.sum ??= {});
    for (const [key, value] of Object.entries(m)) sum[key] = (sum[key] ?? 0) + sweeps * value;
    point.sweeps += sweeps;
    return point;
  }

  /** [{ size, t, stiffness, sweeps }] for what was measured so far */
  get results() {
    return this.points.filter((p) => p.sweeps).map(({ size, t, sweeps, sum }) => ({ size, t, sweeps, stiffness: sum.bend / sweeps - sum.current2 / sweeps / (size * size * t) }));
  }

  delete() { for (const p of this.points) p.engine?.delete(); }
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const MOST = 40;                     // rounds: after that the averages are good enough for a graph
  let Engine = null, scan = null, key = '', timer = 0, rounds = 0, wish = null;
  const work = () => {
    timer = 0;
    const before = performance.now();
    while (rounds < MOST && performance.now() - before < 60) {
      const { size } = scan.points[scan.next];
      scan.step(size > 32 ? 40 : 100);
      if (scan.next === 0) rounds++;
    }
    postMessage({ key, results: scan.results, rounds });
    if (rounds < MOST) timer = setTimeout(work, 30);
  };
  const obey = () => {
    clearTimeout(timer);
    if (!Engine || !wish || wish.stop) return;
    if (wish.key !== key) {
      scan?.delete();
      scan = new Scan(Engine, wish);
      key = wish.key;
      rounds = 0;
    }
    work();
  };
  // The first message can come before the engine is there, so listen first.
  onmessage = ({ data }) => {
    wish = data;
    obey();
  };
  ({ Engine } = await createWebDefects());
  obey();
}
