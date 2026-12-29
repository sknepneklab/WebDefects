const again = (start, temperature) => ({ 'system.start': start, 'lattice.temperature': temperature });

export default {
  id: 'same',
  label: 'One model, four pictures',
  scene: { system: { model: 'lattice', symmetry: 1, grid: 48, start: 'random', distance: 20, seed: 2 }, lattice: { temperature: 0.2 }, method: { speed: 1 }, view: { four: true } },
  guide: {
    intro: 'These are not four runs. It is <b>one</b> run, drawn four times: with arrows, rods, crosses and stars with six arms. Press <b>Run</b>. All defects are at the same places at the same times.',
    sections: [
      {
        title: 'Why this works',
        body: [
          'Neighbours have the energy −<i>J</i> cos <i>p</i>(<i>θ<sub>i</sub></i> − <i>θ<sub>j</sub></i>), where <i>p</i> is 1, 2, 4 or 6. Now use the angle <i>φ</i> = <i>pθ</i>. The energy is −<i>J</i> cos(<i>φ<sub>i</sub></i> − <i>φ<sub>j</sub></i>), and <i>p</i> is gone. This is the <b>XY model</b>, whatever <i>p</i> is.',
          'So on a flat lattice with this energy, nothing depends on <i>p</i>: not how defects move, not how many there are, not the temperature at which pairs come apart. The page calculates only <i>φ</i>. For each picture it divides by <i>p</i>.',
        ],
        tries: [{ label: 'From random directions', set: again('random', 0.2) }, { label: 'One pair', set: again('pair', 0.2) }, { label: 'Hot: T = 1.2', set: again('aligned', 1.2) }],
      },
      {
        title: 'What is different, then?',
        body: ['Four things, and the next examples are about them.'],
        list: [
          '<b>Curved surfaces.</b> Walk around on a sphere, and you come back turned. This angle is about <i>θ</i> and not about <i>φ</i>. So a sphere needs 2 defects of arrows, but 12 of stars.',
          '<b>Large charges.</b> A charge +1 is the smallest one for arrows. For rods it can fall apart into two halves.',
          '<b>Splay and bend.</b> Arrows and rods can pay more for one than for the other. For three or more arms, both always cost the same.',
          '<b>Two energies at once.</b> Arrows that would also be content as rods have a new kind of line.',
        ],
      },
    ],
    references: ['kosterlitz1973', 'bowick2009'],
  },
};
