# How it was tested

`tools/test_all.sh` builds everything and runs all tests. On a laptop this takes about a minute.

## In short

- The engine agrees with exact results, and with a second program that was written in another way.
- The sum of all charges is the Euler characteristic at every moment, on every closed surface and for every symmetry.
- The stiffness of the lattice at the transition agrees with a published simulation to 0.1%.
- Every number in the guides is measured again by a test, with the engine that the page uses.
- **From a random start, the best state is not always found.** See [below](#where-random-starts-end).
- Not everything could be compared. The [last section](#what-was-not-tested) says what is missing.

## The engine against exact results

`engine/tests/test_engine.cpp` makes 1314 checks. They pass natively and as WebAssembly.

| | Largest error |
|---|---|
| Curvature of all triangles together, against 2π times the Euler characteristic | rounding |
| Sum of the charges on closed surfaces, random directions, *p* = 1, 2, 3, 4, 6 | none |
| Motion, against the slope of the energy | 10⁻⁶ |
| Energy in noiseless runs: steps in which it grows | none |
| Energy to pull a pair apart in a periodic box, against the exact sum over all images | 10⁻⁴ |
| Radius of the ring of *p* defects of 1/*p* in a disc whose wall holds the directions, against ((*p* − 1)/(3*p* − 1))^(1/2*p*) | 1% |
| Aster and vortex: energy grows like π*K*(1 ∓ *κ*) ln *R* | 3% |
| The loop, against the defects inside, for many loops on all surfaces | none |

The numbers for a disc are 0.669, 0.796, 0.852 and 0.901 of the radius for *p* = 2, 3, 4 and 6.

**A pair in motion.** The energy of a pair at rest falls like 2π*Ks*² ln *r*, to 6% also in the middle of a run on the page. A pair that moves falls less steeply, by 7 to 25%. The guide says so.

**The square of the distance is not a straight line.** With a constant friction, *r*² would fall evenly. But the friction of a defect grows with the logarithm of the distance, so *r*² falls steeply at first and then more slowly. From 30 apart, a pair meets after a time of 215, from 20 after 83, and from 15 after 39.

## A second program

`docs/assets/defects.py` uses NumPy. It gets only points, triangles, and one direction in space at each point. It makes its own frames, its own weights and its own turns, writes the term for splay and bend with complex derivatives, and keeps the angle *θ* itself on the lattice. The rule for how a direction in space becomes an angle at a curved point is shared, because otherwise both would describe slightly different states.

`tests/compare.py` compares both for all nine surfaces, all symmetries, all kinds of walls, and splay against bend on flat and on curved surfaces. Each run starts with several defects and has 400 steps.

| | Largest difference |
|---|---|
| Energy at the start | 2 · 10⁻⁸ of it |
| *ψ* at any point at the end | 2 · 10⁻⁶ |
| Charges, Euler characteristic | none |

The script can also make steps of fourth order. Then the energy differs by less than 1% of the energy at the start: things happen about 0.5% earlier or later.

On the lattice, the averages of the energy and of the number of defects agree within the error of 0.3% and 2%, for four arms at *T* = 0.95 and for the model with two energies at *T* = 0.8.

So the engine solves its equations correctly. This says nothing about whether they are the right ones for a real material.

## Finer nets

The same surface with more points, and a core that keeps its size compared to the surface:

| Points | 48² | 64² | 96² |
|---|---|---|---|
| Sphere, arrows: energy / *K* | 13.886 | 13.919 | 13.943 |
| Disc, rods: energy / *K* | 4.897 | 4.906 | 4.912 |
| Disc, rods: place of the defects / radius | 0.6690 | 0.6705 | 0.6709 |

## The transition on the lattice

An infinite lattice loses its stiffness at *T* = 0.8929 *J* (Hasenbusch 2005). At this temperature, stiffness/*T* is known for small lattices:

| Sites | Hasenbusch 2005 | Here |
|---|---|---|
| 16² | 0.72536 | 0.7254 ± 0.0003 |
| 32² | 0.70883 | 0.7089 ± 0.0005 |
| 64² | 0.69785 | 0.6978 ± 0.0006 |

**A small lattice does not show 0.893.** The stiffness crosses the line 2*T*/π at 0.936, 0.923 and 0.916 for 16², 32² and 64² sites. With larger lattices it comes closer, but only with the logarithm of the size. The guide says so.

- **Different *p*** on the flat lattice give the same energy, the same defects and the same stiffness, because it is the same run. The comparison with NumPy, which has cos *p*(*θ* − *θ*′) in it, shows that this is right.
- **Moves site by site and clusters** give the same averages. For *Δ* = 0.3 and *T* = 1, the energy per site is −0.7601 ± 0.0003 and −0.7602 ± 0.0003 with clusters, −0.7614 ± 0.0007 and −0.7591 ± 0.0006 without.

## Where random starts end

The energy only goes down, so a run can get stuck in a state that is not the best one. The guides show the start with the seed that is set, and the tests repeat it with others.

| | |
|---|---|
| Sphere, *p* = 1, 2, 3, 6 | all starts that were tried end in the two poles, the tetrahedron, the octahedron, the icosahedron |
| Sphere, *p* = 4 | 11 of 12 starts end in the twisted cube. One got stuck |
| Cone with a sixth cut out, *p* = 6 | in 9 of 10 one defect finds the tip. In the other one the energy is 1.45 instead of 1.21 |
| Bump, *p* = 6 | two red ones near the top. Two, one or no blue ones on the slope, because they can leave over the edge |
| Torus, *p* = 6, ratio 1.5 | 9 to 11 pairs |
| Torus, *p* = 2, ratio 1.5 | 2, 3 or 4 pairs, with the energies 6.8, 8.3 and 10.1 |
| Ring with rods that are free at the hole, 0.35 | in 6 of 10 one half is left outside, in 4 none |
| Surface with two holes, *p* = 6 | the sum is −2, but more pairs than needed stay |

## What the guides say

`tests/physics.mjs` uses the settings of the 96 buttons in the guides. Some of the results:

| | |
|---|---|
| Sphere, energies for *p* = 1, 2, 3, 4, 6 | 13.9, 5.8, 3.5, 2.4, 1.4 |
| Bump, *p* = 6 | 0.54 with four defects, 0.65 without any |
| +1 of rods in a disc | falls apart, and the energy from 8.6 to 5.4 |
| Rods in a disc: *κ* = −0.7, 0, 0.7 | the halves stop at 0.22, 0.67, 0.93 of the radius |
| Half vortices with *Δ* = 0.3 at *T* = 0.1, 30 apart | gone after 600 to 2600 sweeps. Without a string they are still there after 4000 |
| Halves of a +1 with *Δ* = 0.3 | about 9 apart. The balance of string and repulsion gives 8 |
| The same with *Δ* = 0.1 | about 17 apart after 2000 sweeps, and still growing. The balance gives 29 |
| Sudden cooling, 192² points | about 70, 27, 11 pairs at the times 10, 40, 160, like ln(*t*)/*t* |
| Lattice of 64² sites | 0.3, 6, 19, 48, 154 pairs at *T* = 0.6, 0.8, 0.9, 1.0, 1.2 |
| Partners more than 3 sites apart, 64² sites | none at *T* = 0.8, about 4 pairs at 1.0, about 20 at 1.2 |
| Left after ten sweeps without heat, 64² sites | none from *T* = 0.8, 2 to 3 pairs from 1.0, 16 from 1.2 |

Some first versions of the texts were wrong, and the tests found it. For example, a pair does not simply get faster and faster, and halves on a weak string need much longer than one can wait. The texts were changed, not the tests.

The tests, and looking at the page, also found faults in the engine and in the page that are repaired:

- Clusters with a rule for when to stop made the stiffness wrong by 0.4%.
- With two energies, arrows that lie the wrong way round could never turn back.
- The core of a large charge was counted as several defects with different signs.
- The first message to the worker that measures the stiffness was lost, and the graph stayed empty.
- Colours for the direction had seams on surfaces where no zero can be chosen without a jump.

## Free vortices need time

A run on the page starts with all arrows parallel and moves site by site. Tight pairs are there after a few sweeps, but free vortices are not. At *T* = 1.2 it takes 300 to 1000 sweeps until their number does not change any more, and at *T* = 1 a few thousand. Single runs at *T* = 1 differ a lot. The guide asks to wait for 1000 sweeps, and says “a few” for *T* = 1.

## At *T* = 0 the lattice holds defects

Without heat, a defect has to climb over a small hill to get from one square to the next. Pairs that are 12 or more apart stay for ever, and after a sudden cooling to *T* = 0 about 25 pairs are left on 128² sites. With *T* = 0.2 there are at most 6 at the same time. This is a property of the lattice, and the guide says so. The smooth model does not have this problem at the sizes that were tried.

## The page

- `tests/page.mjs` runs the worker: all buttons of all guides, changes by hand and taking them back, saving and loading, what has to be refused, and the exact results that are drawn into the graphs. It also checks that a button always makes the same system, whatever was pressed before. The lines between partners are compared with all possible ways to join them, for up to seven pairs.
- `tests/whole.mjs` runs the whole page in Node, with a simple stand-in for a browser: every example, tab, slider, colour, start and tool, the lines between partners, the moment without heat, and all files. It also checks that no number that goes to a canvas or to the graphics card is missing. It knows nothing about layout and style.

In a real browser (the one in the Claude app, which is Chromium, on a Mac, December 2026) this was looked at by hand:

- every example, at its start or while it runs. No errors in the console;
- the tools for pairs, for moving, combing and stirring with the mouse. The loop was tried with mouse events made by a script;
- all seven tabs, and the light and the dark theme, not every example in both;
- windows that are 375 and 1440 pixels wide;
- saving and loading a scene: a smooth run goes on exactly as before. On the lattice the directions are the same, but the random numbers after that are others;
- time for each frame: 2 to 4 ms to draw, 0.4 to 8 ms to calculate at the usual speed. A frame has 16 ms at 60 frames per second. **The frame rate itself was not measured**, because the window was in the background, where browsers draw only a few frames;
- no picture or file was saved there.

## What was not tested

- **Published pictures of defects on bumps and tori** (Vitelli and Nelson 2004; Bowick, Nelson and Travesset 2004) were not compared in numbers. Where defects sit agrees with what they say.
- **The phases of the lattice with two energies.** At *Δ* = 0.2 there is order of arrows at *T* = 0.2, only of axes at 0.6, and none at 1. This fits to Lee and Grinstein (1985) and to Carpenter and Chalker (1989), but no transition temperature was measured for it.
- **Late times after a sudden cooling.** ln(*t*)/*t* fits as long as there are more than ten pairs. In a finite box that is not very long.
- **Real liquid crystals.** Their constants for splay and bend, their friction, and the flow that a moving defect makes are not here.
- Other browsers, real touch screens, and slow computers.
