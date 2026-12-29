export default {
  id: 'free',
  label: 'Free exploration',
  scene: { system: { surface: 'torus', symmetry: 4, grid: 64, torus: 1.5, start: 'random', seed: 1 }, method: { speed: 8 } },
  guide: {
    intro: 'Everything is open. Choose a model, a surface and a symmetry on the System tab, and the settings on the Model tab. The tools at the right of the picture work all the time.',
    sections: [
      {
        title: 'Some questions',
        list: [
          'Can you put a defect of crosses on the tip of a cone with a third cut out? Is it content there?',
          'Take a sphere with four defects +½ and add a pair. Which of the red ones survive?',
          'How thin does a ring have to be, until stars do without defects?',
          'Make the core large. What happens on a small sphere?',
          'Two defects +½ in a disc with a free wall: where do you have to put them so that they take the longest to leave?',
        ],
      },
      { title: 'Take it with you', body: ['On the Export tab you can save a picture, tables, or everything. A short script for Python goes on from there.'] },
    ],
  },
};
