// The picture: two canvases on top of each other, and the pointer.
//
// WebGL draws the surface with its colours, the directions and the defects. A 2D canvas above it holds the names of the
// defects and whatever the current tool wants to show. Flat surfaces are seen from above, without perspective and light.
// Much of this is copied from WebDG and WebShell.

import { FAR } from '../partners.js';
import { SURFACES, chargeText, partsOf } from '../scene.js';
import { Camera, VIEWS } from './camera.js';
import { ColourScale, QUANTITIES, pack } from './colour.js';
import { Painter } from './gl.js';
import { Pieces, drawGlyphs } from './glyphs.js';

const TOOLBAR = 46;                 // pixels at the right that the tools cover
const TURN = 2 * Math.PI;
const FAINT = 0.28;                 // how strongly defects behind the surface are drawn
const NAMES = 40;                   // with more defects than this, their charges are not written next to them
export const FOUR = [1, 2, 4, 6];   // symmetries in the four pictures of the same lattice

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1;  return a.map((x) => x / l); };

export class Viewer {
  constructor(stage, app) {
    this.stage = stage;
    this.app = app;
    this.base = stage.querySelector('#surfaceCanvas');
    this.over = stage.querySelector('#overlayCanvas');
    this.ink = this.over.getContext('2d');
    this.painter = new Painter(this.base);
    this.camera = new Camera();
    this.scale = new ColourScale();
    this.glyphs = new Pieces(8192);
    this.strings = new Pieces();
    this.pairs = new Pieces();
    this.loop = new Pieces();
    this.pointer = null;
    this.frame = this.mesh = null;
    this.covered = 0;
    this.fps = NaN;
    this.painter.onrestore = () => {
      if (this.mesh) this.#load();
      this.recolour();
    };
    this.readTheme();
    new ResizeObserver(() => this.#resize()).observe(stage);
    this.#resize();                                // at once: in a tab in the background, the observer does not call
    this.#listen();
  }

  // ------------------------------------------------------------ appearance

  readTheme() {
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const css = getComputedStyle(document.documentElement);
    const read = (name) => {
      probe.fillStyle = '#000';
      probe.fillStyle = css.getPropertyValue(name).trim();
      probe.fillRect(0, 0, 1, 1);
      return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const { background } = this.app.scene.view, text = (rgb, a = 1) => `rgba(${rgb.join(', ')}, ${a})`;
    let [paper, ink] = ['--paper', '--fg-1'].map(read);
    const [ember, skin] = ['--ember', '--surface-tint'].map(read);
    if (background !== 'paper') [paper, ink] = background === 'white' ? [[255, 255, 255], [26, 31, 46]] : [[0, 0, 0], [238, 238, 232]];
    this.dark = paper[0] + paper[1] + paper[2] < 380;
    const mix = (a, b, f) => a.map((v, k) => Math.round(v + f * (b[k] - v))), plus = [201, 42, 42], minus = [28, 98, 200];
    const faint = (rgb) => ((pack(...rgb) & 0xffffff) | (Math.round(255 * FAINT) << 24)) >>> 0;
    this.theme = {
      paperParts: paper.map((v) => v / 255), skin: pack(...mix(skin, paper, 0.45)), line: pack(...ink), soft: pack(...mix(skin, ink, this.dark ? 0.42 : 0.5)), dark: pack(24, 26, 34), glow: pack(214, 84, 30), net: pack(...mix(skin, ink, 0.35)), wall: pack(...ink), edge: pack(...mix(paper, ink, 0.35)),
      string: pack(...(this.dark ? [255, 236, 200] : [30, 20, 14])), loop: pack(...ember), plusBall: pack(...plus), minusBall: pack(...minus), plusFaint: faint(plus), minusFaint: faint(minus),
      plus: text(plus), minus: text(minus), near: text(this.dark ? [255, 236, 200] : [30, 20, 14]), far: text(ember), ink: (a) => text(ink, a), paper: (a) => text(paper, a), ember: (a) => text(ember, a),
    };
    this.themeFor = background;
    this.recolour();
  }

  #setSize() {
    for (const canvas of [this.base, this.over]) {
      canvas.width = Math.max(1, Math.round(this.camera.width * this.ratio));
      canvas.height = Math.max(1, Math.round(this.camera.height * this.ratio));
    }
  }

  #resize() {
    const { width, height } = this.stage.getBoundingClientRect(), zoom = this.camera.scale / this.camera.fitted;
    this.ratio = Math.min(3, window.devicePixelRatio || 1);
    this.camera.resize(width, height);
    this.#setSize();
    if (this.mesh && (this.camera.following || !(zoom > 0))) this.fit();
    this.#draw();                                  // at once: changing the size has emptied the canvases
  }

  /** Where the picture is drawn: once, four times with different signs, or with its neighbours in a periodic box */
  get tiles() {
    const { mesh, app: { scene: { view, system } } } = this;
    if (mesh?.length > 0 && view.four && this.frame.model === 'lattice') return FOUR.map((symmetry, i) => ({ offset: [(i % 2) * 1.05 * mesh.length, -Math.floor(i / 2) * 1.05 * mesh.height, 0], symmetry }));
    const one = { offset: [0, 0, 0], symmetry: system.symmetry };
    if (!(mesh?.length > 0) || !view.copies) return [one];
    return [one, ...[-1, 0, 1].flatMap((i) => [-1, 0, 1].filter((j) => i || j).map((j) => ({ offset: [i * mesh.length, j * mesh.height, 0], symmetry: system.symmetry })))];
  }

  /** Show everything. */
  fit() {
    const { mesh, camera } = this;
    if (!mesh) return;
    const p = mesh.shown.at, tiles = this.app.scene.view.four ? this.tiles : [{ offset: [0, 0, 0] }], low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity], points = [];
    if (mesh.length > 0) for (const { offset: [x, y] } of tiles) points.push(x, y, 0, x + mesh.length, y, 0, x, y + mesh.height, 0, x + mesh.length, y + mesh.height, 0);
    else for (let i = 0; i < p.length; i += 21) points.push(p[i], p[i + 1], p[i + 2]);
    for (let i = 0; i < points.length; i++) {
      low[i % 3] = Math.min(low[i % 3], points[i]);
      high[i % 3] = Math.max(high[i % 3], points[i]);
    }
    this.middle = low.map((v, k) => 0.5 * (v + high[k]));
    camera.fit(points, mesh.flat ? 0.02 : 0.05, { right: this.covered > 0 ? this.covered : TOOLBAR }, this.middle);
    this.invalidate();
    this.app.emit('view');
  }

  /** Where one looks from at the beginning */
  home() {
    const { mesh, camera } = this, { surface } = this.app.scene.system;
    camera.perspective = !mesh.flat;
    camera.axes = [...(mesh.flat ? VIEWS.top : SURFACES[surface].wall || surface === 'torus' || surface === 'pretzel' ? VIEWS.high : VIEWS.slanted)];
    camera.following = true;
  }

  /** right: pixels there that are covered by a card */
  cover(right) {
    this.covered = right;
    if (this.camera.following) this.fit();
  }

  invalidate() {
    if (this.waiting) return;
    this.waiting = true;
    requestAnimationFrame((now) => {
      this.waiting = false;
      const { app } = this;
      if (app.scene.view.spin && this.mesh && !this.mesh.flat) {
        this.camera.spin(-0.35 * Math.min(0.1, (now - (this.spunAt ?? now)) / 1000));
        this.spunAt = now;
      } else this.spunAt = undefined;
      this.#draw();
      if (this.fresh) {
        this.fresh = false;
        if (this.drawnAt) this.fps = 1000 / (0.9 * (1000 / (this.fps || 60)) + 0.1 * Math.min(1000, now - this.drawnAt));
        this.drawnAt = now;
        app.emit('drawn');
      }
      if (this.spunAt !== undefined) this.invalidate();
    });
  }

  // ------------------------------------------------------- what the frame has

  /** A new frame. mesh: only if the surface is a new one */
  show(frame) {
    this.frame = frame;
    this.fresh = true;
    if (frame.mesh) {
      const old = this.mesh;
      this.mesh = frame.mesh;
      this.#load();
      if (!old || old.flat !== this.mesh.flat || this.surface !== this.app.scene.system.surface || this.camera.following) {
        if (!old || old.flat !== this.mesh.flat || this.surface !== this.app.scene.system.surface) this.home();
        this.fit();
      }
      this.surface = this.app.scene.system.surface;
    }
    this.recolour();
  }

  /** Give the triangles to the graphics card, and find the edges of the surface. */
  #load() {
    const { mesh, painter } = this, { at, normal, triangles } = mesh.shown, count = new Map();
    painter.setMesh('skin', { positions: at, normals: normal, colours: new Uint32Array(at.length / 3), triangles });
    this.wall = new Pieces();
    this.net = new Pieces(2 * triangles.length);
    const place = (v) => [at[3 * v], at[3 * v + 1], at[3 * v + 2]], n = at.length / 3, { length: L, height: H } = mesh;
    if (L > 0) for (const line of [[0, 0, 0, L, 0, 0], [L, 0, 0, L, H, 0], [L, H, 0, 0, H, 0], [0, H, 0, 0, 0, 0]]) this.wall.add(...line, 0);
    for (let t = 0; t < triangles.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = triangles[t + k], b = triangles[t + ((k + 1) % 3)], key = Math.min(a, b) * n + Math.max(a, b);
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    for (const [key, sides] of count) {
      const p = place(Math.floor(key / n)), q = place(key % n), x = 0.5 * (p[0] + q[0]), y = 0.5 * (p[1] + q[1]);
      if (L > 0 && (x < 0 || y < 0 || x > L || y > H)) continue;
      if (!mesh.squares || Math.hypot(...sub(p, q)) < 1.2) this.net.add(...p, ...q, 0);
      if (sides === 1 && !(L > 0)) this.wall.add(...p, ...q, 0);
    }
    let r = 0;
    for (let i = 0; i < at.length; i++) r = Math.max(r, Math.abs(at[i]));
    this.reach = 2 * r;
    this.area = mesh.area.reduce((a, b) => a + b, 0);
  }

  /** The colours have to be made again. */
  recolour() {
    this.stale = true;
    this.invalidate();
  }

  #colours() {
    const { frame, mesh, theme, scale, painter } = this, { view } = this.app.scene, from = mesh.shown.from, quantity = QUANTITIES[frame.colour];
    if (this.themeFor !== view.background) this.readTheme();
    this.stale = false;
    const colours = (this.colours?.length === from.length ? this.colours : (this.colours = new Uint32Array(from.length)));
    if (quantity.plain || !frame.values) {
      scale.reset();
      colours.fill(theme.skin);
    } else {
      scale.adapt(frame.values, quantity, this.dark);
      const { values } = frame, { table, low } = scale, f = 255 / (scale.high - scale.low);
      for (let i = 0; i < from.length; i++) colours[i] = table[Math.max(0, Math.min(255, Math.round(f * (values[from[i]] - low)))) || 0];
    }
    painter.recolour('skin', colours);
    this.wall.colour.fill(mesh.length > 0 ? theme.edge : theme.wall);
    this.net.colour.fill(theme.net);
  }

  /** How close the signs for the directions are, and how many of the marks this takes */
  get spacing() {
    const { mesh, camera } = this, gaps = [8, 4, 2, 1];
    let k = 0;
    while (k < 3 && gaps[k + 1] * camera.scale >= 13 && mesh.levels[k + 1] <= this.frame.angles.length / 2) k++;
    return { gap: gaps[k], count: mesh.levels[k] };
  }

  /** Defects as balls: { ball, colour, faint, n } */
  #balls() {
    const { spots } = this.frame, { theme, camera, mesh } = this, n = spots.length / 7, ball = new Float32Array(4 * n), colour = new Uint32Array(n), faint = new Uint32Array(n), usual = Math.max(2.2, Math.min(6.5, 0.24 * Math.sqrt(this.area / Math.max(1, n)) * camera.scale)) / camera.scale, lift = mesh.flat ? (this.pairs.n ? 0.75 : 0) : 0.4 * usual;                // above the lines between partners
    for (let i = 0; i < n; i++) {
      const s = 7 * i, charge = spots[s + 6];
      for (let k = 0; k < 3; k++) ball[4 * i + k] = spots[s + k] + lift * spots[s + 3 + k];
      ball[4 * i + 3] = usual * Math.min(1.7, 1 + 0.2 * (Math.abs(charge) - 1));
      colour[i] = charge > 0 ? theme.plusBall : theme.minusBall;
      faint[i] = charge > 0 ? theme.plusFaint : theme.minusFaint;
    }
    return { ball, colour, faint, n };
  }

  // --------------------------------------------------------------- drawing

  #draw() {
    const { ink, camera, painter, mesh, frame, theme } = this;
    if (!this.ratio) return;
    ink.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ink.clearRect(0, 0, camera.width, camera.height);
    if (!mesh || !frame) {
      painter.begin({ camera, paper: theme.paperParts, fog: [0, 1], reach: 1 });
      return;
    }
    if (this.stale) this.#colours();
    const { view } = this.app.scene, width = (w) => w * this.ratio, flat = mesh.flat, box = mesh.length > 0 ? [mesh.length, mesh.height] : [0, 0], lift = flat ? 0.5 : 0.45, { gap, count } = this.spacing;
    painter.begin({ camera, paper: theme.paperParts, fog: [flat ? 0 : 0.45, this.reach], reach: 3 * this.reach + Math.hypot(...sub(camera.target, this.middle)) + 10 });
    this.#joinPairs();
    const { tiles } = this, balls = view.defects ? this.#balls() : null;
    if (view.lines && frame.strings) {
      this.strings.clear();
      const s = frame.strings, inside = ([x, L]) => x - L * Math.floor(x / L + 1e-6);
      for (let i = 0; i < s.length; i += 4) {
        const x = inside([s[i], mesh.length]), y = inside([s[i + 1], mesh.height]);
        this.strings.add(x, y, 0, x + s[i + 2] - s[i], y + s[i + 3] - s[i + 1], 0, theme.string);
      }
    }
    this.#traceLoop();
    for (const { offset, symmetry } of tiles) {
      painter.offset = offset;
      painter.drawMesh('skin', { plain: flat, sides: true, box });
      if (view.net) painter.drawLines(this.net, { width: width(0.75), lift: 0.4 * lift });
      painter.drawLines(this.wall, { width: width(mesh.length > 0 ? 1 : 2.4), lift: 0.6 * lift });
      if (view.glyphs) {
        const colour = frame.colour === 'polarisers' ? theme.glow : ['angle', 'order'].includes(frame.colour) ? theme.dark : frame.colour === 'plain' && this.pairs.n ? theme.soft : theme.line;
        drawGlyphs(this.glyphs, mesh, frame.angles, { count, symmetry, long: gap * (symmetry > 2 ? 0.8 : 0.86), colour });
        painter.drawLines(this.glyphs, { width: width(gap * camera.scale > 22 ? 2 : 1.5), lift });
      }
      if (view.lines && frame.strings) painter.drawLines(this.strings, { width: width(3.5), lift: 1.2 * lift });
      if (this.pairs.n) painter.drawLines(this.pairs, { width: width(3.5), lift: 1.3 * lift });
      if (this.loop.n) painter.drawLines(this.loop, { width: width(3), lift: 1.4 * lift });
      if (balls) {
        painter.drawBalls(balls);
        if (!flat) painter.drawBalls({ ...balls, colour: balls.faint }, { behind: 1 });
      }
    }
    painter.offset = [0, 0, 0];
    this.#names();
    this.app.paint(ink, this);
    this.app.emit('coloured');
  }

  /** Lines between partners. One that leaves the box comes back at the other side, so it is drawn in pieces. */
  #joinPairs() {
    const { pairs, mesh, frame: { partners }, theme, app: { scene: { view } } } = this, { length: L, height: H } = mesh;
    pairs.clear();
    if (!partners || !view.partners || !view.defects) return;
    for (let i = 0; i < partners.length; i += 4) {
      const [ax, ay, dx, dy] = partners.subarray(i, i + 4), colour = Math.hypot(dx, dy) > FAR ? theme.loop : theme.string;
      for (const sx of [-L, 0, L]) for (const sy of [-H, 0, H]) {
        const [x, from, to] = [[ax + sx, dx, L], [ay + sy, dy, H]].reduce(([all, low, high], [a, d, size]) => {
          const p = -a / d, q = (size - a) / d;                                                 // where the line enters and leaves
          return d ? [[...all, a], Math.max(low, Math.min(p, q)), Math.min(high, Math.max(p, q))] : [[...all, a], a < 0 || a > size ? 1 : low, high];
        }, [[], 0, 1]);
        if (to - from > 1e-6) pairs.add(x[0] + from * dx, x[1] + from * dy, 0, x[0] + to * dx, x[1] + to * dy, 0, colour);
      }
    }
  }

  /** The loop in which the charge is counted, from vertex to vertex */
  #traceLoop() {
    const { loop, mesh, frame, theme } = this, path = frame.loop?.path;
    loop.clear();
    if (!path) return;
    for (let i = 0; i < path.length; i++) {
      const a = this.place(path[i]), b = a.map((x, k) => x + this.way(a, this.place(path[(i + 1) % path.length]))[k]);
      loop.add(...a, ...b, theme.loop);
    }
  }

  place(v) { const { at } = this.mesh;  return [at[3 * v], at[3 * v + 1], at[3 * v + 2]]; }

  /** The shortest way between two places, in a periodic box as well */
  way(a, b) {
    const d = sub(b, a), { length: L, height: H } = this.mesh;
    return L > 0 ? [d[0] - L * Math.round(d[0] / L), d[1] - H * Math.round(d[1] / H), d[2]] : d;
  }

  font(size, weight = '') { return `${weight} ${size}px ${getComputedStyle(document.documentElement).getPropertyValue('--font-sans')}`; }

  /** Charges next to the defects, and what the four pictures show */
  #names() {
    const { ink, theme, camera, frame, mesh } = this, { view } = this.app.scene, { spots } = frame, n = spots.length / 7, parts = partsOf(this.app.scene);
    ink.save();
    if (view.defects && view.labels && n <= NAMES) {
      ink.font = this.font(13, '700');
      ink.textBaseline = 'middle';
      ink.textAlign = 'center';
      for (const { offset, symmetry } of view.copies ? this.tiles.slice(0, 1) : this.tiles) for (let i = 0; i < n; i++) {
        const r = [0, 1, 2].map((k) => spots[7 * i + k]), units = spots[7 * i + 6];
        if (!mesh.flat && this.isHidden(r, [0, 1, 2].map((k) => spots[7 * i + 3 + k]))) continue;
        const [x, y, , s] = camera.toScreen(...r.map((v, k) => v + offset[k]));
        if (!(s > 0)) continue;
        const text = chargeText(units, view.four ? symmetry : parts), wide = ink.measureText(text).width + 10;
        ink.beginPath();
        ink.roundRect(x + 9, y - 25, wide, 18, 6);
        ink.fillStyle = units > 0 ? theme.plus : theme.minus;
        ink.fill();
        ink.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ink.lineWidth = 1.2;
        ink.stroke();
        ink.fillStyle = 'white';
        ink.fillText(text, x + 9 + wide / 2, y - 15.5);
      }
    }
    if (view.four && this.tiles.length === 4) {
      ink.font = this.font(13, '600');
      ink.textBaseline = 'middle';
      ink.textAlign = 'center';
      for (const { offset, symmetry } of this.tiles) {
        const [x, y] = camera.toScreen(offset[0] + mesh.length, offset[1] + mesh.height, 0);
        ink.beginPath();
        ink.roundRect(x - 58, y + 8, 50, 22, 6);
        ink.fillStyle = theme.paper(0.88);
        ink.fill();
        ink.fillStyle = theme.ink(1);
        ink.fillText(`p = ${symmetry}`, x - 33, y + 19.5);
      }
    }
    ink.restore();
  }

  /** Is a place on the far side of the surface? */
  isHidden(r, normal) {
    const { eye } = this.camera, d = sub(r, eye);
    if (SURFACES[this.surface]?.closed && dot(d, normal) > 0) return true;
    const hit = this.#cast(eye, unit(d));
    return !!hit && hit.far < Math.hypot(...d) - 1.5;
  }

  // --------------------------------------------------------------- pointer

  /** The first triangle on the way of a ray (Möller and Trumbore): { far, at }, or null */
  #cast(from, d) {
    const { at: p, triangles: t } = this.mesh.shown;
    let far = Infinity;
    for (let f = 0; f < t.length; f += 3) {
      const a = 3 * t[f], b = 3 * t[f + 1], e = 3 * t[f + 2];
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[e] - p[a], vy = p[e + 1] - p[a + 1], vz = p[e + 2] - p[a + 2];
      const px = d[1] * vz - d[2] * vy, py = d[2] * vx - d[0] * vz, pz = d[0] * vy - d[1] * vx, det = ux * px + uy * py + uz * pz;
      if (Math.abs(det) < 1e-14) continue;
      const sx = from[0] - p[a], sy = from[1] - p[a + 1], sz = from[2] - p[a + 2], u = (sx * px + sy * py + sz * pz) / det;
      if (u < -1e-9 || u > 1 + 1e-9) continue;
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
      if (v < -1e-9 || u + v > 1 + 1e-9) continue;
      const way = (vx * qx + vy * qy + vz * qz) / det;
      if (way > 0 && way < far) far = way;
    }
    return far < Infinity ? { far, at: from.map((x, k) => x + far * d[k]) } : null;
  }

  /** What is under a point on the screen: { sx, sy, at, vertex, value, spot }. at is null outside. In a periodic box, at is not folded back, and offset says which picture it is. */
  look(sx, sy) {
    const out = { sx, sy, at: null }, { mesh, frame } = this;
    if (!mesh || !frame) return out;
    if (mesh.length > 0) {
      const p = this.camera.toPlane(sx, sy);
      const tile = this.tiles.find(({ offset: [x, y] }) => p[0] >= x && p[1] >= y && p[0] < x + mesh.length && p[1] < y + mesh.height);
      if (!tile) return out;
      out.at = [p[0] - tile.offset[0], p[1] - tile.offset[1], 0];
      out.symmetry = tile.symmetry;
    } else {
      const hit = this.#cast(...this.camera.ray(sx, sy));
      if (!hit) return out;
      out.at = hit.at;
      out.symmetry = this.app.scene.system.symmetry;
    }
    out.vertex = this.nearest(out.at);
    out.value = frame.values?.[out.vertex];
    let best = 13;
    for (let i = 0; i < frame.spots.length; i += 7) {
      const far = Math.hypot(...this.way(out.at, frame.spots.subarray(i, i + 3))) * this.camera.scale;
      if (far < best) {
        best = far;
        out.spot = { at: [...frame.spots.subarray(i, i + 3)], units: frame.spots[i + 6] };
      }
    }
    return out;
  }

  nearest(at) {
    const p = this.mesh.at;
    let best = 0, least = Infinity;
    for (let v = 0; v < p.length / 3; v++) {
      const d = this.way(at, [p[3 * v], p[3 * v + 1], p[3 * v + 2]]), r = dot(d, d);
      if (r < least) {
        least = r;
        best = v;
      }
    }
    return best;
  }

  /** Move by hand: 'turn' or 'move' */
  steer(how, dx, dy) {
    if (how === 'turn' && this.mesh && !this.mesh.flat) this.camera.rotate(dx, dy);
    else this.camera.pan(dx, dy);
    this.app.emit('view');
    this.invalidate();
  }

  zoom(factor, sx = this.camera.width / 2, sy = this.camera.height / 2) {
    this.camera.zoomAt(sx, sy, factor);
    this.app.emit('view');
    this.invalidate();
  }

  #listen() {
    const canvas = this.over;
    const at = (event) => {
      const rect = canvas.getBoundingClientRect(), { shiftKey: shift, altKey: alt } = event, p = { shift, alt, touch: event.pointerType === 'touch' };
      return Object.assign(this.look(event.clientX - rect.left, event.clientY - rect.top), p);
    };
    const touches = new Map();
    let down = null;

    canvas.addEventListener('blur', () => canvas.classList.remove('by-pointer'));
    canvas.addEventListener('pointerdown', (event) => {
      canvas.classList.add('by-pointer');            // the frame that marks the focus is for the keyboard
      canvas.setPointerCapture(event.pointerId);
      if (document.activeElement !== canvas) document.activeElement?.blur();      // so that shortcuts do not end up in a control
      const p = at(event);
      if (event.pointerType === 'touch') touches.set(event.pointerId, p);
      if (touches.size === 2) {                    // two fingers: move and zoom
        if (down?.tool) this.app.tool.cancel?.();
        down = null;
        return;
      }
      down = { p, moved: false, tool: !p.shift && event.button === 0 && this.app.tool.start?.(p) === true, how: p.shift || event.button !== 0 ? 'move' : 'turn' };
      if (down.tool) this.invalidate();
    });

    canvas.addEventListener('pointermove', (event) => {
      const p = at(event);
      if (touches.has(event.pointerId) && touches.size === 2) {
        const [a, b] = [...touches.values()], other = a === touches.get(event.pointerId) ? b : a, last = touches.get(event.pointerId);
        const d0 = Math.hypot(last.sx - other.sx, last.sy - other.sy), d1 = Math.hypot(p.sx - other.sx, p.sy - other.sy);
        this.camera.pan((p.sx - last.sx) / 2, (p.sy - last.sy) / 2);
        touches.set(event.pointerId, p);
        this.zoom(d1 / Math.max(1, d0), (p.sx + other.sx) / 2, (p.sy + other.sy) / 2);
        return;
      }
      if (touches.has(event.pointerId)) touches.set(event.pointerId, p);
      this.pointer = p;
      if (down) {
        if (!down.moved && Math.hypot(p.sx - down.p.sx, p.sy - down.p.sy) < 3) return;
        const last = down.last ?? down.p;
        if (down.tool) this.app.tool.drag(p);
        else {
          this.steer(down.how, p.sx - last.sx, p.sy - last.sy);
          canvas.classList.add('is-dragging');
        }
        down.moved = true;
        down.last = p;
        this.invalidate();
      }
      this.app.emit('hover', down ? null : p);
      if (this.app.tool.paint) this.invalidate();
    });

    const up = (event) => {
      const p = at(event), was = down;
      touches.delete(event.pointerId);
      down = null;
      canvas.classList.remove('is-dragging');
      if (!was) return;
      if (event.type === 'pointercancel') this.app.tool.cancel?.();
      else if (was.tool && was.moved) this.app.tool.end(p);
      else if (!was.moved) {
        this.app.tool.cancel?.();
        this.app.tool.click?.(p);
      }
      if (event.pointerType === 'touch') this.pointer = null;
      this.invalidate();
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => {
      this.pointer = null;
      this.app.emit('hover', null);
      this.invalidate();
    });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect(), lines = event.deltaMode === 1 ? 16 : 1;
      this.zoom(Math.exp(-event.deltaY * lines * (event.ctrlKey ? 0.01 : 0.0016)), event.clientX - rect.left, event.clientY - rect.top);
    }, { passive: false });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('keydown', (event) => {
      const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!way) return;
      event.preventDefault();
      this.steer(event.shiftKey ? 'move' : 'turn', 24 * way[0], 24 * way[1]);
    });
  }

  /** The picture as one canvas, for export. factor: how many times more pixels than on screen in each direction. */
  compose(factor = 1) {
    const { ratio, painter: { gl } } = this, most = Math.min(8192, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
    this.ratio = Math.min(ratio * factor, most / Math.max(this.camera.width, this.camera.height));
    this.#setSize();
    this.#draw();
    const out = document.createElement('canvas');
    out.width = this.base.width;
    out.height = this.base.height;
    const ink = out.getContext('2d');
    ink.drawImage(this.base, 0, 0);
    ink.drawImage(this.over, 0, 0);
    const drawn = this.ratio;
    this.ratio = ratio;
    this.#setSize();
    this.#draw();
    return { picture: out, ratio: drawn };
  }
}
