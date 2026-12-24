// Everything that outlives a run. Pure data and rules, no DOM, so the bots can live whole careers in it.
import { MOVES, MOVE_IDS } from './moves.js'; import { UPS, UP_IDS } from './upgrades.js'; import { WPN, WPN_IDS } from './weapons.js'; import { BOSS_POOL, FINAL, HIDDEN } from './bosses.js'; import { WAVES } from './run.js';
export const VERSION = 3;
// Upgrades that start locked and turn up in parcels. Sideways options and strange ones; the plain good ones are free from the first run.
export const FILED = ['chain_cancel', 'volatile', 'ember_heart', 'pyre', 'static_cling', 'ground_wire', 'tremor', 'updraught', 'receipt', 'franked_blows', 'dead_heat', 'chemistry', 'forgiving', 'gravity', 'metronome2', 'shadow_copy', 'echo_chamber', 'light_load', 'clerical_army', 'snowstorm', 'universal_solvent', 'mirror_glaze', 'glass_stamp', 'vegetarian', 'overwork', 'bad_debt', 'short_fuse', 'minimalist'];
export const SKINS = ['hall', 'train', 'packet', 'alpine', 'tubes', 'glass', 'vault'];
export const START_MOVES = MOVE_IDS.filter(k => MOVES[k].starter);
// Weapon ranks: bought upstairs with postage, one weapon at a time.
export const RANKS = [{ d: 'Hits 6% harder', c: 60 }, { d: '+10 health', c: 110 }, { d: 'Starts each run sharpened once', c: 180 }, { d: 'Hits another 6% harder', c: 280 }, { d: 'Starts each run with one of its own upgrades', c: 420 }];
// Benefits: more than you can wear at once. Seniority is the cap; changing your mind is free.
export const BENEFITS = {
  hp: { n: 'Stouter Coat', d: '+8 health.', max: 3, pt: 1 }, shield: { n: 'Parcel Paper', d: 'Start each run wrapped: the first hit is stopped.', max: 1, pt: 2 }, reroll: { n: 'Second Look', d: '+1 reroll a run.', max: 2, pt: 1 }, banish: { n: 'Dead File', d: '+1 banish a run.', max: 2, pt: 1 },
  spd: { n: 'Resoled Boots', d: 'Move 3% faster.', max: 2, pt: 1 }, lives: { n: 'Return Address', d: 'Once a run, get up again with a quarter of your health.', max: 1, pt: 3 }, start: { n: 'Own Choice', d: 'Pick the move you start each run with.', max: 1, pt: 1 },
};
export const SENIOR_MAX = 6, SENIOR_COST = [25, 45, 90, 200, 380, 640];
export const LADDER = [
  { n: 'Standard Rate', d: 'The post as it comes.' }, { n: 'Priority', d: 'Foes learn their harder tricks two waves sooner.' }, { n: 'Registered', d: 'Badged foes turn up far more often.' }, { n: 'Rush Hour', d: 'One more foe may attack at a time.' }, { n: 'Postscript', d: 'Every boss keeps one more attack back for you.' }, { n: 'Small Print', d: 'One reroll fewer, and a coat a tenth thinner.' },
  { n: 'Accompanied', d: 'Bosses call for help, and beating them heals you less.' }, { n: 'Last Words', d: 'Slain foes leave a parting shot on the floor.' }, { n: 'Worn Soles', d: 'Dodging again and again tires you faster.' }, { n: 'Double Booked', d: 'Badged foes carry two badges, and your coat is a fifth thinner.' }, { n: 'Final Notice', d: 'Bosses open in their second phase. The Postmaster has read your file.' },
];
export function fresh() {
  return { v: VERSION, postage: 0, earnedAll: 0, runs: 0, wins: 0, bestWave: 0, bestHeat: -1, heat: 0, weapon: 'opener', weapons: ['opener', 'stamp'], ranks: {}, boxes: 0, dry: 0, seenWeapons: [], moves: [...START_MOVES], ups: UP_IDS.filter(k => !FILED.includes(k)), skins: ['hall'], skin: 'rotate', senior: 0, wear: {}, startMove: null, met: {}, beaten: {}, intro: {}, seenMon: {}, killMon: {}, reacts: {}, seenMoves: {}, seenUps: {}, bossAtk: {}, wpnWins: {}, wpnRuns: {}, frags: 0, ending: 0, hiddenOn: false, said: {}, flags: {}, last: null, time: 0, bestTime: 0, tut: {}, run: null };
}
export function migrate(s) { const f = fresh(); if (!s || typeof s !== 'object') return f; const o = { ...f, ...s, v: VERSION }; for (const k of ['weapons', 'moves', 'ups', 'skins', 'seenWeapons']) if (!Array.isArray(o[k])) o[k] = f[k]; o.weapons = [...new Set(['opener', 'stamp', ...o.weapons])].filter(w => WPN[w]); o.moves = [...new Set([...START_MOVES, ...o.moves])].filter(m => MOVES[m]); o.ups = [...new Set([...f.ups, ...o.ups])].filter(u => UPS[u]); if (!o.weapons.includes(o.weapon)) o.weapon = 'opener'; for (const k of ['postage', 'runs', 'wins', 'senior', 'frags', 'heat', 'time', 'bestWave', 'earnedAll']) if (!Number.isFinite(o[k]) || o[k] < 0) o[k] = f[k]; o.heat = Math.min(o.heat, Math.max(0, o.bestHeat + 1), 10); if (!o.ranks || typeof o.ranks !== 'object') o.ranks = {}; for (const k in o.ranks) if (!WPN[k] || !(o.ranks[k] >= 0 && o.ranks[k] <= RANKS.length)) delete o.ranks[k]; if (wornPts(o) > o.senior) o.wear = {}; return o; }
export const wornPts = s => Object.entries(s.wear).reduce((a, [k, n]) => a + (BENEFITS[k] ? BENEFITS[k].pt * n : 0), 0);
export function wear(s, k, n) { const b = BENEFITS[k]; if (!b) return false; const cur = s.wear[k] || 0; n = Math.max(0, Math.min(b.max, n)); if (n > cur && wornPts(s) + (n - cur) * b.pt > s.senior) return false; s.wear[k] = n; return n !== cur; }
export const perks = s => { const w = s.wear, o = {}; if (w.hp) o.hp = 8 * w.hp; if (w.shield) o.shield = 1; if (w.reroll) o.reroll = w.reroll; if (w.banish) o.banish = w.banish; if (w.spd) o.spd = .03 * w.spd; if (w.lives) o.lives = 1; return o; };
const pay = (s, c) => { if (s.postage < c) return false; s.postage -= c; return true; };
export function shop(s) { // everything postage can buy right now, cheapest first
  const l = []; for (const k of s.weapons) { const n = s.ranks[k] || 0; if (n < RANKS.length) l.push({ kind: 'rank', id: k, c: RANKS[n].c }); } if (s.senior < SENIOR_MAX) l.push({ kind: 'senior', id: 'senior', c: SENIOR_COST[s.senior] }); return l.sort((a, b) => a.c - b.c);
}
export function buy(s, kind, id) { const it = shop(s).find(x => x.kind === kind && x.id === id); if (!it || !pay(s, it.c)) return false; if (kind === 'rank') s.ranks[id] = (s.ranks[id] || 0) + 1; else s.senior++; return true; }
// ───────── parcels: moves, upgrades, weapons and floors are won in the run, not bought
export function locked(s) { return { move: MOVE_IDS.filter(k => !s.moves.includes(k)), up: FILED.filter(k => !s.ups.includes(k)), weapon: WPN_IDS.filter(k => !s.weapons.includes(k)), skin: SKINS.filter(k => !s.skins.includes(k)) }; }
export const lockedCount = s => Object.values(locked(s)).reduce((a, l) => a + l.length, 0);
// Rolled once per beaten wave. c: { boss, thief, weapon }. Returns what was inside, already unlocked, or null for no parcel.
export function openBox(s, c = {}, rnd = Math.random) {
  const L = locked(s), pick = l => l[Math.min(l.length - 1, Math.floor(rnd() * l.length))], odds = (lockedCount(s) ? .42 : .15) + .2 * s.dry;
  if (!c.boss && !c.thief && s.boxes >= 3 && rnd() >= odds) { s.dry++; return null; } s.dry = 0; s.boxes++;
  if (c.boss && (L.weapon.length ? !s.gotWeapon || rnd() < .6 : rnd() < .35)) { const id = pick(L.weapon.length ? L.weapon : WPN_IDS.filter(k => k !== c.weapon)), isNew = !s.weapons.includes(id); if (isNew) s.weapons.push(id); s.gotWeapon = 1; return { kind: 'weapon', id, isNew }; }
  const W = [['move', L.move.length ? 6 : 0], ['up', L.up.length ? 3 : 0], ['skin', L.skin.length ? .8 : 0], ['postage', s.boxes <= 3 ? 0 : 1.4]]; if (!W.some(w => w[1])) W[3][1] = 1; let r = rnd() * W.reduce((a, w) => a + w[1], 0), kind = 'postage'; for (const [k, n] of W) if (n && (r -= n) < 0) { kind = k; break; }
  if (kind === 'postage') { const n = 10 + Math.floor(rnd() * 16) + (c.boss ? 20 : 0); s.postage += n; s.earnedAll += n; return { kind, id: 'postage', n }; }
  const id = pick(L[kind]); (kind === 'move' ? s.moves : kind === 'up' ? s.ups : s.skins).push(id); return { kind, id, isNew: true };
}
export const hiddenReady = s => s.frags >= 3;
export function runOptions(s, seed, extra = {}) { return { seed, weapon: s.weapon, heat: s.heat, perks: perks(s), moves: s.moves, ups: s.ups, ranks: s.ranks, box: c => openBox(s, c), startMove: s.wear.start && s.startMove && s.moves.includes(s.startMove) ? s.startMove : undefined, met: s.met, introSeen: s.intro, hidden: s.hiddenOn && hiddenReady(s), ...extra }; }
// Called once when a run ends. Returns what to say about it.
export function settle(s, run) {
  const won = run.state === 'won', out = { won, postage: run.earned, news: [] }; s.postage += run.earned; s.earnedAll += run.earned; s.runs++; s.time += run.time; const reached = won ? WAVES : run.wave; s.bestWave = Math.max(s.bestWave, reached); s.wpnRuns[run.weapon] = (s.wpnRuns[run.weapon] || 0) + 1;
  if (won) { s.wins++; s.wpnWins[run.weapon] = (s.wpnWins[run.weapon] || 0) + 1; if (!s.bestTime || run.time < s.bestTime) s.bestTime = run.time; if (run.heat > s.bestHeat) { s.bestHeat = run.heat; if (run.heat < 10) out.news.push({ k: 'ladder', n: run.heat + 1 }); } if (run.bosses[3] === HIDDEN) { if (!s.ending) out.news.push({ k: 'ending' }); s.ending = (s.ending || 0) + 1; s.hiddenOn = false; out.ending = true; } else if (s.frags < 3) { s.frags++; out.news.push({ k: 'fragment', n: s.frags }); } }
  s.last = { won, wave: reached, weapon: run.weapon, killer: run.w?.p?.lastHit?.own || null, killerId: run.w?.p?.lastHit?.id || null, boss: run.boss ? run.boss.id : null, bossHp: !won && run.boss ? run.boss.hp / run.boss.max : 0, ending: !!out.ending, heat: run.heat }; s.run = null; return out;
}
// What the player did well, chosen from what actually happened. Always finds something true.
export function praise(run) {
  const t = run.total, L = []; const top = Object.entries(t.moveDmg || {}).sort((a, b) => b[1] - a[1])[0]; const rx = Object.entries(t.reacts || {}).sort((a, b) => b[1] - a[1])[0]; const clean = run.log.filter(l => l.taken === 0).length; const m = run.time / 3600;
  if (t.perfect) L.push([t.perfect / Math.max(1, m) * 1.2, `You slipped ${t.perfect} blow${t.perfect > 1 ? 's' : ''} at the last instant.`]); if (clean) L.push([clean * 1.5, clean === 1 ? 'You cleared a wave without a scratch.' : `You cleared ${clean} waves without a scratch.`]); if (t.best >= 12) L.push([t.best / 9, `You landed ${t.best} hits in a row without being touched.`]); if (t.parry) L.push([t.parry / 2, `You sent ${t.parry} blow${t.parry > 1 ? 's' : ''} back to whoever threw ${t.parry > 1 ? 'them' : 'it'}.`]);
  if (rx && rx[1] > 2) L.push([rx[1] / 14, null, rx]); if (top && MOVES[top[0]]) L.push([1.4, `${MOVES[top[0]].n} did ${Math.round(top[1])} damage on its own.`]); const b = run.log.filter(l => l.type === 'boss'); if (b.length) L.push([2 + b.length, b.length === 1 ? 'You put a boss back in its envelope.' : `You put ${b.length} bosses back in their envelopes.`]); L.push([.5, `You put ${t.kills} dead letter${t.kills === 1 ? '' : 's'} to rest.`]);
  L.sort((a, b) => b[0] - a[0]); return L.filter(x => x[1]).slice(0, 2).map(x => x[1]);
}
export const exportSave = s => 'UNDELIVERED1.' + btoa(unescape(encodeURIComponent(JSON.stringify(s))));
export function importSave(t) { try { const m = /UNDELIVERED1\.([A-Za-z0-9+/=]+)/.exec(t.replace(/\s/g, '')); if (!m) return null; const o = JSON.parse(decodeURIComponent(escape(atob(m[1])))); return o && Number.isFinite(o.runs) ? migrate(o) : null; } catch (e) { return null; } }
