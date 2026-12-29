// Just enough of a browser to run the whole page in Node: elements, canvases that check what is drawn on them, and real workers.
// It knows nothing of layout and style, so it does not replace a look at the page. Mostly copied from WebMembrane.

import { readFileSync } from 'node:fs';
import { Worker as Thread } from 'node:worker_threads';

const docs = new URL('../docs/', import.meta.url), html = readFileSync(new URL('index.html', docs), 'utf8');
export const problems = [];        // whatever goes wrong while the page runs
export const saved = [];           // names of the files that were offered for download

const SIZE = { stage: [1000, 700] };
const matches = (e, selector) => selector.split(',').some((s) => {
  const [, tag, id, name] = /^([\w-]*)(?:#([\w-]+))?(?:\.([\w-]+))?/.exec(s.trim());
  return (!tag || e.tagName === tag.toUpperCase()) && (!id || e.id === id) && (!name || e.classList.contains(name));
});

export class Element extends EventTarget {
  constructor(tag) {
    super();
    Object.assign(this, { tagName: tag.toUpperCase(), childNodes: [], parentElement: null, attributes: new Map(), style: { setProperty() {} }, dataset: {}, hidden: false, value: '', checked: false, disabled: false, id: '', width: 300, height: 150, files: [] });
    const names = new Set();
    this.classList = { add: (...n) => n.forEach((x) => names.add(x)), remove: (...n) => n.forEach((x) => names.delete(x)), contains: (n) => names.has(n), toggle: (n, on = !names.has(n)) => { if (on) names.add(n); else names.delete(n);  return on; } };
  }

  get children() { return this.childNodes.filter((c) => c instanceof Element); }
  get isConnected() { return this === document.body || !!this.parentElement?.isConnected; }
  get textContent() { return this.html ?? this.childNodes.map((c) => (c instanceof Element ? c.textContent : c)).join(''); }
  set textContent(text) { this.replaceChildren(String(text)); }
  set innerHTML(text) { this.childNodes = [];  this.html = text; }
  get innerHTML() { return this.html ?? ''; }
  set className(text) { text.split(/\s+/).forEach((n) => n && this.classList.add(n)); }
  get offsetWidth() { return 120; }
  get offsetHeight() { return 40; }

  append(...list) {
    for (const c of list) {
      if (c === undefined || c === null) problems.push(`${c} was put into <${this.tagName}>`);
      if (c instanceof Element) { c.remove();  c.parentElement = this; }
      this.childNodes.push(c instanceof Element ? c : String(c));
    }
    if (list.length) delete this.html;
  }
  prepend(...list) { const before = this.childNodes;  this.childNodes = [];  this.append(...list);  this.childNodes.push(...before); }
  replaceChildren(...list) { for (const c of this.children) c.parentElement = null;  this.childNodes = [];  delete this.html;  this.append(...list); }
  remove() { const p = this.parentElement;  if (p) p.childNodes = p.childNodes.filter((c) => c !== this);  this.parentElement = null; }
  setAttribute(name, value) { this.attributes.set(name, String(value));  if (name === 'class') this.className = value; else if (['id', 'value', 'type', 'min', 'max', 'download', 'href'].includes(name)) this[name] = value; }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  contains(other) { for (let e = other; e; e = e.parentElement) if (e === this) return true;  return false; }
  closest(selector) { for (let e = this; e; e = e.parentElement) if (matches(e, selector)) return e;  return null; }
  querySelectorAll(selector) { return this.children.flatMap((c) => [...(matches(c, selector) ? [c] : []), ...c.querySelectorAll(selector)]); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  getBoundingClientRect() { const [width, height] = SIZE[this.id] ?? SIZE[this.parentElement?.id] ?? [320, 180];  return { left: 0, top: 0, right: width, bottom: height, width, height, x: 0, y: 0 }; }
  setPointerCapture() {}
  focus() { document.activeElement = this; }
  blur() { document.activeElement = document.body; }
  scrollTo() {}
  scrollIntoView() {}
  fire(type, more = {}) { const event = Object.assign(new Event(type, { cancelable: true }), more);  this[`on${type}`]?.(event);  this.dispatchEvent(event); }
  click() { if (this.disabled) return;  if (this.attributes.has('download')) saved.push(this.download);  this.fire('click'); }
  getContext(kind) { return kind === 'webgl2' ? (this.gl ??= graphics()) : (this.ink ??= context(this)); }
  toBlob(done) { done(new Blob(['picture'])); }
}

/** A canvas that draws nothing, and complains about numbers that are none */
function context(canvas) {
  const own = {
    canvas, measureText: (t) => ({ width: 6 * t.length }), getTransform: () => ({ a: 1, d: 1, e: 0, f: 0 }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(4 * w * h) }), putImageData() {}, createLinearGradient: () => ({ addColorStop() {} }),
    getImageData: () => { const c = parseInt(String(own.fillStyle).slice(1), 16);  return { data: [(c >> 16) & 255, (c >> 8) & 255, c & 255, 255] }; },
  };
  return new Proxy(own, {
    get: (o, name) => o[name] ?? ((...list) => {
      if (list.some((v) => typeof v === 'number' && !Number.isFinite(v)) || list.includes(undefined)) problems.push(`${String(name)}(${list}) on ${canvas.id ? 'the picture' : 'a graph'}`);
      return name === 'createRadialGradient' ? { addColorStop() {} } : undefined;
    }),
    set: (o, name, value) => { if (value === undefined || Number.isNaN(value)) problems.push(`${String(name)} = ${value}`);  o[name] = value;  return true; },
  });
}

/** Calls of the graphics card since the last look */
export const drawn = { triangles: 0, marks: 0 };
/** WebGL without a picture. It complains about arrays with numbers that are none. */
function graphics() {
  let next = 1;
  const own = {
    getShaderParameter: () => true, getProgramParameter: () => true, isContextLost: () => false, isEnabled: () => false, getAttribLocation: () => next++, getParameter: (name) => (name === own.MAX_VIEWPORT_DIMS ? [4096, 4096] : name === own.SAMPLES ? 4 : 4096),
    bufferData: (target, data) => { if (data instanceof Float32Array && data.some((x) => !Number.isFinite(x))) problems.push('a list for the graphics card has numbers that are none'); },
    drawElements: (kind, count) => { drawn.triangles += count / 3; }, drawArraysInstanced: (kind, from, count, n) => { drawn.marks += n; },
  };
  return new Proxy(own, {
    get: (o, name) => (o[name] ??= /^[A-Z0-9_]+$/.test(String(name)) ? next++ : (...list) => {
      if (list.some((v) => typeof v === 'number' && !Number.isFinite(v)) || list.some((v) => Array.isArray(v) && v.some((x) => !Number.isFinite(x)))) problems.push(`${String(name)}(${list})`);
      return /^create|^getUniform/.test(String(name)) ? { number: next++ } : undefined;
    }),
  });
}

// The page as in index.html, without the text between the elements
const body = new Element('body'), EMPTY = new Set(['meta', 'link', 'input', 'br', 'img']);
let open = body;
for (const [, close, tag, rest] of html.slice(html.indexOf('<body>') + 6).replace(/<!--.*?-->/gs, '').matchAll(/<(\/?)([a-z][a-z0-9]*)([^>]*)>/g)) {
  if (close) { if (tag !== 'body' && tag !== 'html') open = open.parentElement;  continue; }
  const e = new Element(tag);
  for (const [, name, value] of rest.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) if (name === 'hidden') e.hidden = true; else e.setAttribute(name, value ?? '');
  open.append(e);
  if (!EMPTY.has(tag)) open = e;
}

const root = new Element('html'), store = new Map(), colours = { '--paper': ['#fbfaf6', '#14181f'], '--fg-1': ['#1a1f2e', '#eeeae0'] };
root.dataset.theme = 'light';
const PRELUDE = (url) => new URL(`data:text/javascript,${encodeURIComponent(`import { parentPort } from 'node:worker_threads';
globalThis.postMessage = (data) => parentPort.postMessage(data);
let listener = null;                                            // as in a browser, messages wait until the script has begun to listen
const early = [];
Object.defineProperty(globalThis, 'onmessage', { get: () => listener, set: (f) => { listener = f;  for (const data of early.splice(0)) f({ data }); } });
globalThis.self = globalThis;
if (${JSON.stringify(String(url))}.includes('scan')) globalThis.WorkerGlobalScope = class { static [Symbol.hasInstance]() { return true; } };
parentPort.on('message', (data) => (listener ? listener({ data }) : early.push(data)));
await import(${JSON.stringify(String(url))});`)}`);
const threads = [];
/** Questions about the width of the screen. narrow(true) makes it small. */
const asked = [];
let small = false;
const media = (query) => {
  const heard = [], answer = () => (/min-width/.test(query) ? !small : /max-width/.test(query) ? small : false), one = { get matches() { return answer(); }, addEventListener(type, f) { heard.push(f); }, tell() { for (const f of heard) f({ matches: answer() }); } };
  asked.push(one);
  return one;
};
export const narrow = (yes) => { small = yes;  globalThis.innerWidth = yes ? 400 : 1400;  for (const one of asked) one.tell();  events.dispatchEvent(new Event('resize')); };
Object.assign(globalThis, {
  document: { body, documentElement: root, activeElement: body, createElement: (tag) => new Element(tag), addEventListener() {}, getElementById: (id) => body.querySelector(`#${id}`) },
  localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
  matchMedia: media, innerWidth: 1400, innerHeight: 800, devicePixelRatio: 1,
  location: new URL('http://localhost/'), history: { replaceState(state, title, url) { globalThis.location = new URL(url); } },
  getComputedStyle: () => ({ getPropertyValue: (name) => (name.startsWith('--font') ? 'sans-serif' : (colours[name] ?? ['#336699', '#6699cc'])[root.dataset.theme === 'dark' ? 1 : 0]) }),
  requestAnimationFrame: (f) => setTimeout(() => f(performance.now()), 4),
  fetch: async (path) => new Response(readFileSync(new URL(path, docs))),
  ResizeObserver: class { constructor(f) { this.f = f; }  observe() { setTimeout(this.f, 0); }  disconnect() {} },
  Worker: class {
    constructor(url) {
      this.thread = new Thread(PRELUDE(url));
      threads.push(this.thread);
      this.thread.on('message', (data) => this.onmessage({ data }));
      this.thread.on('error', (error) => { problems.push(`worker: ${error.stack}`);  this.onerror?.(error); });
    }
    postMessage(data) { this.thread.postMessage(data); }
  },
});
globalThis.window = globalThis;
const events = new EventTarget();
globalThis.addEventListener = (...list) => events.addEventListener(...list);
globalThis.removeEventListener = (...list) => events.removeEventListener(...list);
/** A key on the keyboard */
export const press = (key, target = body) => { const event = new Event('keydown', { cancelable: true });  Object.defineProperty(event, 'target', { value: target });  events.dispatchEvent(Object.assign(event, { key })); };
/** The mouse goes down at the first place on a picture, along the others, and up at the last one */
export function drag(canvas, places, more = {}) {
  const event = ([clientX, clientY]) => ({ clientX, clientY, pointerId: 1, pointerType: 'mouse', button: 0, shiftKey: false, ...more });
  canvas.fire('pointerdown', event(places[0]));
  for (const p of places.slice(1)) canvas.fire('pointermove', event(p));
  canvas.fire('pointerup', event(places.at(-1)));
}
export const close = () => Promise.all(threads.map((t) => t.terminate()));
console.error = (...list) => problems.push(list.map((x) => x?.stack ?? String(x)).join(' '));
process.on('unhandledRejection', (error) => problems.push(`not caught: ${error?.stack ?? error}`));
