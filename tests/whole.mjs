// The whole page, run in Node with a stand-in for the browser: every example, tab, button, tool and file.
//
//   node tests/whole.mjs [group ...]

import { Element, close, drag, drawn, narrow, press, problems, saved } from './browser.mjs';
import { near, ok, runGroups } from './common.mjs';

await import('../docs/js/main.js');
const { EXAMPLES } = await import('../docs/examples/index.js'), { GRAPHS, graphsFor } = await import('../docs/js/ui/graphs.js'), { MODELS, SURFACES, coloursOf, startsOf } = await import('../docs/js/scene.js');
const app = window.defects, $ = (id) => document.getElementById(id), pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
const until = async (condition, what, seconds = 30) => { for (const start = performance.now(); !condition(); await pause(2)) if (performance.now() - start > 1000 * seconds) throw new Error(`${what} took too long`); };
/** Nothing has gone wrong since the last look */
const fine = (what) => ok(!problems.length, `${what}: ${problems.splice(0).slice(0, 3).join(' | ')}`);
const tabs = ['guide', 'system', 'model', 'display', 'analysis', 'export', 'credits'], panel = () => $('sidePanelBody');
const buttonNamed = (text, box = panel()) => box.querySelectorAll('button').find((b) => b.textContent === text);
const problem = () => ($('notice').hidden ? '' : $('notice').textContent), status = () => app.frame.status;
const picture = $('overlayCanvas'), at = (x, y, z = 0) => app.viewer.camera.toScreen(x, y, z);
await until(() => app.current, 'the first example');

/** Each example, each tab, and each button of its guide */
async function examples(from, to) {
  for (const e of EXAMPLES.slice(from, to)) {
    await app.openExample(e.id);
    ok(app.scene.id === e.id && $('exampleSelect').value === e.id && !problem(), `${e.id} is open ${problem()}`);
    for (const tab of tabs) {
      app.sidebar.open(tab);
      ok(panel().textContent.length > 60 && !/undefined|NaN|\[object/.test(panel().textContent), `${e.id}: ${tab} has something in it: ${/.{20}(undefined|NaN|\[object).{20}/.exec(panel().textContent)?.[0]}`);
    }
    app.sidebar.open('guide');
    for (const t of e.guide.sections.flatMap((s) => s.tries ?? [])) {
      await app.attempt(t);
      ok(!problem(), `${e.id}, ${t.label}: ${problem()}`);
      ok(app.running === (t.start === undefined || t.start === true || (t.start === null && app.running)), `${e.id}, ${t.label}: whether it runs`);
      if (app.running) await until(() => app.history.rows.length > 1, `${e.id}, ${t.label}`);
      for (const [path, value] of Object.entries(t.set ?? {})) { const [group, key] = path.split('.');  ok(app.scene[group][key] === value, `${e.id}, ${t.label}: ${path}`); }
      ok(!/undefined|NaN/.test($('statusbar').textContent + $('legends').textContent), `${e.id}, ${t.label}: numbers`);
    }
    await app.pause();
    fine(e.id);
  }
}

await runGroups({
  async examples_1() { await examples(0, 3); },
  async examples_2() { await examples(3, 6); },
  async examples_3() { await examples(6, 9); },
  async examples_4() { await examples(9, 12); },
  async examples_5() { await examples(12, 99); },

  async settings() {                                         // every model and surface, every control, every colour, every start
    await app.openExample('free');
    const cases = [...Object.keys(SURFACES).map((s) => ['field', s]), ['lattice', 'box'], ['mixed', 'box']];
    for (const [model, surface] of cases) {
      await app.attempt({ set: { 'system.model': model, 'system.surface': surface, 'system.symmetry': model === 'mixed' ? 1 : 2, 'system.grid': 48 }, start: false });
      ok(!problem() && app.scene.system.surface === surface, `${model}, ${surface}: ${problem()}`);
      for (const colour of coloursOf(app.scene)) { await app.attempt({ set: { 'view.colour': colour }, start: false });  ok(app.frame.colour === colour && !problem(), `${surface}: colours for ${colour}`); }
      for (const start of startsOf(app.scene)) { await app.attempt({ set: { 'system.start': start }, start: false });  ok(!problem() && Number.isFinite(status().energy), `${surface}: starts with ${start} ${problem()}`); }
      for (const tab of ['system', 'model', 'display']) {
        app.sidebar.open(tab);
        const count = panel().querySelectorAll('input').length;
        for (let k = 0; k < count; k++) {
          const input = panel().querySelectorAll('input')[k];
          if (!input || input.type !== 'range') continue;
          input.value = String(Number(input.value) + Number(input.step || 1));
          input.fire('input');
          input.fire('change');
          await pause(5);
        }
      }
      await app.step();
      ok(Object.values(status()).every(Number.isFinite) && !problem(), `${model}, ${surface}: numbers ${problem()}`);
      fine(`${model}, ${surface}`);
    }
    ok(drawn.triangles > 0 && drawn.marks > 0, 'something was drawn');
  },

  async tools() {
    await app.openExample('hands');
    await app.attempt({ set: { 'system.start': 'aligned', 'system.symmetry': 2, 'system.surface': 'box', 'system.grid': 64 }, start: false });
    app.viewer.fit();
    // A pair
    press('d');
    ok(app.tool.id === 'pair' && !$('caption').hidden && /Drag/.test($('caption').textContent), `its help: ${$('caption').textContent}`);
    drag(picture, [at(20, 20), at(30, 25), at(44, 30)]);
    await until(() => status().plus === 1 && status().minus === 1, 'a pair');
    const near2 = (units, x, y, within) => { const s = app.viewer.spots?.find?.((q) => Math.sign(q.units) === units) ?? spots().find((q) => Math.sign(q.units) === units);  return s && Math.hypot(s.at[0] - x, s.at[1] - y) < within; };
    ok(near2(1, 20, 20, 1.5) && near2(-1, 44, 30, 1.5), 'where the mouse was');
    // A loop
    press('l');
    drag(picture, Array.from({ length: 50 }, (_, k) => at(20 + 8 * Math.cos((k * Math.PI) / 25), 20 + 8 * Math.sin((k * Math.PI) / 25))));
    await until(() => app.frame.loop, 'the loop');
    ok(/Charge inside: \+½/.test($('inspector').textContent) && /180/.test($('inspector').textContent), $('inspector').textContent);
    // Move the red one out of the loop, and the number changes
    press('m');
    drag(picture, [at(20, 20), at(25, 10), at(36, 12)]);
    await until(() => near2(1, 36, 12, 1.5), 'moving a defect');
    ok(/Charge inside: 0/.test($('inspector').textContent), `the loop is still there: ${$('inspector').textContent}`);
    press('u');
    await until(() => near2(1, 20, 20, 1.5), 'taking it back');
    drag(picture, [at(20, 20), at(30, 25), at(44, 30)]);
    await until(() => status().plus === 0, 'both together: nothing is left');
    press('u');
    await until(() => status().plus === 1, 'and back');
    // Move where there is nothing
    drag(picture, [at(10, 50), at(14, 50)]);
    await pause(50);
    ok(status().plus === 1, 'nothing to move here');
    press('Escape');
    press('Escape');
    await until(() => !app.frame.loop, 'the loop goes away');
    // Stir and comb
    press('e');
    drag(picture, [at(20, 48), at(24, 48), at(30, 48)]);
    await until(() => status().plus > 3, 'stirring');
    const { energy } = status();
    press('c');
    drag(picture, [at(14, 48), at(20, 48), at(30, 48), at(38, 48)]);
    await until(() => status().energy < 0.8 * energy, 'combing');
    press('k');
    await pause(50);
    ok(app.frame.undo >= 3, `changes that can be taken back: ${app.frame.undo}`);
    // A single one in a disc with a free edge
    await app.attempt({ set: { 'system.surface': 'disc', 'system.start': 'aligned', 'system.walls': 'free' }, start: false });
    app.viewer.fit();
    press('d');
    drag(picture, [at(2, 3), at(2, 3)], { altKey: true });
    await pause(60);
    fine('tools on a plane');
    // Turn a sphere, zoom, and draw a loop on it
    press('v');
    await app.openExample('sphere');
    const axes = [...app.viewer.camera.axes].join();
    drag(picture, [[400, 350], [450, 360], [500, 380]]);
    ok([...app.viewer.camera.axes].join() !== axes, 'the sphere was turned');
    const { scale } = app.viewer.camera;
    picture.fire('wheel', { deltaY: -200, deltaMode: 0, clientX: 400, clientY: 300 });
    ok(app.viewer.camera.scale > 1.2 * scale && $('zoomLabel').textContent !== '100%', `zoom: ${$('zoomLabel').textContent}`);
    press('0');
    ok($('zoomLabel').textContent === '100%', 'everything again');
    await app.attempt({ set: { 'method.speed': 400 } });
    await until(() => status().plus === 4 && status().minus === 0, 'four rods');
    await app.pause();
    press('l');
    const { width, height } = app.viewer.camera, [cx, cy] = at(0, 0, 0);
    drag(picture, Array.from({ length: 60 }, (_, k) => [cx + 150 * Math.cos((k * Math.PI) / 30), cy + 150 * Math.sin((k * Math.PI) / 30)]));
    await until(() => app.frame.loop, 'a loop on the sphere');
    ok(/curvature/.test($('inspector').textContent) && width > 0 && height > 0, $('inspector').textContent);
    // What is under the pointer
    press('v');
    picture.fire('pointermove', { clientX: cx, clientY: cy, pointerId: 1, pointerType: 'mouse', button: 0 });
    ok(!$('hoverCard').hidden && /Gaussian curvature/.test($('hoverCard').textContent), $('hoverCard').textContent);
    picture.fire('pointerleave', { pointerId: 1, pointerType: 'mouse' });
    ok($('hoverCard').hidden, 'and gone');
    fine('tools on a sphere');
  },

  async changes() {
    // While a run goes on
    await app.openExample('hands');
    await app.attempt({ set: { 'system.start': 'random' } });
    app.change('field', 'core', 2.5);
    await until(() => app.history.rows.length > 3 && app.running, 'it goes on');
    app.change('system', 'surface', 'torus');
    await until(() => app.viewer.mesh?.euler === 0 && app.viewer.mesh.length === 0 && app.current, 'a torus');
    app.change('system', 'symmetry', 6);
    await until(() => app.frame.symmetry === 6 && app.current, 'six arms');
    app.change('system', 'model', 'mixed');
    await until(() => app.frame.model === 'mixed' && app.current, 'the lattice');
    ok(app.scene.system.symmetry === 1 && app.scene.system.surface === 'box' && !problem(), `what does not fit was changed ${problem()}`);
    app.change('system', 'model', 'field');
    await until(() => app.frame.model === 'field' && app.current, 'and back');
    await app.pause();
    // Many examples, one after the other without waiting: the last one stays
    for (const id of ['sphere', 'heat', 'holes', 'cone']) app.openExample(id);
    await until(() => app.viewer.mesh.euler === 1, 'the last one');
    await pause(100);
    ok(app.scene.id === 'cone' && app.viewer.mesh.euler === 1 && !problem(), `it stays: ${app.scene.id} ${problem()}`);
    app.setTheme('dark');
    await pause(20);
    ok(document.documentElement.dataset.theme === 'dark', 'dark');
    app.setTheme('light');
    // The graph of another example does not stay
    await app.openExample('heat');
    await until(() => app.scan.results.length > 3 || app.scan.rounds > 0, 'the measurement in the background');
    ok(!/Measuring/.test($('graphCard').textContent), 'and it is in the graph');
    await app.reset();
    ok(status().time === 0 && !problem(), 'reset');
    fine('changes');
  },

  async heat() {                                             // the slider in the guide, the lines between partners, and the moment without heat
    await app.openExample('heat');
    app.sidebar.open('guide');
    const slider = panel().querySelectorAll('input').find((i) => i.type === 'range');
    slider.value = '1.2';
    slider.fire('input');
    await until(() => app.scene.lattice.temperature === 1.2 && $('statusbar').textContent.includes('1.2'), 'the slider');
    app.change('method', 'speed', 200);
    await app.step();
    ok(status().plus > 100 && app.frame.partners.length === 4 * status().plus, `lines: ${app.frame.partners.length / 4} for ${status().plus}`);
    await until(() => app.viewer.pairs.n >= status().plus, 'drawing them');
    await until(() => /Partners/.test($('legends').textContent), 'what the lines mean');
    const { plus } = status();
    buttonNamed('Take the heat away').click();
    await until(() => app.frame.undo === 1 && status().time === 210, 'ten sweeps without heat');
    ok(status().plus < 0.3 * plus && !app.running && app.scene.lattice.temperature === 1.2, `left: ${status().plus} of ${plus}`);
    await pause(120);
    press('u');
    await until(() => status().plus === plus, 'and back');
    // Something else in between ends it
    const cold = app.cool();
    await until(() => app.frame.undo === 1, 'it has begun');
    await app.undo();
    await cold;
    ok(status().plus === plus && app.frame.undo === 0, 'taken back while it was going on');
    app.cool();
    await app.openExample('pair');
    await pause(150);
    ok(status().time === 0 && app.frame.undo === 0 && !problem(), 'another example');
    await until(() => !app.frame.partners && !app.viewer.pairs.n, 'no lines there');
    fine('heat');
  },

  async analysis() {                                         // graphs and numbers are there as soon as the tab is open, also while the run waits
    for (const id of ['hands', 'pair', 'sphere', 'curvature', 'quench', 'heat', 'strings']) {
      await app.openExample(id);
      for (let k = 0; k < 3; k++) await app.step();
      app.sidebar.open('guide');
      const before = app.shownGraphs.size;
      app.sidebar.open('analysis');
      const shown = [...app.shownGraphs].slice(-(app.shownGraphs.size - before)), specs = shown.map((g) => g.spec).filter(Boolean);
      ok(specs.length === graphsFor(app.scene).length && specs.length > 1, `${id}: all graphs are there: ${specs.length}`);
      ok(shown.every((g) => g.element.querySelector('canvas')), `${id}: with a picture`);
      ok(!/NaN|undefined/.test(panel().textContent), `${id}: numbers`);
      fine(id);
    }
    ok(Object.values(GRAPHS).every((g) => g.label) && Object.keys(MODELS).length === 3, 'names');
  },

  async narrow() {                                           // on a small screen the panel is a drawer
    await app.openExample('pair');
    narrow(true);
    ok($('panelDrawer').hidden, 'the drawer is closed');
    app.sidebar.open('system');
    ok(!$('panelDrawer').hidden && /Surface/.test($('drawerBody').textContent), 'open');
    press('Escape');
    ok($('panelDrawer').hidden, 'and closed with the keyboard');
    app.sidebar.open('guide');
    $('drawerCloseBtn').click();
    ok($('panelDrawer').hidden, 'or with its button');
    narrow(false);
    $('sidebarToggle').click();                              // the panel comes back when it is asked for
    app.sidebar.open('model');
    ok($('panelDrawer').hidden && /Energy/.test(panel().textContent), 'large again');
    fine('narrow');
  },

  async files() {
    for (const id of ['cone', 'strings']) {
      await app.openExample(id);
      for (let k = 0; k < 3; k++) await app.step();
      app.sidebar.open('export');
      for (const name of ['Save picture', 'Large picture', 'Course of the run', 'Defects', 'Directions', 'Save everything', 'Save the numbers']) {
        const { length } = saved;
        buttonNamed(name).click();
        await until(() => saved.length > length, name);
        ok(saved.length === length + 1 && /^webdefects-/.test(saved.at(-1)) && saved.at(-1).includes(id === 'cone' ? 'cone' : 'lattice'), `${name}: ${saved.at(-1)}`);
      }
      buttonNamed('Save the script').click();
      await until(() => saved.at(-1) === 'defects.py', 'the script');
      const file = JSON.parse(JSON.stringify(await app.present())), { energy, time, plus } = status(), numbers = await app.forPython();
      ok(numbers.points.length === numbers.directions.length && numbers.directions.every((d) => Math.abs(Math.hypot(...d) - 1) < 1e-6), 'a direction for each point');
      await app.openExample('hands');
      // Load it with the button, as a file
      app.sidebar.open('export');
      const input = panel().querySelectorAll('input').find((i) => i.type === 'file');
      input.files = [{ text: async () => JSON.stringify(file) }];
      input.fire('change');
      await until(() => app.current && status().time === time && app.scene.system.start === 'saved', 'loading');
      near(status().energy, energy, 1e-6 * energy, `${id}: the same directions`);
      ok(status().plus === plus && !problem(), `${id}: the same defects`);
      await app.reset();
      near(status().energy, energy, 1e-6 * energy, `${id}: reset goes back to the file`);
      // Files that are wrong
      app.sidebar.open('export');
      const other = panel().querySelectorAll('input').find((i) => i.type === 'file');
      for (const [what, text, says] of [['no JSON', '{', /not valid JSON/], ['another file', '{"format":"x"}', /not a webdefects-scene/]]) {
        other.files = [{ text: async () => text }];
        other.fire('change');
        await until(() => says.test(panel().textContent), what);
      }
      ok(status().plus === plus, 'and what was there stays');
    }
    for (const key of [' ', '.', '+', '-', 'v', 'k']) press(key);
    await pause(50);
    press(' ');
    await pause(30);
    ok(panel() instanceof Element && app.describe().length > 20, app.describe());
    fine('files');
  },
});
await close();
process.exit();

function spots() {
  const { spots: s } = app.frame;
  return Array.from({ length: s.length / 7 }, (_, i) => ({ at: [s[7 * i], s[7 * i + 1], s[7 * i + 2]], units: s[7 * i + 6] }));
}
