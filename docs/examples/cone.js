const cut = (part, symmetry = 6, walls = 'across', seed = 2) => ({ 'system.surface': 'cone', 'system.cone': part, 'system.symmetry': symmetry, 'system.walls': walls, 'system.start': 'random', 'system.seed': seed });

export default {
  id: 'cone',
  label: 'The tip of a cone',
  scene: { system: { surface: 'cone', cone: 0.1667, symmetry: 6, grid: 64, walls: 'across', start: 'random', seed: 2 }, method: { speed: 20 } },
  guide: {
    intro: 'Cut a sixth out of a paper disc and glue the edges together. You get a cone. It is flat everywhere except at the tip. The wall holds the directions, so the charges add up to +1: six defects of +⅙. Press <b>Run</b>.',
    sections: [
      {
        title: 'One goes to the tip',
        body: ['Five defects sit in a ring, and one is at the tip. Look at the stars around it: they fit together without any strain. The cut took away 60°, and this is just the angle by which a star can turn and look the same.'],
        tries: [{ label: 'A sixth cut out', set: cut(0.1667) }, { label: 'Nothing cut out', set: cut(0) }],
      },
      {
        title: 'More paper, more defects',
        body: ['With a third cut out, the tip holds two, and with a half three. Without a cut, all six are in the ring, at 0.90 of the radius.'],
        tries: [{ label: 'A third', set: cut(0.3333) }, { label: 'A half', set: cut(0.5) }],
      },
      {
        title: 'Rods and crosses',
        body: ['For crosses the right cut is a quarter, and for rods it is a half. Then one defect at the tip fits.'],
        tries: [{ label: 'Crosses, a quarter', set: cut(0.25, 4) }, { label: 'Rods, a half', set: cut(0.5, 2) }],
      },
      {
        title: 'The tip does not let go',
        body: ['Now the directions are free at the edge, and defects can leave. On a flat disc all of them go. On the cone, one stays at the tip. For stars and a sixth, almost no energy is left: about 0.06.'],
        tries: [{ label: 'Free edge', set: cut(0.1667, 6, 'free') }, { label: 'Free edge, flat', set: cut(0, 6, 'free') }],
      },
      { title: 'Sometimes it misses', body: ['In about one of ten runs, all six are in the ring first. They hold each other there, and the tip stays empty. This costs more energy, 1.45 instead of 1.20, but the state cannot climb over the hill in between. Try to help with the key M.'], tries: [{ label: 'A start that misses', set: cut(0.1667, 6, 'across', 4) }] },
    ],
    references: ['vafa2022'],
  },
};
