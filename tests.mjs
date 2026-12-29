// Node tests for the curling engine: node tests.mjs
import { createRequire } from 'node:module';
const E = createRequire(import.meta.url)('./game/engine.js');

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`ok   ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${detail}`); }
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const S = (team, x, y) => ({ team, x, y, vx: 0, vy: 0, inPlay: true });

// --- distance to the button ---
check('stone on the button is 0 m away', near(E.distanceToButton(S('red', 0, E.SHEET.houseY)), 0));
check('distance is Euclidean (3-4-5 triangle)',
  near(E.distanceToButton(S('red', 0.3, E.SHEET.houseY + 0.4)), 0.5));
check('stone at ring edge counts as in the house',
  E.isInHouse(S('red', E.SHEET.houseRadius, E.SHEET.houseY)));
check('guard in front of the house is not in the house',
  !E.isInHouse(S('yellow', 0.35, 8.15)));

// --- scoring rule: only the closest team scores ---
let r = E.scoreEnd([S('red', 0.1, 10.5), S('red', 0.4, 10.5), S('yellow', 0.8, 10.5)]);
check('two reds closer than best yellow = red scores 2', r.red === 2 && r.yellow === 0 && r.scoringTeam === 'red');
r = E.scoreEnd([S('yellow', 0.05, 10.5), S('red', 0.2, 10.5), S('red', 0.3, 10.5), S('yellow', 0.9, 10.5)]);
check('yellow shot stone beats two reds: yellow scores 1 only', r.yellow === 1 && r.red === 0);
r = E.scoreEnd([S('red', 0, 8.0), S('yellow', 0.5, 8.2)]);
check('no stone in the house = blank end 0-0', r.red === 0 && r.yellow === 0 && r.scoringTeam === null);
r = E.scoreEnd([S('red', 0.18, 10.62), S('red', 0.45, 10.85), S('yellow', -0.68, 10.15), S('red', -0.30, 9.55)]);
check('preloaded screenshot position: red lying 2', r.red === 2);
check('ranked list is sorted by cm and flags scoring stones',
  r.ranked[0].distCm === 22 && r.ranked[0].scoring && r.ranked[1].scoring && !r.ranked[2].scoring && !r.ranked[3].scoring,
  JSON.stringify(r.ranked.map(x => [x.team, x.distCm, x.scoring])));

// --- hammer ---
check('hammer goes to the team that did not score', E.nextHammer('red', 'red') === 'yellow');
check('hammer flips back when yellow scores', E.nextHammer('yellow', 'yellow') === 'red');
check('blank end keeps the hammer', E.nextHammer('red', null) === 'red');

// --- friction stops a stone; sweeping carries it farther ---
function slide(sweeping, curl = 0) {
  const s = { team: 'red', x: 0, y: 0, vx: 0, vy: E.powerToSpeed(65), inPlay: true };
  for (let t = 0; t < 30 && E.speedOf(s) > 0; t += 1 / 240) E.stepStone(s, 1 / 240, { sweeping, curl });
  return s;
}
const draw = slide(false);
check('65% draw weight stops at the button (10.5 m ±0.15)', Math.abs(draw.y - 10.5) < 0.15, `y=${draw.y.toFixed(2)}`);
check('friction fully stops the stone', E.speedOf(draw) === 0);
const swept = slide(true);
check('sweeping carries the same stone metres farther', swept.y > draw.y + 3, `swept=${swept.y.toFixed(2)}`);
const curled = slide(false, 1);
check('curl bends the stone sideways (>0.25 m)', Math.abs(curled.x) > 0.25, `x=${curled.x.toFixed(2)}`);
check('stopping distance formula matches simulation',
  Math.abs(E.stoppingDistance(E.powerToSpeed(65)) - draw.y) < 0.15);
check('speedToReach inverts stopping distance',
  near(E.stoppingDistance(E.speedToReach(10.5)), 10.5, 1e-9));

// --- collisions transfer momentum ---
const a = { team: 'red', x: 0, y: 9.9, vx: 0, vy: 2, inPlay: true };
const b = { team: 'yellow', x: 0, y: 10.5, vx: 0, vy: 0, inPlay: true };
let hit = false;
for (let t = 0; t < 2 && E.speedOf(a) + E.speedOf(b) > 0; t += 1 / 240) {
  E.stepStone(a, 1 / 240, {}); E.stepStone(b, 1 / 240, {});
  if (E.collide(a, b)) hit = true;
}
check('head-on hit registers a collision', hit);
check('struck stone is driven forward (takeout)', b.y > 11.0, `b.y=${b.y.toFixed(2)}`);
check('shooter gives up most of its speed', E.speedOf(a) < 0.6, `a.speed=${E.speedOf(a).toFixed(2)}`);
check('stones never overlap after collision',
  Math.hypot(b.x - a.x, b.y - a.y) >= E.SHEET.stoneRadius * 2 - 1e-6);
const c = S('red', -1, 10), d = S('yellow', 1, 10);
check('distant stones do not collide', E.collide(c, d) === false);

// --- out of play ---
check('stone past the back line is out', E.isOutOfPlay(S('red', 0, E.SHEET.backY + 0.3)));
check('stone off the side is out', E.isOutOfPlay(S('red', 2.8, 10)));
check('stone in the house is in play', !E.isOutOfPlay(S('red', 0.2, 10.6)));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
