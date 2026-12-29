const bump = (height, start = 'random', symmetry = 6, seed = 1) => ({ 'system.surface': 'bump', 'system.walls': 'free', 'system.bump': height, 'system.start': start, 'system.symmetry': symmetry, 'system.charge': 'small', 'system.seed': seed, 'system.grid': 64, 'view.graph': start === 'one' ? 'none' : 'curvature' });
const torus = (symmetry, seed) => ({ 'system.surface': 'torus', 'system.torus': 1.5, 'system.start': 'random', 'system.symmetry': symmetry, 'system.seed': seed, 'system.grid': 64, 'view.graph': 'curvature' });
const egg = (height) => ({ 'system.surface': 'ellipsoid', 'system.ellipsoid': height, 'system.start': 'random', 'system.symmetry': 2, 'system.seed': 1, 'system.grid': 48, 'view.graph': 'curvature' });

export default {
  id: 'curvature',
  label: 'Defects go where it curves',
  scene: { system: { surface: 'bump', symmetry: 6, grid: 64, bump: 2, start: 'random', seed: 1 }, method: { speed: 20 }, view: { graph: 'curvature' } },
  guide: {
    intro: 'A bump in a flat plate. The edge is free, so nobody asks for defects here. Press <b>Run</b>. Most of them vanish, but four stay: two red ones near the top and two blue ones on the slope.',
    sections: [
      {
        title: 'Red likes a hill, blue likes a saddle',
        body: [
          'The top of the bump curves like a sphere (positive). Its slope, lower down, curves like a saddle (negative). On a curved surface, stars cannot be parallel everywhere. A red defect on the top makes up for the positive curvature, and a blue one for the negative.',
          'Is this really better than no defects? Start with directions that agree. This state has the energy 0.65, and it stays. The one with four defects has only 0.54. But to get there, a pair has to come out of nothing first, and that costs energy.',
          'With other random numbers, one or both of the blue ones can leave over the edge. Then the energy is still lower.',
        ],
        tries: [{ label: 'Random start', set: bump(2) }, { label: 'Start without defects', set: bump(2, 'aligned') }, { label: 'Show the curvature', set: { 'view.colour': 'curvature' }, start: null }, { label: 'Show the direction', set: { 'view.colour': 'angle' }, start: null }],
      },
      {
        title: 'A flat bump is not enough',
        body: ['With half the height, all defects vanish or leave. With rods, even the high bump ends without defects: a charge ½ costs more than the curvature gives back.'],
        tries: [{ label: 'Half as high', set: bump(1) }, { label: 'High, with rods', set: bump(2, 'random', 2) }],
      },
      {
        title: 'A trap',
        body: ['A single red defect on a flat disc is pulled out over the free edge. On top of a bump it stays. The curvature holds it.'],
        tries: [{ label: 'One on a bump', set: bump(1.5, 'one') }, { label: 'One on a flat disc', set: { 'system.surface': 'disc', 'system.walls': 'free', 'system.start': 'one', 'system.symmetry': 6, 'system.charge': 'small', 'system.grid': 32, 'view.graph': 'none' } }],
      },
      {
        title: 'A ring without need',
        body: [
          'The charges on a ring add up to 0, so it could do without defects. But the outside of a ring curves like a sphere, and the inside like a saddle. On this fat ring, stars end up with about ten red defects around the outside and as many blue ones around the hole.',
          'With rods there are fewer: two, three or four of each, as it happens. Two of each have the lowest energy of these.',
        ],
        tries: [{ label: 'Ring, six arms', set: torus(6, 1) }, { label: 'Ring, rods', set: torus(2, 2) }],
      },
      {
        title: 'An egg and a coin',
        body: ['On a long egg, the four defects of the rods go to the two ends, two at each end. On a flat one, all four sit at the rim. There the surface is curved most.'],
        tries: [{ label: 'Long egg', set: egg(3) }, { label: 'Flat egg', set: egg(0.4) }],
      },
      { title: 'What is left out', body: ['Here only the curvature <b>within</b> the surface counts, the one that an ant could measure. Real rods that lie on a tube may also prefer to go around it or along it. This model does not know about that.'] },
    ],
    references: ['vitelli2004', 'vitelliturner2004', 'bowick2004', 'turner2010'],
  },
};
