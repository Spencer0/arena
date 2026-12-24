// Upgrades. r: 1 common, 2 rare, 3 build-defining, 4 bargain (real price). tags drive the "works with" signal.
// on.* hooks: (world, player, a, b, count). mul: added to the damage multiplier.
import { len, dist, angTo, TAU, PI } from './math.js';
import { MOVES, MOVE_IDS } from './moves.js';
import { WPN } from './weapons.js';
const S = Math.sin, C = Math.cos;
const P = {
  // ── stamps
  triplicate: { n: 'In Triplicate', d: 'Foes can hold two more stamps.', r: 1, tags: ['stamp'], need: ['stamp'] },
  registered_mail: { n: 'Paid in Full', d: 'Cancelling a stamp brings moves back almost twice as fast.', r: 2, tags: ['stamp'], need: ['stamp'] },
  chain_cancel: { n: 'Circular', d: 'Cancelling a stamp stamps everyone nearby.', r: 2, tags: ['stamp'], need: ['stamp'] },
  forward_mail: { n: 'Please Forward', d: 'When a stamped foe dies its stamps jump to another.', r: 1, tags: ['stamp'], need: ['stamp'] },
  postal_inspector: { n: 'Postal Inspector', d: 'Cancelled stamps hit half again as hard.', r: 1, tags: ['stamp'], need: ['stamp'] },
  notary: { n: 'Notary', d: 'Your finishers stamp whoever they hit.', r: 2, tags: ['stamp', 'fin'], on: { fin: (w, p, e, o) => { if (!o.pop) w.after(1, () => e.alive && w.apply(e, 'stamp')); } } },
  // ── fire
  kindling: { n: 'Dry Kindling', d: 'Burning hurts far more.', r: 1, tags: ['fire'], need: ['fire'] },
  volatile: { n: 'Volatile Ink', d: 'Blackfire explosions are bigger and stronger.', r: 2, tags: ['fire', 'ink'], need: ['fire', 'ink'], all: 1 },
  hot_foot: { n: 'Hot Foot', d: 'Your dodge leaves a strip of fire.', r: 2, tags: ['fire', 'dodge'], on: { dodgeend: (w, p) => { for (let i = 0; i < 3; i++) w.field('fire', p.x - S(p.dir) * i * 1.3, p.z - C(p.dir) * i * 1.3, 1, 110, { id: 'hot_foot' }); } } },
  ember_heart: { n: 'Ember Heart', d: 'Hits on burning foes sometimes throw off a seeking ember.', r: 2, tags: ['fire', 'proj'], need: ['fire'], on: { atk: (w, p, e) => { if (e.st.burn > 0 && p.icd('ember', 16)) w.shot({ x: e.x, z: e.z, a: w.rng.r(0, TAU), v: .22, hom: .1, dmg: 7, el: 'fire', life: 60, src: 'proj', id: 'ember_heart', skin: 'ember', skip: e }); } } },
  pyre: { n: 'Funeral Pyre', d: 'Burning foes explode when they die.', r: 2, tags: ['fire'], need: ['fire'], on: { kill: (w, p, e) => { if (e.st.burn > 0) w.blast(e.x, e.z, 2.8, { dmg: 20, el: 'fire', h: 1, k: .15, src: 'env' }); } } },
  // ── ink & static
  blot_out: { n: 'Blot Out', d: 'Inked foes take a quarter more from everything.', r: 1, tags: ['ink'], need: ['ink'], mul: (w, p, e) => e.st.ink > 0 ? .25 : 0 },
  wet_signature: { n: 'Wet Signature', d: 'Your first hit after a dodge splashes ink.', r: 1, tags: ['ink', 'dodge'], on: { dodge: (w, p) => { p.wetT = w.t + 80; }, atk: (w, p, e) => { if (p.wetT > w.t) { p.wetT = 0; w.apply(e, 'ink'); w.field('ink', e.x, e.z, 1.6, 200); } } } },
  static_cling: { n: 'Static Cling', d: 'Every eighth hit throws a spark that jumps to three foes.', r: 2, tags: ['bolt'], on: { atk: (w, p, e) => { p.stc = (p.stc || 0) + 1; if (p.stc >= 8) { p.stc = 0; let c = e; const s = new Set([e]); w.apply(e, 'bolt'); for (let i = 0; i < 3; i++) { const n = w.nearest(c, 5, s); if (!n) break; w.emit('arc', { a: { x: c.x, z: c.z }, b: { x: n.x, z: n.z } }); w.hit(n, { dmg: 9, el: 'bolt', src: 'proj', id: 'static_cling' }); s.add(n); c = n; } } } } },
  ground_wire: { n: 'Ground Wire', d: 'A last-instant dodge calls down static on everyone close.', r: 2, tags: ['bolt', 'dodge'], on: { perfect: (w, p) => { for (const e of w.near(p, 5)) { w.emit('arc', { a: p, b: e }); w.hit(e, { dmg: 14, el: 'bolt', h: 1, src: 'proj', id: 'ground_wire' }); } } } },
  // ── wax & weight
  brittle: { n: 'Brittle', d: 'Shattering wax sprays more shards and hits harder.', r: 1, tags: ['wax'], need: ['wax'] },
  slow_set: { n: 'Slow-Set Wax', d: 'Wax holds foes half again as long.', r: 1, tags: ['wax'], need: ['wax'] },
  drip_dry: { n: 'Drip Dry', d: 'Your finishers leave a wax pool.', r: 2, tags: ['wax', 'fin'], on: { finswing: (w, p) => { if (p.icd('drip', 150)) w.field('wax', p.x + S(p.aim) * 2, p.z + C(p.aim) * 2, 1.6, 150); } } },
  heavy_hands: { n: 'Heavy Hands', d: 'Heavy blows stagger foes and bosses much sooner.', r: 1, tags: ['fin', 'force'] },
  // ── force, objects
  pileup: { n: 'Rush Hour', d: 'Foes thrown into each other hurt far more.', r: 1, tags: ['force'] },
  parcel_string: { n: 'Good String', d: 'Tied foes hurt each other every time one is moved.', r: 1, tags: ['force', 'tie'], need: ['tie'] },
  bulk_rate: { n: 'Bulk Rate', d: 'Knocked objects hit much harder.', r: 1, tags: ['obj', 'force'], need: ['obj'] },
  tremor: { n: 'Tremor', d: 'Foes thrown at the wall send a shock back through the crowd.', r: 2, tags: ['force'], on: { react: (w, p, e, id) => { if ((id === 'pigeonhole' || id === 'deadweight') && p.icd('tremor', 20)) w.blast(e.x, e.z, 3.4, { dmg: 18, h: 1, k: .2, src: 'env' }); } } },
  updraught: { n: 'Updraught', d: 'Every third finisher lifts foes off the floor.', r: 2, tags: ['air', 'fin'], on: { fin: (w, p, e, o) => { if (o.src !== 'atk') return; if (p.updT !== w.t) { p.updT = w.t; p.upd = (p.upd || 0) + 1; } if (p.upd % 3 === 0 && !e.boss) w.after(1, () => e.alive && w.hit(e, { dmg: 2, launch: 50, src: 'env' })); } } },
  dead_drop: { n: 'Dead Drop', d: 'You deal half again as much to airborne and waxed foes.', r: 1, tags: ['air', 'wax'], need: ['air', 'wax'], mul: (w, p, e) => e.air > 0 || e.st.wax > 0 ? .5 : 0 },
  // ── dodge
  long_second: { n: 'The Long Second', d: 'Last-instant dodges slow the world for much longer.', r: 2, tags: ['dodge'] },
  air_mail_boots: { n: 'Airmail Boots', d: 'Dodge further, and strike straight out of it harder.', r: 1, tags: ['dodge'], mul: (w, p, e, o) => o.src === 'atk' && p.stepI === -1 ? .35 : 0 },
  paper_trail: { n: 'Paper Trail', d: 'Dodging through a foe cuts it.', r: 1, tags: ['dodge'], on: { tick: (w, p) => { if (p.state === 'dodge' && p.t < 18) for (const e of w.near(p, .6)) if (!((e.ptT || 0) > w.t)) { e.ptT = w.t + 30; w.hit(e, { dmg: 15, h: 0, src: 'proj', id: 'paper_trail' }); } } } },
  thank_you_note: { n: 'Thank-You Note', d: 'A last-instant dodge heals you a little.', r: 2, tags: ['dodge', 'heal'], on: { perfect: (w, p) => p.heal(4, 'Thank-You Note') } },
  receipt: { n: 'Receipt', d: 'A last-instant dodge or clean block fires five homing letters.', r: 2, tags: ['dodge', 'def', 'proj'], on: { perfect: (w, p) => letters(w, p, 5), parry: (w, p) => letters(w, p, 5) } },
  shadow_copy: { n: 'Shadow Copy', d: 'A last-instant dodge leaves a paper double behind.', r: 3, tags: ['dodge', 'obj'], on: { perfect: (w, p) => { if (p.icd('sc', 120)) MOVES.copy.use(w, { ...p, x: p.x, z: p.z, face: p.face, pick: p.pick.bind(p), clampP() {}, inv: 0 }, { mods: {} }); } } },
  // ── basic attack
  quick_hands: { n: 'Quick Hands', d: 'Swing noticeably faster.', r: 2, tags: ['fin'] },
  long_arm: { n: 'Long Arm of the Post', d: 'Your weapon reaches further.', r: 1, tags: ['fin'], bad: ['franker', 'candle'] },
  franked_blows: { n: 'Franked Blows', d: 'Finishers launch three letters forward.', r: 2, tags: ['fin', 'proj'] },
  last_word: { n: 'The Last Word', d: 'Finishers hit half again as hard. Everything else a tenth softer.', r: 1, tags: ['fin'], mul: (w, p, e, o) => o.src !== 'atk' ? 0 : o.fin ? .5 : -.1 },
  fine_print: { n: 'Fine Print', d: 'Each foe\u2019s first hit from you strikes three times as hard.', r: 1, tags: ['fin'], mul: (w, p, e, o) => { if (e.boss || e.fpd || o.dot) return 0; e.fpd = 1; return 2; } },
  crescendo: { n: 'Running Total', d: 'Damage climbs with your hit streak. Being hit clears it.', r: 2, tags: ['fin', 'cast'], mul: (w, p) => Math.min(.5, p.combo * .012) },
  duelist: { n: 'Person to Person', d: 'Hit much harder when only one foe is near you.', r: 1, tags: ['fin', 'cast'], mul: (w, p) => { if (p.duT !== w.t) { p.duT = w.t; p.duN = w.near(p, 5).length; } return p.duN === 1 ? .3 : 0; } },
  mass_mailing: { n: 'Mass Mailing', d: 'Hit harder for every foe close to you.', r: 1, tags: ['fin', 'force'], mul: (w, p) => { if (p.mmT !== w.t) { p.mmT = w.t; p.mmN = w.near(p, 5).length; } return Math.min(.42, p.mmN * .07); } },
  second_class: { n: 'Follow-Up', d: 'After using a move, your next swing hits twice as hard.', r: 1, tags: ['cast'], on: { cast: (w, p) => { p.fu = 2; }, swing: (w, p) => { p.fuA = p.fu === 2; p.fu = 0; } }, mul: (w, p, e, o) => o.src === 'atk' && p.fuA ? 1 : 0 },
  // ── moves
  short_notice: { n: 'Short Notice', d: 'All moves come back sooner.', r: 1, tags: ['cast'] },
  overstuffed: { n: 'Overstuffed', d: 'Moves hit nearly half again as hard, but take longer to return.', r: 1, tags: ['cast'], mul: (w, p, e, o) => o.src === 'move' || o.src === 'obj' ? .45 : 0 },
  pen_pal: { n: 'Pen Pals', d: 'Using two different moves in quick succession doubles the second.', r: 2, tags: ['cast'], on: { cast: (w, p, m) => { p.ppA = p.ppM && p.ppM !== m.id && w.t - p.ppT < 120 ? w.t + 50 : 0; p.ppM = m.id; p.ppT = w.t; } }, mul: (w, p, e, o) => (o.src === 'move' || o.src === 'obj') && p.ppA > w.t ? 1 : 0 },
  express_lane: { n: 'Express Lane', d: 'Kills bring all your moves closer to ready.', r: 1, tags: ['cast'], on: { kill: (w, p) => p.refund(55) } },
  dead_heat: { n: 'Nothing Left to Send', d: 'While every move is on cooldown, you swing far harder.', r: 2, tags: ['cast'], mul: (w, p, e, o) => o.src === 'atk' && p.moves.some(m => m) && p.moves.every(m => !m || m.cd > 0) ? .5 : 0 },
  chemistry: { n: 'Chemistry Set', d: 'Every reaction you cause brings moves back sooner.', r: 2, tags: ['fire', 'ink', 'wax', 'bolt', 'stamp', 'force'], on: { react: (w, p) => { if (p.icd('chem', 12)) p.refund(36); } } },
  aftertaste: { n: 'Envelope Glue', d: 'Your moves slow whoever they hit.', r: 1, tags: ['cast'], on: { hit: (w, p, e, o) => { if (o.src === 'move') w.apply(e, 'slow', 110); } } },
  wide_margins: { n: 'Wide Margins', d: 'Your fires, inks and pools are larger and last longer.', r: 1, tags: ['fire', 'ink', 'wax'], need: ['fire', 'ink', 'wax'] },
  echo_chamber: { n: 'Echo Chamber', d: 'One move in four goes off twice.', r: 3, tags: ['cast'], on: { cast: (w, p, m, d) => { if (!d.recast && m.id !== 'ditto' && ++p.ecN % 4 === 0 || p.ecN === undefined && (p.ecN = 0)) { const f = { id: m.id, mods: m.mods, cd: 0 }, a = p.aim, t = p.tg; w.after(14, () => { d.use(w, p, f, a, t?.alive ? t : null); w.emit('echo', { id: m.id }); }); } } } },
  // ── defence & survival
  thick_skin: { n: 'Card Stock', d: '+25 maximum health, and heal it now.', r: 1, tags: ['heal'], get: p => { p.max += 25; p.heal(25, 'Card Stock'); } },
  second_wind: { n: 'Postage Due', d: 'Once, instead of dying, get up with nearly half your health.', r: 3, tags: ['heal'], once: 1, get: p => { p.lives++; } },
  bloodletter: { n: 'Dear Reader', d: 'Finishers that connect heal you a little.', r: 2, tags: ['heal', 'fin'], on: { fin: (w, p, e, o) => { if (o.src === 'atk' && p.icd('dr', 70)) p.heal(1.6, 'Dear Reader'); } } },
  wax_coat: { n: 'Sealed Coat', d: 'Start each wave with a shield that stops one hit.', r: 2, tags: ['shield', 'def'], on: { wave: (w, p) => { p.shield = Math.max(1, p.shield); } } },
  spiteful: { n: 'Strongly Worded', d: 'When you are hit, everyone near you is blown back.', r: 1, tags: ['def', 'force'], on: { hurt: (w, p) => { w.blast(p.x, p.z, 3.6, { dmg: 18, h: 1, k: .3, src: 'proj', id: 'spiteful' }); } } },
  desperate: { n: 'Against the Deadline', d: 'Below a third health: hit much harder and move faster.', r: 1, tags: ['fin', 'heal'], mul: (w, p) => p.hp < p.max / 3 ? .4 : 0, on: { tick: (w, p) => { if (p.hp < p.max / 3) p.hasteT = Math.max(p.hasteT, 2); } } },
  forgiving: { n: 'Lost in the Post', d: 'Every fifth hit you take never arrives.', r: 2, tags: ['def'], on: { guard: (w, p) => { p.lip = (p.lip || 0) + 1; if (p.lip % 5 === 0) { w.emit('fx', { id: 'blot', x: p.x, z: p.z, r: 1.5 }); return .01; } return 1; } } },
  tea_break: { n: 'Standing Order: Tea', d: 'Heal 5 at the end of every wave.', r: 1, tags: ['heal'], on: { waveend: (w, p) => p.heal(5, 'Standing Order') } },
  // ── weird, build-defining
  light_load: { n: 'Travelling Light', d: 'Each empty move slot makes you faster and hit much harder.', r: 3, tags: ['fin', 'dodge'], mul: (w, p) => .28 * p.moves.filter(m => !m).length },
  clerical_army: { n: 'Clerical Army', d: 'A junior clerk joins you at the start of each wave and never leaves.', r: 3, tags: ['obj', 'proj'], on: { wave: (w, p) => { MOVES.clerk.use(w, p, { mods: { tenure: 1 } }); for (const b of w.objs) if (b.k === 'clerk') b.life = 1e9; } } },
  snowstorm: { n: 'Paper Storm', d: 'A hit streak of 15 surrounds you with cutting letters until you are hit.', r: 3, tags: ['proj'], on: { tick: (w, p) => { if (p.combo >= 15) p.stormOn = 1; if (p.stormOn && w.t % 20 === 0) { w.emit('rev', { m: .3, storm: 1 }); for (const e of w.near(p, 2.6)) w.hit(e, { dmg: 6, src: 'proj', id: 'snowstorm' }); } }, hurt: (w, p) => { p.stormOn = 0; } } },
  universal_solvent: { n: 'Universal Postage', d: 'Every shot you fire carries a random stain: fire, ink, static or wax.', r: 3, tags: ['proj', 'fire', 'ink', 'bolt', 'wax'], on: { tick: (w) => { for (const q of w.pr) if (!q.foe && !q.el && !q.uni) { q.uni = 1; if (w.rng.chance(.5)) q.el = w.rng.pick(['fire', 'ink', 'bolt', 'wax']); } } } },
  gravity: { n: 'Dead Letter Office', d: 'Slain foes drag everyone else toward where they fell.', r: 2, tags: ['force'], on: { kill: (w, p, e) => { w.emit('fx', { id: 'pull', x: e.x, z: e.z, r: 5 }); for (const q of w.near(e, 5.5)) if (q !== e && !q.boss) { const a = angTo(q, e), k = Math.min(.3, dist(q, e) * .07) / q.mass; q.vx += S(a) * k; q.vz += C(a) * k; } } } },
  metronome2: { n: 'Working to Rule', d: 'Stand still for a second and your next swing hits four times as hard.', r: 2, tags: ['fin', 'def'], on: { tick: (w, p) => { if (len(p.vx, p.vz) < .02 && p.state !== 'atk') p.stl = (p.stl || 0) + 1; else if (p.state !== 'atk') p.stl = 0; if (p.stl === 60) w.emit('charged', {}); }, swing: (w, p) => { p.wtr = p.stl >= 60; p.stl = 0; } }, mul: (w, p, e, o) => o.src === 'atk' && p.wtr ? 3 : 0 },
  mirror_glaze: { n: 'Mirror Glaze', d: 'Your swings knock enemy shots back.', r: 3, tags: ['def', 'proj'], bad: ['franker', 'candle'], on: { swing: (w, p, s) => { if (s.sh) for (const q of w.pr) if (q.foe && dist(q, p) < 3) w.reflect(q, .8); } } },
  // ── bargains
  glass_stamp: { n: 'Glass Address', d: 'Hit half again as hard. Take half again as much.', r: 4, tags: ['fin', 'cast'], mul: () => .5, get: p => { p.dmgTaken *= 1.5; }, once: 1 },
  vegetarian: { n: 'Final Notice', d: 'A quarter more damage. All healing is halved.', r: 4, tags: ['fin', 'cast'], mul: () => .25, once: 1 },
  overwork: { n: 'Unpaid Overtime', d: 'Moves return a third faster. Lose 25 maximum health.', r: 4, tags: ['cast', 'fin'], once: 1, get: p => { p.cdRate *= 1.35; p.max -= 25; p.hp = Math.min(p.hp, p.max); } },
  bad_debt: { n: 'Bad Debt', d: 'Take a build-defining upgrade now. Start every wave 10 health poorer.', r: 4, tags: ['fin', 'cast'], once: 1, legend: 1, on: { wave: (w, p) => { p.hp = Math.max(1, p.hp - 10); w.emit('hurt', { d: 10, x: p.x, z: p.z, soft: 1 }); } } },
  short_fuse: { n: 'Short Fuse', d: 'Dodge i-frames are shorter, but every dodge blasts foes away.', r: 4, tags: ['dodge', 'force'], once: 1, on: { dodge: (w, p) => { p.inv = Math.max(4, p.inv - 5); w.blast(p.x, p.z, 2.6, { dmg: 13, h: 1, k: .2, src: 'proj', id: 'short_fuse' }); } } },
  minimalist: { n: 'One Word Only', d: 'Give up a random move. The rest return almost twice as fast.', r: 4, tags: ['cast'], once: 1, cond: p => p.moves.filter(m => m).length >= 2, get: (p, w) => { const i = w.rng.pick(p.moves.map((m, i) => m ? i : -1).filter(i => i >= 0)); p.moves[i] = null; p.cdRate *= 1.7; } },
};
function letters(w, p, n) { for (let i = 0; i < n; i++) w.shot({ x: p.x, z: p.z, a: i * TAU / n, v: .24, hom: .1, dmg: 8, life: 70, src: 'proj', id: 'receipt', skin: 'letter' }); }
const W = {
  metronome: ['opener', 'Metronome', 'Each Keen hit in a row hits harder, up to five.', 1, { mul: (w, p, e, o) => o.src === 'atk' && o.keen ? .14 * p.keen : 0 }],
  steam_open: ['opener', 'Steam Open', 'Keen hits set foes alight.', 1, { tags: ['fire'] }],
  double_edge: ['opener', 'Double Edge', 'Finishers throw a cutting wave down the arena.', 2, { tags: ['fin', 'proj'], tr: 1 }],
  paper_dance: ['opener', 'Paper Dance', 'Keen hits carry you straight through the target, untouchable.', 3, { tr: 1 }],
  aftershock: ['stamp', 'Second Impression', 'Finishers land a second, wider blow a moment later.', 1, { tags: ['fin'] }],
  ink_pad: ['stamp', 'Ink Pad', 'Every blow leaves a pool of ink.', 2, { tags: ['ink'] }],
  rapid_approval: ['stamp', 'Rapid Approval', 'Every blow stamps whoever it hits.', 3, { tags: ['stamp'], tr: 1 }],
  pole_vault: ['stamp', 'Pole Vault', 'A fully charged blow leaps to its target, untouchable on the way.', 2, { tr: 1 }],
  long_form: ['pen', 'Long Form', 'The deadly tip is nearly twice as long.', 1, {}],
  bleed_through: ['pen', 'Bleed Through', 'Hits with the tip ink the foe.', 1, { tags: ['ink'] }],
  flourish: ['pen', 'Flourish', 'Every third tip hit flicks a line of ink across the arena.', 2, { tags: ['ink', 'proj'], tr: 1 }],
  signature: ['pen', 'Signature', 'Finishers sign your name through the target.', 3, { tags: ['fin'], tr: 1 }],
  pinking: ['shears', 'Pinking Shears', 'The first cut after a swap bites more than twice as deep.', 1, { tags: ['dodge'] }],
  snip: ['shears', 'Snip', 'Cut the last fifth off any ordinary foe\u2019s life.', 2, {}],
  thrown_shears: ['shears', 'Thrown Shears', 'The big pair flies out and comes back.', 3, { tags: ['proj'], tr: 1 }],
  ambidextrous: ['shears', 'Ambidextrous', 'Finishers swap your stance for you.', 2, { tags: ['fin'], tr: 1 }],
  heavy_post: ['mailbag', 'Heavy Post', 'Whirling drags foes in.', 1, { tags: ['force'] }],
  junk_mail: ['mailbag', 'Junk Mail', 'Every turn of the bag flings a letter.', 2, { tags: ['proj'] }],
  overnight: ['mailbag', 'Overnight', 'Momentum never fades, and the bag circles you after you let go.', 3, { tr: 1 }],
  spill: ['mailbag', 'Spilled Post', 'Letting go scatters parcels in a wide fan.', 2, { tags: ['proj', 'fin'], tr: 1 }],
  bulk_rate_ammo: ['franker', 'Bulk Mail', 'Four more rounds.', 1, {}],
  ricochet: ['franker', 'Ricochet', 'Shots glance off into a second foe.', 2, { tags: ['proj'], tr: 1 }],
  hot_ink: ['franker', 'Hot Ink', 'Rounds from a perfect reload burn.', 1, { tags: ['fire', 'proj'] }],
  cannon: ['franker', 'All At Once', 'Fire the whole magazine in a single blast.', 3, { tags: ['fin'], tr: 1 }],
  double_wick: ['candle', 'Double Wick', 'Fling two seals at a time.', 2, { tags: ['proj'] }],
  slow_burn: ['candle', 'Slow Burn', 'Seals burn while they cling.', 1, { tags: ['fire'] }],
  wax_effigy: ['candle', 'Wax Effigy', 'Slamming a seal shut roots its victim and seals everyone nearby.', 3, { tags: ['wax', 'fin'], tr: 1 }],
  sealed_fate: ['candle', 'Sealed Fate', 'Five seals burst by themselves, on everyone around.', 2, { tr: 1 }],
  gale: ['umbrella', 'Gale', 'Opening the umbrella shoves foes back.', 1, { tags: ['force'] }],
  lightning_rod: ['umbrella', 'Lightning Rod', 'A perfect block sends static through four foes.', 2, { tags: ['bolt', 'def'] }],
  parasol: ['umbrella', 'Parasol', 'Block from every side, at nearly full speed.', 3, { tags: ['def'], tr: 1 }],
  downpour: ['umbrella', 'Downpour', 'Giving a blow back rains nine seeking drops with it.', 2, { tags: ['proj', 'def'], tr: 1 }],
};
export const UPS = {};
for (const k in P) UPS[k] = { id: k, kind: 'passive', ...P[k] };
for (const k in W) { const [w, n, d, r, x] = W[k]; UPS[k] = { id: k, kind: 'weapon', w, n, d, r, tags: [], once: 1, ...x }; }
for (const m of MOVE_IDS) for (const k in MOVES[m].mods) UPS['mod_' + m + '_' + k] = { id: 'mod_' + m + '_' + k, kind: 'mod', move: m, key: k, n: MOVES[m].mods[k].n, d: MOVES[m].mods[k].d, r: 1, tags: [], once: 1 };
export const UP_IDS = Object.keys(UPS);
// what each move brings to a build
export const MTAG = { postmark: ['stamp'], papercut: ['dodge', 'fin'], airmail: ['air', 'force'], express: ['proj'], parcel: ['obj', 'force'], sealwax: ['wax'], match: ['fire', 'proj'], inkwell: ['ink'], shredder: ['force'], telegram: ['bolt'], planes: ['proj'], frank: ['stamp', 'fin'], pillar: ['obj', 'def'], twine: ['tie', 'force'], hook: ['force'], chainletter: ['cast'], rts: ['def', 'proj'], envelope: ['shield', 'def'], copy: ['obj', 'def'], wall: ['obj', 'def', 'wax'], fold: ['def', 'dodge'], insure: ['heal', 'def'], bellows: ['force', 'def'], hold: ['def', 'proj'], rewind: ['heal'], blotter: ['heal', 'cast'], brace: ['def'], weight: ['force', 'obj'], swap: ['force'], overtime: ['fin'], beacon: ['cast'], intercept: ['proj'], tube: ['proj', 'force'], overdraft: ['cast'], detonate: ['fire', 'ink', 'wax', 'stamp', 'tie'], ditto: ['cast'], bell: ['def'], band: ['force'], lamp: ['fire', 'obj'], clerk: ['obj', 'proj'], pigeon: ['stamp'] };
MTAG.inkwell.push('ink'); MTAG.wall.pop();
export function buildTags(p) { const t = { fin: 1 }; const add = l => l && l.forEach(x => { t[x] = (t[x] || 0) + 1; }); for (const m of p.moves) if (m) add(MTAG[m.id]); for (const id in p.up) add(UPS[id].tags); return t; }
