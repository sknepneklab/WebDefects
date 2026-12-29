// The graphs of the page and the record of values behind them.

import { SIZES } from '../scan-client.js';
import { SURFACES, chargeText, isLattice, partsOf, surfaceOf } from '../scene.js';
import { BODIES, TRANSITION, anglesBetween, jump, pairEnergy } from '../theory.js';
import { QUANTITIES, unpack } from '../view/colour.js';
import { h } from './dom.js';
import { BarGraph, LineGraph } from './graph.js';

const MOST = 1200;                 // samples kept; beyond that every second one is dropped

/** Values against time, thinned out as a run gets long. */
export class History {
  constructor() { this.clear(); }

  clear() {
    this.every = 1;
    this.count = 0;
    this.rows = [];
  }

  /** row: { time, ... } */
  add(row) {
    const last = this.rows.at(-1);
    if (last && row.time < last.time) this.clear();       // it starts again, or something was taken back
    else if (last && row.time === last.time) {            // paused, or something changed at the same instant
      this.rows[this.rows.length - 1] = row;
      return;
    }
    if (this.count++ % this.every) return;
    this.rows.push(row);
    if (this.rows.length < MOST) return;
    this.rows = this.rows.filter((_, i) => i % 2 === 0);
    this.every *= 2;
  }

  column(name) { return { x: this.rows.map((row) => row.time), y: this.rows.map((row) => row[name]) }; }
}

/** The correlation of directions, averaged over the last frames. Older ones count less and less. */
export class Average {
  constructor() { this.reset(); }

  reset() { this.weight = 0;  this.sum = null; }

  add(lists) {
    if (!lists) return;
    const keep = 0.985;
    this.weight = keep * this.weight + 1;
    this.sum = lists.map((list, m) => Float64Array.from(list, (v, i) => v + keep * (this.sum?.[m]?.[i] ?? 0)));
  }

  get lists() { return this.sum?.map((list) => list.map((v) => v / this.weight)) ?? []; }
}

/** The names of the lines, for a graph that has several. */
export const graphKey = (spec) => spec.key && h('div', { class: `graph__key${spec.signs ? ' graph__key--signs' : ''}` }, ...spec.key.map((name) => h('span', {}, h('i'), name)));

const axes = (yName, more = {}) => ({ xLabel: 'time', xName: 'time', yLabel: yName, yName, ...more });
const several = (app, list, from = 0) => list.map(([column, label], i) => ({ ...app.history.column(column), label, tone: from + i }));
/** Without the first moments of a run, in which so many defects vanish that nothing else could be seen */
const later = (series) => series.map((s) => { const from = s.x.findIndex((t) => t >= 0.04 * s.x.at(-1));  return from < 1 || s.x.length - from < 2 ? s : { ...s, x: s.x.slice(from), y: s.y.slice(from) }; });
const SIGNS = 3;                    // place of the colours for positive and negative defects
const isPair = ({ system }) => ['pair', 'twins', 'one'].includes(system.start);

// needs: a condition on the scene without which the graph says nothing
export const GRAPHS = {
  energy: {
    label: 'Energy', needs: () => true,
    make: () => new LineGraph('Energy against time', axes('energy')),
    fill: (graph, app) => graph.set([app.history.column('energy')]),
  },
  defects: {
    label: 'Number of defects', needs: () => true, signs: true, key: ['positive', 'negative'],
    make: () => new LineGraph('Number of defects against time', axes('charge / smallest one', { least: 4 })),
    fill: (graph, app) => graph.set((app.scene.system.start === 'random' ? later : (s) => s)(several(app, [['plus', 'positive'], ['minus', 'negative']], SIGNS))),
  },
  coarsening: {
    label: 'Defects, with logarithmic axes', needs: ({ system }) => system.start === 'random',
    make: () => new LineGraph('Number of positive defects against time, with logarithmic axes', axes('defects +', { logX: true, logY: true })),
    fill: (graph, app) => {
      const { x, y } = app.history.column('plus'), at = x.findIndex((t) => t >= 8), late = y.findLastIndex((n) => n >= 3);
      if (at < 0 || late - at < 4) return graph.set([{ x, y }]);
      const from = x[at], to = x[late], xs = Array.from({ length: 30 }, (_, i) => from * (to / from) ** (i / 29)), middle = Math.floor(0.4 * at + 0.6 * late), law = (t) => Math.log(t) / t;
      graph.set([{ x: xs, y: xs.map((t) => (1.35 * y[middle] * law(t)) / law(x[middle])), past: true, dashed: true, name: 'ln(t) / t' }, { x, y }]);
    },
  },
  distance: {
    label: 'Distance between two defects', needs: isPair,
    make: () => new LineGraph('Square of the distance between two defects against time', axes('distance²', { wait: 'For exactly two defects' })),
    fill: (graph, app) => { const { x, y } = app.history.column('distance');  graph.set([{ x, y: y.map((d) => d * d) }]); },
  },
  attraction: {
    label: 'Energy and distance', needs: isPair, key: ['2πKs² ln r', 'measured'],
    make: () => new LineGraph('Energy against the distance of two defects', { xLabel: 'distance r', xName: '= r', yLabel: 'energy / K', yName: 'energy', logX: true, wait: 'For exactly two defects' }),
    fill: (graph, app) => {
      const rows = app.history.rows.filter((row) => row.distance > 1), two = rows.at(-1)?.charges;
      if (rows.length < 3 || !two) return graph.set([]);
      const parts = partsOf(app.scene), sign = two[0] * two[1] < 0 ? 1 : -1, s = Math.sqrt(Math.abs(two[0] * two[1])) / parts, x = rows.map((row) => row.distance), y = rows.map((row) => row.energy), low = Math.min(...x), high = Math.max(...x);
      const middle = Math.sqrt(low * high), k = x.reduce((best, r, i) => (Math.abs(r - middle) < Math.abs(x[best] - middle) ? i : best), 0), xs = Array.from({ length: 24 }, (_, i) => low * (high / low) ** (i / 23));
      graph.set([{ x: xs, y: xs.map((r) => y[k] + sign * (pairEnergy(s, r) - pairEnergy(s, x[k]))), tone: 0 }, { x, y, tone: 1, dots: true }]);
    },
  },
  angles: {
    label: 'Angles between the defects', needs: ({ system }) => system.model === 'field' && system.surface === 'sphere', key: ['best arrangement', 'now'],
    make: () => new LineGraph('Angles between all pairs of defects on the sphere, the smallest first', { xLabel: 'pair of defects', xName: '. pair', yLabel: 'angle, degrees', yName: 'degrees', wait: 'Wait until only positive defects are left' }),
    fill: (graph, app) => {
      const { spots } = app.frame, n = spots.length / 7, best = BODIES[app.scene.system.symmetry], ideal = anglesBetween(best.corners);
      if (n !== best.corners.length) return graph.set([]);
      const now = anglesBetween(Array.from({ length: n }, (_, i) => [...spots.subarray(7 * i, 7 * i + 3)])), x = (list) => (list.length > 1 ? list.map((_, i) => i + 1) : [1, 2]), y = (list) => (list.length > 1 ? list : [list[0], list[0]]);
      graph.set([{ x: x(ideal), y: y(ideal), tone: 0 }, { x: x(now), y: y(now), tone: 1, dots: true, points: true }], { least: 20 });
    },
  },
  curvature: {
    label: 'Curvature where the defects are', needs: (scene) => !surfaceOf(scene).flat, signs: true, key: ['at positive defects', 'at negative defects'],
    make: () => new LineGraph('Gaussian curvature at the places of the defects against time', axes('curvature', { least: 1e-3, wait: 'No defects yet', reference: { value: 0, name: '' } })),
    fill: (graph, app) => graph.set(several(app, [['bend_plus', 'at positive defects'], ['bend_minus', 'at negative defects']], SIGNS).filter((s) => s.y.some(Number.isFinite))),
  },
  stiffness: {
    label: 'Stiffness and temperature', needs: isLattice, key: SIZES.map((n) => `${n} × ${n} sites`), scan: true,
    make: () => new LineGraph('Stiffness against temperature, for three sizes of the lattice', { xLabel: 'temperature T / J', xName: '= T', yLabel: 'stiffness / J', yName: 'stiffness', wait: 'Measuring …' }),
    fill: (graph, app) => {
      const { results } = app.scan, { system, lattice } = app.scene, mixed = system.model === 'mixed', charge = mixed ? 0.5 : 1, top = Math.max(1, ...results.map((r) => r.stiffness));
      const line = [0.3, 0.5, 0.7, 0.9, 1.1, 1.3].filter((t) => jump(t, charge) < 1.05 * top), whole = [0.3, 0.6, 0.9, 1.3];
      const series = SIZES.map((size, tone) => { const some = results.filter((r) => r.size === size).sort((a, b) => a.t - b.t);  return { x: some.map((r) => r.t), y: some.map((r) => r.stiffness), tone, points: true, dashed: tone === 2 }; }).filter((s) => s.x.length > 1);
      // Without small sizes, the stiffness falls from the line to 0 in one step.
      const step = mixed ? [] : [{ x: [TRANSITION, TRANSITION, 1.3], y: [jump(TRANSITION), 0, 0], past: true }];
      graph.set(series.length ? [{ x: line, y: line.map((t) => jump(t, charge)), past: true, dashed: true, name: mixed ? '8T/π' : '2T/π' }, ...(mixed ? [{ x: whole, y: whole.map((t) => jump(t)), past: true, dashed: true, name: '2T/π' }] : []), ...step, ...series] : [], { least: 0.5, marks: [{ x: lattice.temperature, name: 'now' }], notes: mixed ? [] : [{ x: 1.06, y: 0.9, text: 'pairs hold' }, { x: 0.6, y: 0.2, text: 'pairs break up' }, { x: TRANSITION - 0.015, y: 0.05, text: 'jump at 0.893', short: '0.893', align: 'right' }] });
    },
  },
  correlation: {
    label: 'How far directions agree', needs: isLattice, correlation: true,
    make: () => new LineGraph('Mean cosine of the angle between two sites against their distance', { xLabel: 'distance', xName: 'apart', yLabel: 'agreement', yName: 'agreement', logX: true, logY: true, wait: 'Press Run to measure' }),
    fill: (graph, app) => {
      const { lists } = app.average, mixed = app.scene.system.model === 'mixed', names = mixed ? ['arrows', 'axes'] : [''];
      graph.set(lists.map((list, m) => ({ x: Array.from({ length: list.length - 1 }, (_, i) => i + 1), y: Array.from(list.subarray(1), (v) => (v > 1e-3 ? v : NaN)), tone: m, name: names[m], ...(mixed ? { label: names[m] } : {}) })));
    },
  },
  orders: {
    label: 'Order of the whole box', needs: ({ system }) => system.model === 'mixed', key: ['arrows, ⟨cos θ⟩', 'axes, ⟨cos 2θ⟩'],
    make: () => new LineGraph('Order of arrows and of axes against time', axes('order', { least: 0.2 })),
    fill: (graph, app) => graph.set(several(app, [['order', 'arrows'], ['nematic', 'axes']])),
  },
};
/** Fills a graph, if there is data for it */
export const fillGraph = (spec, graph, app) => (app.current ? spec.fill(graph, app) : graph.set([]));
export const graphsFor = (scene) => Object.entries(GRAPHS).filter(([, spec]) => spec.needs(scene));

/** How the quantity that is shown by colour is distributed. */
export function histogram(app) {
  const graph = new BarGraph('Distribution over all points', {});
  graph.fill = () => {
    const { frame, viewer: { scale } } = app;
    if (!frame?.values || !scale.table || scale.quantity !== QUANTITIES[frame.colour]) return graph.set([]);
    const { values } = frame, { quantity } = scale, n = 40, round = quantity.map === 'circle', unit = round ? 180 / Math.PI / (app.scene.view.four ? 1 : frame.symmetry) : 1;
    let low = Infinity, high = -Infinity;
    for (const v of values) {
      if (v < low) low = v;
      if (v > high) high = v;
    }
    if (round) [low, high] = [0, 2 * Math.PI];
    const least = 1e-6 * Math.max(1e-3, Math.abs(high));
    if (high - low < least) [low, high] = [low - 100 * least, high + 100 * least];
    const bars = Array.from({ length: n }, (_, i) => {
      const from = low + (i * (high - low)) / n, to = low + ((i + 1) * (high - low)) / n;
      return { from, to, count: 0, colour: unpack(scale.colour((from + to) / 2)) };
    });
    for (const v of values) bars[Math.max(0, Math.min(n - 1, Math.floor(((v - low) / (high - low)) * n)))].count++;
    graph.set(unit === 1 ? bars : bars.map((bar) => ({ ...bar, from: unit * bar.from, to: unit * bar.to })), { xLabel: quantity.label.toLowerCase() + (round ? ', in degrees' : '') });
  };
  return graph;
}

/** The charge that a surface asks for, in words: how many defects of the smallest charge at least */
export const demand = (scene) => { const { euler } = SURFACES[scene.system.surface], parts = partsOf(scene);  return { euler, units: euler * parts, text: chargeText(euler * parts, parts) }; };
