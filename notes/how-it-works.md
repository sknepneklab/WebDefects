# How it works

At each point of a surface there is a direction: an arrow, a rod, a cross. Neighbours want to agree. Where they cannot, there is a defect. The page has two models for this, one without temperature and one with it. Nothing here is active, and there is no flow.

## Directions and charges

- *p* says when a direction looks the same again: after a turn by 360°/*p*. Arrows have *p* = 1, rods 2, three arms 3, crosses 4, six arms 6.
- The engine works with the phase *φ* = *pθ*, where *θ* is the direction. For *φ*, only full turns count.
- Around a defect, *φ* makes a whole number of turns, and *θ* makes 1/*p* of them. So all charges are multiples of 1/*p*.

**On a flat surface, *p* is gone.** With *φ* as the variable, the energy −*J* cos *p*(*θ* − *θ*′) is the XY model for every *p*. Defects move in the same way, and the transition is at the same temperature. What makes a difference is shown in the examples:

1. **Curvature.** A direction that is carried around a loop comes back turned by the curvature inside. This is a turn of *θ*, not of *φ*, so *p* comes back into the equations.
2. **Large charges.** +1 is the smallest charge for arrows. For rods it can fall apart into two halves.
3. **Splay and bend.** For *p* = 1 and 2 they can cost different energies. For *p* > 2 the lowest order of the energy has only one constant.
4. **Two energies at once.** A lattice with a part for arrows and a part for rods has halves that are tied together by a string.

## The smooth model

*ψ* = *S* exp(i*pθ*). *S* is 1 where the direction is clear and 0 in the middle of a defect. The energy is

*F* = ½*K*/*p*² ∫ |∇*ψ*|² + (1 − |*ψ*|²)² / 2*ξ*²

and *ψ* slides straight down its slope: ∂*ψ*/∂*t* = ∇²*ψ* + (1 − |*ψ*|²) *ψ*/*ξ*². There is no noise, so the energy never grows.

- **Units.** The distance between two neighbouring points, *K*, and the friction are 1. A surface with more points is larger, not finer. Where *S* = 1, the energy is ½*K*|∇*θ*|² for every *p*.
- **Splay and bend** cost *K*(1 − *κ*) and *K*(1 + *κ*). This takes one more term. It is of third order in *ψ* for rods and of fourth order for arrows. The page allows |*κ*| ≤ 0.8.
- **Walls** are free, or hold the directions along the wall or across it.

### Surfaces

Every surface is a net of triangles.

- The periodic box has equal triangles. The sphere is an icosahedron with cut sides, and the ellipsoid is a stretched one. Disc, ring, torus, bump and cone are made of rings around an axis.
- The surface with two holes is where a function of *x*, *y*, *z* is zero. It is cut out of small cubes, and then edges are cut, removed and turned until the triangles are good.
- The tip of the cone is a little round. Its curvature is spread over a few triangles.

### Carrying a direction from one point to the next

This follows Knöppel, Crane, Pinkall and Schröder (2013).

- Each point has its own zero for angles. The angles between the edges around a point are stretched until they add up to 360°.
- Each edge knows by how much a direction has to be turned to get from the frame at one end to the frame at the other.
- Around a triangle, these turns add up to the curvature in it. All triangles together give 360° times the Euler characteristic, exactly.
- The charge of a triangle is counted from the turns of *φ* along its sides and the curvature inside. **So the sum of all charges is the Euler characteristic at every moment, by construction.** It does not have to be watched or repaired.
- The energy of an edge has the usual weight, half the sum of the cotangents of the two angles opposite to it.
- On surfaces seen from above, 0° points to the right. On a torus it points around the hole. On a sphere no such rule exists, because it would be a field of arrows without defects. That is why the page has no colours for the direction there.

**Only the curvature within the surface acts on the directions.** Real rods on a tube may also prefer to lie along its axis, because bending in space costs energy. This coupling to the extrinsic curvature is not in the model.

### Steps

Simple steps in time (Euler), as long as is safe for the surface: 0.10 to 0.18. The steps never depend on the clock of the computer, so the same settings always give the same run.

### How defects are counted

- A triangle with a charge is a defect. Its place is where *ψ* is zero in this triangle.
- Defects that are closer than 1.6 *ξ* are counted as one, with the sum of their charges. This is for the core of a large charge, which has several triangles. A positive and a negative one that are about to meet stay two.

## The lattice

A square lattice without edges, with the energy

*E* = −*J* Σ [ *Δ* cos(*θ* − *θ*′) + (1 − *Δ*) cos 2(*θ* − *θ*′) ]

With *Δ* = 1 this is the XY model. With one energy, *p* only says how the state is drawn, and “One model, four pictures” draws the same state four times.

- **What moves on screen are steps of Metropolis**: each site in turn tries a new direction. This is not a real motion of a material, but it is local: a defect can only move from one square to the next. One sweep is one try for each site.
- With two energies, each site also tries to turn around, by 180°. Without this, arrows that lie the wrong way round could never get back at a low temperature, and half of all bonds would stay lines after a sudden cooling.
- At *T* = 0 each site turns to where its energy is lowest.
- **Clusters** (Wolff 1989) turn large groups of sites at once. This is good for averages and wrong as a motion. They are used for the graph “Stiffness and temperature”, and on screen only if “With clusters” is chosen.
- **Stiffness** is the helicity modulus: how much the free energy grows if the directions are slowly turned across the box. It is measured in the background for 16², 32² and 64² sites.

### Which vortices are free?

The page has two ways to show this. Neither is a strict definition, because in a crowd nobody can say who belongs to whom.

- **Lines between partners.** Each positive defect is joined to a negative one, so that the sum of all distances is as small as possible (the Hungarian method). A line is orange if the two are more than 3 sites apart.
- **A moment without heat.** Ten sweeps at *T* = 0 let the swings of the arrows and all tight pairs disappear. Defects without a partner nearby are left. The temperature itself does not change, so the next run is warm again.

The dashed line in the graph is the argument of Kosterlitz and Thouless for one single vortex, (π*J* − 2*T*) ln *L*, with the measured stiffness in place of *J*. The thin step at 0.893 is what an infinite lattice does.

### Clusters and averages

The number of clusters for each sweep is fixed at four. At first the engine stopped when enough sites had turned. That sounds harmless, but it prefers states with large clusters, and the stiffness was wrong by 0.4%.

## Changes by hand

- **A new pair:** the phase has to jump by a full turn along a line from one defect to the other. The engine finds the smoothest change of *φ* with this jump, and adds it. So the new defects do not disturb the directions more than they have to.
- **Moving a defect** puts in a pair that takes it away here and makes it there.
- **A single defect** is possible if there is a free wall. The jump then ends at the wall.
- **The loop** follows edges of the net. It adds up the turns of the direction along them, and the curvature inside.

## The page

- The engine is C++, compiled to WebAssembly. It runs in a worker, so the page never waits for it.
- Only one frame at a time is on its way. While the page draws it, the worker is already busy with the next one.
- Another worker measures the stiffness.
- The surface, the marks and the balls are drawn with WebGL 2. Lines on top, labels and graphs are drawn on a canvas.
- The page is plain JavaScript modules. There is no framework and no build step.
