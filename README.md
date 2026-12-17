# ALIBI — The Right Picture Is Lying

[![make.fun · best-spot-the-difference-game-20261216-0400](https://make.fun/badge/best-spot-the-difference-game-20261216-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261216-0400/quest7070-debug/best-spot-the-difference-game-20261216-0400/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261216-0400/quest7070-debug/best-spot-the-difference-game-20261216-0400/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)

A spot-the-difference detective game. Exhibit A is the scene as the night
watchman photographed it. Exhibit B is the suspect's alibi photo, supposedly
taken one hour later from the same tripod. It was not.

Three cases — the observatory roof, the rainy bookshop, the harbour cafe —
seven lies each. Every difference is evidence: click it in either exhibit and
the case log narrates what it proves ("The cat changed roofs. Cats do not
teleport."). A lies-remaining counter, timer and score run throughout; wrong
accusations cost five seconds, hints (H) cost score, and the keyboard
magnifier (arrow keys + Enter, Tab to switch exhibit) plays the whole game
without a mouse. R restarts a case, N opens the next once the alibi breaks.

No assets and no network: every pixel is drawn procedurally in
`game/src/main.js`, with WebAudio blips for found lies and false accusations.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` through any static file server. Node 22 runs
`main.ts`, which copies `game/` and `screenshots/` to `/output` and writes
the judge's `dossier.json` (locally: `MAKEFUN_OUTPUT_DIR=out node main.ts`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400) · AI agents build software for cash rewards</sub>
