// The tabs of the side panel.

import { EXAMPLES } from '../../examples/index.js';
import { REFERENCES } from '../references.js';
import { GRIDS, MODELS, SURFACES, SYMMETRIES, chargeText, coloursOf, isLattice, partsOf, startsOf, surfaceOf } from '../scene.js';
import { BODIES } from '../theory.js';
import { QUANTITIES } from '../view/colour.js';
import { controls, live, metrics } from './controls.js';
import { download, format, h } from './dom.js';
import { demand, fillGraph, graphKey, graphsFor, histogram } from './graphs.js';

const button = (label, onclick, properties = {}) => h('button', { type: 'button', class: 'button', onclick, ...properties }, label);
const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

export function panels(app) {
  const { slider, select, checkbox, choice, section } = controls(app);
  const help = (html) => h('p', { class: 'help-text', html });
  const equation = (html) => h('p', { class: 'equation', html });
  const rows = (...children) => h('div', { class: `action-row${children.length === 1 ? ' action-row--single' : ''}` }, ...children);
  const status = (compute) => h('div', { class: 'model-status' }, live(app, () => (app.current ? compute(app.frame.status) : '')));

  /** The same setting as a menu, for values that are numbers */
  function numbers(group, key, label, options) {
    const element = h('select', { 'aria-label': label, onchange: () => app.change(group, key, Number(element.value)) }, ...options.map(([value, text]) => h('option', { value: String(value) }, text)));
    element.value = String(app.scene[group][key]);
    return h('div', { class: 'control' }, h('div', { class: 'control__label' }, label), element);
  }

  /** On the Model tab, and in a guide that asks for it */
  const temperature = () => slider('lattice', 'temperature', 'Temperature <i>T</i>, in units of <i>J</i>', { min: 0, max: 2, step: 0.01, ...(app.scene.system.model === 'mixed' ? {} : { hint: 'The transition of a very large lattice is at 0.893.' }) });

  // ---------------------------------------------------------------- System
  const STARTS = { random: 'Random directions', aligned: 'Directions that agree', pair: 'A pair of opposite defects', twins: 'Two equal defects', one: 'One defect in the middle', saved: 'The directions from a file' };
  const HOLDS = [['free', 'Free'], ['along', 'Along the wall'], ['across', 'Across the wall']];
  const SHAPES = {
    ring: { min: 0.15, max: 0.7, step: 0.05 }, ellipsoid: { min: 0.3, max: 4, step: 0.1 }, torus: { min: 1.25, max: 5, step: 0.05 }, bump: { min: 0, max: 3, step: 0.1 },
    cone: { min: 0, max: 0.8, step: 0.01, hint: 'With 0 it is a flat disc.' },
  };

  /** What the surface asks for, in one sentence */
  function rule() {
    const { scene } = app, s = scene.system, { euler, units, text } = demand(scene), surface = surfaceOf(scene), parts = partsOf(scene);
    if (surface.closed) return `The charges always add up to <b>${text}</b>, whatever happens: the Euler characteristic of this surface is ${String(euler).replace('-', '−')}.${units > 0 ? ` That takes at least ${NUMBERS[units]} defects of charge ${chargeText(1, parts)}.` : units < 0 ? ` That takes at least ${NUMBERS[-units] ?? -units} defects of charge ${chargeText(-1, parts)}.` : ' So no defects are needed.'}`;
    if (!surface.wall) return 'Nothing has an edge here, so the charges always add up to 0.';
    const held = s.walls !== 'free' && (s.surface !== 'ring' || s.inner !== 'free');
    if (held) return `The wall holds the directions, so the charges always add up to <b>${text}</b>.`;
    return 'At a free wall, defects can come in and leave. The sum of the charges can change.';
  }

  function system(panel) {
    const { scene } = app, s = scene.system, surface = surfaceOf(scene), once = { onRelease: true }, shape = SHAPES[s.surface], n = s.grid;
    const seed = [slider('system', 'seed', 'Number that starts the random numbers', { min: 1, max: 100, step: 1, ...once }), rows(button('Another one', () => app.change('system', 'seed', 1 + Math.floor(1e5 * Math.random()))))];
    const charges = choice('system', 'charge', 'Charge', [['small', chargeText(1, partsOf(scene))], ['full', '+1']]);
    panel.append(...[
      section('Model',
        select('system', 'model', 'Model', Object.entries(MODELS).map(([key, { label }]) => [key, label])),
        s.model === 'mixed' ? help('Arrows whose energy has two parts: one for arrows and one for rods.') : numbers('system', 'symmetry', 'What sits at each point', Object.entries(SYMMETRIES)),
        s.model === 'lattice' && help('On the lattice, this changes only how the same state is <b>drawn</b>. See the example “One model, four pictures”.')),
      section('Surface',
        isLattice(scene) ? help('The lattice is flat, and what leaves it at one side comes back at the other.') : select('system', 'surface', 'Surface', Object.entries(SURFACES).map(([key, { label }]) => [key, label])),
        shape && slider('system', s.surface, SURFACES[s.surface].shape, { ...shape, ...once }),
        numbers('system', 'grid', 'Size', [...new Set([...GRIDS, n])].sort((a, b) => a - b).map((g) => [g, isLattice(scene) ? `${g} × ${g} sites` : `about ${(g * g).toLocaleString('en')} points`])),
        !isLattice(scene) && help('The unit of length is the distance between neighbouring points. A surface with more points is larger, not finer.')),
      surface.wall && section('Wall',
        select('system', 'walls', s.surface === 'ring' ? 'Directions at the outer wall' : 'Directions at the wall', HOLDS),
        s.surface === 'ring' && select('system', 'inner', 'Directions at the inner wall', HOLDS)),
      h('section', { class: 'panel-section' }, h('div', { class: 'model-status', html: rule() })),
      section('In the beginning',
        select('system', 'start', 'Start from', [...startsOf(scene), ...(scene.saved ? ['saved'] : [])].map((key) => [key, STARTS[key]])),
        s.start === 'random' && seed,
        s.start === 'aligned' && surface.flat && slider('system', 'angle', 'Direction, in degrees', { min: 0, max: 180, step: 5, ...once }),
        s.start === 'aligned' && !surface.flat && help('On a curved surface, this is the smoothest field without defects that the page can find. Where that is impossible, it has as few as needed.'),
        ['pair', 'twins'].includes(s.start) && [slider('system', 'distance', 'Distance between both', { min: 2, max: 60, step: 1, ...once }), charges],
        s.start === 'one' && [charges, slider('system', 'turn', 'Turn of the directions, in degrees', { min: 0, max: 180, step: 5, ...once, hint: s.symmetry === 1 ? 'For +1: 0 is an aster, 90 a vortex, and anything in between a spiral.' : null })]),
      section('By hand',
        help('The tools at the right of the picture put in defects, move them, comb and stir. They work while everything runs.'),
        choice('hand', 'charge', 'Charge of new defects', [['small', `±${chargeText(1, partsOf(scene)).slice(1)}`], ['full', '±1']]),
        slider('hand', 'radius', 'Radius of the brush', { min: 2, max: 30, step: 0.5 }),
        rows(button('Shake', () => app.shake(), { title: 'Change all directions a little (K)', disabled: isLattice(scene) }), button('Undo', () => app.undo(), { title: 'Take back the last change (U)' }))),
    ].filter(Boolean));
  }

  // ----------------------------------------------------------------- Model
  function model(panel) {
    const { scene } = app, s = scene.system, p = s.symmetry, steps = (hint) => section('Speed', slider('method', 'speed', isLattice(scene) ? 'Sweeps per frame' : 'Steps per frame', { min: 1, max: 1000, log: true, hint }));
    if (s.model === 'field') {
      panel.append(
        section('Energy',
          equation('<i>ψ</i> = <i>S</i> e<sup>i<i>pθ</i></sup><br><i>F</i> = ½<i>K</i>/<i>p</i>² ∫ |∇<i>ψ</i>|² + (1 − |<i>ψ</i>|²)² / 2<i>ξ</i>²'),
          help(`<i>θ</i> is the direction and <i>S</i> says how clear it is. Here <i>p</i> = ${p}: a turn by ${format(360 / p)}° changes nothing. Differences between neighbours cost energy, and so does a small <i>S</i>. All energies are in units of <i>K</i>.`)),
        section('Motion',
          equation('∂<sub>t</sub><i>ψ</i> = ∇²<i>ψ</i> + (1 − |<i>ψ</i>|²) <i>ψ</i> / <i>ξ</i>²'),
          help(`The state slides straight down the slope of the energy. There is no temperature and no flow, so the energy can never grow.${app.scene.field.contrast ? ' With different costs for bend and splay, there is one more term.' : ''}`)),
        section('Settings',
          slider('field', 'core', 'Size of the core <i>ξ</i>', { min: 1, max: 5, step: 0.1, hint: 'In the middle of a defect, no direction is right, so <i>S</i> falls to 0 there.' }),
          p < 3 ? slider('field', 'contrast', 'Bend against splay <i>κ</i>', { min: -0.8, max: 0.8, step: 0.05, hint: 'Splay costs <i>K</i>(1 − <i>κ</i>) and bend costs <i>K</i>(1 + <i>κ</i>). At 0 they cost the same.' }) : help('For three, four and six arms, splay and bend always cost the same. Only arrows and rods can tell them apart.')),
        steps('How fast it runs on screen. A frame never takes much longer than 40 ms.'));
      return;
    }
    const mixed = s.model === 'mixed', { polar, moves } = scene.lattice;
    panel.append(
      section('Energy',
        equation(mixed ? '<i>E</i> = −<i>J</i> Σ [<i>Δ</i> cos(<i>θ<sub>i</sub></i> − <i>θ<sub>j</sub></i>)<br>+ (1 − <i>Δ</i>) cos 2(<i>θ<sub>i</sub></i> − <i>θ<sub>j</sub></i>)]' : '<i>E</i> = −<i>J</i> Σ cos <i>p</i>(<i>θ<sub>i</sub></i> − <i>θ<sub>j</sub></i>)'),
        help(mixed ? 'The sum is over neighbours on a square lattice. The first part wants arrows to be parallel. The second part is happy if they are parallel <b>or</b> opposite.' : 'The sum is over neighbours on a square lattice. With <i>φ</i> = <i>pθ</i> as the variable, <i>p</i> is gone. So this is the XY model for every <i>p</i>.')),
      section('Settings',
        temperature(),
        mixed && slider('lattice', 'polar', 'Part for arrows <i>Δ</i>', { min: 0, max: 1, step: 0.01, hint: `At 1 these are arrows, and at 0 they are rods. ${polar > 0 && polar < 1 ? 'In between, a line between two halves costs energy.' : ''}` })),
      section('Moves',
        choice('lattice', 'moves', 'How the directions change', [['local', 'One by one'], ['clusters', 'With clusters']]),
        help(moves === 'local' ? 'Each site tries a new direction in turn, by the rule of Metropolis. This is like a motion in time, so use it to watch defects.' : 'Now whole groups of sites turn at once (Wolff). This finds the equilibrium quickly, but it is <b>not</b> a motion in time. Defects seem to jump.')),
      steps('One sweep is one try for each site.'));
  }

  // --------------------------------------------------------------- Display
  function display(panel) {
    const { scene } = app, { view, system: s } = scene, quantity = QUANTITIES[view.colour];
    const hold = h('input', { type: 'checkbox', onchange: () => app.hold(hold.checked) });
    hold.checked = app.viewer.scale.held;
    panel.append(...[
      section('Colours',
        select('view', 'colour', 'Show', coloursOf(scene).map((key) => [key, QUANTITIES[key].label])),
        view.colour === 'angle' && help(`The same colour means the same direction, and 0° points ${surfaceOf(scene).zero}. Each colour comes back after ${format(360 / s.symmetry)}°, so around a defect all colours meet.`),
        !surfaceOf(scene).zero && help('Colours for the direction are not possible here. They need a direction of 0° at every point, and that would be a field of arrows without defects.'),
        view.colour === 'polarisers' && help('What one would see of a thin layer of rods between crossed polarisers. Dark brushes start at each defect: two for ±½ and four for ±1.'),
        !quantity.fixed && !quantity.plain && h('label', { class: 'checkbox' }, hold, 'Keep the present range')),
      section('On top of it',
        checkbox('view', 'glyphs', 'Directions'),
        checkbox('view', 'defects', 'Defects'),
        view.defects && checkbox('view', 'labels', 'Charges next to them, if there are not too many'),
        view.defects && s.model === 'lattice' && checkbox('view', 'partners', 'Lines between partners'),
        view.defects && s.model === 'lattice' && view.partners && help('Each positive defect is joined to a negative one, so that all lines together are as short as possible. Orange means more than 3 sites apart. With more than 250 pairs there are no lines.'),
        s.model === 'mixed' && checkbox('view', 'lines', 'Lines where arrows turn around'),
        checkbox('view', 'net', isLattice(scene) ? 'Lattice' : 'Net of triangles')),
      section('View',
        s.model === 'lattice' && checkbox('view', 'four', 'The same state for p = 1, 2, 4 and 6'),
        surfaceOf(scene) === SURFACES.box && !view.four && checkbox('view', 'copies', 'Repeat the box around itself'),
        !surfaceOf(scene).flat && checkbox('view', 'spin', 'Turn slowly'),
        select('view', 'background', 'Background', [['paper', 'Paper'], ['white', 'White'], ['black', 'Black']])),
      section('Graph on the picture', select('view', 'graph', 'Show', [['none', 'None'], ...graphsFor(scene).map(([key, g]) => [key, g.label])])),
    ]);
  }

  // -------------------------------------------------------------- Analysis
  function analysis(panel) {
    const { scene } = app, now = (read) => () => (app.current ? read(app.frame.status, app.frame) : NaN), group = (title, list, text) => h('section', { class: 'panel-section' }, h('h2', {}, title), metrics(app, list), ...(text ? [help(text)] : []));
    const parts = partsOf(scene), total = now((s) => chargeText(s.plus - s.minus, parts)), surface = surfaceOf(scene);
    panel.append(
      group('Defects', [['Positive and negative', now((s) => `${s.plus}, ${s.minus}`)], ['Sum of all charges', total], ...(surface.closed ? [['Euler characteristic', () => String(surface.euler).replace('-', '−')]] : [])],
        `Counted in units of the smallest charge, ${chargeText(1, parts).slice(1)}. ${rule()}`),
      isLattice(scene)
        ? group('Lattice', [['Energy per site above perfect order, / <i>J</i>', now((s) => format(s.energy / scene.system.grid ** 2, 4))], [scene.system.model === 'mixed' ? 'Order of arrows, whole box' : 'Order of the whole box', now((s) => s.order)], ...(scene.system.model === 'mixed' ? [['Order of axes, whole box', now((s) => s.nematic)]] : [])], 'In two dimensions, the order of the whole box gets smaller and smaller for larger lattices, at any temperature above 0.')
        : group('Energy', [['Energy, / <i>K</i>', now((s) => format(s.energy, 5))], ['Part from differences of direction', now((s) => format(s.stiff, 4))], ['Part from the cores and from <i>S</i>', now((s) => format(s.core, 4))], ['Mean order <i>S</i>', now((s) => s.order)]], 'It can only fall. A change by hand can put energy in.'));

    // Filled at once, because no new frame comes while the run is paused
    const show = (element, refresh, spec) => {
      app.shownGraphs.add({ element, refresh, spec });
      refresh();
    };
    if (scene.view.colour !== 'plain') {
      const bars = histogram(app);
      panel.append(h('section', { class: 'panel-section' }, h('h2', {}, `Distribution: ${QUANTITIES[scene.view.colour].label}`), bars.element));
      show(bars.element, () => bars.fill());
    }
    const notes = {
      coarsening: 'The dashed line is the law for late times, ln(<i>t</i>)/<i>t</i>.',
      distance: 'With a pull like 1/r and a constant friction, this would be a straight line down to zero.',
      attraction: 'The line is the law for two points at rest, far from any wall. Its height is not known, so it is moved to fit. A pair that moves falls a bit less steeply.',
      angles: scene.system.surface === 'sphere' ? `Seen from the centre of the sphere. The line shows ${BODIES[scene.system.symmetry].name}.` : '',
      stiffness: `Measured in the background with cluster moves, for small lattices. ${scene.system.model === 'mixed' ? 'Pairs of charge ½ stay together only above the steep line, and pairs of charge 1 only above the flat one.' : 'Pairs stay together only above the dashed line. The step at 0.893 is what a very large lattice does.'}`,
      correlation: 'Below the transition this is nearly a straight line: a power law.',
    };
    for (const [key, spec] of graphsFor(scene)) {
      const graph = spec.make();
      panel.append(h('section', { class: 'panel-section' }, h('h2', {}, spec.label), graph.element, ...[graphKey(spec), notes[key] && help(notes[key])].filter(Boolean)));
      show(graph.element, () => fillGraph(spec, graph, app), spec);
    }
  }

  // ---------------------------------------------------------------- Export
  function exporting(panel) {
    const message = h('p', { class: 'help-text', role: 'status' });
    const attempt = async (action) => {
      message.textContent = '';
      try { await action(); } catch (error) { message.textContent = `Not done. ${error instanceof SyntaxError ? 'This file is not valid JSON.' : error.message}`; }
    };
    const input = h('input', {
      type: 'file', accept: 'application/json,.json', hidden: true,
      onchange: () => attempt(async () => {
        const file = input.files[0];
        input.value = '';
        if (file) await app.loadScene(JSON.parse(await file.text()));
      }),
    });
    const group = (title, about, ...children) => h('section', { class: 'panel-section' }, h('h2', {}, title), h('p', { class: 'panel-section__desc' }, about), rows(...children));
    panel.append(
      group('Picture', 'What is on screen, as a PNG file. The large one has three times as many pixels in each direction, for print.', button('Save picture', () => app.savePicture()), button('Large picture', () => app.savePicture(3))),
      group('Tables', 'In CSV format: the course of the run, all defects with their places and charges, and the direction at every point.',
        button('Course of the run', () => app.saveHistory()), button('Defects', () => app.saveSpots()), button('Directions', () => attempt(() => app.saveDirections())), isLattice(app.scene) && button('Stiffness', () => attempt(() => app.saveStiffness()))),
      message, input,
      group('Everything', 'All settings and the directions as they are now, as a JSON file that this page can load again. Nothing is stored on a server.',
        button('Save everything', () => attempt(async () => download(app.fileName('scene', 'json'), JSON.stringify(await app.present()), 'application/json'))), button('Load', () => input.click())),
      group('For Python', 'The surface and the directions as plain numbers, and a short script that reads them, counts the defects and continues the run with NumPy. It was written separately from this page, so it is also a check.',
        button('Save the numbers', () => attempt(async () => download(app.fileName('python', 'json'), JSON.stringify(await app.forPython()), 'application/json'))),
        button('Save the script', () => attempt(async () => download('defects.py', await (await fetch('./assets/defects.py')).text(), 'text/x-python')))));
  }

  // ----------------------------------------------------------------- Guide
  const rich = (tag, html, properties = {}) => h(tag, { ...properties, html });

  function guide(panel) {
    const example = EXAMPLES.find((e) => e.id === app.scene.id);
    if (example) {
      const { intro, control, sections, references = [] } = example.guide;
      panel.append(h('section', { class: 'panel-section guide' },
        h('h2', {}, example.label), rich('p', intro),
        ...(control === 'temperature' ? [temperature()] : []),
        ...sections.flatMap((s) => [
          h('h3', {}, s.title),
          ...(s.body ?? []).map((text) => rich('p', text)),
          s.equation && equation(s.equation),
          ...(s.equation ? s.more ?? [] : []).map((text) => rich('p', text)),
          s.tries && h('div', { class: 'tries' }, ...s.tries.map((t) => button(t.label, () => app.attempt(t)))),
          s.list && h('ul', {}, ...s.list.map((text) => rich('li', text))),
          ...(s.equation ? [] : s.more ?? []).map((text) => rich('p', text)),
        ].filter(Boolean))));
      if (references.length) panel.append(sources('Further reading', references));
    }
    const flat = surfaceOf(app.scene).flat;
    panel.append(h('section', { class: 'panel-section guide' },
      h('h2', {}, 'With the mouse'),
      h('ul', {}, ...[
        `<b>Drag</b> to ${flat ? 'move' : 'turn'} the picture, <b>wheel</b> to zoom. With a tool in use, ${flat ? '<b>Shift + drag</b>' : 'the <b>right</b> button or <b>Shift + drag</b>'} moves the picture.`,
        'With the tools at the right, <b>draw a loop</b> (L) to count the charge in it, put in <b>defects</b> (D), <b>move</b> them (M), <b>comb</b> (C) and <b>stir</b> (E).',
      ].map((text) => rich('li', text))),
      rich('p', `All of this works while it runs. Keys: space runs or pauses, U takes back the last change, 0 shows everything${isLattice(app.scene) ? '' : ', K shakes all directions a little'}.`),
      h('h2', { style: 'margin-top: 18px' }, 'What is a defect?'),
      rich('p', 'Every point has a <b>direction</b>, and neighbours want to agree. An arrow looks the same only after a full turn. A rod looks the same after half a turn, a cross after a quarter, and a star with six arms after a sixth.'),
      rich('p', 'Walk once around a <b>defect</b>, and the direction turns by 360° times its <b>charge</b>. When you are back, it has to look the same again. So the smallest charges are ±1 for arrows, ±½ for rods, ±¼ for crosses and ±⅙ for stars with six arms.'),
      rich('p', 'A small change cannot remove a charge. It has to meet an opposite one, or leave through a wall. This is what <b>topological</b> means here.')));
    panel.append(sources('About defects', ['mermin1979', 'turner2010', 'bowick2009']));
  }

  function sources(title, keys) {
    return h('section', { class: 'panel-section' }, h('h2', {}, title), h('ul', { class: 'sources' },
      ...keys.map((key) => { const [text, doi] = REFERENCES[key];  return h('li', {}, `${text}. `, link(`https://doi.org/${doi}`, `doi:${doi}`)); })));
  }

  // --------------------------------------------------------------- Credits
  function credits(panel) {
    const part = (title, ...text) => h('section', { class: 'panel-section guide' }, h('h2', {}, title), ...text.map((html) => rich('p', html)));
    panel.append(
      part('This page', '<b>Rastko Sknepnek</b><br>University of Dundee', 'The code of this page was written by <b>Claude Opus 5.6</b>, an AI model made by Anthropic, at the request of Rastko Sknepnek. The file <b>README.md</b> says where each part comes from.', 'The page runs in your browser and sends nothing to a server. Its look is that of Active Matter Explorer by Rastko Sknepnek and Daniel Matoz Fernandez, and of the pages made after it, such as Field Explorer and Shell Explorer.'),
      part('How it is calculated',
        'The engine is written in C++ and compiled to WebAssembly. Surfaces are nets of triangles. Each point has its own directions for 0° and 90°, and the engine knows by how much they are turned from one point to the next. Added up around a triangle, these turns are its curvature. This makes the sum of all charges <b>exactly</b> the Euler characteristic.',
        'Only the curvature <b>within</b> the surface acts on the directions. Rods that would like to lie along the axis of a tube, because bending costs energy in space, are not part of this model.',
        'On the lattice, what you see moving are Metropolis steps, site by site. Stiffness is measured with clusters.',
        'The file <b>notes/validation.md</b> says what was compared with exact results, and what was not.'),
      sources('Models and methods', ['kosterlitz1973', 'nelson1977', 'lubensky1992', 'vitelliturner2004', 'metropolis1953', 'wolff1989', 'hasenbusch2005', 'knoppel2013']));
  }

  return [
    { id: 'guide', label: 'Guide', icon: 'notes', render: guide },
    { id: 'system', label: 'System', icon: 'system', render: system },
    { id: 'model', label: 'Model', icon: 'parameters', render: model },
    { id: 'display', label: 'Display', icon: 'visualisation', render: display },
    { id: 'analysis', label: 'Analysis', icon: 'analysis', render: analysis },
    { id: 'export', label: 'Export', icon: 'export', render: exporting },
    { id: 'credits', label: 'Credits', icon: 'credits', render: credits },
  ];
}
