// The state of the page and everything that can be done to it.
//
// The scene holds all settings, and the worker holds the directions. A change of a setting goes through change(), which
// updates the scene and tells whoever needs to know. Changes by hand go through edit(). Parts of the page listen with on().

import { EXAMPLES } from '../examples/index.js';
import { directionsOf } from './build.js';
import { EngineClient } from './engine-client.js';
import { ScanClient } from './scan-client.js';
import { FORMAT, MODELS, SURFACES, SYMMETRIES, VERSION, clone, defaultScene, isLattice, partsOf, readScene, surfaceOf, tidy, withSettings } from './scene.js';
import { makeTools } from './tools/index.js';
import { $, clock, download, format, h } from './ui/dom.js';
import { Average, History, graphsFor } from './ui/graphs.js';
import { icon } from './ui/icons.js';
import { drawLegends } from './ui/legend.js';
import { Viewer } from './view/viewer.js';

const SETTINGS = ['field', 'lattice', 'method'];       // groups that the engine takes over while it runs
const COPIED = ['energy', 'plus', 'minus', 'order', 'nematic', 'bend_plus', 'bend_minus'];

export class App {
  constructor() {
    this.listeners = new Map();
    this.scene = defaultScene();
    this.frame = null;
    this.running = false;
    this.history = new History();
    this.average = new Average();
    this.live = new Set();                  // functions that refresh numbers in the panels
    this.shownGraphs = new Set();           // graphs in the panel: { element, refresh, spec }
    this.card = null;                       // the graph on the picture
    this.correlating = false;
    this.tools = makeTools(this);
    this.tool = this.tools[0];
    this.viewer = new Viewer($('stage'), this);
    this.scan = new ScanClient(() => this.#refresh());
    this.engine = new EngineClient({
      onFrame: (frame) => this.#receive(frame),
      onCrash: (message) => this.notice(message, true),
    });
    this.on('drawn', () => {
      this.engine.drawn();
      this.#refresh();
    });
  }

  on(event, listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(listener);
  }

  emit(event, detail) {
    for (const listener of this.listeners.get(event) ?? []) listener(detail);
  }

  /** Whether the last frame is of the model in the scene. While another model is loaded, the old one is still there. */
  get current() { return !!this.frame && this.frame.model === this.scene.system.model; }

  // ----------------------------------------------------------------- frames

  #receive(frame) {
    const fresh = frame.system !== this.frame?.system, { status: s, spots } = frame;
    this.frame = frame;
    if (fresh) {
      this.history.clear();
      this.average.reset();
      this.pace = null;
    }
    this.viewer.show(frame);
    const row = { time: s.time, distance: NaN };
    for (const key of COPIED) if (key in s) row[key] = s[key];
    if (spots.length === 14) {
      row.distance = Math.hypot(...this.viewer.way([...spots.subarray(0, 3)], [...spots.subarray(7, 10)]));
      row.charges = [spots[6], spots[13]];
    }
    if (s.time !== this.history.rows.at(-1)?.time) this.average.add(frame.correlation);
    this.history.add(row);
    this.#measurePace(s.time);
    if (fresh) this.emit('system');
    this.emit('frame', frame);
  }

  /** Time in the model for each second */
  #measurePace(time) {
    const now = performance.now(), from = this.pace;
    if (!from || time < from.time || !this.running) this.pace = { time, now, value: NaN };
    else if (now - from.now > 500) this.pace = { time, now, value: (1000 * (time - from.time)) / (now - from.now) };
  }

  /** Numbers and graphs are for reading, so a few times per second is enough. */
  #refresh(now = performance.now()) {
    if (this.running && now - (this.refreshed ?? 0) < 160) return;
    this.refreshed = now;
    for (const refresh of this.live) if (!refresh()) this.live.delete(refresh);
    for (const graph of this.shownGraphs) {
      if (graph.element.isConnected) {
        graph.used = true;
        graph.refresh();
      } else if (graph.used) this.shownGraphs.delete(graph);
    }
    this.#measureWhatIsSeen();
    this.emit('refresh');
  }

  /** Some graphs need work that is only done while they can be seen. */
  #measureWhatIsSeen() {
    const seen = [this.card?.spec, ...[...this.shownGraphs].filter((g) => g.element.isConnected).map((g) => g.spec)], { scene } = this;
    if (isLattice(scene) && seen.some((spec) => spec?.scan)) this.scan.want(scene.system.model === 'mixed' ? scene.lattice.polar : null);
    else this.scan.stop();
    const correlating = isLattice(scene) && seen.some((spec) => spec?.correlation);
    if (correlating === this.correlating) return;
    this.correlating = correlating;
    this.average.reset();
    this.show();
  }

  // ---------------------------------------------------------------- running

  setRunning(running) {
    this.running = running;
    this.pace = null;
    this.emit('running');
  }

  async run() {
    if (this.running) return;
    this.notice(null);
    this.setRunning(true);
    await this.engine.send('run');
  }

  async pause() {
    if (!this.running) return;
    this.setRunning(false);
    await this.engine.send('pause');
  }

  toggle() { return this.running ? this.pause() : this.run(); }

  async step() {
    this.setRunning(false);
    await this.try(() => this.engine.send('step', { steps: this.scene.method.speed }));
  }

  /** Do something that can be refused, and show the reason if it is. Returns true on success. */
  async try(action) {
    try {
      this.notice(null);
      await action();
      return true;
    } catch (error) {
      this.notice(error.message, true);
      return false;
    }
  }

  // --------------------------------------------------------------- settings

  /** On the lattice, the symmetry only says how the same angles are drawn. */
  #isPicture(key) { return key === 'symmetry' && this.scene.system.model === 'lattice'; }

  /** Change one setting. The panel is drawn again if other controls depend on it. */
  change(group, key, value) {
    if (this.scene[group][key] === value) return;
    this.scene[group][key] = value;
    if (key === 'model') this.scene.id = 'free';
    const { graph } = this.scene.view;
    tidy(this.scene);
    this.#fitGraph();
    if (group === 'view') {
      if (key === 'background') this.viewer.readTheme();
      if (['colour', 'defects', 'partners'].includes(key)) this.show();
      else this.viewer.recolour();
      if (key === 'four' || key === 'copies') this.viewer.fit();
      if (key === 'graph') this.emit('graph');
    } else if (group === 'system') {
      this.emit('scene');
      if (this.#isPicture(key)) this.#sendSettings();
      else this.reset();
    } else if (SETTINGS.includes(group)) this.#sendSettings();
    else if (group === 'hand') this.showCaption();
    if (group !== 'view' && graph !== this.scene.view.graph) this.emit('graph');
    if (typeof value !== 'number' || key === 'symmetry' || key === 'grid') this.sidebar.renderPanel();
  }

  /** The graph on the picture may say nothing about the new system. */
  #fitGraph() {
    const { view } = this.scene;
    if (!graphsFor(this.scene).some(([key]) => key === view.graph)) view.graph = 'none';
  }

  /** Sliders can fire faster than the worker answers, so only the latest settings are sent. */
  async #sendSettings() {
    this.average.reset();
    this.unsent = true;
    if (this.sending) return;
    this.sending = true;
    while (this.unsent) {
      this.unsent = false;
      await this.try(() => this.engine.send('settings', { scene: this.#settings() }));
    }
    this.sending = false;
  }

  /** The scene without the saved directions, which are large */
  #settings() { return clone({ ...this.scene, saved: null }); }

  get shown() { const { colour, defects, partners } = this.scene.view;  return { colour, partners: defects && partners, correlation: this.correlating ? 1 : 0 }; }

  /** Tell the worker what the picture and the graphs need. */
  async show() { await this.try(() => this.engine.send('show', this.shown)); }

  hold(held) {
    this.viewer.scale.held = held;
    this.viewer.recolour();
  }

  // --------------------------------------------------------------- building

  /** Make what is described by the scene. If that is refused, the old settings come back. */
  async build() {
    this.setRunning(false);
    this.loop = null;
    try {
      await this.engine.send('create', { scene: clone(this.scene), show: this.shown });
      this.good = this.#settings();
      this.goodSaved = this.scene.saved;
      this.notice(null);
      return true;
    } catch (error) {
      if (this.good) this.scene = { ...clone(this.good), saved: this.goodSaved, view: this.scene.view };
      this.notice(error.message, true);
      this.emit('scene');
      this.sidebar.renderPanel();
      return false;
    }
  }

  /** Start again in the same way, running if it was running. */
  async reset() {
    const { running } = this;
    if (!(await this.build())) return;
    if (running) await this.run();
  }

  async openExample(id) {
    const example = EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0];
    await this.loadScene({ format: FORMAT, version: VERSION, ...example.scene, id: example.id, label: example.label });
    const url = new URL(location.href);
    if (example.id === EXAMPLES[0].id) url.searchParams.delete('example');
    else url.searchParams.set('example', example.id);
    history.replaceState(null, '', url);
  }

  async loadScene(source) {
    this.scene = readScene(source);
    this.good = null;
    this.viewer.scale.held = false;
    this.viewer.surface = null;                        // look from where one usually looks
    this.viewer.readTheme();
    this.useTool(this.tools[0]);
    this.emit('scene');
    this.emit('graph');
    await this.build();
    this.sidebar.renderPanel();
  }

  /** One of the buttons in the guide. set changes settings, fresh starts again, and run does anything else. */
  async attempt({ set = {}, fresh = false, run, start = true }) {
    await this.try(async () => {
      const paths = Object.keys(set), groups = new Set(paths.map((path) => path.split('.')[0])), { surface } = this.scene.system;
      this.scene = withSettings(this.scene, set);
      this.#fitGraph();
      if (this.scene.system.surface !== surface) this.viewer.surface = null;
      this.emit('scene');
      if (groups.has('view')) this.emit('graph');
      if (fresh || paths.some((path) => path.startsWith('system.') && !this.#isPicture(path.slice(7)))) {
        if (!(await this.build())) return;
      } else {
        if (SETTINGS.some((group) => groups.has(group)) || groups.has('system')) await this.#sendSettings();
        if (groups.has('view')) await this.show();
      }
      if ('view.four' in set || 'view.copies' in set) this.viewer.fit();
      await run?.(this);
      if (start) await this.run();
      else if (start === false) await this.pause();
    });
    this.sidebar.renderPanel();
  }

  // -------------------------------------------------------- changes by hand

  /** Change the directions. A run goes on. what: one of the edits in js/worker.js */
  edit(what, details = {}) { return this.try(() => this.engine.send('edit', { what, ...details })); }

  shake() { return isLattice(this.scene) ? this.notice('On the lattice, temperature shakes the directions.') : this.edit('shake'); }

  /** Ten sweeps of the lattice without heat, slowly enough to watch: partners that are close meet, and free defects stay. A new run, a
      new system or taking it back ends it. */
  async cool() {
    await this.pause();
    const { system } = this.frame, turn = (this.cooling = {});
    let undo = 0;
    for (let k = 0; k < 10; k++) {
      if (k && (this.running || this.cooling !== turn || this.frame.system !== system || this.frame.undo !== undo)) return;
      if (!(await this.edit('cool', { system, part: k > 0 }))) return;
      ({ undo } = this.frame);
      await new Promise((done) => { setTimeout(done, 90); });
    }
  }

  undo() { return this.try(() => this.engine.send('undo')); }

  /** A change that is part of a movement with the mouse. While the worker is busy, the points of the way are collected. */
  async drag(what, details, first) {
    if (this.dragged && !first) this.dragged.points.push(...details.points);
    else this.dragged = { what, ...details, part: !first };
    if (this.dragging) return this.dragging;
    this.dragging = (async () => {
      while (this.dragged) {
        const next = this.dragged;
        this.dragged = null;
        await this.try(() => this.engine.send('edit', next));
      }
      this.dragging = null;
    })();
    return this.dragging;
  }

  /** Count the charge inside a loop through these places, now and as long as the loop is there. */
  countLoop(places) {
    this.loop = Float64Array.from(places.flat());
    return this.try(() => this.engine.send('show', { ...this.shown, loop: this.loop }));
  }

  clearLoop() {
    if (!this.loop) return;
    this.loop = null;
    return this.try(() => this.engine.send('show', { ...this.shown, loop: null }));
  }

  // ------------------------------------------------------------------ tools

  useTool(tool) {
    this.tool.cancel?.();
    this.tool = tool;
    this.viewer.invalidate();
    this.emit('tool');
    this.showCaption();
  }

  paint(ink, viewer) {
    if (!this.tool.paint) return;
    ink.save();
    this.tool.paint(ink, viewer);
    ink.restore();
  }

  // --------------------------------------------------------------- messages

  /** A message over the picture; null takes it away. */
  notice(text, problem = false) {
    const box = $('notice');
    box.hidden = !text;
    box.classList.toggle('is-problem', problem);
    if (text) box.replaceChildren(h('span', {}, text), h('button', { type: 'button', class: 'notice__close', 'aria-label': 'Close message', onclick: () => this.notice(null) }, '×'));
  }

  showCaption() {
    const box = $('caption'), { label, help } = this.tool;
    box.hidden = !help;
    if (help) box.replaceChildren(h('strong', {}, label), h('span', {}, help));
  }

  // ----------------------------------------------------------------- export

  fileName(what, extension) { return `webdefects-${isLattice(this.scene) ? 'lattice' : this.scene.system.surface}-${what}.${extension}`; }

  /** factor: how many times more pixels than on screen */
  savePicture(factor = 1) {
    const { picture, ratio } = this.viewer.compose(factor);
    drawLegends(picture.getContext('2d'), this, picture, ratio);
    picture.toBlob((blob) => download(this.fileName('picture', 'png'), blob), 'image/png');
  }

  #saveTable(what, names, rows) { download(this.fileName(what, 'csv'), `${[names, ...rows].map((row) => row.join(',')).join('\n')}\n`, 'text/csv'); }

  saveHistory() {
    const { rows } = this.history;
    if (!rows.length) return;
    const names = ['time', ...COPIED.filter((name) => rows.some((row) => name in row)), 'distance'];
    this.#saveTable('series', names, rows.map((row) => names.map((name) => row[name] ?? '')));
  }

  /** Defects with their places and charges */
  saveSpots() {
    const { spots } = this.frame, parts = partsOf(this.scene);
    this.#saveTable('defects', ['x', 'y', 'z', 'charge'], Array.from({ length: spots.length / 7 }, (_, i) => [...spots.subarray(7 * i, 7 * i + 3), spots[7 * i + 6] / parts]));
  }

  saveStiffness() {
    const { results } = this.scan;
    if (!results.length) throw new Error('Open the graph “Stiffness and temperature” first, on the Analysis tab.');
    this.#saveTable('stiffness', ['size', 'temperature', 'stiffness', 'sweeps'], results.map((r) => [r.size, r.t, r.stiffness, r.sweeps]));
  }

  async saveDirections() {
    const { points, directions, order } = await this.forPython();
    this.#saveTable('directions', ['x', 'y', 'z', 'dx', 'dy', 'dz', 'S'], points.map((r, v) => [...r, ...directions[v], order[v]]));
  }

  /** The surface and the directions in a form that does not depend on how this page calculates */
  async forPython() { return directionsOf(this.scene, this.viewer.mesh, await this.engine.send('state')); }

  /** The scene with the directions as they are now */
  async present() {
    const scene = this.#settings();
    scene.saved = await this.engine.send('state');
    scene.system.start = 'saved';
    return { ...scene, id: 'free' };
  }

  /** The main settings in one line, for a picture */
  describe() {
    const { scene, frame: { status: s } } = this, { system, field, lattice } = scene;
    const model = system.model === 'field'
      ? [`${SURFACES[system.surface].label}`, `p = ${system.symmetry}`, `core ${format(field.core)}`, ...(field.contrast ? [`contrast ${format(field.contrast)}`] : [])]
      : [MODELS[system.model].label, ...(system.model === 'mixed' ? [`Δ = ${format(lattice.polar)}`] : [scene.view.four ? 'p = 1, 2, 4, 6' : `p = ${system.symmetry}`]), `T = ${format(lattice.temperature)}`];
    return ['Defect Explorer', ...model, `t = ${clock(s.time)}`].join(' · ');
  }

  /** What is drawn at each point, in words */
  get signs() { return SYMMETRIES[this.scene.system.symmetry].split(':')[0].toLowerCase(); }

  get surface() { return surfaceOf(this.scene); }

  setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('defectExplorer.theme', theme); } catch { /* storage can be switched off */ }
    $('themeToggleBtn').innerHTML = icon(theme === 'dark' ? 'theme-light' : 'theme-dark', 18);
    this.viewer.readTheme();
    this.#refresh();
  }
}
