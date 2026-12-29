const on = (surface, symmetry = 2) => ({ 'system.surface': surface, 'system.symmetry': symmetry, 'system.start': 'random' });

export default {
  id: 'holes',
  label: 'Defects count holes',
  scene: { system: { surface: 'pretzel', symmetry: 2, grid: 64, start: 'random', seed: 1 }, method: { speed: 20 }, view: { graph: 'defects' } },
  guide: {
    intro: 'This surface has two holes. Press <b>Run</b>. Red and blue defects vanish in pairs, but blue ones are left. Whatever you do, the charges add up to <b>−2</b>.',
    sections: [
      {
        title: 'The rule',
        body: [
          'For a closed surface with <i>g</i> holes, the sum of all charges is <b>2 − 2<i>g</i></b>. This number is called the Euler characteristic. A sphere has 2, a ring 0, and this surface −2. It does not matter if there are arrows, rods or stars, and it does not matter how the surface is bent.',
          'Look at the total charge in the bar at the bottom. It is the same in every moment, also at the very start, when there are about a thousand defects of each kind.',
        ],
        tries: [{ label: 'Two holes', set: on('pretzel') }, { label: 'One hole', set: on('torus') }, { label: 'No hole', set: on('sphere') }, { label: 'No hole, but long', set: { ...on('ellipsoid'), 'system.ellipsoid': 3 } }],
      },
      {
        title: 'Where it comes from',
        body: [
          'Walk in a loop on a curved surface and carry a pencil along without turning it. Back at the start, it points somewhere else. The angle is the <b>curvature</b> inside the loop. On a sphere, all curvature together is 720°, or two full turns. On a surface with two holes it is minus two full turns.',
          'Draw a loop on the surface (key L). The page tells you both parts: how the direction turns along the loop, and what the curvature adds.',
        ],
      },
      {
        title: 'Arrows and stars',
        body: ['With arrows, two blue defects of −1 are enough. With stars, −2 means twelve more blue ones than red ones. There can be more of both: they sit where the surface is curved. This is the next example.'],
        tries: [{ label: 'Arrows', set: on('pretzel', 1) }, { label: 'Six arms', set: on('pretzel', 6) }],
      },
      { title: 'Try to break it', body: ['Stir (key E), comb (key C), put in defects (key D). The sum does not change. A single defect cannot be put in, because there is no edge.'] },
    ],
    references: ['bowick2009', 'turner2010'],
  },
};
