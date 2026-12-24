# Decisions

**Premise.** You are the Carrier, a letter that was never sent. Below the Night Office is the Sorting Floor, where undelivered mail comes to life each night. Dying is being returned to sender. Waves are deliveries, the shop is a post-office counter and the last boss is the man who keeps everything.

**Tone.** Dry, kind and short. Nobody explains the joke. Bosses mean what they say. Red and white airmail stripes belong to danger and to nothing friendly.

| Decision | Why |
|---|---|
| Browser, plain JavaScript, three.js, one HTML file | Opens from a link, nothing to install, starts in seconds. Fonts and sound are inside the file. |
| The simulation knows nothing about the screen | The same code runs in bots, tests and the game, so balance numbers are about the real game. |
| Sixty ticks a second, and one tick per frame on a 60 Hz screen | Input is read, simulated and drawn in one frame. Faster screens interpolate. |
| No post-processing | Integrated graphics cannot spare full-screen passes at 1080p. Grading, vignette and dither sit in each shader. |
| Synthesised sound and music | No loading, no repeated samples, and each of the attacks gets a motif that ends exactly on the blow. |
| Each weapon sets your health | At equal health the Franking Gun won 81% of expert runs even at 35% damage, because distance is safety. Health is printed on each weapon, so the trade is visible. |
| Swings cut small shots, and a dodge cancels a wind-up | Bots showed most melee damage came while committed to a swing. |
| Monsters are generator scripts, not behaviour trees | Each attack reads top to bottom, which makes the fairness audit practical. |
| Permanent power is six points | A new save must be able to win. Money buys variety after that. |
| Danger is striped and outlined as well as coloured | It reads without colour vision, and the colour can be changed. |

**Cut**
- Knockdown state, silence, chorded inputs, inverse kinematics, bloom, soft shadows and translation. Reasons are in `LEXICON.md`.
- Real-player telemetry. The game makes no network requests.
