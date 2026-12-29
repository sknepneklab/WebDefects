const disc = (walls, symmetry = 2) => ({ 'system.surface': 'disc', 'system.walls': walls, 'system.symmetry': symmetry, 'system.start': 'random', 'system.seed': 1 });
const ring = (hole, inner, symmetry = 2, seed = 1) => ({ 'system.surface': 'ring', 'system.ring': hole, 'system.walls': 'along', 'system.inner': inner, 'system.symmetry': symmetry, 'system.start': 'random', 'system.seed': seed });

export default {
  id: 'walls',
  label: 'Walls that ask for defects',
  scene: { system: { surface: 'disc', symmetry: 2, grid: 64, walls: 'along', start: 'random', seed: 1 }, method: { speed: 20 } },
  guide: {
    intro: 'A flat disc has no curvature. But its wall wants the rods to lie along it, and so the rods turn once as you walk around. This asks for a charge of <b>+1</b> inside. Press <b>Run</b>.',
    sections: [
      {
        title: 'Along or across',
        body: ['Two halves are left. It does not matter if the rods lie along the wall or stand across it: in both cases they turn once. If they are free, nothing asks for defects, and all of them leave.', 'Long cells in a round dish do this, too. Duclos and others saw two defects of +½ at such places.'],
        tries: [{ label: 'Along the wall', set: disc('along') }, { label: 'Across the wall', set: disc('across') }, { label: 'Free', set: disc('free') }],
      },
      {
        title: 'Cut a hole',
        body: ['In a ring with rods along both walls, no defect is needed. The rods just go around.', 'If the rods are free at the hole, the hole can take up charge. Here a hole of 0.35 of the radius takes one half, and one is left. With another start it takes both. That is better, but the last half does not find the way by itself. A small hole of 0.15 is hardly noticed, and both halves stay outside.'],
        tries: [{ label: 'Along both walls', set: ring(0.35, 'along') }, { label: 'Free at the hole', set: ring(0.35, 'free') }, { label: 'Free at the hole, another start', set: ring(0.35, 'free', 2, 5) }, { label: 'Free at a small hole', set: ring(0.15, 'free') }],
      },
      {
        title: 'Six arms in a ring',
        body: ['With stars along both walls, the charges add up to 0 as well. But now there are six red defects near the outer wall and six blue ones near the hole. Between them, the stars do not turn at all. To turn once around would cost the energy 3.3, and the twelve small defects cost only 2.4.'],
        tries: [{ label: 'Six arms, along both', set: ring(0.35, 'along', 6) }],
      },
    ],
    references: ['duclos2017'],
  },
};
