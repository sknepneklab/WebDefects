// An example is a scene and a guide. In the guide, tries are buttons: set changes settings, fresh starts again, run does
// anything else with the page, and start: false leaves it paused. Every number in a guide is checked by tests/physics.mjs.

import hands from './hands.js';
import pair from './pair.js';
import same from './same.js';
import sphere from './sphere.js';
import holes from './holes.js';
import curvature from './curvature.js';
import cone from './cone.js';
import split from './split.js';
import walls from './walls.js';
import aster from './aster.js';
import strings from './strings.js';
import quench from './quench.js';
import heat from './heat.js';
import free from './free.js';

export const EXAMPLES = [hands, pair, same, sphere, holes, curvature, cone, split, walls, aster, strings, quench, heat, free];
