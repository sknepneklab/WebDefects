const on = (symmetry, seed = 1) => ({ 'system.surface': 'sphere', 'system.symmetry': symmetry, 'system.seed': seed, 'system.start': 'random' });

export default {
  id: 'sphere',
  label: 'Nobody can comb a sphere',
  scene: { system: { surface: 'sphere', symmetry: 2, grid: 48, start: 'random', seed: 1 }, method: { speed: 30 }, view: { graph: 'angles' } },
  guide: {
    intro: 'Rods on a sphere cannot all agree. The charges always add up to <b>+2</b>, so with rods there are at least four defects of +½. Press <b>Run</b> and see where they go.',
    sections: [
      {
        title: 'Rods: a tetrahedron',
        body: ['At first there are hundreds of defects. Red and blue ones meet and vanish, until only four red ones are left. They repel each other and get as far apart as they can: to the corners of a tetrahedron, with 109.5° between any two. The graph compares all angles with this.'],
        tries: [{ label: 'Rods again', set: on(2) }],
      },
      {
        title: 'Other shapes',
        list: [
          '<b>Arrows</b>: two defects of +1, at opposite ends. This is the hair on a coconut.',
          '<b>Three arms</b>: six of +⅓, an octahedron.',
          '<b>Crosses</b>: eight of +¼. The best place is <b>not</b> a cube, but a cube with one side twisted by 45°. This way they are farther apart.',
          '<b>Six arms</b>: twelve of +⅙, an icosahedron. A football has its 12 pentagons there.',
        ],
        tries: [{ label: 'Arrows', set: on(1) }, { label: 'Three arms', set: on(3) }, { label: 'Crosses', set: on(4) }, { label: 'Six arms', set: on(6) }],
      },
      {
        title: 'Many small charges are cheap',
        body: ['In units of <i>K</i>, the final energy is 13.9 with arrows, 5.8 with rods, 3.5 with three arms, 2.4 with crosses and 1.4 with six arms. A charge <i>s</i> costs about <i>s</i>², so it is better to have many small ones.'],
      },
      {
        title: 'Not every run is perfect',
        body: ['The state only slides downhill. With crosses it now and then ends in a valley that is not the deepest one. With another random start, eight crosses end here in an arrangement with a slightly higher energy. Shake it (K), or move one defect (M), and look if it finds the twisted cube.'],
        tries: [{ label: 'Crosses that get stuck', set: on(4, 10) }],
      },
      {
        title: 'A chemist’s idea',
        body: ['The tetrahedron made people think of carbon. If one could cover small balls with rods and fix a chemical link to each defect, the balls would have four bonds, as carbon has. David Nelson proposed this in 2002.'],
      },
    ],
    references: ['lubensky1992', 'nelson2002', 'shin2008', 'turner2010'],
  },
};
