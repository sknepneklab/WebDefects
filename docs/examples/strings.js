const mix = (polar, temperature, start, more = {}) => ({ 'lattice.polar': polar, 'lattice.temperature': temperature, 'system.start': start, 'lattice.moves': 'local', ...more });
const pair = (distance, charge) => ({ 'system.distance': distance, 'system.charge': charge, 'view.graph': 'distance' });

export default {
  id: 'strings',
  label: 'Half vortices on a string',
  scene: { system: { model: 'mixed', symmetry: 1, grid: 96, start: 'pair', distance: 30, charge: 'small', seed: 1 }, lattice: { temperature: 0.1, polar: 0.3 }, method: { speed: 4 }, view: { graph: 'distance' } },
  guide: {
    intro: 'These are arrows, but they are a little bit like rods: neighbours are content if they are parallel, and nearly as content if they are opposite. Now a charge of <b>½</b> is possible for arrows. But then there has to be a line across which they turn around.',
    sections: [
      {
        title: 'The string pulls',
        body: [
          'Press <b>Run</b>. Each piece of the line costs energy, so the line pulls with the same force at every distance, like a rubber band. After some 1000 or 2000 sweeps it has pulled the two together.',
          'Without the part for arrows, there is no force from the line. Only the weak pull of the charges is left, and the pair is still there after 4000 sweeps.',
        ],
        tries: [{ label: 'With a string', set: mix(0.3, 0.1, 'pair', pair(30, 'small')) }, { label: 'Without cost', set: mix(0, 0.1, 'pair', pair(30, 'small')) }],
      },
      {
        title: 'A whole one falls apart, but not far',
        body: ['A charge +1 is now two halves with a string between them. The halves repel, and the string holds them together. So they stay at some distance from each other: about 9 here. With a string that costs only a third, they are about 17 apart after 2000 sweeps, and still not at rest.'],
        tries: [{ label: 'Whole ones', set: mix(0.3, 0.1, 'pair', { ...pair(40, 'full'), 'view.graph': 'none' }) }, { label: 'Whole ones, cheaper string', set: mix(0.1, 0.1, 'pair', { ...pair(40, 'full'), 'view.graph': 'none' }) }],
      },
      {
        title: 'Three kinds of order',
        body: ['Start from random directions. The part for arrows is now 0.2.'],
        list: [
          '<b>Cold</b>, <i>T</i> = 0.2: regions with opposite arrows grow, and the lines between them get shorter. In the end the arrows agree.',
          '<b>Warm</b>, <i>T</i> = 0.6: the lines stay everywhere, because heat makes new ones. There is no order of arrows. But the <b>axes</b> agree better and better: these arrows act as rods.',
          '<b>Hot</b>, <i>T</i> = 1: there are free half charges everywhere, and no order at all.',
        ],
        tries: [{ label: 'Cold', set: mix(0.2, 0.2, 'random', { 'view.graph': 'orders' }) }, { label: 'Warm', set: mix(0.2, 0.6, 'random', { 'view.graph': 'orders' }) }, { label: 'Hot', set: mix(0.2, 1, 'random', { 'view.graph': 'orders' }) }],
      },
      { title: 'How it moves', body: ['Here each site has two tries in a sweep. It can turn a little, or turn around at once. Real molecules may do this in another way, so the times have no deeper meaning. The states at the end do.'] },
    ],
    references: ['lee1985', 'carpenter1989'],
  },
};
