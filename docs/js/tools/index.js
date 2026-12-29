// The tools, in the order of the toolbar.
//
// A tool is an object with
//   id, icon, label, key         how it appears in the toolbar, and its key on the keyboard
//   help                         what to do with it, shown while it is in use
//   click(p)                     the pointer went down and up in one place
//   start(p), drag(p), end(p)    optional; start returns true if the tool takes the drag, otherwise the picture moves
//   cancel()                     optional; returns true if there was something to give up
//   paint(ink, viewer)           optional; draws on the picture
// p has the place on screen (sx, sy) and on the surface (at, or null outside), what is there (vertex, value, spot), and the key shift.

import { chargeText, isOpen, partsOf } from '../scene.js';

const sum = (a, b, f = 1) => a.map((x, k) => x + f * b[k]);

const circle = (ink, viewer, sx, sy, radius) => {
  ink.beginPath();
  ink.arc(sx, sy, Math.max(3, radius * viewer.camera.scale), 0, 2 * Math.PI);
  for (const [style, width] of [[viewer.theme.paper(0.8), 4], [viewer.theme.ink(0.95), 1.75]]) {
    ink.strokeStyle = style;
    ink.lineWidth = width;
    ink.stroke();
  }
};

/** Places on the way from one point to the next, close enough for a brush */
function between(viewer, from, to, gap) {
  const way = viewer.way(from, to), n = Math.max(1, Math.ceil(Math.hypot(...way) / gap));
  return Array.from({ length: n }, (_, i) => sum(from, way, (i + 1) / n));
}

const look = () => ({ id: 'look', icon: 'look', label: 'Look around', key: 'v' });

/** Draw a loop and count what is inside. */
function loop(app) {
  let points = null, screen = [];
  const stop = () => {
    const busy = points !== null;
    points = null;
    screen = [];
    return busy;
  };
  return {
    id: 'loop', icon: 'loop', label: 'Count the charge in a loop', key: 'l', help: 'Draw around something. The page follows the direction along your loop and tells how often it turns.',
    click(p) { if (!p.at) app.clearLoop(); },
    start(p) {
      if (!p.at) return false;
      points = [p.at];
      screen = [[p.sx, p.sy]];
      return true;
    },
    drag(p) {
      if (!points || !p.at) return;
      const [x, y] = screen.at(-1);
      if (Math.hypot(p.sx - x, p.sy - y) < 5) return;
      points.push(p.at);
      screen.push([p.sx, p.sy]);
    },
    end() {
      const way = points;
      stop();
      if (way?.length > 3) app.countLoop(way);
    },
    cancel: stop,
    paint(ink, viewer) {
      if (screen.length < 2) return;
      ink.beginPath();
      screen.forEach(([x, y], i) => ink[i ? 'lineTo' : 'moveTo'](x, y));
      ink.strokeStyle = viewer.theme.ember(1);
      ink.lineWidth = 3;
      ink.lineJoin = 'round';
      ink.stroke();
      ink.setLineDash([4, 5]);
      ink.lineWidth = 1.5;
      ink.beginPath();
      ink.moveTo(...screen.at(-1));
      ink.lineTo(...screen[0]);
      ink.stroke();
      ink.setLineDash([]);
    },
  };
}

function dots(ink, theme, list, dashed) {
  if (dashed) {
    ink.beginPath();
    ink.moveTo(list[0][0].sx, list[0][0].sy);
    ink.lineTo(list[1][0].sx, list[1][0].sy);
    ink.strokeStyle = theme.ink(0.9);
    ink.lineWidth = 1.5;
    ink.setLineDash([5, 4]);
    ink.stroke();
    ink.setLineDash([]);
  }
  for (const [p, colour] of list) {
    ink.beginPath();
    ink.arc(p.sx, p.sy, 6.5, 0, 2 * Math.PI);
    ink.fillStyle = colour;
    ink.fill();
    ink.strokeStyle = 'white';
    ink.lineWidth = 1.5;
    ink.stroke();
  }
}

/** Put in a pair of defects, or a single one if the other can be left outside. */
function pair(app) {
  let from = null, to = null;
  const stop = () => {
    const busy = from !== null;
    from = to = null;
    return busy;
  };
  const units = () => (app.scene.hand.charge === 'full' ? partsOf(app.scene) : 1);
  return {
    id: 'pair', icon: 'pair', label: 'Add a pair of defects', key: 'd',
    get help() {
      const charge = chargeText(units(), partsOf(app.scene)), other = chargeText(-units(), partsOf(app.scene));
      return `Drag from the place of the defect ${charge} (red) to the place of the defect ${other} (blue).${isOpen(app.scene) ? ` To put in only one, let go outside. With Alt, it is ${other}.` : ''}`;
    },
    click(p) {
      if (!p.at) return;
      const way = app.viewer.camera.axes.slice(0, 3).map((x) => 5 * x);
      app.edit('insert', { from: sum(p.at, way, -1), to: sum(p.at, way), charge: units() });
    },
    start(p) {
      if (!p.at) return false;
      from = to = p;
      return true;
    },
    drag(p) { to = p; },
    end(p) {
      const start = from;
      stop();
      if (!start) return;
      if (p.at) app.edit('insert', { from: start.at, to: p.at, charge: units() });
      else if (isOpen(app.scene)) app.edit('single', { at: start.at, charge: p.alt ? -units() : units() });
      else app.notice('A single defect is only possible where a wall lets the other one out: on a surface with an edge whose directions are free there.', true);
    },
    cancel: stop,
    paint(ink, { pointer, theme }) {
      if (!from) {                                         // only a ring, so that it does not look like a defect
        if (!pointer?.at) return;
        ink.beginPath();
        ink.arc(pointer.sx, pointer.sy, 7, 0, 2 * Math.PI);
        for (const [style, width] of [['white', 4], [theme.plus, 2]]) {
          ink.strokeStyle = style;
          ink.lineWidth = width;
          ink.stroke();
        }
        return;
      }
      const a = from;
      const sides = pointer?.alt && !to?.at ? [theme.minus, theme.plus] : [theme.plus, theme.minus];
      dots(ink, theme, to?.at ? [[a, sides[0]], [to, sides[1]]] : [[a, sides[0]]], !!to?.at);
    },
  };
}

/** Take a defect somewhere else. */
function move(app) {
  let from = null, to = null;
  const stop = () => {
    const busy = from !== null;
    from = to = null;
    return busy;
  };
  return {
    id: 'move', icon: 'move', label: 'Move a defect', key: 'm', help: 'Drag a defect to another place. Dropped on one with the opposite charge, both disappear.',
    start(p) {
      if (!p.spot) return false;
      from = to = p;
      return true;
    },
    drag(p) { to = p; },
    end(p) {
      const start = from;
      stop();
      if (start && p.at) app.edit('shift', { from: start.spot.at, to: p.at });
    },
    cancel: stop,
    paint(ink, viewer) {
      const { pointer, theme } = viewer;
      if (from && to) dots(ink, theme, [[from, theme.ink(0.5)], [to, from.spot.units > 0 ? theme.plus : theme.minus]], true);
      else if (pointer?.spot) {
        ink.beginPath();
        ink.arc(pointer.sx, pointer.sy, 13, 0, 2 * Math.PI);
        ink.strokeStyle = theme.ember(1);
        ink.lineWidth = 2.4;
        ink.stroke();
      }
    },
  };
}

/** A brush. what: the edit. direction: whether it needs one */
const brush = (id, icon, label, key, help, direction) => (app) => {
  let last = null, first = false;
  const stop = () => {
    const busy = last !== null;
    last = null;
    return busy;
  };
  const send = (points) => {
    app.drag(id, { radius: app.scene.hand.radius, points }, first);
    first = false;
  };
  return {
    id, icon, label, key, help: `${help} The radius is set on the System tab.`,
    click(p) { if (p.at && !direction) app.edit(id, { radius: app.scene.hand.radius, points: [p.at] }); },
    start(p) {
      if (!p.at) return false;
      last = p;
      first = true;
      return true;
    },
    drag(p) {
      if (!last || !p.at || Math.hypot(p.sx - last.sx, p.sy - last.sy) < 6) return;             // too short to have a direction
      const way = app.viewer.way(last.at, p.at), points = between(app.viewer, last.at, p.at, 0.5 * app.scene.hand.radius);
      send(direction ? points.map((at) => [...at, ...way]) : points);
      last = p;
    },
    end: stop, cancel: stop,
    paint(ink, viewer) { if (viewer.pointer?.at) circle(ink, viewer, viewer.pointer.sx, viewer.pointer.sy, app.scene.hand.radius); },
  };
};

const TOOLS = [
  look, loop, null, pair, move, null,
  brush('comb', 'comb', 'Comb the directions', 'c', 'Drag across the picture, and the directions turn into that of the pointer.', true),
  brush('stir', 'stir', 'Stir', 'e', 'Drag across the picture, and all directions there become random.', false),
];
export const makeTools = (app) => TOOLS.map((make) => make && make(app));
