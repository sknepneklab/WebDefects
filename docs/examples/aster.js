const one = (contrast, turn = 45) => ({ 'system.symmetry': 1, 'system.walls': 'free', 'system.start': 'one', 'system.charge': 'full', 'system.turn': turn, 'field.contrast': contrast, 'method.speed': 6 });
const rods = (contrast) => ({ 'system.symmetry': 2, 'system.walls': 'along', 'system.start': 'random', 'system.seed': 1, 'field.contrast': contrast, 'method.speed': 20 });

export default {
  id: 'aster',
  label: 'Aster, vortex and spiral',
  scene: { system: { surface: 'disc', symmetry: 1, grid: 64, start: 'one', charge: 'full', turn: 45 }, field: { contrast: 0 }, method: { speed: 6 }, view: { graph: 'energy' } },
  guide: {
    intro: 'Three pictures have the same charge +1. In an <b>aster</b> all arrows point away from the middle. In a <b>vortex</b> they go around it. This one is in between: a <b>spiral</b>. Topology does not tell them apart, but energy can.',
    sections: [
      {
        title: 'Splay and bend',
        body: [
          'Arrows that spread, as in an aster, have <b>splay</b>. Arrows that follow a curve, as in a vortex, have <b>bend</b>. If both cost the same, all three pictures have the same energy, and the spiral stays as it is.',
          'Now make bend expensive, and the spiral opens to an aster. Make splay expensive, and it closes to a vortex.',
        ],
        tries: [{ label: 'Both cost the same', set: one(0) }, { label: 'Bend is expensive', set: one(0.6) }, { label: 'Splay is expensive', set: one(-0.6) }],
      },
      {
        title: 'Rods in a dish',
        body: [
          'Rods lie along the wall of a disc, and two halves are left. How far are they apart? If both cost the same, they stop at 0.67 of the radius.',
          'With expensive <b>splay</b>, the rods like to go around in circles, and the two come close together, at 0.22. With expensive <b>bend</b>, the rods like to be straight. The two go to the wall, to 0.93.',
        ],
        tries: [{ label: 'Rods, both the same', set: rods(0) }, { label: 'Rods, splay is expensive', set: rods(-0.7) }, { label: 'Rods, bend is expensive', set: rods(0.7) }],
      },
      {
        title: 'Only for one and two',
        body: [
          'With three or more arms, there is no difference between splay and bend: when one arm spreads, another one bends. So there is only one constant.',
          'For rods there is a surprise, too. The simplest energy, with only squares of the slope of <i>ψ</i>, gives the same cost for both. A difference needs a term of higher order. The engine has one.',
        ],
      },
    ],
    references: ['lubensky1992', 'duclos2017'],
  },
};
