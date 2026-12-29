// The small signs for directions: arrows, rods, stars. And lines, which are all collections of short pieces.

const TURN = 2 * Math.PI;

/** Pieces of lines for the painter: from a to b, with a colour each */
export class Pieces {
  constructor(room = 256) {
    this.n = 0;
    this.a = new Float32Array(3 * room);
    this.b = new Float32Array(3 * room);
    this.colour = new Uint32Array(room);
  }

  add(ax, ay, az, bx, by, bz, colour) {
    if (this.n === this.colour.length) this.#grow();
    const k = 3 * this.n;
    this.a[k] = ax;  this.a[k + 1] = ay;  this.a[k + 2] = az;
    this.b[k] = bx;  this.b[k + 1] = by;  this.b[k + 2] = bz;
    this.colour[this.n++] = colour;
  }

  #grow() {
    for (const name of ['a', 'b', 'colour']) {
      const larger = new this[name].constructor(2 * this[name].length);
      larger.set(this[name]);
      this[name] = larger;
    }
  }

  clear() { this.n = 0; }
}

/** Draw the direction at the first count marks. symmetry: how many directions are the same. long: the size of a sign. */
export function drawGlyphs(pieces, { at, first, second, marks }, angles, { count, symmetry, long, colour }) {
  pieces.clear();
  const half = 0.5 * long, n = Math.min(count, marks.length, angles.length / 2), arms = symmetry === 3 ? 3 : symmetry % 2 ? symmetry : symmetry / 2, both = symmetry % 2 === 0;
  for (let i = 0; i < n; i++) {
    const v = 3 * marks[i], theta = angles[2 * i] / symmetry, size = half * Math.min(1, angles[2 * i + 1]);
    if (size < 0.06 * long) continue;
    const x = at[v], y = at[v + 1], z = at[v + 2], ax = first[v], ay = first[v + 1], az = first[v + 2], bx = second[v], by = second[v + 1], bz = second[v + 2];
    for (let k = 0; k < arms; k++) {
      const c = Math.cos(theta + (TURN * k) / symmetry) * size, s = Math.sin(theta + (TURN * k) / symmetry) * size, dx = c * ax + s * bx, dy = c * ay + s * by, dz = c * az + s * bz;
      if (symmetry === 1) {
        pieces.add(x - dx, y - dy, z - dz, x + dx, y + dy, z + dz, colour);
        // The head: two short lines, turned to both sides
        const ex = c * bx - s * ax, ey = c * by - s * ay, ez = c * bz - s * az;
        for (const side of [-0.5, 0.5]) pieces.add(x + dx, y + dy, z + dz, x + 0.25 * dx + side * ex, y + 0.25 * dy + side * ey, z + 0.25 * dz + side * ez, colour);
      } else if (both) pieces.add(x - dx, y - dy, z - dz, x + dx, y + dy, z + dz, colour);
      else pieces.add(x, y, z, x + dx, y + dy, z + dz, colour);
    }
  }
  return pieces;
}
