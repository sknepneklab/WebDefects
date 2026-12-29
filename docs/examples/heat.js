const at = (temperature, more = {}) => ({ set: { 'lattice.temperature': temperature, ...more } });

export default {
  id: 'heat',
  label: 'Heat sets defects free',
  scene: { system: { model: 'lattice', symmetry: 1, grid: 64, start: 'aligned' }, lattice: { temperature: 0.6 }, method: { speed: 3 }, view: { graph: 'stiffness' } },
  guide: {
    intro: 'Arrows on a lattice, at a temperature. Heat makes them swing, and now and then it makes a pair of defects. Press <b>Run</b>, and change the temperature.',
    sections: [
      {
        title: 'Bound pairs',
        body: ['At <i>T</i> = 0.6 a pair comes up now and then, and is gone at once. At 0.8 there are about 6 pairs in this box, and most are very close together. Seen from far away, such a pair has no charge, so it does no harm. At 1.2 there are about 150, and nobody can say who belongs to whom.'],
        tries: [{ label: 'T = 0.6', ...at(0.6) }, { label: 'T = 0.8', ...at(0.8) }, { label: 'T = 1.2', ...at(1.2) }],
      },
      {
        title: 'Why there is a sharp temperature',
        body: [
          'A single vortex costs the energy π<i>J</i> ln <i>L</i> in a box of size <i>L</i>. But it can be at about <i>L</i>² places, and this gives it the entropy 2 ln <i>L</i>. Both grow in the same way! The entropy wins if <i>T</i> is above π<i>J</i>/2. Then vortices are free.',
          'This was the idea of Kosterlitz and Thouless. The real temperature is lower, <b>0.893</b> <i>J</i>, because swings and small pairs make the lattice softer.',
        ],
      },
      {
        title: 'The jump',
        body: [
          'The <b>stiffness</b> says how much energy it costs to turn one side of the box against the other. The graph measures it for three small lattices, in the background, and gets better while you wait. The dashed line is 2<i>T</i>/π. Below it, pairs cannot hold together.',
          'So an infinite lattice loses its stiffness in one jump, from the line to 0. A small one does it gradually. With 16 sites on a side it crosses the line at 0.94, with 32 at 0.92, and with 64 at 0.916. To 0.893 it is still a long way, because this goes like one over the square of a logarithm.',
        ],
        tries: [{ label: 'Stiffness', set: { 'view.graph': 'stiffness' }, start: null }, { label: 'How far directions agree', set: { 'view.graph': 'correlation' }, start: true }],
      },
      {
        title: 'Order that is not quite there',
        body: ['Below the transition, the agreement gets weaker with the distance, but only as a power law: a straight line in the second graph. Above it, it falls off much faster. In two dimensions, there is no true order over long distances at any temperature above 0.'],
        tries: [{ label: 'T = 0.6', ...at(0.6, { 'view.graph': 'correlation' }) }, { label: 'T = 1.2', ...at(1.2, { 'view.graph': 'correlation' }) }],
      },
      {
        title: 'Faster, but not in time',
        body: ['Near the transition, moves site by site take long to forget the start. Cluster moves turn whole groups at once. They give the right averages quickly, but what you see is then not a motion.'],
        tries: [{ label: 'With clusters', set: { 'lattice.temperature': 0.9, 'lattice.moves': 'clusters' } }, { label: 'One by one', set: { 'lattice.moves': 'local' } }],
      },
    ],
    references: ['kosterlitz1973', 'nelson1977', 'hasenbusch2005', 'wolff1989', 'weber1988'],
  },
};
