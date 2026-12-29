// Colours. A packed colour is one number of a Uint32Array: red, green, blue and opacity. Mostly copied from WebFields.

const hex = (text) => [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16));
export const pack = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
export const unpack = (c) => `rgb(${c & 255}, ${(c >> 8) & 255}, ${(c >> 16) & 255})`;

const RAMPS = {
  viridis: ['#440154', '#482878', '#3e4a89', '#31688e', '#26828e', '#1f9e89', '#35b779', '#6dcd59', '#b4de2c', '#fde725'],
  blues: ['#e3effa', '#b6d5f8', '#84b9f3', '#519ced', '#257de0', '#1b64be', '#0f4a96', '#0b2f63'],
  greens: ['#eef4e6', '#cfe4c0', '#a8d09b', '#7bb878', '#4f9e5c', '#2f8147', '#1c6236', '#0f4426'],
  diverging: ['#2166ac', '#4393c3', '#92c5de', '#d1e5f0', '#f7f7f2', '#fddbc7', '#f4a582', '#d6604d', '#b2182b'],
  grey: ['#0c0c0c', '#f6f4ee'],
};
const DARK = {
  blues: ['#1b2a40', '#1d4370', '#1f5ea3', '#2f7dcc', '#5597dd', '#86b8ec', '#bcd9f7', '#e8f3fd'],
  greens: ['#1b2a33', '#1d443f', '#23624c', '#338257', '#549f66', '#82bc80', '#b5d8a6', '#e6f3d6'],
  diverging: ['#7db8ea', '#5a93c8', '#47709a', '#3f5270', '#3a3f4a', '#6b4a4c', '#9c5550', '#cf6558', '#f2806e'],
};

function table(stops) {
  const rgb = stops.map(hex), out = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const u = (i / 255) * (rgb.length - 1), k = Math.min(rgb.length - 2, Math.floor(u)), f = u - k;
    out[i] = pack(...rgb[k].map((v, c) => Math.round(v + f * (rgb[k + 1][c] - v))));
  }
  return out;
}

/** All hues with the same lightness (OKLCH), for angles: both ends are the same colour. */
function circle(lightness, chroma) {
  return Uint32Array.from({ length: 256 }, (_, i) => {
    const h = (2 * Math.PI * i) / 255 + 0.5, a = chroma * Math.cos(h), b = chroma * Math.sin(h);
    const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    return pack(...rgb.map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)))));
  });
}

const tables = new Map();
function ramp(name, dark) {
  const key = `${name}:${dark}`;
  if (!tables.has(key)) tables.set(key, name === 'circle' ? circle(dark ? 0.66 : 0.74, 0.125) : table((dark && DARK[name]) || RAMPS[name]));
  return tables.get(key);
}

// fixed: the ends of a scale that does not follow the data. centre: the value in the middle of a scale with two hues.
// zero: the scale starts at 0. least: the scale covers at least this much. map: the colours.
export const QUANTITIES = {
  angle: { label: 'Direction θ', map: 'circle', fixed: [0, 2 * Math.PI] },
  polarisers: { label: 'Between crossed polarisers', map: 'grey', fixed: [0, 1], ends: ['dark', 'bright'] },
  order: { label: 'Order S', map: 'viridis', fixed: [0, 1] },
  energy: { label: 'Energy per area', map: 'greens', zero: true, least: 1e-4 },
  curvature: { label: 'Gaussian curvature', map: 'diverging', centre: 0, least: 1e-5 },
  plain: { label: 'Nothing', plain: true },
};

/** The ends of the scale for the direction, which depend on the symmetry */
export const turnOf = (symmetry) => [0, 180, 360].map((a) => `${Number((a / symmetry).toFixed(1))}°`);

/** A colour scale that is fixed, adapts to the data, or stays put while it is held. */
export class ColourScale {
  constructor() {
    this.reset();
    this.held = false;
  }

  reset() {
    this.low = this.high = NaN;
    this.quantity = null;
  }

  /** Find the range. Where it follows the data, it covers all but the most extreme few values. */
  adapt(values, quantity, dark) {
    if (quantity !== this.quantity) this.reset();              // the old range means nothing any more
    this.quantity = quantity;
    this.table = ramp(quantity.map, dark);
    if (quantity.fixed) {
      [this.low, this.high] = quantity.fixed;
      return;
    }
    if (this.held && Number.isFinite(this.low)) return;
    const every = Math.max(1, Math.floor(values.length / 6000)) | 1, some = new Float32Array(Math.ceil(values.length / every));      // odd, so that it does not follow columns
    for (let i = 0; i < some.length; i++) some[i] = values[i * every];
    const { centre } = quantity;
    let low, high;
    if (centre !== undefined) {
      const far = Math.max(quantity.least, some.map((v) => Math.abs(v - centre)).sort()[Math.round(0.99 * (some.length - 1))]);
      [low, high] = [centre - far, centre + far];
    } else {
      some.sort();
      low = quantity.zero ? 0 : some[Math.round(0.005 * (some.length - 1))];
      high = some[Math.round(0.995 * (some.length - 1))];
      if (!(high - low > quantity.least)) high = low + quantity.least;
    }
    // Move there slowly, unless it is far away.
    const width = this.high - this.low, near = Math.abs(low - this.low) + Math.abs(high - this.high) < 2 * width, f = near ? 0.15 : 1;
    this.low = Number.isFinite(this.low) ? this.low + f * (low - this.low) : low;
    this.high = Number.isFinite(this.high) ? this.high + f * (high - this.high) : high;
  }

  colour(value) { return this.table[Math.max(0, Math.min(255, Math.round((255 * (value - this.low)) / (this.high - this.low)))) || 0]; }
}
