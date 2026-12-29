// Builds the page around the App: top bar, tabs, status bar and what lies over the picture.

import { EXAMPLES } from '../examples/index.js';
import { App } from './app.js';
import { chargeText, isLattice, partsOf } from './scene.js';
import { live } from './ui/controls.js';
import { $, clock, format, h } from './ui/dom.js';
import { GRAPHS, fillGraph, graphKey } from './ui/graphs.js';
import { icon } from './ui/icons.js';
import { updateLegends } from './ui/legend.js';
import { panels } from './ui/panels.js';
import { Sidebar } from './ui/sidebar.js';
import { QUANTITIES } from './view/colour.js';

const degrees = (turns) => `${format(360 * turns, 4)}°`;

function start() {
  const app = new App();
  window.defects = app;                          // for looking around in the console, and for tests
  app.sidebar = new Sidebar(panels(app));
  topBar(app);
  statusBar(app);
  toolbar(app);
  overPicture(app);
  loopCard(app);
  keys(app);
  return app;
}

function topBar(app) {
  const labelled = (id, name, label, onclick) => {
    $(id).replaceChildren(h('span', { class: 'button__icon', html: icon(name, 18) }), h('span', { class: 'button__label' }, label));
    $(id).onclick = onclick;
  };
  $('exampleSelect').append(...EXAMPLES.map((e) => h('option', { value: e.id }, e.label)));
  $('exampleSelect').onchange = async (event) => {
    await app.openExample(event.target.value);
    app.sidebar.open('guide');
  };
  app.on('scene', () => { $('exampleSelect').value = app.scene.id; });
  const run = () => labelled('runPauseBtn', app.running ? 'pause' : 'run', app.running ? 'Pause' : 'Run', () => app.toggle());
  app.on('running', run);
  run();
  labelled('stepBtn', 'step', 'Step', () => app.step());
  labelled('resetBtn', 'reset', 'Reset', () => app.reset());
  $('snapshotBtn').innerHTML = icon('snapshot', 18);
  $('snapshotBtn').onclick = () => app.savePicture();
  $('recenterViewBtn').innerHTML = icon('recenter', 18);
  $('recenterViewBtn').onclick = () => { app.viewer.home();  app.viewer.fit(); };
  $('themeToggleBtn').onclick = () => app.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  app.setTheme(document.documentElement.dataset.theme);
}

function statusBar(app) {
  const build = () => {
    const { scene } = app, value = (read) => live(app, () => (app.current ? read(app.frame.status) : '—'));
    $('statusbar').replaceChildren(...[
      [isLattice(scene) ? 'Time (sweeps)' : 'Time', (s) => clock(s.time)],
      ['Defects + and −', (s) => `${s.plus}, ${s.minus}`],
      ['Total charge', (s) => (scene.view.four ? String(s.plus - s.minus) : chargeText(s.plus - s.minus, partsOf(app.scene)))],
      [isLattice(scene) ? 'Energy / J' : 'Energy / K', (s) => format(s.energy, 4)],
      isLattice(scene) ? ['Temperature', () => format(app.scene.lattice.temperature)] : ['Order S', (s) => format(s.order)],
      ['Time per second', () => (app.running && Number.isFinite(app.pace?.value) ? format(app.pace.value) : '—')],
      ['Frames/s', () => (app.running && Number.isFinite(app.viewer.fps) ? app.viewer.fps.toFixed(0) : '—')],
    ].map(([name, read]) => h('div', { class: 'statusbar__item' }, h('span', {}, name), h('strong', {}, value(read)))));
  };
  app.on('scene', build);
  build();
}

function toolbar(app) {
  const bar = $('toolbar'), buttons = app.tools.map((tool) => (tool ? h('button', {
    type: 'button', class: 'toolbar__tool', title: `${tool.label} (${tool.key.toUpperCase()})`, 'aria-label': tool.label, 'aria-keyshortcuts': tool.key,
    html: icon(tool.icon, 20), onclick: () => app.useTool(tool),
  }) : h('hr', {})));
  bar.replaceChildren(...buttons);
  bar.hidden = false;
  const update = () => {
    $('overlayCanvas').classList.toggle('is-aiming', app.tool !== app.tools[0]);
    app.tools.forEach((tool, i) => tool && buttons[i].setAttribute('aria-pressed', String(tool === app.tool)));
  };
  app.on('tool', update);
  app.on('scene', () => app.showCaption());
  update();
}

/** What was found along the loop */
function loopCard(app) {
  const box = $('inspector');
  let text = null;
  app.on('frame', ({ loop }) => {
    box.hidden = !loop;
    box.classList.toggle('inspector', !!loop);
    if (!loop) { text = null;  return; }
    const parts = partsOf(app.scene), curved = !app.surface.flat;
    const [title, ...lines] = loop.error ? [loop.error] : !loop.closed ? ['This loop has no inside.', `It goes around the whole surface. Along it, the direction turns by ${degrees(loop.turning / parts)}.`] : [
      `Charge inside: ${chargeText(loop.inside, parts)}`,
      `Along the loop, the direction turns by ${degrees(loop.turning / parts)}.`,
      ...(curved && !loop.hole ? [`The curvature inside adds ${degrees(loop.bending / parts)}.`] : []),
      ...(loop.hole ? ['There is a wall inside, and the turn along the wall belongs to the loop as well.'] : []),
      `Defects inside: ${loop.plus} positive, ${loop.minus} negative${parts > 1 ? `, in units of ${chargeText(1, parts).slice(1)}` : ''}.`,
    ], next = [title, ...lines].join('|');
    if (next === text) return;
    text = next;
    box.replaceChildren(h('div', { class: 'inspector__head' }, h('strong', {}, title), h('button', { type: 'button', class: 'notice__close', 'aria-label': 'Take the loop away', onclick: () => app.clearLoop() }, '×')), ...lines.map((line) => h('div', { class: 'inspector__wide' }, line)));
  });
}

function overPicture(app) {
  // Colour bars, a few times per second. The last change always gets there.
  let lastLegend = 0, legendKey = '', later = 0;
  const legends = () => {
    clearTimeout(later);
    lastLegend = performance.now();
    updateLegends(app);
  };
  app.on('coloured', () => {
    const wait = 250 - (performance.now() - lastLegend), { view } = app.scene, key = [app.frame?.colour, view.defects, view.four, view.partners, app.frame?.symmetry, app.viewer.dark, app.frame?.system].join('|');
    clearTimeout(later);
    if (key !== legendKey || wait <= 0) legends();
    else later = setTimeout(legends, wait);
    legendKey = key;
  });

  const zoom = () => { $('zoomLabel').textContent = `${Math.round((100 * app.viewer.camera.scale) / app.viewer.camera.fitted)}%`; };
  app.on('view', zoom);
  zoom();

  // One graph can lie on the picture
  const wide = matchMedia('(min-width: 1101px)');
  const cover = () => app.viewer.cover(app.card && wide.matches ? $('graphCard').offsetWidth + 16 : 0);
  const showGraph = () => {
    const spec = GRAPHS[app.scene.view.graph], box = $('graphCard');
    if (app.card?.spec === spec) return;
    box.hidden = !spec;
    box.replaceChildren();
    app.card = null;
    if (spec) {
      const graph = spec.make();
      box.append(h('div', { class: 'graph-card__head' }, h('strong', {}, spec.label),
        h('button', { type: 'button', class: 'notice__close', 'aria-label': 'Close graph', onclick: () => app.change('view', 'graph', 'none') }, '×')), graph.element, ...[graphKey(spec)].filter(Boolean));
      app.card = { spec, graph, refresh: () => fillGraph(spec, graph, app) };
      app.card.refresh();
    }
    cover();
  };
  wide.addEventListener('change', cover);
  app.on('graph', showGraph);
  app.on('scene', showGraph);
  app.on('refresh', () => app.card?.refresh());

  // What is under the pointer
  const describe = (p) => {
    const box = $('hoverCard'), { frame } = app, show = !!p?.at && !!frame && !$('overlayCanvas').classList.contains('is-dragging');
    box.hidden = !show;
    if (!show) return;
    const quantity = QUANTITIES[frame.colour], { mesh } = app.viewer, rows = [], parts = app.scene.view.four ? p.symmetry : partsOf(app.scene);
    if (p.value !== undefined) rows.push(h('div', {}, `${quantity.label} `, h('strong', {}, frame.colour === 'angle' ? `${Math.round((180 * p.value) / Math.PI / p.symmetry)}°` : format(p.value))));
    if (!mesh.flat && frame.colour !== 'curvature') rows.push(h('div', {}, 'Gaussian curvature ', h('strong', {}, format(mesh.gauss[p.vertex]))));
    if (p.spot) rows.push(h('div', {}, 'Defect ', h('strong', {}, chargeText(p.spot.units, parts))));
    box.replaceChildren(h('div', { class: 'hover-card__title' }, ['x', 'y', ...(mesh.flat ? [] : ['z'])].map((name, k) => `${name} = ${format(p.at[k])}`).join(', ')), ...rows);
    const { width, height } = app.viewer.camera;
    box.style.left = `${p.sx + 18 + box.offsetWidth > width ? p.sx - 14 - box.offsetWidth : p.sx + 18}px`;
    box.style.top = `${Math.min(height - box.offsetHeight - 8, p.sy + 18)}px`;
  };
  app.on('hover', describe);
  app.on('refresh', () => describe(app.viewer.pointer && app.viewer.look(app.viewer.pointer.sx, app.viewer.pointer.sy)));
}

function keys(app) {
  addEventListener('keydown', (event) => {
    if (event.target.closest('input, select, textarea')) return;
    const command = event.metaKey || event.ctrlKey;
    if (command && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      app.undo();
      return;
    }
    if (command || event.altKey) return;
    const actions = {
      ' ': () => app.toggle(),
      '.': () => app.step(),
      0: () => { app.viewer.home();  app.viewer.fit(); },
      '+': () => app.viewer.zoom(1.2),
      '=': () => app.viewer.zoom(1.2),
      '-': () => app.viewer.zoom(1 / 1.2),
      u: () => app.undo(),
      k: () => app.shake(),
      // One thing at a time: what a tool has begun, an open drawer, the loop, the tool
      Escape: () => app.tool.cancel?.() || app.sidebar.closeDrawer() || (app.loop && (app.clearLoop(), true)) || app.useTool(app.tools[0]),
    };
    const tool = app.tools.find((t) => t?.key === event.key.toLowerCase());
    const action = actions[event.key] ?? (tool && (() => app.useTool(tool)));
    if (!action || (event.key === ' ' && event.target.closest('button'))) return;
    event.preventDefault();
    action();
    app.viewer.invalidate();
  });
}

try {
  const app = start();
  await app.engine.ready;
  await app.openExample(new URL(location.href).searchParams.get('example'));
} catch (error) {
  console.error(error);
  const box = $('notice');
  box.hidden = false;
  box.classList.add('is-problem');
  box.textContent = `The page could not start. ${error.message}`;
}
