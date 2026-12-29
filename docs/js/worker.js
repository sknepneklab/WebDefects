// Owns the engine. The page sends commands and gets frames back.
//
// Only one frame at a time is on its way. While the page draws it, the worker already works on the next one, but it waits
// before it gets farther ahead than one frame.

import createWebDefects from '../engine/webdefects.mjs';
import { apply, check, make } from './build.js';
import { partners } from './partners.js';
import { isLattice } from './scene.js';

const LONGEST_FRAME = 40;          // ms of work before a frame is sent, whatever the speed says
const CHUNK = 10;                  // ms of work before the worker looks for commands
const UNDO = 30;                   // changes by hand that can be taken back
const MARKS = 20000;               // directions sent for each frame, at most

const { Engine } = await createWebDefects();
let engine = null;
let scene = null;
let running = false;
let waiting = false;               // a frame is on its way to the page
let scheduled = false;
let shown = { colour: 'angle', loop: null, correlation: 0 };
let msPerStep = 0.3;
let systemNumber = 0;
let sent = 0;                      // the system whose surface the page already has
let undo = 0;
let done = 0, busy = 0;            // steps and ms since the last frame

// Timers of a browser have pauses of 4 ms. Messages to oneself have none.
const bell = new MessageChannel();
bell.port1.onmessage = () => {
  scheduled = false;
  tick();
};
function schedule() {
  if (scheduled || !running) return;
  scheduled = true;
  bell.port2.postMessage(0);
}

function sendFrame() {
  if (!engine) return;
  const lattice = isLattice(scene), { model } = scene.system;
  const frame = {
    type: 'frame', system: systemNumber, running, undo, model, symmetry: scene.system.symmetry, status: engine.status(), colour: shown.colour,
    values: shown.colour === 'plain' ? null : engine.values(shown.colour), angles: engine.angles(MARKS), spots: engine.spots(),
  };
  if (model === 'mixed') frame.strings = engine.strings();
  if (lattice && shown.correlation) frame.correlation = [1, ...(model === 'mixed' ? [2] : [])].map((m) => engine.correlation(m));
  if (model === 'lattice' && shown.partners) frame.partners = partners(frame.spots, scene.system.grid);
  if (shown.loop) frame.loop = engine.loop(shown.loop);
  if (sent !== systemNumber) {
    frame.mesh = engine.mesh();
    sent = systemNumber;
  }
  waiting = true;
  done = busy = 0;
  postMessage(frame, [frame.values, frame.angles, frame.strings, frame.partners].filter(Boolean).map((a) => a.buffer));
}

function tick() {
  if (!running) return;
  const wanted = scene.method.speed;
  if (done >= wanted || (busy >= LONGEST_FRAME && !waiting)) {
    if (waiting) return;                                                        // 'drawn' wakes it up again
    sendFrame();
    schedule();
    return;
  }
  const n = Math.max(1, Math.min(wanted - done, Math.floor(CHUNK / msPerStep))), before = performance.now();
  engine.run(n);
  const ms = performance.now() - before;
  busy += ms;
  done += n;
  msPerStep = Math.max(1e-3, 0.8 * msPerStep + (0.2 * ms) / n);
  schedule();
}

/** Changes that the user makes. They can be taken back, and a run goes on. Places are [x, y, z] in space. */
const edits = {
  insert({ from, to, charge }) { check(engine.insert(...from, ...to, charge)); },
  single({ at, charge }) { check(engine.insert_single(...at, charge)); },
  shift({ from, to }) { check(engine.shift(...from, ...to)); },
  /** points: places with the direction there, six numbers each */
  comb({ points, radius }) { for (const point of points) check(engine.comb(...point, radius)); },
  stir({ points, radius }) { for (const point of points) check(engine.stir(...point, radius)); },
  shake() { check(engine.shake(0.1)); },
  /** One sweep of the lattice without heat. The temperature stays what it is. system: the one that this is meant for (see edit) */
  cool() {
    check(engine.settings({ temperature: 0, clusters: false }));
    engine.run(1);
    apply(engine, scene);
  },
};

const commands = {
  create({ scene: next, show }) {
    // Try it with a new engine; if it fails, what is on screen stays.
    const e = new Engine();
    try {
      make(e, next);
    } catch (error) {
      e.delete();
      throw error;
    }
    engine?.delete();
    engine = e;
    scene = next;
    shown = { ...show, loop: null };
    systemNumber++;
    running = false;
    undo = 0;
    msPerStep = 0.3;
  },
  settings({ scene: next }) {
    apply(engine, next);
    scene = next;
  },
  show(what) { shown = { ...shown, ...what }; },
  run() { running = true; },
  pause() { running = false; },
  step({ steps }) {
    running = false;
    engine.run(steps);
  },
  /** part: this change belongs to the one before, as when the mouse is dragged */
  edit({ what, part = false, system = systemNumber, ...details }) {
    if (system !== systemNumber) return;                                        // meant for one that is gone
    if (!part) engine.remember();
    try { edits[what](details); } catch (error) {
      if (!part) engine.go_back();
      throw error;
    }
    if (part) return;
    if (++undo > UNDO) {
      engine.forget_first();
      undo = UNDO;
    }
  },
  undo() {
    if (!undo) return;
    engine.go_back();
    undo--;
  },
  /** The directions as they are now, ready for JSON */
  state() {
    const { time, steps } = engine.status();
    return { state: Array.from(engine.state(), (x) => Number(x.toPrecision(9))), time, steps };
  },
};

onmessage = ({ data }) => {
  if (data.type === 'drawn') {
    waiting = false;
    schedule();
    return;
  }
  const reply = { type: 'reply', id: data.id };
  try {
    reply.value = commands[data.type](data.payload ?? {});
  } catch (error) {
    reply.error = error.message || String(error);
  }
  if (data.type !== 'state') sendFrame();                                       // first, so the page has seen the result when the command is done
  postMessage(reply);
  schedule();
};

postMessage({ type: 'ready' });
