// Everything that outlives a run. Pure data and rules, no DOM, so the bots can live whole careers in it.
import { MOVES, MOVE_IDS } from './moves.js'; import { UPS, UP_IDS } from './upgrades.js'; import { WPN, WPN_IDS } from './weapons.js'; import { BOSS_POOL, FINAL, HIDDEN } from './bosses.js'; import { WAVES } from './run.js';
export const VERSION = 3;
// Upgrades that start behind the counter. Sideways options and strange ones; the plain good ones are free from the first run.
export const FILED = ['chain_cancel', 'volatile', 'ember_heart', 'pyre', 'static_cling', 'ground_wire', 'tremor', 'updraught', 'receipt', 'franked_blows', 'dead_heat', 'chemistry', 'forgiving', 'gravity', 'metronome2', 'shadow_copy', 'echo_chamber', 'light_load', 'clerical_army', 'snowstorm', 'universal_solvent', 'mirror_glaze', 'glass_stamp', 'vegetarian', 'overwork', 'bad_debt', 'short_fuse', 'minimalist'];
export const SKIN_COST = { hall: 0, train: 70, packet: 90, alpine: 110, tubes: 130, glass: 150, vault: 180 };
export const START_MOVES = MOVE_IDS.filter(k => MOVES[k].starter);
export const MOVE_COST = k => 40 + (MOVE_IDS.indexOf(k) % 5) * 10, UP_COST = k => ({ 1: 30, 2: 35, 3: 60, 4: 40 })[UPS[k].r];
// Benefits: more than you can wear at once. Seniority is the cap; changing your mind is free.
export const BENEFITS = {
  hp: { n: 'Stouter Coat', d: '+8 health.', max: 3, pt: 1 }, shield: { n: 'Parcel Paper', d: 'Start each run wrapped: the first hit is stopped.', max: 1, pt: 2 }, reroll: { n: 'Second Look', d: '+1 reroll a run.', max: 2, pt: 1 }, banish: { n: 'Dead File', d: '+1 banish a run.', max: 2, pt: 1 },
  spd: { n: 'Resoled Boots', d: 'Move 3% faster.', max: 2, pt: 1 }, lives: { n: 'Return Address', d: 'Once a run, get up again with two fifths of your health.', max: 1, pt: 3 }, start: { n: 'Own Choice', d: 'Pick the move you start each run with.', max: 1, pt: 1 },
};
export const SENIOR_MAX = 6, SENIOR_COST = [25, 45, 75, 115, 165, 230];
export const LADDER = [
  { n: 'Standard Rate', d: 'The post as it comes.' }, { n: 'Priority', d: 'Foes learn their harder tricks two waves sooner.' }, { n: 'Registered', d: 'Badged foes turn up far more often.' }, { n: 'Rush Hour', d: 'One more foe may attack at a time.' }, { n: 'Postscript', d: 'Every boss keeps one more attack back for you.' }, { n: 'Small Print', d: 'One reroll fewer.' },
  { n: 'Accompanied', d: 'Bosses call for help, and beating them heals you less.' }, { n: 'Last Words', d: 'Slain foes leave a parting shot on the floor.' }, { n: 'Worn Soles', d: 'Dodging again and again tires you faster.' }, { n: 'Double Booked', d: 'Badged foes carry two badges.' }, { n: 'Final Notice', d: 'Bosses open in their second phase. The Postmaster has read your file.' },
];
export function fresh() {
  return { v: VERSION, postage: 0, earnedAll: 0, runs: 0, wins: 0, bestWave: 0, bestHeat: -1, heat: 0, weapon: 'opener', weapons: ['opener', 'stamp'], seenWeapons: [], moves: [...START_MOVES], ups: UP_IDS.filter(k => !FILED.includes(k)), skins: ['hall'], skin: 'rotate', senior: 0, wear: {}, startMove: null, met: {}, beaten: {}, intro: {}, seenMon: {}, killMon: {}, reacts: {}, seenMoves: {}, seenUps: {}, bossAtk: {}, wpnWins: {}, wpnRuns: {}, frags: 0, ending: 0, hiddenOn: false, said: {}, flags: {}, last: null, time: 0, bestTime: 0, tut: {}, run: null };
}
export function migrate(s) { const f = fresh(); if (!s || typeof s !== 'object') return f; const o = { ...f, ...s, v: VERSION }; for (const k of ['weapons', 'moves', 'ups', 'skins', 'seenWeapons']) if (!Array.isArray(o[k])) o[k] = f[k]; o.weapons = [...new Set(['opener', 'stamp', ...o.weapons])].filter(w => WPN[w]); o.moves = [...new Set([...START_MOVES, ...o.moves])].filter(m => MOVES[m]); o.ups = [...new Set([...f.ups, ...o.ups])].filter(u => UPS[u]); if (!o.weapons.includes(o.weapon)) o.weapon = 'opener'; for (const k of ['postage', 'runs', 'wins', 'senior', 'frags', 'heat', 'time', 'bestWave', 'earnedAll']) if (!Number.isFinite(o[k]) || o[k] < 0) o[k] = f[k]; o.heat = Math.min(o.heat, Math.max(0, o.bestHeat + 1), 10); if (wornPts(o) > o.senior) o.wear = {}; return o; }
export const wornPts = s => Object.entries(s.wear).reduce((a, [k, n]) => a + (BENEFITS[k] ? BENEFITS[k].pt * n : 0), 0);
export function wear(s, k, n) { const b = BENEFITS[k]; if (!b) return false; const cur = s.wear[k] || 0; n = Math.max(0, Math.min(b.max, n)); if (n > cur && wornPts(s) + (n - cur) * b.pt > s.senior) return false; s.wear[k] = n; return n !== cur; }
export const perks = s => { const w = s.wear, o = {}; if (w.hp) o.hp = 8 * w.hp; if (w.shield) o.shield = 1; if (w.reroll) o.reroll = w.reroll; if (w.banish) o.banish = w.banish; if (w.spd) o.spd = .03 * w.spd; if (w.lives) o.lives = 1; return o; };
export const weaponState = (s, k) => s.weapons.includes(k) ? 'owned' : s.bestWave >= (WPN[k].wave || 0) ? 'sale' : 'hidden';
const pay = (s, c) => { if (s.postage < c) return false; s.postage -= c; return true; };
export function shop(s) { // everything purchasable right now, cheapest first
  const l = []; for (const k of WPN_IDS) if (weaponState(s, k) === 'sale') l.push({ kind: 'weapon', id: k, c: WPN[k].cost }); for (const k of MOVE_IDS) if (!s.moves.includes(k)) l.push({ kind: 'move', id: k, c: MOVE_COST(k) }); for (const k of FILED) if (!s.ups.includes(k)) l.push({ kind: 'up', id: k, c: UP_COST(k) }); for (const k in SKIN_COST) if (!s.skins.includes(k)) l.push({ kind: 'skin', id: k, c: SKIN_COST[k] }); if (s.senior < SENIOR_MAX) l.push({ kind: 'senior', id: 'senior', c: SENIOR_COST[s.senior] }); return l;
}
export function buy(s, kind, id) { const it = shop(s).find(x => x.kind === kind && x.id === id); if (!it || !pay(s, it.c)) return false; if (kind === 'weapon') { s.weapons.push(id); s.weapon = id; } else if (kind === 'move') s.moves.push(id); else if (kind === 'up') s.ups.push(id); else if (kind === 'skin') { s.skins.push(id); } else s.senior++; return true; }
// The counter shows six moves and four upgrades at a time, reshuffled every run, so the shelf is a choice and not a wall.
export function shelf(s, kind, n) { const all = kind === 'move' ? MOVE_IDS.filter(k => !s.moves.includes(k)) : FILED.filter(k => !s.ups.includes(k)); let r = (s.runs + 1) * (kind === 'move' ? 7919 : 6271); const a = [...all]; for (let i = a.length - 1; i > 0; i--) { r = (r * 16807 + 11) % 2147483647; const j = r % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); }
export const hiddenReady = s => s.frags >= 3;
export function runOptions(s, seed, extra = {}) { return { seed, weapon: s.weapon, heat: s.heat, perks: perks(s), moves: s.moves, ups: s.ups, startMove: s.wear.start && s.startMove && s.moves.includes(s.startMove) ? s.startMove : undefined, met: s.met, introSeen: s.intro, hidden: s.hiddenOn && hiddenReady(s), ...extra }; }
// Called once when a run ends. Returns what to say about it.
export function settle(s, run) {
  const won = run.state === 'won', out = { won, postage: run.earned, news: [] }; s.postage += run.earned; s.earnedAll += run.earned; s.runs++; s.time += run.time; const reached = won ? WAVES : run.wave; const old = s.bestWave; s.bestWave = Math.max(s.bestWave, reached); s.wpnRuns[run.weapon] = (s.wpnRuns[run.weapon] || 0) + 1;
  for (const k of WPN_IDS) if (WPN[k].wave && old < WPN[k].wave && s.bestWave >= WPN[k].wave) out.news.push({ k: 'weapon', id: k }); if (won) { s.wins++; s.wpnWins[run.weapon] = (s.wpnWins[run.weapon] || 0) + 1; if (!s.bestTime || run.time < s.bestTime) s.bestTime = run.time; if (run.heat > s.bestHeat) { s.bestHeat = run.heat; if (run.heat < 10) out.news.push({ k: 'ladder', n: run.heat + 1 }); } if (run.bosses[3] === HIDDEN) { if (!s.ending) out.news.push({ k: 'ending' }); s.ending = (s.ending || 0) + 1; s.hiddenOn = false; out.ending = true; } else if (s.frags < 3) { s.frags++; out.news.push({ k: 'fragment', n: s.frags }); } }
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
