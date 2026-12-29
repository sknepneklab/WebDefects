"""Directions on a surface and their defects, with NumPy only. Reads the numbers that Defect Explorer saves for Python.

    python defects.py numbers.json [time] [table.csv]

It counts the defects, runs on for this time (or this number of sweeps, on the lattice), and prints what has become of them. With a third
argument it also writes a table: x, y, z of each point, its direction dx, dy, dz, and the order S.

The model is written down here once more, in another way than in the engine of the page:

- The file has a direction in space for each point. The script builds its own frames, its own weights and its own turns from one
  point to the next out of points and triangles. It never sees those of the engine.
- psi is a complex number here, and the term that makes splay and bend different is written with complex derivatives.
- On the lattice it keeps the angle theta itself and the energy -J cos(p (theta - theta')), literally. The engine only knows phi = p theta.
- It can use steps of fourth order (Runge and Kutta) instead of the simple ones of the engine: Field(data).run(100, order=4).

So this is also a check, and a place to start from for a model of your own. Lengths are in distances between neighbours. Energies are
in units of the stiffness K, or of J on the lattice.
"""

import json
import sys

import numpy as np

TURN = 2 * np.pi


def wrap(a):
    """An angle between -pi and pi"""
    return a - TURN * np.round(a / TURN)


def dot(a, b):
    return (a * b).sum(-1)


def unit(a):
    return a / np.linalg.norm(a, axis=-1, keepdims=True)


# ------------------------------------------------------------------------------------------------- a surface made of triangles

class Surface:
    """Triangles, a frame at each point, and how a direction is carried from one point to the next.

    The angles around a point do not add up to 360 degrees if the surface is curved there. They are stretched until they do. Then a
    direction that is carried around a triangle comes back turned by the curvature in it (Knoeppel et al., ACM Trans. Graph. 32, 59, 2013)."""

    def __init__(self, points, triangles, box=None):
        self.points, self.triangles, self.box = np.array(points, float), np.array(triangles, int), box
        r, t, n = self.points, self.triangles, len(points)
        self.flat = np.ptp(r[:, 2]) == 0
        # Each triangle has three corners, and each corner a side that leaves it. Corner c of triangle m has the number 3 m + c.
        here, there, last = t.ravel(), np.roll(t, -1, 1).ravel(), np.roll(t, -2, 1).ravel()
        to_next, to_last = self.way(here, there), self.way(here, last)
        normals = np.cross(to_next, to_last)
        double = np.linalg.norm(normals, axis=1)
        corner = np.arctan2(double, dot(to_next, to_last))
        cot = dot(to_next, to_last) / double
        self.area = np.bincount(here, double / 6, n)
        self.normal = unit(np.stack([np.bincount(here, corner * k, n) for k in (normals / double[:, None]).T], 1))

        # Go around each point, counterclockwise from one side that leaves it to the next one, and add up the corners. Begin at the wall if
        # there is one, and otherwise with the first triangle in the list. For this first side, the angle in space is the right one.
        find = {(a, b): k for k, (a, b) in enumerate(zip(here.tolist(), there.tolist()))}
        after = np.array([find.get((a, c), -1) for a, c in zip(here.tolist(), last.tolist())])            # the corner to the left
        first = np.full(n, -1)
        first[here[::-1]] = np.arange(3 * len(t))[::-1]
        has_right = np.zeros(3 * len(t), bool)
        has_right[after[after >= 0]] = True
        first[here[~has_right]] = np.nonzero(~has_right)[0]
        self.wall = np.zeros(n, bool)
        self.wall[here[~has_right]] = True
        # A frame: the x axis or the z axis, whatever is flatter on the surface
        axis = np.where(np.abs(self.normal[:, :1]) < 0.8, [[1.0, 0, 0]], [[0, 0, 1.0]])
        self.x = unit(axis - dot(axis, self.normal)[:, None] * self.normal)
        self.y = np.cross(self.normal, self.x)
        total = np.bincount(here, corner, n)
        stretch = np.where(self.wall, 1, TURN / total)
        angle = np.zeros(3 * len(t))
        now, far = first.copy(), self.angle(np.arange(n), to_next[first])
        active = np.arange(n)
        while len(active):
            k = now[active]
            angle[k] = far[active]
            far[active] += stretch[active] * corner[k]
            now[active] = after[k]
            active = active[(now[active] >= 0) & (now[active] != first[active])]
        end = far                                                                                          # the last side at a wall

        # Edges: one for each pair of neighbours, with the cotangents of the angles at the other side
        back = np.array([find.get((b, a), -1) for a, b in zip(here.tolist(), there.tolist())])
        one = (back < 0) | (here < there)
        weight = 0.5 * np.roll(cot.reshape(-1, 3), 1, 1).ravel()                                           # the corner opposite to this side
        weight = weight + np.where(back >= 0, weight[back], 0)
        opposite = np.where(back >= 0, angle[back], end[there])                                            # the same side, seen from its other end
        turn = wrap(angle - opposite + np.pi)
        self.a, self.b, self.weight, self.turn = here[one], there[one], weight[one], turn[one]
        self.side_turn = turn.reshape(-1, 3)
        self.curvature = -np.pi + (stretch[here] * corner).reshape(-1, 3).sum(1)
        self.euler = n - one.sum() + len(t)

    def way(self, a, b):
        """The way from points a to points b, the shortest one in a periodic box"""
        d = self.points[b] - self.points[a]
        if self.box:
            d[:, :2] -= np.array(self.box) * np.round(d[:, :2] / self.box)
        return d

    def angle(self, v, d):
        """Directions d in space as angles in the frames of the points v"""
        return np.arctan2(dot(d, self.y[v]), dot(d, self.x[v]))


# --------------------------------------------------------------------------------------------------- the continuous model

class Field:
    """psi = S exp(i p theta) at each point, which relaxes: d psi / dt = Laplacian psi + (1 - |psi|^2) psi / xi^2 + contrast"""

    def __init__(self, data):
        self.p, self.xi, self.contrast, self.time = data["symmetry"], data["core"], data["contrast"], data["time"]
        self.surface = s = Surface(data["points"], data["triangles"], data["box"])
        self.held = np.array(data["held"], bool)
        self.psi = np.array(data["order"]) * np.exp(1j * self.p * s.angle(np.arange(len(s.points)), np.array(data["directions"], float)))
        self.carry = np.exp(1j * self.p * s.turn)                                                        # from b to a
        if self.contrast:
            # In each triangle, psi is linear. gradient: d/dx + i d/dy of the function that is 1 at one corner and 0 at the others
            t = s.triangles
            u, w = s.way(t[:, 0], t[:, 1]), s.way(t[:, 0], t[:, 2])
            up = np.cross(u, w)
            self.size = 0.5 * np.linalg.norm(up, axis=1)
            x = np.broadcast_to([1.0, 0, 0], u.shape) if s.flat else unit(u)
            y = np.cross(unit(up), x)
            flat = [dot(d, x) + 1j * dot(d, y) for d in (0 * u, u, w)]                                   # the corners in the plane of the triangle
            self.gradient = np.stack([1j * (flat[(k + 2) % 3] - flat[(k + 1) % 3]) for k in range(3)], 1) / (2 * self.size[:, None])
            into = np.zeros(t.shape)
            for k in range(3) if not s.flat else ():
                both = [np.angle(flat[o] - flat[k]) - s.angle(t[:, k], s.way(t[:, k], t[:, o])) for o in ((k + 1) % 3, (k + 2) % 3)]
                into[:, k] = both[0] + wrap(both[1] - both[0]) / 2
            self.into = np.exp(1j * self.p * into)
        fastest = (2 * (np.bincount(s.a, s.weight, len(self.psi)) + np.bincount(s.b, s.weight, len(self.psi))) / s.area).max()
        self.step = 1.6 / (fastest * (1 + 1.5 * abs(self.contrast)) + 2 / self.xi**2)

    def corners(self, psi):
        """In each triangle: psi at the corners, its mean to the power of 2 / p, and d/dx + i d/dy of psi and of its conjugate"""
        c = self.into * psi[self.surface.triangles]
        return c, c.mean(1), (self.gradient * c).sum(1), (self.gradient * c.conj()).sum(1)

    def energy(self):
        s, psi = self.surface, self.psi
        stiff = 0.5 * (s.weight * np.abs(psi[s.a] - self.carry * psi[s.b])**2).sum()
        core = 0.25 * (s.area * (1 - np.abs(psi)**2)**2).sum() / self.xi**2
        contrast = 0
        if self.contrast:
            _, mean, P, Q = self.corners(psi)
            contrast = 0.5 * self.contrast * (self.size * (mean.conj()**(2 // self.p) * P * Q).real).sum()
        return (stiff + core + contrast) / self.p**2

    def motion(self, psi):
        s, n = self.surface, len(psi)
        total = lambda where, what: np.bincount(where, what.real, n) + 1j * np.bincount(where, what.imag, n)
        pull = s.weight * (self.carry * psi[s.b] - psi[s.a])
        force = total(s.a, pull) - total(s.b, self.carry.conj() * pull)
        if self.contrast:
            _, mean, P, Q = self.corners(psi)
            q, m = 2 // self.p, mean.conj()
            slope = ((m**q * P)[:, None] * self.gradient + (q * m**(q - 1) * P * Q / 3)[:, None] + (mean**q * Q.conj())[:, None] * self.gradient.conj())
            force -= total(s.triangles.ravel(), (0.5 * self.contrast * self.size[:, None] * slope * self.into.conj()).ravel())
        return np.where(self.held, 0, force / s.area + (1 - np.abs(psi)**2) * psi / self.xi**2)

    def run(self, time, order=1):
        steps = max(1, round(time / self.step))
        h, f = self.step, self.motion
        for _ in range(steps):
            k = f(self.psi)
            if order == 4:
                k2 = f(self.psi + h / 2 * k)
                k3 = f(self.psi + h / 2 * k2)
                k = (k + 2 * k2 + 2 * k3 + f(self.psi + h * k3)) / 6
            self.psi = self.psi + h * k
        self.time += steps * h

    def charges(self):
        """The charge in each triangle, in units of 1/p: how often p theta turns along its sides, and what the curvature adds"""
        t = self.surface.triangles
        phase = np.angle(self.psi)[t]
        along = wrap(np.roll(phase, -1, 1) + self.p * self.surface.side_turn - phase).sum(1)
        return np.round((along + self.p * self.surface.curvature) / TURN).astype(int)

    def places(self):
        """Where the defects are (the middle of the triangle), and their charges in units of 1/p"""
        charge, s = self.charges(), self.surface
        t = s.triangles[charge != 0]
        return s.points[t[:, 0]] + (s.way(t[:, 0], t[:, 1]) + s.way(t[:, 0], t[:, 2])) / 3, charge[charge != 0]

    def table(self):
        theta, s = np.angle(self.psi) / self.p, self.surface
        return np.column_stack([s.points, np.cos(theta)[:, None] * s.x + np.sin(theta)[:, None] * s.y, np.abs(self.psi)])


# ------------------------------------------------------------------------------------------------------------- the lattice

class Lattice:
    """An angle theta at each site of a square lattice. E = -sum over neighbours [ polar cos(p d) + (1 - polar) cos(2 p d) ], d = theta - theta'"""

    def __init__(self, data, seed=0):
        self.p, self.polar, self.temperature, self.time = data["symmetry"], data["polar"], data["temperature"], data["time"]
        self.n, self.fold, self.random = round(data["box"][0]), 2 if data["model"] == "mixed" else 1, np.random.default_rng(seed)
        self.points, d = np.array(data["points"], float), np.array(data["directions"], float)
        self.theta = np.arctan2(d[:, 1], d[:, 0]).reshape(self.n, self.n)                                # row, column
        self.colour = np.add.outer(np.arange(self.n), np.arange(self.n)) % 2

    def cost(self, d):
        """The energy of a pair of neighbours, 0 if they agree"""
        return self.polar * (1 - np.cos(self.p * d)) + (1 - self.polar) * (1 - np.cos(2 * self.p * d))

    def energy(self):
        return sum(self.cost(self.theta - np.roll(self.theta, 1, axis)).sum() for axis in (0, 1))

    def around(self, theta):
        """The energy that each site would have with the angle theta, if its neighbours stay as they are"""
        return sum(self.cost(theta - np.roll(self.theta, step, axis)) for axis in (0, 1) for step in (1, -1))

    def run(self, sweeps):
        """Each site tries a new direction: all black ones at the same time, then all white ones. It is taken by the rule of Metropolis."""
        width = min(np.pi, 2.2 * np.sqrt(self.temperature) + 0.1) / self.p
        for _ in range(round(sweeps)):
            for colour in (0, 1):
                new = self.theta + width * self.random.uniform(-1, 1, self.theta.shape)
                if self.fold == 2:
                    new += np.pi / self.p * (self.random.random(self.theta.shape) < 0.2)                 # now and then, turn around
                more = self.around(new) - self.around(self.theta)
                chance = np.exp(-np.maximum(more, 0) / self.temperature) if self.temperature > 0 else more <= 0
                self.theta = np.where((self.colour == colour) & (self.random.random(more.shape) < chance), new, self.theta)
        self.time += round(sweeps)

    def charges(self):
        """The charge in each square of four sites, in units of 1/p, or of 1/2 in the mixed model"""
        phi = self.fold * self.p * self.theta
        right, up = np.roll(phi, -1, 1), np.roll(phi, -1, 0)
        corner = np.roll(right, -1, 0)
        return np.round((wrap(right - phi) + wrap(corner - right) + wrap(up - corner) + wrap(phi - up)) / TURN).astype(int)

    def places(self):
        row, column = np.nonzero(self.charges())
        return np.stack([column + 0.5, row + 0.5, 0 * row], 1), self.charges()[row, column]

    def table(self):
        theta = self.theta.ravel()
        return np.column_stack([self.points, np.cos(theta), np.sin(theta), 0 * theta, 0 * theta + 1])


def load(data):
    if data.get("format") != "webdefects-directions":
        raise SystemExit("This is not a file with numbers for Python from Defect Explorer.")
    return Field(data) if data["model"] == "field" else Lattice(data)


def tell(system):
    charge = system.charges()
    unit = f"1/{system.p * getattr(system, 'fold', 1)}"
    print(f"time {system.time:8.1f}   energy {system.energy():10.4f}   defects: {charge[charge > 0].sum()} positive, {-charge[charge < 0].sum()} negative, sum {charge.sum()} (in units of {unit})")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    with open(sys.argv[1]) as file:
        system = load(json.load(file))
    tell(system)
    time = float(sys.argv[2]) if len(sys.argv) > 2 else 100
    for _ in range(10):
        system.run(time / 10)
        tell(system)
    places, charges = system.places()
    for (x, y, z), charge in list(zip(places, charges))[:30]:
        print(f"  {charge:+d} at {x:8.2f} {y:8.2f} {z:8.2f}")
    if len(charges) > 30:
        print(f"  and {len(charges) - 30} more")
    if len(sys.argv) > 3:
        np.savetxt(sys.argv[3], system.table(), delimiter=",", header="x,y,z,dx,dy,dz,S", comments="", fmt="%.9g")
