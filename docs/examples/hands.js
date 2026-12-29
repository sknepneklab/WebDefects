/** A circle in the plane as a loop. from and to: numbers of defects, positive ones first */
const circle = (app, take, radius) => {
  const { spots } = app.frame, at = [];
  for (const sign of [1, -1]) for (let i = 0; i < spots.length; i += 7) if (spots[i + 6] * sign > 0) at.push([spots[i], spots[i + 1]]);
  const [x, y] = take(at, app.viewer.mesh);
  return Array.from({ length: 48 }, (_, k) => [x + radius * Math.cos((2 * Math.PI * k) / 48), y + radius * Math.sin((2 * Math.PI * k) / 48), 0]);
};
const loop = (label, take, radius) => ({ label, start: false, run: (app) => app.countLoop(circle(app, take, radius)) });
const shape = (label, symmetry) => ({ label, set: { 'system.symmetry': symmetry }, start: false });

export default {
  id: 'hands',
  label: 'What is a defect?',
  scene: { system: { surface: 'box', symmetry: 2, grid: 48, start: 'pair', distance: 20 }, method: { speed: 2 } },
  guide: {
    intro: 'Each rod shows a direction, and neighbours want to be parallel. Almost everywhere they manage. At two points they cannot: a red one and a blue one. These are <b>topological defects</b>.',
    sections: [
      {
        title: 'Walk around it',
        body: [
          'Follow the rods along a loop around the red point. When you are back, the direction has turned by half a turn, 180°, the same way as you walked. Its charge is <b>+½</b>. Around the blue point it turns the other way: <b>−½</b>.',
          'The page can do this for you. Take the loop tool (key L) and draw a loop, or use the buttons. The size and the shape of the loop do not matter, only what is inside.',
        ],
        tries: [loop('Around the red one', ([a]) => a, 6), loop('Around the blue one', ([, b]) => b, 6), loop('Around both', ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 16), loop('Around nothing', ([a], mesh) => [a[0] + 10, (a[1] + mesh.height / 2) % mesh.height], 6)],
      },
      {
        title: 'Other shapes, other charges',
        body: ['A rod looks the same after half a turn, so half a turn is enough. An arrow needs a full one. A cross needs only a quarter of a turn, and a star with six arms a sixth.'],
        tries: [shape('Arrows', 1), shape('Rods', 2), shape('Three arms', 3), shape('Crosses', 4), shape('Six arms', 6)],
      },
      {
        title: 'Try to get rid of it',
        body: [
          'Comb the rods next to the red point (key C). You can push it around, but you cannot comb it away. A change <b>inside</b> a loop does not change the directions <b>on</b> the loop, and so the charge inside stays.',
          'There is one way: take the red point (key M) and drop it on the blue one. Together they have the charge 0, so nothing has to stay. Or press <b>Run</b> and wait. They find each other.',
        ],
      },
      { title: 'Make your own', body: ['With the key D, drag from one place to another to put in a red and a blue one. They always come in pairs here. The box has no edge through which a single one could come in.'] },
    ],
    references: ['mermin1979'],
  },
};
