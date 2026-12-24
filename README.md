# Undelivered

**Play it: https://spencer0.github.io/arena/**

An arena-combat roguelite designed around a GameCube controller. One fighter, one floor, twenty waves of undelivered mail. It runs in a desktop browser from a single file: `dist/index.html`.

## Play

Open `dist/index.html`. The first fight starts from the title screen.

| | GameCube | Keyboard and mouse |
|---|---|---|
| Move | Stick | WASD |
| Strike | A | Left click |
| Four moves | B, X, Y, Z | Q, E, R, right click |
| Dodge | L or R | Space |
| Switch target | C-stick | Tab |
| Pause | Start | Esc |

Xbox, PlayStation and Switch pads work too, with their own prompts. Everything can be changed in Options.

## Build and test

```bash
npm install
```
```bash
npm run build
```

| Command | What it does |
|---|---|
| `npm run dev` | Builds with test hooks and serves locally |
| `npm test` | Proves attacks avoidable with a bot that never attacks |
| `npm run bots` | Full balance report. Add a section name to run one part |
| `npm run smoke` | Plays whole runs in the real page with every weapon |

## Where things are

- `src/sim`: rules, monsters, bosses, moves, weapons, upgrades, saves. Runs without a browser.
- `src/render`, `src/audio`, `src/ui`, `src/input.js`, `src/main.js`: everything you see, hear and press.
- `bots`: automated players, balance and fairness tools.
- `docs`: [report](docs/REPORT.md), [decisions](docs/DECISIONS.md), [lexicon](docs/LEXICON.md), [hardware checklist](docs/HARDWARE_CHECKLIST.md).
