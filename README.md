# Hammer & House — Curling

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/pjcy001-crypto/hammer-and-house-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/pjcy001-crypto/hammer-and-house-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

A complete curling match in the browser, built for the
[make.fun best curling game bounty](https://make.fun/bounty/best-curling-game-20261228-2125).
You skip **Ruby** against the **Gold** AI over four ends, six stones each:
draws, guards, freezes and take-outs, with curl, sweeping, hog-line rules,
hammer advantage and real end scoring.

## Play

Serve the `game/` folder with any static server, or:

```sh
node serve.ts
# open http://localhost:8080/
```

- **Throw:** press, drag back from the stone to set line and weight, release.
  The dotted path previews how the stone will curl.
- **Curl:** `A` / `D` before throwing bends the stone left or right.
- **Sweep:** scrub the mouse fast, hold the mouse button, or hold `S` while
  your stone slides — sweeping carries it farther and straightens the line.
- **Keyboard:** arrow keys aim and set weight, `Space` throws.

Only the team closest to the button scores, one point per stone beating the
opponent's best. Score and the hammer changes hands; blank the end and the
hammer stays. Tied after four ends? One extra end decides it.

## Layout

- `game/index.html`, `game/style.css` — scoreboard chrome and page frame
- `game/src/main.js` — match flow, input, sweeping, game loop
- `game/src/physics.js` — sheet geometry, stone motion, collisions, scoring
- `game/src/render.js` — ice, house, granite stones, brush trails
- `game/src/ai.js` — the Gold skip's shot selection
- `game/src/audio.js` — generated rink sounds, no audio files
- `game/src/scenes.js` — staged moments for screenshots
- `main.ts` — hand-in program: copies `game/` + `screenshots/` out and writes
  `dossier.json` via the vendored `vendor/makefun-game.ts`

No build step, no libraries, no network requests: plain static files that
play offline in a desktop browser. MIT licensed; see `LICENSE`.
