// A scene is everything needed to set up the page: model, surface, start, settings, view.
// Examples, saved files and the page itself all use this one format.
//
// The unit of length is the distance between neighbouring points. The unit of energy is the stiffness K, or J on the lattice.

export const FORMAT = 'webdefects-scene';
export const VERSION = 1;

export function defaultScene() {
  return {
    format: FORMAT,
    version: VERSION,
    id: 'free',
    label: 'Free exploration',
    // saved: { state, time, steps } as they were at one moment, for system.start = 'saved'
    saved: null,
    system: {
      model: 'field', surface: 'box', symmetry: 2, grid: 64, seed: 1,
      ring: 0.35, ellipsoid: 2, torus: 1.5, bump: 1.5, cone: 0.25,                     // the shape of the surface with this name
      walls: 'free', inner: 'free',                                                    // how a wall holds the directions; inner: around the hole of a ring
      start: 'random', angle: 0, distance: 24, charge: 'small', turn: 0,               // angles in degrees
    },
    field: { core: 1.5, contrast: 0 },
    lattice: { temperature: 0.6, polar: 0.3, moves: 'local' },
    method: { speed: 8 },
    hand: { radius: 6, charge: 'small' },
    view: { colour: 'angle', glyphs: true, defects: true, labels: true, lines: true, partners: false, net: false, four: false, copies: false, spin: false, graph: 'none', background: 'paper' },
  };
}

// Limits of every number. The controls use them, and so does the check of a loaded file.
export const LIMITS = {
  system: { grid: [32, 192], seed: [0, 1000000], ring: [0.15, 0.7], ellipsoid: [0.3, 4], torus: [1.25, 5], bump: [0, 3], cone: [0, 0.8], angle: [-360, 360], distance: [2, 120], turn: [-360, 360] },
  field: { core: [1, 6], contrast: [-0.8, 0.8] },
  lattice: { temperature: [0, 5], polar: [0, 1] },
  method: { speed: [1, 1000] },
  hand: { radius: [2, 40] },
};
const WHOLE = { system: ['grid', 'seed'], method: ['speed'] };

export const MODELS = {
  field: { label: 'Smooth, without temperature', starts: ['random', 'aligned', 'pair', 'twins', 'one'], colours: ['angle', 'polarisers', 'energy', 'order', 'curvature', 'plain'], groups: ['field'] },
  lattice: { label: 'Lattice, at a temperature', starts: ['random', 'aligned', 'pair'], colours: ['angle', 'order', 'energy', 'plain'], groups: ['lattice'] },
  mixed: { label: 'Lattice with two energies', starts: ['random', 'aligned', 'pair'], colours: ['angle', 'order', 'energy', 'plain'], groups: ['lattice'] },
};

// euler: the Euler characteristic. wall: whether there is an edge. shape: its number, if it has one.
// zero: where a direction of 0 degrees points, on surfaces where this can be said everywhere without a jump
export const SURFACES = {
  box: { label: 'Flat, periodic', zero: 'to the right', euler: 0, flat: true },
  disc: { label: 'Disc', zero: 'to the right', euler: 1, flat: true, wall: true },
  ring: { label: 'Ring', zero: 'to the right', euler: 0, flat: true, wall: true, shape: 'Radius of the hole / radius of the ring' },
  sphere: { label: 'Sphere', euler: 2, closed: true },
  ellipsoid: { label: 'Ellipsoid', euler: 2, closed: true, shape: 'Height / width' },
  torus: { label: 'Torus', zero: 'around the hole', euler: 0, closed: true, shape: 'Radius of the ring / radius of the tube' },
  pretzel: { label: 'Surface with two holes', euler: -2, closed: true },
  bump: { label: 'Bump', zero: 'to the right, seen from above', euler: 1, wall: true, shape: 'Height / width of the bump' },
  cone: { label: 'Cone', zero: 'to the right, seen from above', euler: 1, wall: true, shape: 'Part of the full angle that is cut out' },
};

export const SYMMETRIES = { 1: 'Arrows: polar', 2: 'Rods: nematic', 3: 'Three arms: triatic', 4: 'Crosses: tetratic', 6: 'Six arms: hexatic' };

const CHOICES = {
  system: { model: Object.keys(MODELS), surface: Object.keys(SURFACES), symmetry: [1, 2, 3, 4, 6], walls: ['free', 'along', 'across'], inner: ['free', 'along', 'across'], start: [...MODELS.field.starts, 'saved'], charge: ['small', 'full'] },
  lattice: { moves: ['local', 'clusters'] },
  hand: { charge: ['small', 'full'] },
  view: {
    colour: MODELS.field.colours, background: ['paper', 'white', 'black'],
    graph: ['none', 'energy', 'defects', 'coarsening', 'distance', 'attraction', 'angles', 'curvature', 'stiffness', 'correlation', 'orders'],
  },
};

export const GROUPS = ['system', 'field', 'lattice', 'method', 'hand', 'view'];
export const clone = (value) => JSON.parse(JSON.stringify(value));

// What a scene means

export const isLattice = ({ system }) => system.model !== 'field';
/** The surface. The lattice is always flat and periodic. */
export const surfaceOf = ({ system }) => (system.model === 'field' ? SURFACES[system.surface] : SURFACES.box);
/** How many of the smallest charges make a full turn */
export const partsOf = ({ system }) => (system.model === 'mixed' ? 2 : system.symmetry);
/** Whether a single defect can go in, with its partner behind the wall */
export const isOpen = (scene) => !!surfaceOf(scene).wall && (scene.system.walls === 'free' || (scene.system.surface === 'ring' && scene.system.inner === 'free'));
/** The number of grid points has to be a multiple of 16 in the periodic box of the smooth model, and an even number on the lattice. */
export const GRIDS = [48, 64, 96, 128];
export const startsOf = (scene) => MODELS[scene.system.model].starts.filter((start) => (start !== 'twins' || isOpen(scene)) && (start !== 'one' || surfaceOf(scene).wall));
export const coloursOf = (scene) => MODELS[scene.system.model].colours.filter((c) => (c !== 'polarisers' || scene.system.symmetry < 3) && (!['angle', 'polarisers'].includes(c) || surfaceOf(scene).zero) && (c !== 'curvature' || !surfaceOf(scene).flat));

/** Take back what makes no sense any more after another model, surface or symmetry was chosen. */
export function tidy(scene) {
  const { system, field, view } = scene;
  if (system.model === 'mixed') system.symmetry = 1;
  if (isLattice(scene)) system.surface = 'box';
  if (!startsOf(scene).includes(system.start) && !(system.start === 'saved' && scene.saved)) system.start = 'random';
  if (system.symmetry > 2) field.contrast = 0;
  if (!coloursOf(scene).includes(view.colour)) [view.colour] = coloursOf(scene);
  if (system.model !== 'lattice') view.four = view.partners = false;
  if (system.surface !== 'box') view.copies = false;
  if (surfaceOf(scene).flat) view.spin = false;
  return scene;
}

/** Another scene with some settings changed, as from a button of a guide: { 'system.surface': 'torus', ... } */
export function withSettings(scene, set) {
  const next = clone({ ...scene, saved: null });
  for (const [path, value] of Object.entries(set)) {
    const [group, key] = path.split('.');
    next[group][key] = value;
  }
  next.saved = scene.saved;
  return readScene(tidy(next));
}

function readSaved(saved) {
  const bad = (what) => new Error(`The directions in this file are not complete: ${what}.`);
  if (typeof saved !== 'object' || !Array.isArray(saved.state)) throw bad('there are none');
  if (saved.state.length % 2 || !saved.state.every(Number.isFinite)) throw bad('there should be two numbers for each point');
  const { time = 0, steps = 0 } = saved;
  if (!(time >= 0) || !(steps >= 0)) throw bad('the time is missing');
  return { state: saved.state, time, steps };
}

/** Fill a partial scene up with defaults and check it. Throws with a reason the user can read. */
export function readScene(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error('This file does not contain a scene.');
  if (source.format !== FORMAT) throw new Error(`This is not a ${FORMAT} file.`);
  if (source.version !== VERSION) throw new Error(`Version ${source.version} of the scene format is not supported.`);
  const scene = defaultScene();
  for (const key of ['id', 'label']) if (typeof source[key] === 'string') scene[key] = source[key].slice(0, 120);
  for (const group of GROUPS) {
    const given = source[group] ?? {};
    if (typeof given !== 'object') throw new Error(`"${group}" is not a group of settings.`);
    for (const [key, value] of Object.entries(given)) {
      if (!Object.hasOwn(scene[group], key)) throw new Error(`Unknown setting: ${group}.${key}`);
      const expected = typeof scene[group][key];
      if (typeof value !== expected) throw new Error(`${group}.${key} should be a ${expected}.`);
      const limits = LIMITS[group]?.[key];
      if (limits && !(value >= limits[0] && value <= limits[1])) throw new Error(`${group}.${key} must be between ${limits[0]} and ${limits[1]}.`);
      if (WHOLE[group]?.includes(key) && !Number.isInteger(value)) throw new Error(`${group}.${key} must be a whole number.`);
      const choices = CHOICES[group]?.[key];
      if (choices && !choices.includes(value)) throw new Error(`${group}.${key} must be one of: ${choices.join(', ')}.`);
      scene[group][key] = value;
    }
  }
  const { system, field, view } = scene;
  if (system.grid % 16) throw new Error('system.grid must be a multiple of 16.');
  if (isLattice(scene) && system.surface !== 'box') throw new Error('The lattice is always flat and periodic.');
  if (system.model === 'mixed' && system.symmetry !== 1) throw new Error('The lattice with two energies has arrows.');
  if (field.contrast !== 0 && system.symmetry > 2) throw new Error('Splay and bend can only cost different energies for arrows and rods.');
  if (source.saved) scene.saved = readSaved(source.saved);
  if (system.start === 'saved' && !scene.saved) throw new Error('There are no saved directions in this scene.');
  if (system.start !== 'saved' && !startsOf(scene).includes(system.start)) throw new Error(`This cannot start from “${system.start}”.`);
  if (source.view?.colour === undefined) [view.colour] = coloursOf(scene);
  if (!coloursOf(scene).includes(view.colour)) throw new Error(`There is no “${view.colour}” here.`);
  if (view.four && system.model !== 'lattice') throw new Error('Four pictures at once are for the lattice with one energy.');
  return scene;
}

const SIGNS = { '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾', '1/6': '⅙', '5/6': '⅚' };
/** A charge as text, from the number of smallest charges: +½ */
export function chargeText(units, parts) {
  let a = Math.abs(units), b = parts;
  for (let k = b; k > 1; k--) if (a % k === 0 && b % k === 0) { a /= k;  b /= k; }
  const text = b === 1 ? String(a) : a > b ? `${Math.floor(a / b)}${SIGNS[`${a % b}/${b}`] ?? ` ${a % b}/${b}`}` : SIGNS[`${a}/${b}`] ?? `${a}/${b}`;
  return `${units < 0 ? '−' : units > 0 ? '+' : ''}${text}`;
}
