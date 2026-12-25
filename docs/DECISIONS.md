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

## After the first real playtest
- **Unlocks moved into the run.** Moves, back-room upgrades and floors are no longer bought. A beaten wave can turn up a parcel; mail thieves always carry one; bosses drop weapons. The new move or upgrade is put straight onto the next card row, so a win is usable at once. Dry waves raise the odds.
- **Dropped weapons can be used on the spot.** Upgrades made for the old weapon become sharpening on the new one, so swapping never wastes picks.
- **Sharpening** is a plain card: +15% weapon damage, up to five.
- **Postage buys two things:** weapon ranks and benefit points. The shop shelves are gone and upstairs has four doors and three small links.
- **Attack moves are heavier and rarer:** about 2 to 3 times the damage, 40% longer cooldown. Paper Cut and Mail Hook keep their short cooldowns because they are movement, and move hits do not pause the game: the first version did both and felt sluggish. Mail Hook gained most. Playtest feedback was that mashing strikes beat using moves; measured, one attack move did 7 to 29% of a run's damage, now 12 to 31%.
- **Mail thieves** also turn up in about a third of ordinary waves.
- Balance targets are not re-measured against these rules yet. Fun first, then a balance pass, at the player's request.

