# Lexicon

Every term from the brief, with where to find it in the game. Deliberate cuts are marked **Cut** with the reason. `tools/lexicon.mjs` checks that none is missing.

## 1. Design
- **core loop**, **run loop**, **meta loop**: fight, choose, fight (`main.js` `nextWave`/`offer`); 20 waves (`sim/run.js`); parcels, postage for weapon ranks and benefits, next run (`sim/meta.js`).
- **second-to-second gameplay**, **commitment**, **tension and release**: wind-up, active and recovery on every swing; long openings after big attacks.
- **game pillars**, **scope discipline**, **kill your darlings**, **vertical slice quality**: `docs/DECISIONS.md`.
- **player fantasy**, **hook**, **high concept**, **USP**: an unsent letter fights the dead-letter office's undelivered mail, with four moves that change one another.
- **verbs**, **orthogonal design**: each move has its own verb, printed on its card (`verb` in `sim/moves.js`).
- **agency**, **possibility space**, **depth versus complexity**, **elegance**: four slots, six statuses, 22 reactions. One rule per reaction.
- **mastery**, **skill expression**, **skill floor**, **skill ceiling**, **flow state**: perfect dodge, keen beat, nib tip, First Class release, active reload.
- **risk versus reward**: Express waves, bargains, holding a charge.
- **ludonarrative harmony**, **MDA**, **tone bible**: posting, stamping, sealing and returning are both the story and the mechanics. Rules of tone are in `docs/DECISIONS.md`.
- **one-more-run effect**: "Go again" is the default button on the death sheet.

## 2. Controls (`src/input.js`)
- **input mapping**, **remapping**, **face buttons**: `STD`, `Calib`, the Change buttons screen.
- **analog trigger**, **digital click**: trigger point option; the click counts as a full press.
- **octagonal gate**, **notch**: the calibration step "roll the stick round its edge" learns the reach of each direction.
- **dead zone**, **radial dead zone**, **response curve**: options, applied to stick length and not per axis.
- **stick calibration**, **drift**, **snapback**: rest position is learned; re-centre option; a menu direction needs the stick to return first.
- **polling rate**, **input latency**: pads are read at the start of the frame that simulates and draws them.
- **input buffer**, **input priority**, **input eating**: `sim/player.js` buffer; dodge outranks moves, moves outrank strikes; a refused press shakes its slot and clicks.
- **coyote time**: **Cut** as a jump rule, since there is no jumping or ledge. Dodge i-frames cover the same late press.
- **chorded input**: **Cut**. Nothing needs two buttons at once, by request.
- **hold versus tap**: stamp, mailbag and umbrella, with a press-on press-off option.
- **hot-plug**, **device detection**, **glyph swapping**: connect events, `family()`, `glyph()`.
- **aim assist**, **soft lock**, **hard lock**, **target magnetism**, **target priority**: `pick()` in `sim/player.js`. The C-stick or Tab switches and holds a target.
- **thumb travel**, **muscle memory**, **ergonomics**: strike on the big A, moves around it, dodge under either index finger.
- **rumble profile**, **haptic language**: per-event motor pairs in `Game.on`.
- **control parity**: bot scheme comparison in `docs/REPORT.md`.

## 3. Combat feel (`src/sim/player.js`, `world.js`, `render/`)
- **game feel**, **juice**, **crunchy**, **snappy**, **weighty**, **tactile**: hit pause, sparks, shake, pose and layered sound per hit weight.
- **startup frames**, **active frames**, **recovery frames**, **frame data**, **frame advantage**: `su`, `ac`, `re` on every step in `sim/weapons.js`.
- **i-frames**, **hitbox**, **hurtbox**: dodge invulnerability; `inShape`; player radius.
- **hit-stop**, **hit-stun**, **block-stun**: `freeze`; `stagger`; umbrella guard hits push you back briefly.
- **stagger**, **poise**, **super armour**, **hyper armour**: poise on every foe; Rubber Stamp swings and Brace shrug off light hits.
- **knockback**, **launch**, **wall splat**: impulses; `launch`; Pigeonholed.
- **juggle**: airborne foes can be hit, and a heavy blow ends it (Dead Weight). There is no long air combo by design.
- **knockdown**, **okizeme**: **Cut** as separate states. Landing from a launch leaves a short stun instead; lying down hides poses from this camera.
- **cancel window**, **dodge cancel**, **animation cancel**: `can()` in `sim/player.js`.
- **combo string**, **finisher**, **chain**, **link**, **confirm**: weapon steps; moves cancel sooner after a hit lands.
- **whiff**, **whiff punish**, **punish window**: foe recoveries; your own missed swing recovers more slowly into a move.
- **trade**, **counter-hit**: armoured trades; hits after a perfect dodge land harder.
- **spacing**, **footsies**, **neutral**, **pressure**, **tempo**: pen range, Nib and Signet, tokens that ebb and flow.
- **just frame**, **perfect dodge**, **parry**: keen beat, First Class; last-instant dodge; umbrella and Return to Sender.
- **root motion**, **attack lunge**, **attack magnetism**, **turn rate**, **acceleration curve**: `lunge` closes only the gap to the target; movement ramps.
- **anticipation**, **follow-through**, **smear frame**, **impact frame**: wind, hit and follow poses; weapon ribbons stand in for smears; white hit flash.
- **screen shake**, **camera punch**, **time dilation**, **damage numbers**: `sh`, zoom punch, perfect-dodge slowdown, numbers that can be hidden.

## 4. Moves (`src/sim/moves.js`, `reactions.js`)
- **loadout**, **kit**, **active ability**, **cooldown**, **charge**: four slots; cooldown sweep; Rubber Stamp charge.
- **resource builder**, **resource spender**, **cooldown reduction on hit**, **opportunity cost**: strikes refund cooldowns; stamps are built then cancelled; a fifth move must replace one.
- **setup**, **payoff**, **primer**, **detonator**, **combo**: ink, wax, stamps and twine, then fire, heavy blows and Cancel.
- **synergy**, **anti-synergy**, **emergent interaction**, **systemic rule**: `REACT`; "Works with" line; fire removes the wax you wanted to shatter.
- **status effect**, **stack**, **proc**, **trigger**, **internal cooldown**: `apply`; stamps to three; upgrade hooks `p.fire`.
- **crowd control**, **root**, **slow**, **displacement**: wax holds in place; ink slows; hook, bellows and band move foes.
- **silence**: **Cut** as a status. Interrupting an attack does the same job with one fewer rule.
- **area denial**, **zoning**, **gap closer**, **disengage**: Inkwell and Struck Match; Paper Cut; Forwarding Address.
- **burst**, **sustained damage**, **damage over time**: Paperweight; the clerk and lamp; burning.
- **shield**, **damage reduction**, **reflect**: Parcel wrap; Brace; Return to Sender.
- **lifesteal**: healing on specific feats through upgrades and Insurance, never a flat drain, so healing stays scarce.
- **deployable**, **trap**, **totem**, **tether**, **mark**: lamp and clerk; ink and forwarding address; decoy; twine; postmark.
- **conversion**: Ditto and Intercept turn one attack into another.
- **build-defining**, **enabler**, **glue pick**, **skill cap**, **combo expression**, **versatility**, **niche**: upgrade rarities 1 to 3 and `docs/REPORT.md` pick data.

## 5. Weapons (`src/sim/weapons.js`)
- **moveset**, **archetype**, **reach**, **sweep arc**, **attack speed**, **cadence**, **stance**, **charge attack**: eight weapon tables.
- **sweet spot**, **tipper**, **sour spot**: Fountain Pen nib and barrel.
- **reload rhythm**: Franking Gun. **combo tree**: Shears change string on each dodge.
- **signature mechanic**, **weapon identity**, **silhouette**, **trail**, **heft**: one skill word each; own model, ribbon, sound and health.
- **weapon mastery**: wins per weapon are counted on Ferrule's wall.
- **sidegrade**, **viability**, **tier list**: balance table in `docs/REPORT.md`.
- **aspect**, **transformation**: weapon-only upgrades that change how the weapon works.
- **unlock condition**, **aspirational item**: beat a boss and it may drop a weapon; beat a wave and a parcel may hold a move (`sim/meta.js` `openBox`).
- **feel test**: rehearsal room.

## 6. Monsters (`src/sim/monsters.js`)
- **enemy archetype**, **support unit**, **glass cannon**, **tank**, **swarmer**, **artillery**, **zoner**, **ambusher**: Bellhop, Fragile, Heavy Goods, Chainling, Frankotype, Old Inkwell, Whisper and more.
- **telegraph**, **tell**, **wind-up**, **ground decal**, **danger zone**, **safe spot**: every hostile zone draws its exact edge from the first frame of its warning.
- **skill shot**, **projectile speed**, **leading shot**, **homing**, **tracking cutoff**: tier 2 and 3 aim ahead; aim locks before the blow.
- **AoE**, **cone**, **line**, **donut**, **lingering hazard**: shape types c, k, l and o; pools.
- **bullet pattern**, **pattern density**: Quillback, Frankotype.
- **attack token**, **aggression budget**, **cooldown staggering**: `take` and `give` in `sim/world.js`.
- **threat budget**, **wave budget**, **encounter composition**, **spawn choreography**, **ramp**: `compose` in `sim/run.js`.
- **flanking**, **kiting**, **leash**: Whisper appears behind; ranged foes back away; the rim holds everyone in.
- **target priority**: Secretary, Bellhop and Sealbearer are worth reaching first.
- **elite**, **affix**, **enrage**: six badges; the Express badge speeds a foe up.
- **mix-up**, **delay attack**, **feint**, **combo extension**: Jack, Nib, Signet at higher tiers; feints flash hollow.
- **state machine**: each foe is a generator script. **behaviour tree**, **utility AI**: **Cut**. Scripts are easier to read and to audit for fairness.
- **perception**, **reaction window**, **crowd readability**: decoys draw foes; no tell under 0.4 s in the audit.
- **difficulty spike**, **damage sponge (avoid)**: difficulty adds tiers and badges first; ordinary waves average about 42 s.

## 7. Bosses (`src/sim/bosses.js`)
- **set piece**, **spectacle**, **entrance**, **signature move**, **catharsis**, **victory lap**: entrance card, own theme, break-apart death, quiet after it.
- **phase transition**, **health gate**, **desperation phase**: thirds of the bar; the third phase changes the question.
- **stagger bar**, **break state**, **punish window**: gold bar under the health bar, then Broken.
- **ultimate**, **wipe mechanic**: the largest attacks are marked for longest. No attack kills from full health.
- **soft enrage**: phases quicken; there is no hard timer.
- **choreography**, **dance**, **attack rotation**, **weighted random**: shuffled bags in `bag()`, so nothing repeats too often.
- **anti-cheese**, **arena control**, **positional requirement**, **stack and spread**: Ransom Note's NEAR and FAR; Avoirdupois tilts the floor; standing still never works (exploit bots).
- **add phase**, **bullet hell moment**, **tether mechanic**, **line-of-sight mechanic**: Chain Letter splits; Postmaster's sorting; Yours & Mine are bound together; paperweights and walls you place block shots.
- **tension curve**, **pattern recognition**, **knowledge check**, **execution check**, **skill check**: one idea each, taught in phase one.
- **no-hit run**: waves cleared without a scratch are praised on the result sheet.

## 8. Runs (`src/sim/run.js`, `upgrades.js`)
- **roguelite**, **run**, **seed**, **draft**, **pick one of three**, **rarity**, **weighting**, **pity timer**, **reroll**, **banish**, **lock**: `makeOffer`; Hold is the lock.
- **pool dilution**: bought upgrades widen the pool, and tag weighting keeps offers on build.
- **build path**, **pivot**, **archetype**, **enabler**, **payoff**, **capstone**: tags; rarity 3.
- **power curve**, **power spike**, **scaling**, **additive**, **multiplicative**, **diminishing returns**, **soft cap**, **hard cap**, **breakpoint**: `dmgMul`; stagger resistance builds up; stamps cap at three.
- **risk-reward bargain**, **curse**: rarity 4 offers name their price.
- **high-roll**, **low-roll**, **input randomness**, **output randomness**, **RNG mitigation**: chance decides offers and never whether a hit lands.
- **snowball**, **comeback**: Tea and Toast appears when hurt.
- **pacing**, **breather**, **sawtooth intensity**, **run variety**: wave types; bosses on fives.
- **dead pick**, **trap pick**, **auto-pick (avoid)**: pick rates in `docs/REPORT.md`.

## 9. Meta (`src/sim/meta.js`)
- **meta-progression**, **hub**, **persistent currency**, **soft currency**, **sink**, **faucet**: postage. There is one currency, so soft and persistent are the same.
- **unlock track**, **gating**, **milestone**: waves reveal weapons, wins reveal surcharges and fragments.
- **prestige**: **Cut**. Resetting progress would hide content already earned.
- **ascension**, **heat level**, **modifier**: ten surcharges.
- **mastery challenge**, **aspirational goal**: surcharge 10; a win with each weapon.
- **codex**, **bestiary**, **completionist**, **long tail**: Moth's shelf.
- **respec**: benefits move freely. **grind (avoid)**, **power creep**, **vertical progression**: six points and no more. **sideways progression**: everything else.
- **retention through quality**: no timers, streaks or daily tasks.
- **restart friction**, **time-to-fun**: one press from death to wave one.
- **death recap**, **reactive dialogue**, **environmental change**, **true ending**: result sheet; `story.js`; your weapon leaves its hook in the hub; deliver yourself.

## 10. Arenas and camera (`src/render/arena.js`, `view.js`)
- **arena metrics**, **playable bounds**, **blocking volume**: one 13-unit circle for every floor.
- **sightline**, **occlusion handling**: nothing tall stands on the near side.
- **framing**, **composition**, **camera boom**, **field of view**, **camera lag**, **look-ahead**, **dynamic framing**, **weighted target group**, **soft zone**: `cam` in `view.js`.
- **parallax**, **set dressing**, **backdrop**, **skybox**, **focal point**, **negative space**, **diorama**, **theme kit**: seven floors with their own architecture and sky dome.
- **value contrast**, **visual noise floor**, **figure-ground separation**: quiet floors; bright figures with rim light.
- **palette swap (avoid)**: each floor has separate geometry, light, life and music.
- **ambient animation**, **reactive environment**, **destruction dressing**: crumpled-paper onlookers that jump when the fight does, scars, breakable paperweights.

## 11. Art (`src/render/models.js`, `anim.js`, `fx.js`)
- **art bible**, **shape language**, **silhouette**, **proportions**, **appeal**, **turntable**: families share shapes; `tools/sheet.mjs` renders line-ups.
- **line of action**, **key pose**, **breakdown**, **spacing**, **timing**, **ease**, **squash and stretch**, **exaggeration**, **hold**, **smear**: `ATK` pose tables timed from the simulation.
- **overlapping action**, **secondary motion**, **cloth and hair motion**: scarf and satchel lag behind the body.
- **animation blending**, **additive layer**: poses ease and add over a walk cycle.
- **inverse kinematics**: **Cut**. The floor is flat, so stride length is matched to ground speed instead.
- **facial expression**, **idle personality**: eyes and brows; every foe idles in its own way.
- **value structure**, **colour script**, **accent colour**, **saturation hierarchy**: red and white belongs to danger only.
- **triangle budget**, **topology**, **edge flow**: 23k to 250k triangles a scene.
- **UV unwrap**, **texel density**, **texture atlas**, **hand-painted texture**, **vertex colour**: twelve painted layers in one array texture, tinted by vertex colour.
- **trim sheet**: **Cut**. Painted layers with vertex colour cover the same need.
- **rig**, **skinning**: one bone per vertex, as in the period quoted. **morph target**: **Cut**, bone scaling does it.
- **LOD**: **Cut**. The camera distance barely changes.
- **flipbook**: **Cut**. Particles change by scale, spin and fade from single frames.
- **ribbon trail**, **particle burst**, **telegraph decal**, **dissolve**, **hit spark**, **debris**, **shockwave**, **VFX timing**, **VFX readability**, **effect opacity control**: `fx.js`; the Your own effects option.
- **afterimage**: **Cut**. The dodge uses a paper streak that hides less.

## 12. Lighting and shading (`src/render/gfx.js`)
- **key light**, **directional light**, **fill light**, **hemisphere light**, **ambient light**, **bounce light**, **rim light**, **backlight**, **kicker**, **three-point lighting**, **character light**: `uKey`, `uSky`, `uGnd`, `uRim`.
- **point light**, **muzzle light**, **impact flash**, **light falloff**, **attenuation**: four moving lights lent to attacks.
- **practical lights**, **motivated lighting**, **emissive**: lamps glow and the key comes from their side.
- **colour temperature**, **warm-cool contrast**, **chiaroscuro**, **low-key**, **high-key**, **exposure**, **colour grading**, **split toning**, **vignette**, **filmic curve**, **tone mapping**: per-floor `lift` and `finish()`.
- **blob shadow**, **contact shadow**: footing ring. **soft shadow**, **penumbra**: shadows thin with height.
- **shadow map**, **shadow bias**, **light probe**, **irradiance**, **global illumination**, **baked lightmap**, **ambient occlusion**, **spot light**, **area light**: **Cut**. Flat stencil shadows and a painted floor are sharper here and cost far less on integrated graphics.
- **god rays**, **volumetrics**, **light shafts**, **gobo**, **light cookie**, **height fog**: **Cut**. They wash across the floor where danger is drawn.
- **atmospheric haze**: distance fog.
- **bloom**, **halation**, **HDR**, **LUT**: **Cut**. Each needs a full-screen pass; glow is painted into the sprites instead.
- **Lambert**, **half-Lambert**, **wrapped diffuse**, **toon ramp**, **gradient ramp**, **cel shading**: soft two-step ramp.
- **Blinn-Phong**, **specular highlight**, **gloss**, **roughness**, **Fresnel**, **rim shader**: per-material values.
- **matcap**, **environment map**, **cube map**: a two-colour sky and ground reflection for metal and glass.
- **planar reflection**, **normal map**, **triplanar mapping**, **subsurface scattering**, **refraction**, **depth fade**, **soft particles**, **flow map**, **distortion**, **heat haze**: **Cut**. Off style, or unreadable at this distance, or a second pass.
- **texture splatting**, **scrolling UVs**, **translucency**: floor scars; the danger stripes crawl; fades.
- **vertex displacement**: **Cut**. Movement comes from bones, which the shadows follow correctly.
- **hit flash**, **stencil**, **dithering**, **colour banding**, **alpha blending**, **additive blending**, **premultiplied alpha**, **draw order**, **overdraw**: `finish()` dithers; sprites share one blend.
- **outline**, **x-ray silhouette**: **Cut**. Rim light and footing rings separate figures, and nothing hides the player.
- **anti-aliasing**, **gamma-correct**: multisampled canvas. Shading in gamma space is a period choice, not an oversight.

## 13. Audio (`src/audio/`)
- **adaptive score**, **vertical layering**, **stem**, **horizontal resequencing**, **quantised transition**, **tempo sync**, **drop**, **crossfade**, **stinger**, **leitmotif**: `music.js`, 17 tracks; layers follow the fight and changes wait for the bar.
- **ducking**, **sidechain**: `dip`. **mix bus**, **headroom**, **loudness**, **dynamic range**, **mix clarity**, **frequency masking**, **ear fatigue**: six buses and a limiter; tells have their own bus.
- **spatialisation**, **panning**, **reverb zone**: stereo pan and one shared room.
- **priority system**, **voice limiting**, **voice stealing**: `can()` caps each kind. New sounds are dropped, not stolen, except tells, which have the highest cap.
- **round robin**, **pitch variation**: every hit is synthesised afresh.
- **foley**, **sweetener**, **transient**, **body**, **tail**, **sub impact**, **whoosh**, **earcon**, **one-shot**: `hit`, `ui`.
- **audio telegraph**: each named attack has its own motif, ending on the blow. **low-health filter**: music muffles and a heartbeat starts. **ambience bed**: `ambient`.

## 14. Teaching and interface (`src/main.js`, `ui/`)
- **FTUE**, **onboarding**, **contextual prompt**, **progressive disclosure**, **tooltip nesting**: `coach`; the pause sheet explains the whole build in one level.
- **affordance**, **signifier**, **diegetic UI**, **HUD**, **peripheral readability**, **information hierarchy**, **glanceability**: stamps, letters and postmarks.
- **cooldown sweep**, **health bar chip damage**, **button glyph**, **focus state**, **navigation wrap**, **input lockout**, **confirm hold**: the lockout covers offers; giving up a run asks twice in place of a hold.
- **keyword highlighting**, **microcopy**, **comparison view**: names in bold; the replace-a-move screen shows all four.
- **transition timing**, **stagger**, **nine-slice**, **type scale**, **contrast ratio**, **safe area**: `style.css`. Frames are CSS borders in place of nine-slice images.
- **training mode**: rehearsal room. **hitbox view**: markings already show the exact edge.
- **input display**: **Cut**. The slots and strike poses show the same thing.
- **quality of life**: resume, export, hold an offer. **localisation-ready**: **Cut**. Text sits beside its rule in code; English only.

## 15. Performance
- **frame budget**, **frame time**, **frame pacing**, **1% low**, **0.1% low**, **stutter**, **hitch**, **jank**, **profiling**: `tools/perf.mjs`; numbers in `docs/REPORT.md`.
- **input-to-photon latency**, **fixed timestep**, **interpolation**, **tick rate**, **main thread**: `Game.loop`.
- **determinism**, **replay**: same seed and inputs give the same run (`bots/suite.mjs determinism`).
- **CPU-bound**, **GPU-bound**, **fill rate**, **dynamic resolution**, **scalability**: resolution drops before frames do.
- **draw call**, **batching**, **instancing**, **culling**, **object pooling**, **garbage collection pressure**: about 40 draws at worst; sprites live in fixed buffers.
- **asset preloading**, **shader warm-up**, **cold start**, **texture memory**: `warm()` behind the title bar.
- **performance regression**, **soak test**, **stress test**: smoke runs play full 20-wave runs. **thermal throttling**: automatic sharpness reacts to it, though it was not tested on hardware.

## 16. Testing (`bots/`, `tools/`)
- **playtest**, **Monte Carlo simulation**, **regression suite**, **seed sweep**, **fuzzing**, **smoke test**, **golden replay**, **soak**: `suite.mjs`, `audit.mjs`, `smoke.mjs`.
- **telemetry**, **funnel**, **churn point**: **Cut** for real players. The game sends nothing anywhere. Bots supply the numbers.
- **kill screen**: result sheet. **death heatmap**: `bots/why.mjs` ranks deaths by attack; position is not mapped.
- **sensitivity analysis**, **tuning pass**, **knob**, **data-driven tuning**, **buff**, **nerf**: `TUNE` and `autotune.mjs`.
- **outlier**, **dominant strategy**, **degenerate strategy**, **exploit**, **cheese**, **infinite**, **Pareto frontier**: exploit bots, pick tables.
- **win rate**, **pick rate**, **win-rate delta**, **time-to-kill**, **damage uptime**, **hits taken per wave**: suite output.
- **severity**, **repro steps**, **bug bash**, **release candidate**: known issues in `docs/REPORT.md`.
