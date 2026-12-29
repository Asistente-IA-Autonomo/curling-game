// Curling — Draw to the Button. Browser UI + game flow on top of engine.js.
// Static files only, no network. You are RED, the AI is YELLOW.
(function () {
  'use strict';
  var E = window.CurlingEngine, S = E.SHEET;
  var canvas = document.getElementById('sheet');
  var ctx = canvas.getContext('2d');
  var SCALE = 57;                       // px per metre
  var CX = 242, BASE = 792;             // hack position in px
  function px(x) { return CX + x * SCALE; }
  function py(y) { return BASE - y * SCALE; }
  var STONES_PER_END = 8, TOTAL_ENDS = 4;
  var TEAM_NAME = { red: 'RED', yellow: 'YELLOW' };
  var TEAM_COLOR = { red: '#d92b1f', yellow: '#f5b800' };

  var state;
  function stone(team, x, y, n) {
    return { team: team, x: x, y: y, vx: 0, vy: 0, n: n, inPlay: true, curl: 0 };
  }
  function trailCurve(x0, y0, cx, cy, x1, y1, sweptFrom) {
    var pts = [];
    for (var i = 0; i <= 60; i++) {
      var t = i / 60, u = 1 - t;
      pts.push({ x: u * u * x0 + 2 * u * t * cx + t * t * x1,
                 y: u * u * y0 + 2 * u * t * cy + t * t * y1,
                 swept: t >= sweptFrom });
    }
    return pts;
  }

  // Preloaded mid-end position: End 3, RED has the hammer and is lying 2,
  // 3 red stones and 2 yellow stones still to come. First paint already
  // shows the house, both teams, the brush trail, hammer and scoreboard.
  function preload(mode) {
    state = {
      phase: 'aim',                 // aim | moving | end-over | match-over
      end: 3, hammer: 'red', turn: 'red',
      ends: [{ red: 2, yellow: 0 }, { red: 0, yellow: 1 }],
      thrown: { red: 5, yellow: 6 },
      stones: [
        stone('red',    0.18, 10.62, 5),
        stone('red',    0.52, 10.92, 4),
        stone('yellow', -0.68, 10.15, 6),
        stone('red',   -0.30,  9.55, 3),
        stone('yellow', -1.15, 10.85, 5),
        stone('yellow',  0.95, 11.25, 4),
        stone('red',   -1.30,  9.95, 2),
        stone('yellow',  0.35,  8.15, 3)
      ],
      trail: trailCurve(0, 0.2, -0.55, 5.4, 0.18, 10.62, 0.55),
      delivered: null, sweeping: false, charging: false,
      power: 65, angleDeg: 0.6, curl: -1,
      shotLog: [
        { n: 7,  team: 'yellow', speed: 3.21, angle: -1.2, curl: 'left',  result: 'guard at 8.15 m, front of house' },
        { n: 8,  team: 'red',    speed: 2.88, angle: 0.9,  curl: 'right', result: 'stopped 141 cm from button' },
        { n: 9,  team: 'yellow', speed: 3.05, angle: 2.4,  curl: 'right', result: 'stopped 121 cm from button' },
        { n: 10, team: 'red',    speed: 2.94, angle: -0.4, curl: 'left',  result: 'stopped 67 cm — counting ✓' },
        { n: 11, team: 'yellow', speed: 3.34, angle: -2.8, curl: 'left',  result: 'takeout missed, rolled to 76 cm' }
      ],
      shotNo: 11, hitsThisShot: 0, banner: null, aiTimer: null
    };
    if (mode === 'aim') {
      state.power = 72; state.angleDeg = -1.8; state.curl = 1; state.charging = true;
    }
    if (mode === 'sweep') {
      var d = stone('red', -0.15, 5.0, 6);
      d.vx = 0.05; d.vy = 2.1; d.curl = -1;
      state.stones.push(d);
      state.delivered = d; state.phase = 'moving'; state.sweeping = true;
      state.thrown.red = 6; state.shotNo = 12;
      state.trail = trailCurve(0, 0.2, -0.35, 2.6, -0.15, 5.0, 0.25);
      state.shotLog.push({ n: 12, team: 'red', speed: 2.97, angle: 0.6, curl: 'left', result: 'sliding… sweeping ON 🧹' });
    }
    if (mode === 'end') {
      state.thrown = { red: 8, yellow: 8 };
      state.ends.push({ red: 2, yellow: 0 });
      state.phase = 'end-over';
      state.pendingHammer = 'yellow'; // red scored, so the hammer passes
      state.banner = 'END 3 COMPLETE — RED SCORES 2';
      state.shotLog.push(
        { n: 12, team: 'red',    speed: 2.91, angle: 0.3,  curl: 'left',  result: 'stopped 100 cm from button' },
        { n: 13, team: 'yellow', speed: 3.42, angle: -1.6, curl: 'right', result: 'takeout! red stone removed' },
        { n: 14, team: 'red',    speed: 2.97, angle: 0.6,  curl: 'left',  result: 'draw to 22 cm — shot stone ✓' },
        { n: 15, team: 'yellow', speed: 3.18, angle: 1.9,  curl: 'right', result: 'stopped 76 cm, not counting' },
        { n: 16, team: 'red',    speed: 2.90, angle: -0.2, curl: 'right', result: 'hammer stone: 67 cm ✓ RED +2' });
      state.shotNo = 16;
    }
    syncControls(); renderPanel();
  }

  function freshMatch() {
    preload('demo');
    state.end = 1; state.ends = []; state.hammer = 'yellow'; state.turn = 'red';
    state.thrown = { red: 0, yellow: 0 }; state.stones = []; state.trail = [];
    state.shotLog = []; state.shotNo = 0; state.phase = 'aim';
    setStatus('New match. RED throws first, YELLOW has the hammer in End 1. Aim and deliver!');
    syncControls(); renderPanel();
  }

  // ---------- flow ----------
  function liveScore() { return E.scoreEnd(state.stones); }
  function totals() {
    var t = { red: 0, yellow: 0 };
    state.ends.forEach(function (e) { t.red += e.red; t.yellow += e.yellow; });
    return t;
  }
  function deliver(team, power, angleDeg, curl) {
    var speed = E.powerToSpeed(power);
    var a = angleDeg * Math.PI / 180;
    var d = stone(team, 0, 0.15, state.thrown[team] + 1);
    d.vx = Math.sin(a) * speed; d.vy = Math.cos(a) * speed; d.curl = curl;
    state.stones.push(d);
    state.delivered = d; state.phase = 'moving'; state.charging = false;
    state.thrown[team]++; state.shotNo++; state.hitsThisShot = 0;
    state.trail = [{ x: 0, y: 0.15, swept: false }];
    state.shotLog.push({ n: state.shotNo, team: team, speed: speed,
      angle: angleDeg, curl: curl < 0 ? 'left' : curl > 0 ? 'right' : 'straight',
      result: 'sliding…' });
    setStatus(TEAM_NAME[team] + ' delivers at ' + speed.toFixed(2) + ' m/s' +
      (team === 'red' ? ' — hold mouse / Space to SWEEP 🧹' : ' — AI stone sliding…'));
    renderPanel();
  }
  function playerThrow() {
    if (state.phase !== 'aim' || state.turn !== 'red') return;
    deliver('red', state.power, state.angleDeg, state.curl);
  }
  function aiThrow() {
    if (state.phase !== 'aim' || state.turn !== 'yellow') return;
    var ranked = E.rankStones(state.stones);
    var target = { x: 0, y: S.houseY }, extra = 0;
    if (ranked.length && ranked[0].team === 'red' && Math.random() < 0.65) {
      target = ranked[0].stone; extra = 0.55;      // takeout weight
    } else {
      target = { x: (Math.random() - 0.5) * 0.7, y: S.houseY + (Math.random() - 0.5) * 0.7 };
    }
    var angle = Math.atan2(target.x, target.y) * 180 / Math.PI + (Math.random() - 0.5) * 1.4;
    var speed = E.speedToReach(target.y + extra) * (1 + (Math.random() - 0.5) * 0.07);
    var power = Math.max(5, Math.min(100, (speed - 1.8) / 1.8 * 100));
    deliver('yellow', power, angle, Math.random() < 0.5 ? -1 : 1);
  }
  function finishShot() {
    var d = state.delivered, log = state.shotLog[state.shotLog.length - 1];
    var removed = [];
    state.stones.forEach(function (s) {
      if (s.inPlay && E.isOutOfPlay(s)) { s.inPlay = false; removed.push(s); }
    });
    if (d && d.inPlay && d.y < S.hogY && state.hitsThisShot === 0) {
      d.inPlay = false; removed.push(d);
      log.result = 'removed — stopped before the hog line ✗';
    } else if (d && !d.inPlay) {
      log.result = 'through the house / out of play ✗' + (state.hitsThisShot ? ' after a hit' : '');
    } else if (d) {
      var cm = Math.round(E.distanceToButton(d) * 100);
      var scoring = E.rankStones(state.stones).some(function (r) { return r.stone === d && r.scoring; });
      log.result = (state.hitsThisShot ? 'hit! ' : '') +
        (E.isInHouse(d) ? 'stopped ' + cm + ' cm from button' + (scoring ? ' — counting ✓' : '')
                        : 'guard / short at ' + d.y.toFixed(2) + ' m');
    }
    var knockedOut = removed.filter(function (s) { return s !== d; });
    if (knockedOut.length) log.result += ' · knocked out ' + knockedOut.length + ' stone(s)';
    state.delivered = null; state.sweeping = false;

    if (state.thrown.red >= STONES_PER_END && state.thrown.yellow >= STONES_PER_END) {
      var sc = liveScore();
      state.ends.push({ red: sc.red, yellow: sc.yellow });
      var newHammer = E.nextHammer(state.hammer, sc.scoringTeam);
      if (state.end >= TOTAL_ENDS) {
        state.phase = 'match-over';
        var t = totals();
        state.banner = t.red === t.yellow ? 'MATCH DRAWN ' + t.red + '–' + t.yellow
          : (t.red > t.yellow ? '🏆 RED WINS ' : '🏆 YELLOW WINS ') + t.red + '–' + t.yellow;
        setStatus(state.banner + ' — press Restart match to play again.');
      } else {
        state.phase = 'end-over';
        state.banner = 'END ' + state.end + ' COMPLETE — ' +
          (sc.scoringTeam ? TEAM_NAME[sc.scoringTeam] + ' SCORES ' + sc[sc.scoringTeam] : 'BLANK END, 0–0');
        setStatus(state.banner + '. Hammer for End ' + (state.end + 1) + ': ' +
          TEAM_NAME[newHammer] + ' (team that did not score).');
        state.pendingHammer = newHammer;
        document.getElementById('next-end').classList.remove('hidden');
      }
    } else {
      state.phase = 'aim';
      state.turn = state.turn === 'red' ? 'yellow' : 'red';
      // Skip a team that has no stones left (can happen after demo states).
      if (state.thrown[state.turn] >= STONES_PER_END) state.turn = state.turn === 'red' ? 'yellow' : 'red';
      var ls = liveScore();
      setStatus(TEAM_NAME[state.turn] + ' to throw · ' +
        (ls.scoringTeam ? TEAM_NAME[ls.scoringTeam] + ' lying ' + ls[ls.scoringTeam] : 'house empty') +
        ' · hammer: ' + TEAM_NAME[state.hammer] + (state.turn === 'yellow' ? ' · AI thinking…' : ' · your stone!'));
      if (state.turn === 'yellow') state.aiTimer = setTimeout(aiThrow, 1100);
    }
    renderPanel();
  }
  function nextEnd() {
    state.end++; state.hammer = state.pendingHammer || state.hammer;
    state.turn = state.hammer === 'red' ? 'yellow' : 'red';
    state.thrown = { red: 0, yellow: 0 }; state.stones = []; state.trail = [];
    state.banner = null; state.phase = 'aim';
    document.getElementById('next-end').classList.add('hidden');
    setStatus('End ' + state.end + ' of ' + TOTAL_ENDS + '. ' + TEAM_NAME[state.turn] +
      ' throws first, ' + TEAM_NAME[state.hammer] + ' has the hammer 🔨.');
    if (state.turn === 'yellow') state.aiTimer = setTimeout(aiThrow, 1100);
    renderPanel();
  }

  // ---------- physics loop ----------
  var lastT = performance.now();
  function frame(now) {
    var dt = Math.min(0.033, (now - lastT) / 1000); lastT = now;
    if (state.phase === 'moving') {
      var steps = 4, h = dt / steps;
      for (var k = 0; k < steps; k++) {
        state.stones.forEach(function (s) {
          if (!s.inPlay || E.speedOf(s) === 0) return;
          var isDelivered = s === state.delivered;
          E.stepStone(s, h, { curl: isDelivered ? s.curl : 0,
                              sweeping: isDelivered && state.sweeping });
        });
        for (var i = 0; i < state.stones.length; i++)
          for (var j = i + 1; j < state.stones.length; j++) {
            var a = state.stones[i], b = state.stones[j];
            if (a.inPlay && b.inPlay && (E.speedOf(a) > 0 || E.speedOf(b) > 0) && E.collide(a, b) &&
                (a === state.delivered || b === state.delivered)) state.hitsThisShot++;
          }
      }
      var d = state.delivered;
      if (d && d.inPlay) {
        var last = state.trail[state.trail.length - 1];
        if (!last || Math.hypot(d.x - last.x, d.y - last.y) > 0.06)
          state.trail.push({ x: d.x, y: d.y, swept: state.sweeping });
        if (d.team === 'yellow') state.sweeping = d.y > 6.5 && E.speedOf(d) < 1.4 && E.speedOf(d) > 0;
      }
      var anyMoving = state.stones.some(function (s) { return s.inPlay && E.speedOf(s) > 0; });
      if (!anyMoving) finishShot(); else renderPanel();
    }
    draw();
    requestAnimationFrame(frame);
  }

  // ---------- drawing ----------
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // ice
    var g = ctx.createLinearGradient(0, 0, 0, canvas.height);
    g.addColorStop(0, '#e8f4fc'); g.addColorStop(1, '#cfe8f7');
    ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);
    // pebble texture (deterministic)
    ctx.fillStyle = 'rgba(120,170,210,.35)';
    for (var i = 0; i < 260; i++) {
      var rx = ((i * 137.5) % 500), ry = ((i * 89.3) % 880);
      ctx.fillRect(rx, ry, 2, 2);
    }
    // sheet boundaries
    ctx.strokeStyle = '#5b8db8'; ctx.lineWidth = 3;
    ctx.strokeRect(px(-S.halfWidth), py(13.1), S.halfWidth * 2 * SCALE, 13.1 * SCALE);
    // centre line
    ctx.strokeStyle = 'rgba(70,130,180,.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px(0), py(13.1)); ctx.lineTo(px(0), py(0)); ctx.stroke();
    // hog line
    ctx.strokeStyle = '#d92b1f'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(px(-S.halfWidth), py(S.hogY)); ctx.lineTo(px(S.halfWidth), py(S.hogY)); ctx.stroke();
    label('HOG LINE', px(-S.halfWidth) + 4, py(S.hogY) - 15, '#b91c1c', 'left', 12);
    // tee + back lines
    ctx.strokeStyle = 'rgba(70,130,180,.8)'; ctx.lineWidth = 2;
    line(-S.halfWidth, S.houseY, S.halfWidth, S.houseY);
    line(-S.halfWidth, S.backY, S.halfWidth, S.backY);
    label('BACK LINE', px(S.halfWidth) - 4, py(S.backY) - 6, '#33648f', 'right', 11);
    // house rings: 12ft blue, 8ft white, 4ft red, button
    ring(S.houseRadius, '#2563eb'); ring(1.22, '#f8fafc'); ring(0.61, '#dc2626'); ring(0.16, '#f8fafc');
    ctx.strokeStyle = '#1e3a5f'; ctx.lineWidth = 1.5;
    [S.houseRadius, 1.22, 0.61].forEach(function (r) {
      ctx.beginPath(); ctx.arc(px(0), py(S.houseY), r * SCALE, 0, 7); ctx.stroke();
    });
    label('THE HOUSE Ø 3.66 m', px(0), py(S.houseY + S.houseRadius) - 8, '#1d4ed8', 'center', 12);
    label('← BUTTON', px(0) + 46, py(S.houseY) + 34, '#1e3a5f', 'left', 11);
    // hack
    ctx.fillStyle = '#334155';
    ctx.fillRect(px(-0.28), py(0) - 4, 0.56 * SCALE, 9);
    label('HACK', px(0.35), py(0) + 4, '#334155', 'left', 11);

    drawTrail();
    // stones, delivered last so it sits on top
    var ranked = E.rankStones(state.stones);
    var scoringSet = ranked.filter(function (r) { return r.scoring; }).map(function (r) { return r.stone; });
    state.stones.filter(function (s) { return s.inPlay; })
      .sort(function (a, b) { return (a === state.delivered) - (b === state.delivered); })
      .forEach(function (s) { drawStone(s, scoringSet.indexOf(s) >= 0); });
    // cm labels for house stones
    ranked.forEach(function (r) {
      label(r.distCm + ' cm' + (r.scoring ? ' ✓' : ''), px(r.stone.x) + 15, py(r.stone.y) - 10,
            r.scoring ? '#15803d' : '#475569', 'left', 12);
    });
    if (state.phase === 'aim' && state.turn === 'red') drawAim();
    if (state.phase === 'moving' && state.delivered && state.delivered.inPlay) drawSweeping();
    drawPowerMeter();
    if (state.banner) banner(state.banner);
    if (state.charging) banner('CHARGING POWER ' + Math.round(state.power) + '% — release to deliver');
  }
  function line(x1, y1, x2, y2) {
    ctx.beginPath(); ctx.moveTo(px(x1), py(y1)); ctx.lineTo(px(x2), py(y2)); ctx.stroke();
  }
  function ring(r, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(px(0), py(S.houseY), r * SCALE, 0, 7); ctx.fill();
  }
  function label(text, x, y, color, align, size) {
    ctx.font = '800 ' + size + 'px system-ui, sans-serif';
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(240,248,255,.85)';
    ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
    ctx.textAlign = 'left';
  }
  function labelPill(text, cx, cy, color, size) {
    ctx.font = '800 ' + size + 'px system-ui, sans-serif';
    var w = ctx.measureText(text).width + 18;
    ctx.fillStyle = 'rgba(255,251,235,.94)';
    ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - 13, w, 26, 8); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 0.5); ctx.textAlign = 'left';
  }
  function drawTrail() {
    if (state.trail.length < 2) return;
    for (var pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      state.trail.forEach(function (p, i) { i ? ctx.lineTo(px(p.x), py(p.y)) : ctx.moveTo(px(p.x), py(p.y)); });
      ctx.strokeStyle = pass ? 'rgba(255,255,255,.95)' : 'rgba(56,150,220,.45)';
      ctx.lineWidth = pass ? 7 : 17; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.stroke();
    }
    // brush strokes across the swept part of the trail
    ctx.strokeStyle = 'rgba(14,90,160,.75)'; ctx.lineWidth = 2.5;
    state.trail.forEach(function (p, i) {
      if (!p.swept || i % 3) return;
      ctx.beginPath();
      ctx.moveTo(px(p.x) - 11, py(p.y) + 5); ctx.lineTo(px(p.x) + 11, py(p.y) - 5); ctx.stroke();
    });
    var mid = state.trail[Math.floor(state.trail.length * 0.42)];
    if (mid) label('🧹 brush trail', px(mid.x) + 16, py(mid.y), '#0c5a9e', 'left', 12.5);
  }
  function drawAim() {
    // simulate the predicted path with the same engine
    var speed = E.powerToSpeed(state.power), a = state.angleDeg * Math.PI / 180;
    var ghost = { x: 0, y: 0.15, vx: Math.sin(a) * speed, vy: Math.cos(a) * speed };
    ctx.fillStyle = '#b45309';
    var pts = [];
    for (var t = 0; t < 900 && E.speedOf(ghost) > 0; t++) {
      E.stepStone(ghost, 1 / 120, { curl: state.curl });
      if (t % 14 === 0) pts.push({ x: ghost.x, y: ghost.y });
    }
    pts.forEach(function (p, i) {
      ctx.beginPath(); ctx.arc(px(p.x), py(p.y), i % 2 ? 3 : 4.5, 0, 7); ctx.fill();
    });
    // stop marker
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px(ghost.x) - 9, py(ghost.y) - 9); ctx.lineTo(px(ghost.x) + 9, py(ghost.y) + 9);
    ctx.moveTo(px(ghost.x) + 9, py(ghost.y) - 9); ctx.lineTo(px(ghost.x) - 9, py(ghost.y) + 9);
    ctx.stroke();
    labelPill('predicted stop ' + ghost.y.toFixed(1) + ' m', px(ghost.x), py(ghost.y) + 30, '#92400e', 12.5);
    // curl arrow near the hack
    if (state.curl !== 0) {
      var dir = state.curl;
      ctx.strokeStyle = '#7c3aed'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(px(0), py(1.15), 26, dir > 0 ? -2.4 : -0.7, dir > 0 ? -0.7 : -2.4, dir < 0);
      ctx.stroke();
      label(dir > 0 ? 'curl ↪' : '↩ curl', px(0) + dir * 34, py(1.15), '#6d28d9', dir > 0 ? 'left' : 'right', 13);
    }
    // stone waiting in the hack
    drawStone({ team: 'red', x: 0, y: 0.15, n: state.thrown.red + 1 }, false);
  }
  function drawStone(s, scoring) {
    var x = px(s.x), y = py(s.y), r = S.stoneRadius * SCALE;
    ctx.fillStyle = 'rgba(15,40,70,.35)';
    ctx.beginPath(); ctx.ellipse(x + 3, y + 5, r, r * 0.92, 0, 0, 7); ctx.fill();
    var g = ctx.createRadialGradient(x - 4, y - 5, 2, x, y, r);
    g.addColorStop(0, '#f1f5f9'); g.addColorStop(0.55, '#cbd5e1'); g.addColorStop(1, '#8fa3b8');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5; ctx.stroke();
    // coloured handle
    ctx.fillStyle = TEAM_COLOR[s.team];
    ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - r * 0.42, y); ctx.lineTo(x + r * 0.42, y); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '900 10px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(s.n || ''), x, y + r * 0.34); ctx.textAlign = 'left';
    if (scoring) {
      ctx.fillStyle = '#16a34a';
      ctx.beginPath(); ctx.arc(x + r * 0.85, y - r * 0.85, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '900 12px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('✓', x + r * 0.85, y - r * 0.85 + 0.5); ctx.textAlign = 'left';
    }
  }
  function drawSweeping() {
    var d = state.delivered, x = px(d.x), y = py(d.y);
    var speed = E.speedOf(d);
    if (state.sweeping) {
      // brush head just ahead of the stone, stroking side to side
      var sway = Math.sin(performance.now() / 55) * 13;
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x + sway + 26, y - 52); ctx.lineTo(x + sway, y - 24); ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x + sway - 17, y - 27, 34, 8);
      ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2;
      for (var i = -14; i <= 14; i += 5) {
        ctx.beginPath(); ctx.moveTo(x + sway + i, y - 19); ctx.lineTo(x + sway + i, y - 12); ctx.stroke();
      }
      labelPill('🧹 SWEEPING — friction −45%', x - 118, y - 46, '#92400e', 13.5);
    }
    labelPill(TEAM_NAME[d.team] + ' stone · ' + speed.toFixed(2) + ' m/s · ' + d.y.toFixed(1) + ' m',
          x - 108, y + 20, '#0f3a63', 12.5);
  }
  function drawPowerMeter() {
    var x = 442, y0 = 108, h = 500, w = 26;
    ctx.fillStyle = 'rgba(15,45,80,.88)';
    ctx.beginPath(); ctx.roundRect(x - 20, y0 - 42, w + 40, h + 92, 10); ctx.fill();
    label('POWER', x + w / 2, y0 - 26, '#fff', 'center', 10);
    var grad = ctx.createLinearGradient(0, y0 + h, 0, y0);
    grad.addColorStop(0, '#22c55e'); grad.addColorStop(0.65, '#f59e0b'); grad.addColorStop(1, '#ef4444');
    ctx.fillStyle = '#274b6e'; ctx.fillRect(x, y0, w, h);
    var fillH = h * state.power / 100;
    ctx.fillStyle = grad; ctx.fillRect(x, y0 + h - fillH, w, fillH);
    // draw-weight marker at 65%
    var my = y0 + h * (1 - 0.65);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x - 5, my); ctx.lineTo(x + w + 5, my); ctx.stroke();
    label('draw 65% →', x - 21, my, '#92400e', 'right', 11);
    label(Math.round(state.power) + '%', x + w / 2, y0 + h + 20, '#fde68a', 'center', 15);
    label(E.powerToSpeed(state.power).toFixed(2) + ' m/s', x + w / 2, y0 + h + 40, '#bfdbfe', 'center', 10);
  }
  function banner(text) {
    ctx.font = '900 21px system-ui, sans-serif';
    var w = ctx.measureText(text).width + 36;
    ctx.fillStyle = 'rgba(10,35,65,.93)';
    ctx.beginPath(); ctx.roundRect((canvas.width - w) / 2, 16, w, 44, 11); ctx.fill();
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fde68a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, 39); ctx.textAlign = 'left';
  }

  // ---------- panel ----------
  function $(id) { return document.getElementById(id); }
  function setStatus(t) { $('status-line').textContent = t; }
  function renderPanel() {
    var ls = liveScore(), t = totals();
    $('pill-end').textContent = 'END ' + Math.min(state.end, TOTAL_ENDS) + ' / ' + TOTAL_ENDS;
    var hammerTeam = state.phase === 'end-over' && state.pendingHammer ? state.pendingHammer : state.hammer;
    $('pill-hammer').textContent = '🔨 HAMMER: ' + TEAM_NAME[hammerTeam] + ' (last stone)';
    $('pill-score').textContent = 'RED ' + t.red + ' — ' + t.yellow + ' YELLOW';
    $('pill-live').textContent = ls.scoringTeam
      ? '● ' + TEAM_NAME[ls.scoringTeam] + ' LYING ' + ls[ls.scoringTeam]
      : '● HOUSE EMPTY';
    // scoreboard
    var head = '<tr><th></th>';
    for (var e = 1; e <= TOTAL_ENDS; e++) head += '<th>End ' + e + '</th>';
    head += '<th>Total</th></tr>';
    var rows = ['red', 'yellow'].map(function (team) {
      var cells = '<td class="team ' + (team === 'red' ? 'red-t' : 'yel-t') + '">' + TEAM_NAME[team] +
        (hammerTeam === team ? ' 🔨' : '') + '</td>';
      for (var e = 1; e <= TOTAL_ENDS; e++) {
        if (e <= state.ends.length) cells += '<td>' + state.ends[e - 1][team] + '</td>';
        else if (e === state.end && state.phase !== 'match-over')
          cells += '<td class="now">' + ls[team] + '*</td>';
        else cells += '<td>–</td>';
      }
      return '<tr>' + cells + '<td class="total">' + t[team] + '</td></tr>';
    }).join('');
    $('score-table').innerHTML = head + rows;
    // turn + remaining
    $('turn-line').innerHTML = state.phase === 'aim'
      ? '▶ ' + TEAM_NAME[state.turn] + ' to throw' + (state.turn === 'red' ? ' (you)' : ' (AI)') +
        ' · stone ' + (state.thrown[state.turn] + 1) + ' of ' + STONES_PER_END
      : state.phase === 'moving' ? '▶ Stone sliding…' : '▶ ' + (state.banner || '');
    ['red', 'yellow'].forEach(function (team) {
      var left = STONES_PER_END - state.thrown[team];
      $('dots-' + team).innerHTML = Array.from({ length: STONES_PER_END }, function (_, i) {
        return '<span class="dot ' + team + (i < state.thrown[team] ? ' used' : '') + '"></span>';
      }).join('');
      $('remain-' + team).textContent = left + ' left';
    });
    // house ranking
    $('ranking').innerHTML = ls.ranked.length ? ls.ranked.map(function (r, i) {
      return '<li class="' + (r.scoring ? 'scoring' : '') + '">#' + (i + 1) +
        ' <span class="chip ' + r.team + '"></span>' + TEAM_NAME[r.team] + ' stone ' + r.stone.n +
        '<span class="dist">' + r.distCm + ' cm</span>' +
        (r.scoring ? '<span class="check">✓ +1 pt</span>' : '<span class="nocheck">not counting</span>') +
        '</li>';
    }).join('') : '<li>No stones in the house yet.</li>';
    // shot log (latest 7)
    $('shot-log').innerHTML =
      '<tr><th>#</th><th>Team</th><th>Speed</th><th>Angle</th><th>Curl</th><th>Result</th></tr>' +
      state.shotLog.slice(-6).map(function (l) {
        return '<tr><td>' + l.n + '</td><td class="' + (l.team === 'red' ? 'red-t' : 'yel-t') + '"><b>' +
          TEAM_NAME[l.team] + '</b></td><td>' + l.speed.toFixed(2) + ' m/s</td><td>' +
          (l.angle >= 0 ? '+' : '') + l.angle.toFixed(1) + '°</td><td>' + l.curl +
          '</td><td class="result">' + l.result + '</td></tr>';
      }).join('');
    $('throw').disabled = !(state.phase === 'aim' && state.turn === 'red');
  }
  function syncControls() {
    $('power').value = state.power;
    $('angle').value = state.angleDeg * 10;
    $('power-val').textContent = Math.round(state.power) + '%';
    $('power-stop').textContent = E.stoppingDistance(E.powerToSpeed(state.power)).toFixed(1) + ' m';
    $('angle-val').textContent = (state.angleDeg >= 0 ? '+' : '') + state.angleDeg.toFixed(1) + '°';
    $('curl-left').classList.toggle('on', state.curl < 0);
    $('curl-none').classList.toggle('on', state.curl === 0);
    $('curl-right').classList.toggle('on', state.curl > 0);
  }

  // ---------- input ----------
  var chargeDir = 1, chargeTimer = null;
  function startCharge() {
    if (state.phase !== 'aim' || state.turn !== 'red') return;
    state.charging = true; chargeDir = 1;
    chargeTimer = setInterval(function () {
      state.power += chargeDir * 1.6;
      if (state.power >= 100) { state.power = 100; chargeDir = -1; }
      if (state.power <= 5) { state.power = 5; chargeDir = 1; }
      syncControls();
    }, 30);
  }
  function releaseCharge() {
    if (!state.charging) return;
    clearInterval(chargeTimer); state.charging = false;
    playerThrow();
  }
  canvas.addEventListener('mousemove', function (ev) {
    if (state.phase !== 'aim' || state.turn !== 'red' || state.charging) return;
    var r = canvas.getBoundingClientRect();
    var wx = (ev.clientX - r.left - CX) / SCALE;
    var wy = (BASE - (ev.clientY - r.top)) / SCALE;
    if (wy > 1) {
      state.angleDeg = Math.max(-6, Math.min(6, Math.atan2(wx, wy) * 180 / Math.PI));
      syncControls();
    }
  });
  canvas.addEventListener('mousedown', function () {
    if (state.phase === 'moving') state.sweeping = true; else startCharge();
  });
  window.addEventListener('mouseup', function () {
    if (state.phase === 'moving') state.sweeping = false;
    releaseCharge();
  });
  $('power').addEventListener('input', function () { state.power = +this.value; syncControls(); });
  $('angle').addEventListener('input', function () { state.angleDeg = +this.value / 10; syncControls(); });
  $('curl-left').onclick = function () { state.curl = -1; syncControls(); };
  $('curl-none').onclick = function () { state.curl = 0; syncControls(); };
  $('curl-right').onclick = function () { state.curl = 1; syncControls(); };
  $('throw').onclick = playerThrow;
  $('sweep').addEventListener('mousedown', function () { state.sweeping = true; });
  $('sweep').addEventListener('mouseup', function () { state.sweeping = false; });
  $('next-end').onclick = nextEnd;
  $('reset').onclick = freshMatch;
  $('demo').onclick = function () { preload('demo'); setStatus('Demo position reloaded: End 3, RED lying 2, RED to throw with the hammer.'); };
  window.addEventListener('keydown', function (ev) {
    if (ev.code === 'Space') {
      ev.preventDefault();
      if (state.phase === 'moving') state.sweeping = true;
      else if (!ev.repeat) playerThrow();
    }
    if (ev.key === 'ArrowLeft') { state.angleDeg = Math.max(-6, state.angleDeg - 0.2); syncControls(); }
    if (ev.key === 'ArrowRight') { state.angleDeg = Math.min(6, state.angleDeg + 0.2); syncControls(); }
    if (ev.key === 'ArrowUp') { state.power = Math.min(100, state.power + 2); syncControls(); }
    if (ev.key === 'ArrowDown') { state.power = Math.max(5, state.power - 2); syncControls(); }
    if (ev.key === 'a' || ev.key === 'A') { state.curl = -1; syncControls(); }
    if (ev.key === 'd' || ev.key === 'D') { state.curl = 1; syncControls(); }
    if (ev.key === 's' || ev.key === 'S') state.sweeping = true;
    if (ev.key === 'r' || ev.key === 'R') freshMatch();
  });
  window.addEventListener('keyup', function (ev) {
    if (ev.code === 'Space' || ev.key === 's' || ev.key === 'S') state.sweeping = false;
  });

  // ---------- boot (deterministic demo states for screenshots) ----------
  var q = new URLSearchParams(location.search);
  var shot = q.get('shot');
  if (q.get('match') === '1') freshMatch();
  else preload(shot === 'aim' || shot === 'sweep' || shot === 'end' ? shot : 'demo');
  if (shot === 'aim') setStatus('Charging: 72% power = takeout weight, curl right ↪. Release to deliver — hold mouse to charge in real play.');
  else if (shot === 'sweep') setStatus('RED stone sliding at 2.10 m/s — SWEEPING 🧹 cuts friction 45%, brush trail behind the stone.');
  else if (shot === 'end') setStatus('End 3 complete: RED scores 2 (22 cm ✓ and 67 cm ✓ beat YELLOW\'s best 76 cm). Hammer passes to YELLOW.');
  else if (q.get('match') !== '1') setStatus('End 3 in progress: RED lying 2, RED to throw, hammer RED 🔨. Aim with mouse, hold to charge, release to deliver.');
  if (shot === 'end') document.getElementById('next-end').classList.remove('hidden');
  renderPanel();
  requestAnimationFrame(frame);
})();
