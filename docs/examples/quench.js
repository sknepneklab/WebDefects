const field = (symmetry, seed = 1) => ({ 'system.model': 'field', 'system.surface': 'box', 'system.grid': 192, 'system.symmetry': symmetry, 'system.seed': seed, 'system.start': 'random', 'method.speed': 4, 'view.graph': 'coarsening' });
const lattice = (temperature) => ({ 'system.model': 'lattice', 'system.grid': 128, 'system.symmetry': 1, 'system.start': 'random', 'system.seed': 1, 'lattice.temperature': temperature, 'lattice.moves': 'local', 'method.speed': 4, 'view.graph': 'coarsening' });

export default {
  id: 'quench',
  label: 'From disorder to order',
  scene: { system: { surface: 'box', symmetry: 2, grid: 192, start: 'random', seed: 1 }, method: { speed: 4 }, view: { graph: 'coarsening' } },
  guide: {
    intro: 'In the beginning all directions are random, as after a sudden cooling. Press <b>Run</b>. Neighbours agree at once, but far away they agree on something else. Where the regions meet, defects are left.',
    sections: [
      {
        title: 'Slower and slower',
        body: [
          'Defects meet and vanish. The fewer there are, the farther they are apart, and the longer it takes. In this box there are about 70 pairs at the time 10, about 27 at 40, and about 11 at 160.',
          'If only the pull counted, the number would fall like 1/<i>t</i>. But friction grows slowly with the distance, as in the example with one pair. So the law for late times is ln(<i>t</i>)/<i>t</i>. This is the dashed line in the graph.',
        ],
        tries: [{ label: 'Rods', set: field(2) }, { label: 'Another start', set: field(2, 2) }, { label: 'Crossed polarisers', set: { 'view.colour': 'polarisers' }, start: null }],
      },
      { title: 'Arrows and stars', body: ['With the same random numbers, arrows and stars have the same number of defects at every moment. On a flat surface they are the same model.'], tries: [{ label: 'Arrows', set: field(1) }, { label: 'Six arms', set: field(6) }] },
      {
        title: 'Too cold to get ordered',
        body: ['On a lattice without temperature, most defects get caught. After 5000 sweeps there are still about 25 pairs. At <i>T</i> = 0.2 they can move, and only a few are left.'],
        tries: [{ label: 'Lattice, T = 0', set: lattice(0) }, { label: 'Lattice, T = 0.2', set: lattice(0.2) }],
      },
    ],
    references: ['yurke1993', 'bray1994', 'bray2000'],
  },
};
