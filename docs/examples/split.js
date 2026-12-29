const start = (symmetry, walls = 'across') => ({ 'system.symmetry': symmetry, 'system.walls': walls, 'system.start': 'one', 'system.charge': 'full' });

export default {
  id: 'split',
  label: 'A large charge falls apart',
  scene: { system: { surface: 'disc', symmetry: 2, grid: 64, walls: 'across', start: 'one', charge: 'full' }, method: { speed: 4 }, view: { graph: 'energy' } },
  guide: {
    intro: 'All rods point away from the middle, and there sits one defect of charge <b>+1</b>. The wall holds the rods, so the charge cannot leave. Press <b>Run</b>. The defect splits into two halves.',
    sections: [
      {
        title: 'Two halves are cheaper',
        body: [
          'A defect of charge <i>s</i> costs an energy like <i>s</i>². So two halves cost ½² + ½² = ½, and one whole costs 1. The halves also repel each other. The wall repels them too, and they stop at 0.67 of the radius.',
          'The energy falls from 8.6 to 5.4.',
        ],
        tries: [{ label: 'Rods again', set: start(2) }],
      },
      {
        title: 'Into as many as possible',
        body: ['Three arms make three thirds, crosses four quarters, and stars six sixths. The more there are, the closer they go to the wall: 0.80, 0.85 and 0.90 of the radius.'],
        tries: [{ label: 'Three arms', set: start(3) }, { label: 'Crosses', set: start(4) }, { label: 'Six arms', set: start(6) }],
      },
      { title: 'Arrows cannot do it', body: ['For arrows, +1 is the smallest charge. Nothing happens.'], tries: [{ label: 'Arrows', set: start(1) }] },
      { title: 'Without a hold', body: ['If the rods are free at the wall, it pulls the halves instead of pushing them. They leave, and nothing is left.'], tries: [{ label: 'Free wall', set: start(2, 'free') }] },
    ],
    references: ['mermin1979', 'duclos2017'],
  },
};
