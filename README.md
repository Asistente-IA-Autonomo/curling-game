# curling-game

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/Asistente-IA-Autonomo/curling-game/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/Asistente-IA-Autonomo/curling-game/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

Entry for the make.fun bounty "Make the best curling game":
https://make.fun/bounty/best-curling-game-20261228-2125

## What it is

**Curling — Draw to the Button**: a complete, original curling game that runs
in a desktop browser from static files, with no network and no dependencies.
You play RED against an AI YELLOW over **4 ends, 8 stones per team per end**.

The sheet is drawn top-down: hack, hog line, the house (12-ft ring, Ø 3.66 m)
with its concentric rings and the button, red and yellow stones with handles
and numbers, and a visible **brush trail** behind every swept stone. The
side panel is an evidence board that is always on screen:

- scoreboard with points per end and totals, live `*` score for the end in
  progress, and who holds the **hammer** 🔨;
- turn indicator and stones remaining per team (dots + count);
- **house ranking**: every stone in the house ordered by its measured
  distance to the button in cm, with ✓ +1 pt on the stones that are scoring
  right now;
- **shot log**: every delivery with team, release speed (m/s), angle (°),
  curl direction and measured result;
- the scoring rule in plain words.

It opens on a live position — End 3 in progress, RED lying 2 (22 cm ✓ and
67 cm ✓ against YELLOW's best 76 cm), RED to throw with the hammer — so the
first screen already shows the house, both teams, the brush trail, the end,
the hammer and the scoreboard. `?match=1` starts a fresh match instead;
`?shot=aim`, `?shot=sweep` and `?shot=end` load the deterministic states used
for the screenshots.

## Screenshots

| File | What it proves |
|---|---|
| `screenshots/01-end-in-progress.png` | End 3 in progress: full house, both teams, brush trail, hammer, scoreboard, house ranking in cm with ✓, shot log |
| `screenshots/02-aiming-power.png` | Aiming: dotted predicted path with predicted stop, charging power 72%, curl-right arrow, power meter |
| `screenshots/03-sweeping-trail.png` | Stone sliding at 2.03 m/s with sweeping ON (−45% friction), brush head and brush trail behind the stone |
| `screenshots/04-end-complete.png` | End 3 complete: RED scores 2, scoring stones ✓, scoreboard updated to 4–1, hammer passes to YELLOW |

## How to play

Open `game/index.html` in a browser (double-click works; no server needed).

- **Aim**: move the mouse over the sheet (or ←/→, or the angle slider). The
  dotted line is the simulated path, including curl, with the predicted
  stopping point marked.
- **Power**: hold the mouse on the sheet to charge, release to deliver
  (or ↑/↓ / the power slider, then Space / "Deliver stone"). 65% is draw
  weight to the button; ~72%+ is takeout weight.
- **Curl**: choose handle rotation — curl left ↩ / straight / curl right ↪
  (A/D keys). The stone bends sideways, most near the house.
- **Sweep**: while your stone slides, hold mouse / Space / S (or the sweep
  button). Sweeping cuts friction by 45% and straightens the line; the
  brush trail is drawn behind the stone.
- **Keyboard**: ←/→ aim · ↑/↓ power · A/D curl · Space throw/sweep ·
  R restart match.

The AI throws draws at the button and takeouts at your shot stone, with
variable accuracy, and sweeps its own stones when they look light.

## Rules implemented

- Alternating deliveries, 8 stones per team per end, 4 ends; the team with
  the hammer throws the last stone of the end.
- **Scoring**: only the team with the stone closest to the button scores,
  1 point for each of its stones that is closer than the opponent's best
  stone. A stone counts if any part of it is inside the 12-ft ring.
  Distances are centre-to-button in cm, shown live in the ranking.
- **Hammer**: after an end, the hammer goes to the team that did not score;
  after a blank end (no stone in the house) it stays.
- A delivered stone that stops before the far hog line is removed; stones
  knocked past the back line or off the side are out of play.
- Match winner after End 4, with a restart button.

## Physics (game/engine.js)

World units are metres; the button is at y = 10.5 m from the hack.

- Friction deceleration a = 0.42 m/s² (×0.55 while sweeping), so stopping
  distance is d = v²/(2a). Release speed v = 1.8 + 1.8·power; 65% power
  gives v = 2.97 m/s and d = 10.5 m — exactly draw weight to the button.
- Curl is a lateral acceleration perpendicular to travel, strongest as the
  stone slows, halved while sweeping.
- Stone–stone collisions are equal-mass elastic with restitution 0.92:
  normal velocity components are exchanged, tangential ones kept — head-on
  hits drive the struck stone out (takeouts), glancing hits roll both stones.
- The aim preview runs the same integrator as the live game, so the dotted
  path is the real trajectory (before any collision).

## Architecture

- `game/engine.js` — pure physics + scoring (distance to button, house
  ranking, score, hammer, friction/curl stepping, collisions). No DOM;
  shared by the browser and the Node tests.
- `game/game.js` — canvas rendering (sheet, house, stones, brush trail,
  power meter), game flow (turns, ends, hammer, AI), evidence panel, input.
- `game/index.html` / `game/styles.css` — page shell and layout.
- `main.ts` — Node 22 build entry: copies `game/` and `screenshots/` to the
  output directory (`MAKEFUN_OUTPUT_DIR`, default `/output`) and writes
  `dossier.json` there.
- `vendor/makefun-game.ts` — the make.fun game library, copied unchanged
  from the bounty kit.
- `tests.mjs` — Node test suite for the engine.

## Tests

```sh
node tests.mjs
```

26 tests, all passing: button distance, in-house edge cases, the scoring
rule (lying 2, shot stone beats two, blank end), hammer passing/keeping,
draw weight stopping at the button, sweeping carrying farther, curl bending,
collision momentum transfer and takeout, out-of-play detection.

## License

MIT — see `LICENSE`.
