"""Compares the engine of the page with the script for NumPy that the page offers.

    python tests/compare.py file.json          (written by tests/compare.mjs)
"""

import json
import pathlib
import sys

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "docs" / "assets"))
from defects import Field, Lattice, load  # noqa: E402

with open(sys.argv[1]) as file:
    data = json.load(file)
engine, bad = data["engine"], []


def same(what, a, b, most):
    print(f"{what}: {a:.10g} and {b:.10g}")
    if not abs(a - b) <= most:
        bad.append(what)


script = load(data)
same("charge at the start", script.charges().sum(), engine["charge"], 0)
same("energy at the start", script.energy(), engine["energy"], 1e-7 * abs(engine["energy"]) + (1e-3 if isinstance(script, Lattice) else 0))
if isinstance(script, Field):
    same("Euler characteristic", script.surface.euler, engine["euler"], 0)
    before = script.psi.copy()
    script.run(engine["steps"] * script.step)
    after = Field({**engine["after"], "points": data["points"], "triangles": data["triangles"]})
    same("time", script.time, after.time, 3e-6 * after.time)                                             # points in the file have 7 digits
    same("energy at the end", script.energy(), engine["after"]["energy"], 1e-5 * abs(engine["after"]["energy"]))
    same("moved", np.abs(script.psi - before).max(), 1, 0.9)                                             # something has happened
    same("largest difference of psi", np.abs(script.psi - after.psi).max(), 0, 1e-4)
    same("charge at the end", script.charges().sum(), engine["after"]["charge"], 0)
    # The same time with steps of fourth order: how much the simple steps of the engine matter
    exact = load(data)
    exact.run(engine["steps"] * exact.step, order=4)
    same("energy with better steps", exact.energy(), engine["after"]["energy"], 0.01 * abs(engine["energy"]))
    same("largest difference of psi with better steps", np.abs(script.psi - exact.psi).max(), 0, 0.1)
else:
    script.run(1000)
    parts = []
    for _ in range(20):
        some = []
        for _ in range(engine["steps"] // 200):
            script.run(5)
            charge = script.charges()
            some.append([script.energy(), charge[charge > 0].sum()])
        parts.append(np.mean(some, 0))
    mine, page = np.array(parts), np.array(engine["after"])
    for k, what in enumerate(("mean energy", "mean number of positive defects")):
        error = np.sqrt((mine[:, k].var(ddof=1) + page[:, k].var(ddof=1)) / 20)
        print(f"{what}: {mine[:, k].mean():.4f} and {page[:, k].mean():.4f}, error of the difference {error:.4f}")
        if abs(mine[:, k].mean() - page[:, k].mean()) > 4.5 * error or error > 0.03 * page[:, k].mean():
            bad.append(what)
print("FAILED: " + ", ".join(bad) if bad else "ok")
sys.exit(bool(bad))
