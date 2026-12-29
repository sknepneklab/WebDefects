const at = (temperature, more = {}) => ({ set: { 'lattice.temperature': temperature, 'lattice.moves': 'local', 'view.colour': 'plain', 'view.graph': 'stiffness', ...more } });
const order = { 'view.colour': 'angle', 'view.graph': 'correlation' };

export default {
  id: 'heat',
  label: 'The Kosterlitz–Thouless transition',
  scene: {
    system: { model: 'lattice', symmetry: 1, grid: 64, start: 'aligned' }, lattice: { temperature: 0.8 }, method: { speed: 2 },
    view: { colour: 'plain', partners: true, labels: false, graph: 'stiffness' },
  },
  guide: {
    intro: 'Arrows on a lattice, at a temperature <i>T</i>. Their defects have the charges +1 and −1 and are called <b>vortices</b>. In the cold, vortices only come in <b>tight pairs</b>. In the heat, pairs break up, and there are <b>free vortices</b>. In between there is a sharp transition. Press <b>Run</b>, and change the temperature.',
    control: 'temperature',
    sections: [
      {
        title: '1. Look at the pairs',
        body: ['Each red vortex is joined to a blue one, so that all lines together are as short as possible. A line is orange if the two are more than 3 sites apart.'],
        tries: [{ label: 'Cold: T = 0.6', ...at(0.6) }, { label: 'Below the transition: T = 0.8', ...at(0.8) }, { label: 'Above it: T = 1', ...at(1) }, { label: 'Hot: T = 1.2', ...at(1.2) }],
        list: [
          '<b>0.6</b>: now and then a pair comes up, and it is gone at once.',
          '<b>0.8</b>: about 6 pairs. Nearly all partners are right next to each other. Seen from far away, such a pair has no charge, so it does no harm.',
          '<b>1</b>: about 50 pairs, and some lines are orange.',
          '<b>1.2</b>: about 150 pairs. Around 20 of them have an orange line.',
        ],
      },
      {
        title: '2. Which vortices are free?',
        body: ['In a crowd this is hard to see. So take the heat away for ten sweeps. Partners that are close meet at once and are gone. What is left had no partner nearby: these vortices were <b>free</b>.', 'Free vortices need time to come. So after a change of the temperature, first let it run for about 1000 sweeps. The time is at the bottom of the page.'],
        tries: [{ label: 'Take the heat away', run: (app) => app.cool(), start: null }],
        list: [
          'From <b>0.8</b>, nothing is left.',
          'From <b>1</b>, only a few of 50 pairs are left, and sometimes none. So close to the transition, free vortices are rare.',
          'From <b>1.2</b>, about 16 of 150 are left.',
          'Key <b>U</b> brings the picture before it back, and <b>Run</b> turns the heat on again.',
        ],
      },
      {
        title: '3. Why is the transition sharp?',
        body: ['Think of one single vortex in a box with <i>L</i> × <i>L</i> sites. It costs energy, but it can sit at <i>L</i>² places, and this is entropy:'],
        equation: 'energy ≈ π<i>J</i> ln <i>L</i><br>entropy ≈ ln <i>L</i>² = 2 ln <i>L</i><br><b>energy − <i>T</i> × entropy ≈ (π<i>J</i> − 2<i>T</i>) ln <i>L</i></b>',
        more: ['Both grow like ln <i>L</i>, so only the bracket counts:'],
        list: [
          'If 2<i>T</i> is <b>less</b> than π<i>J</i>, a free vortex costs more and more in a larger box. So there are none.',
          'If 2<i>T</i> is <b>more</b> than π<i>J</i>, free vortices are a gain. They come by themselves.',
        ],
      },
      {
        title: '4. The dashed line in the graph',
        body: [
          'This gives <i>T</i> = π<i>J</i>/2 = 1.57, which is too high. Heat makes the arrows swing and puts in small pairs, and both make the lattice <b>softer</b>. So take the real stiffness instead of <i>J</i>. The graph measures it: it is the cost of turning one side of the box against the other.',
        ],
        equation: 'π × stiffness = 2<i>T</i>, or<br><b>stiffness = 2<i>T</i>/π</b>',
        more: [
          'This is the <b>dashed line</b>. Above it, pairs hold together. Below it, they break up, and free vortices take away all stiffness. So in a very large lattice, the stiffness is never between the line and 0. At <b><i>T</i> = 0.893 <i>J</i></b> it <b>jumps</b> from one to the other.',
          'A small lattice cannot jump, but the fall is steeper for more sites. The curves cross the line at 0.94 for 16 × 16 sites, at 0.92 for 32 × 32 and at 0.916 for 64 × 64. They come closer to 0.893 only very slowly.',
        ],
        tries: [{ label: 'Close to it: T = 0.9', ...at(0.9) }],
      },
      {
        title: '5. What happens to the order?',
        body: ['Now the colours show the directions, and the graph shows how well two arrows agree if they are some distance apart.'],
        tries: [{ label: 'Order in the cold: T = 0.6', ...at(0.6, order) }, { label: 'Order in the heat: T = 1.2', ...at(1.2, order) }],
        list: [
          '<b>Below</b> the transition, large areas have similar colours. The agreement falls slowly, like a power of the distance: a straight line in this graph.',
          '<b>Above</b> it, there are only small patches, and the agreement is soon gone.',
        ],
        more: ['In two dimensions, arrows that are very far apart never agree, at any temperature above 0. So this transition is not the end of a true order, as in a magnet in three dimensions. It is the point at which <b>vortices become free</b>.'],
      },
      {
        title: 'Faster, but not in time',
        body: ['Near the transition, moves site by site take long to forget the start. Cluster moves turn whole groups at once. They give the right averages quickly, but what you see is then not a motion.'],
        tries: [{ label: 'With clusters', ...at(0.9, { 'lattice.moves': 'clusters' }) }, { label: 'One by one', ...at(0.9) }],
      },
    ],
    references: ['kosterlitz1973', 'nelson1977', 'hasenbusch2005', 'wolff1989', 'weber1988'],
  },
};
