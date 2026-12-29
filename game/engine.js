// Curling engine: pure physics + scoring, shared by the browser game and Node tests.
// World units are metres. x = across the sheet (0 = centre line),
// y = along the sheet (0 = hack, increasing toward the house).
(function (root) {
  'use strict';

  var SHEET = {
    halfWidth: 2.375,        // 4.75 m wide sheet
    hackY: 0,
    hogY: 7.0,               // far hog line: a delivered stone must cross it
    houseY: 10.5,            // tee / button
    houseRadius: 1.83,       // 12-foot ring, 3.66 m diameter
    backY: 12.33,            // back line = tee + house radius
    stoneRadius: 0.19,       // slightly enlarged for on-screen readability
    friction: 0.42,          // m/s^2 deceleration on unswept ice
    sweptFrictionFactor: 0.55,
    restitution: 0.92
  };

  function distanceToButton(stone) {
    var dx = stone.x - 0;
    var dy = stone.y - SHEET.houseY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function isInHouse(stone) {
    // Any part of the stone inside the 12-foot ring counts.
    return distanceToButton(stone) <= SHEET.houseRadius + SHEET.stoneRadius;
  }

  function isOutOfPlay(stone) {
    return Math.abs(stone.x) > SHEET.halfWidth + SHEET.stoneRadius ||
           stone.y > SHEET.backY + SHEET.stoneRadius ||
           stone.y < -0.6;
  }

  // Stones in the house, closest to the button first, each annotated with
  // its distance in cm and whether it is currently scoring.
  function rankStones(stones) {
    var ranked = stones
      .filter(function (s) { return s.inPlay !== false && isInHouse(s); })
      .map(function (s) {
        return { stone: s, team: s.team, distM: distanceToButton(s),
                 distCm: Math.round(distanceToButton(s) * 100), scoring: false };
      })
      .sort(function (a, b) { return a.distM - b.distM; });
    if (ranked.length) {
      var leadTeam = ranked[0].team;
      for (var i = 0; i < ranked.length; i++) {
        if (ranked[i].team !== leadTeam) break;
        ranked[i].scoring = true;
      }
    }
    return ranked;
  }

  // Curling scoring: only the team with the stone closest to the button
  // scores, one point per stone closer than the opponent's best stone.
  function scoreEnd(stones) {
    var ranked = rankStones(stones);
    var result = { red: 0, yellow: 0, scoringTeam: null, ranked: ranked };
    if (!ranked.length) return result; // blank end
    result.scoringTeam = ranked[0].team;
    result[result.scoringTeam] = ranked.filter(function (r) { return r.scoring; }).length;
    return result;
  }

  // The hammer (last stone of the end) goes to the team that did NOT score.
  // After a blank end the hammer stays where it was.
  function nextHammer(currentHammer, scoringTeam) {
    if (!scoringTeam) return currentHammer;
    return scoringTeam === 'red' ? 'yellow' : 'red';
  }

  function speedOf(s) { return Math.sqrt(s.vx * s.vx + s.vy * s.vy); }

  // Advance one stone by dt seconds. curl is -1, 0 or +1 (handle rotation);
  // sweeping reduces friction, so the stone travels farther and straighter.
  function stepStone(s, dt, opts) {
    opts = opts || {};
    var speed = speedOf(s);
    if (speed <= 0) return s;
    var ux = s.vx / speed, uy = s.vy / speed;
    // Curl: lateral acceleration perpendicular to travel, fading as the
    // stone slows... in real curling it bites hardest late; we scale with
    // (1.4 - speed/4) so the bend shows near the house.
    var curl = opts.curl || 0;
    var latA = curl * 0.055 * Math.max(0.35, 1.4 - speed / 4);
    if (opts.sweeping) latA *= 0.45; // sweeping also straightens the line
    s.vx += -uy * latA * dt;
    s.vy += ux * latA * dt;
    // Friction opposes motion.
    var decel = SHEET.friction * (opts.sweeping ? SHEET.sweptFrictionFactor : 1);
    var newSpeed = speedOf(s) - decel * dt;
    if (newSpeed <= 0.015) {
      s.vx = 0; s.vy = 0;
    } else {
      var k = newSpeed / speedOf(s);
      s.vx *= k; s.vy *= k;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    return s;
  }

  // Elastic collision between equal-mass stones: exchange the velocity
  // components along the line of centres (scaled by restitution), keep the
  // tangential components. Returns true if a collision was resolved.
  function collide(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var minDist = SHEET.stoneRadius * 2;
    if (dist === 0 || dist >= minDist) return false;
    var nx = dx / dist, ny = dy / dist;
    // Separate overlapping stones.
    var overlap = (minDist - dist) / 2;
    a.x -= nx * overlap; a.y -= ny * overlap;
    b.x += nx * overlap; b.y += ny * overlap;
    var relNormal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (relNormal >= 0) return true; // already moving apart
    var impulse = -(1 + SHEET.restitution) / 2 * relNormal;
    a.vx -= impulse * nx; a.vy -= impulse * ny;
    b.vx += impulse * nx; b.vy += impulse * ny;
    return true;
  }

  // Initial speed for a power percentage (0-100). Draw weight to the button
  // is about 65%: v = 2.97 m/s, stopping distance v^2/(2a) ~= 10.5 m.
  function powerToSpeed(powerPct) {
    return 1.8 + (powerPct / 100) * 1.8;
  }
  function stoppingDistance(speed, sweeping) {
    var a = SHEET.friction * (sweeping ? SHEET.sweptFrictionFactor : 1);
    return (speed * speed) / (2 * a);
  }
  // Speed needed to stop exactly at a target y from the hack.
  function speedToReach(targetY) {
    return Math.sqrt(2 * SHEET.friction * Math.max(0, targetY - SHEET.hackY));
  }

  var api = {
    SHEET: SHEET, distanceToButton: distanceToButton, isInHouse: isInHouse,
    isOutOfPlay: isOutOfPlay, rankStones: rankStones, scoreEnd: scoreEnd,
    nextHammer: nextHammer, speedOf: speedOf, stepStone: stepStone,
    collide: collide, powerToSpeed: powerToSpeed,
    stoppingDistance: stoppingDistance, speedToReach: speedToReach
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CurlingEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
