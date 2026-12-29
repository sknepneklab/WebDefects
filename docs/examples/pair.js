const apart = (distance, symmetry = 2) => ({ 'system.model': 'field', 'system.surface': 'box', 'system.grid': 96, 'system.start': 'pair', 'system.symmetry': symmetry, 'system.distance': distance });
const lattice = (temperature) => ({ 'system.model': 'lattice', 'system.grid': 64, 'system.start': 'pair', 'system.distance': 16, 'system.symmetry': 1, 'lattice.temperature': temperature, 'lattice.moves': 'local', 'method.speed': 4, 'view.graph': 'distance' });

export default {
  id: 'pair',
  label: 'Attraction and annihilation',
  scene: { system: { surface: 'box', symmetry: 2, grid: 96, start: 'pair', distance: 30 }, method: { speed: 4 }, view: { graph: 'distance' } },
  guide: {
    intro: 'Two defects with opposite charges sit at a distance of 30. All rods between and around them are a bit bent, and that costs energy. If the defects come closer, fewer rods are bent.',
    sections: [
      {
        title: 'They meet',
        body: [
          'Press <b>Run</b>. The two move towards each other and are gone at a time of about 215. They are fastest at the very end. The graph shows the square of their distance.',
          'The force is like 1/<i>r</i>. With a constant friction, the graph would be a straight line, and half the distance would take a quarter of the time. From 15 it takes about 39, which is less than a fifth. The reason: a defect moves by turning the rods around it. In a larger pair, and after a longer way, more rods have to turn. So friction grows, but only slowly, like a logarithm. This is also why the graph is steep in the beginning and then gets flatter.',
        ],
        tries: [{ label: 'From 30', set: { ...apart(30), 'view.graph': 'distance' } }, { label: 'From 15', set: { ...apart(15), 'view.graph': 'distance' } }],
      },
      {
        title: 'The energy is a logarithm',
        body: [
          'Two charges +<i>s</i> and −<i>s</i> that rest at a distance <i>r</i> have the energy 2π<i>K s</i>² ln <i>r</i>, plus a constant. This is the same as for two charged wires. In the graph, <i>r</i> has a logarithmic axis, so the law is a straight line.',
          'The measured points fall a bit less steeply. This pair does not rest: far away, the rods still point as if the defects were where they have been before. And near the end the cores touch, and the law stops to hold.',
        ],
        tries: [{ label: 'Energy and distance', set: { ...apart(30), 'view.graph': 'attraction' } }],
      },
      {
        title: 'Arrows and stars do the same',
        body: ['Change the rods into arrows or stars. The defects meet at exactly the same time. Only the energy is different: with <i>s</i> = ⅙ it is 36 times smaller than with <i>s</i> = 1. The next example explains why.'],
        tries: [{ label: 'Arrows', set: { ...apart(30, 1), 'view.graph': 'distance' } }, { label: 'Six arms', set: { ...apart(30, 6), 'view.graph': 'distance' } }],
      },
      {
        title: 'Equal charges repel',
        body: ['Two equal charges push each other away. In a box without edges this is not possible, because the charges have to add up to 0. So here is a disc, and the rods are free at its edge. The two leave the disc, and all rods agree.'],
        tries: [{ label: 'Two equal ones', set: { 'system.model': 'field', 'system.surface': 'disc', 'system.symmetry': 2, 'system.walls': 'free', 'system.grid': 64, 'system.start': 'twins', 'system.distance': 12, 'view.graph': 'distance' } }],
      },
      {
        title: 'Caught by the lattice',
        body: [
          'Now each point is a site of a square lattice. To move by one site, a defect has to get over a small hill of energy. Without temperature it cannot do this if the pull is too weak: at a distance of 16, the pair stays for ever.',
          'A little heat is enough to get over the hills. At <i>T</i> = 0.2 the pair is gone after some hundred sweeps.',
        ],
        tries: [{ label: 'Lattice, T = 0', set: lattice(0) }, { label: 'Lattice, T = 0.2', set: lattice(0.2) }],
      },
    ],
    references: ['kosterlitz1973', 'yurke1993', 'turner2010'],
  },
};
