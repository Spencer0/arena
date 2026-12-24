// A run: 20 waves, a boss on every fifth, an offer after each. Headless; UI and bots drive the same methods.
import { WPN } from './weapons.js';
import { World, R } from './world.js';
import { Rng, clamp, TAU } from './math.js';
import { MON, MON_IDS } from './monsters.js';
import { BOSS_POOL, FINAL, HIDDEN, BOSS } from './bosses.js';
import { UPS, UP_IDS, MTAG, buildTags } from './upgrades.js';
import { MOVES, MOVE_IDS } from './moves.js';
export const WAVES = 20, OFFER = 3, EDGE = .15, EDGE_MAX = 5;
export const TUNE = { hp0: 2.1, hpG: .09, dmg0: .458, dmgG: .0032, boss: [8.4, 14.4, 19.2, 31], bdmg: .432, bdmgG: .002, budget0: 18.5, budgetG: 2.7, w: { opener: .71, stamp: 1.77, pen: 1.22, shears: .82, mailbag: .73, franker: .565, candle: .89, umbrella: 1.09 }, coat: { opener: 156, stamp: 152, pen: 93, shears: 122, mailbag: 118, franker: 57, candle: 73, umbrella: 122 } };
export const WTYPE = {
  normal: { n: 'Morning Delivery', d: 'Clear the floor.' }, ambush: { n: 'Ambush', d: 'They arrive all at once, from every side.' }, duel: { n: 'Person to Person', d: 'One dangerous foe, with a badge.' },
  endure: { n: 'Rush Hour', d: 'They keep coming. Outlast the clock.' }, hunt: { n: 'Runaway Post', d: 'Catch the mail thief before it leaves for an extra reward.' }, volatile: { n: 'Mind the Contents', d: 'Everything bursts when it dies.' }, dark: { n: 'Night Shift', d: 'Two waves\u2019 worth, at a quicker pace. You are quicker too.' }, boss: { n: 'Special Delivery', d: '' }, first: { n: 'First Post', d: 'Clear the floor.' },
};
export class Run {
  constructor(o) { // o: seed, weapon, heat, unlocks:{moves,ups}, perks, save, met, hidden
    this.o = o; this.seed = o.seed >>> 0; this.rng = new Rng(this.seed ^ 0x9e37); this.wave = o.save?.wave || 0; this.heat = o.heat || 0; this.weapon = o.weapon; this.state = 'ready'; this.time = o.save?.time || 0;
    const pk = this.pk = o.perks || {}; this.rerolls = o.save?.rerolls ?? Math.max(0, 2 + (pk.reroll || 0) - (this.heat >= 5 ? 1 : 0)); this.banishes = o.save?.banishes ?? 1 + (pk.banish || 0); this.banned = o.save?.banned || []; this.held = o.save?.held || null; this.pity = o.save?.pity || 0; this.earned = o.save?.earned || 0; this.total = o.save?.total || { kills: 0, perfect: 0, dealt: 0, taken: 0, best: 0, moveDmg: {}, reacts: {}, parry: 0 };
    this.keep = o.save?.keep || null; this.priority = false; this.log = o.save?.log || []; this.bosses = o.save?.bosses || this.pickBosses(o); this.types = o.save?.types || this.pickTypes(); this.killsBy = {}; this.bonus = 0; this.edge = o.save?.edge ?? (this.rank(this.weapon) >= 3 ? 1 : 0); this.box = o.save?.box || null; this.fresh = null; if (o.save) this.rng = new Rng((this.seed ^ 0x9e37) + this.wave * 7919);
  }
  rank(k) { return this.o.ranks?.[k] || 0; }
  coat(k) { return Math.round(TUNE.coat[k] * (this.heat >= 9 ? .8 : this.heat >= 5 ? .9 : 1)) + (this.rank(k) >= 2 ? 10 : 0); }
  // Pick up a weapon a boss dropped. Upgrades made for the old one turn into sharpening on the new one, so nothing is wasted.
  takeWeapon(id) { const p = this.p, k = p.hp / p.max, d = this.coat(id) - this.coat(this.weapon); for (const u in p.up) if (UPS[u]?.kind === 'weapon') { delete p.up[u]; this.edge = Math.min(EDGE_MAX, this.edge + 1); } p.max = Math.max(30, p.max + d); p.hp = Math.max(1, Math.round(p.max * k)); p.wid = id; p.wd = WPN[id]; p.rebuild(); this.weapon = id; if (this.held?.kind === 'weapon' || this.held?.kind === 'edge') this.held = null; this.keep = p.save(); this.makeOffer(true); }
  pickBosses(o) { const pool = this.rng.shuffle([...(o.bossPool || BOSS_POOL)]).slice(0, 3); const early = ['chain', 'twins', 'ransom']; pool.sort((a, b) => early.includes(b) - early.includes(a)); return [...pool, o.hidden ? HIDDEN : FINAL]; }
  pickTypes() { const t = []; for (let i = 1; i <= WAVES; i++) { if (i % 5 === 0) t.push('boss'); else if (i === 1) t.push('first'); else if (i === 2) t.push('normal'); else t.push(null); } const sp = this.rng.shuffle(['ambush', 'duel', 'endure', 'hunt', 'volatile', 'dark']); const slots = [[3, 4], [6, 7], [8, 9], [11, 12], [13, 14], [16, 17], [18, 19]]; slots.forEach((s, i) => { t[this.rng.pick(s) - 1] = sp[i % sp.length]; }); return t.map(x => x || 'normal'); }
  // monsters enter the pool by wave; harder waves raise tier, not bulk
  tierFor(w) { const b = w + (this.heat >= 1 ? 2 : 0) + (this.priority ? 3 : 0); return this.rng.next() < clamp((b - 12) / 8) ? 3 : this.rng.next() < clamp((b - 5) / 6) ? 2 : 1; }
  compose(w, type) {
    const intro = { lickflap: 1, razorgram: 2, blot: 2, crane: 3, jack: 4, heavygoods: 4, chainling: 4, fragile: 5, quillback: 6, wick: 6, drip: 6, returned: 7, nib: 7, bellhop: 8, franker: 8, sealbearer: 9, tubeworm: 9, whisper: 9, scales: 11, grudge: 11, signet: 11, inkwell: 12, regret: 12, collector: 13, secretary: 13 };
    let B = (TUNE.budget0 + w * TUNE.budgetG) * (type === 'dark' ? 1.25 : type === 'ambush' ? .85 : type === 'volatile' ? .95 : 1) * (this.priority ? 1.15 : 1);
    const av = MON_IDS.filter(m => intro[m] <= w); const recent = this.recent || []; const n = w <= 2 ? 1 + (w > 1) : Math.min(av.length, 3 + (w > 8));
    const pick = []; const fresh = av.filter(m => intro[m] >= w - 1 && intro[m] > 1); if (fresh.length) pick.push(this.rng.pick(fresh)); let g = 0; while (pick.length < n && g++ < 60) { const c = this.rng.weighted(av, m => (recent.includes(m) ? .35 : 1) * (.6 + intro[m] / 14)); if (!pick.includes(c)) pick.push(c); }
    if (!pick.some(m => MON[m].th <= 2)) pick.push('lickflap'); this.recent = pick; const L = []; let sup = 0;
    while (B > 0) { const c = this.rng.pick(pick), d = MON[c]; if (d.prio >= 3) { if (sup >= 2) { B -= .5; continue; } sup++; } if (d.pair) { L.push(this.mk(c, w), this.mk(c, w)); B -= d.th * 2; } else { L.push(this.mk(c, w)); B -= d.th; } }
    const el = w < 4 ? 0 : clamp((w - 3) * .035 + (this.heat >= 2 ? .25 : 0), 0, .6); for (const s of L) if (this.rng.chance(el)) s.affix = this.affix(w); if (this.heat >= 9) for (const s of L) if (s.affix) { let g = 0; do s.affix2 = this.affix(w); while (s.affix2 === s.affix && g++ < 9); } return L;
  }
  affix(w) { return this.rng.pick(w < 9 ? ['express', 'oversize', 'cod'] : ['express', 'oversize', 'cod', 'registered', 'perfumed', 'insured']); }
  mk(id, w) { return { id, tier: this.tierFor(w), affix: null }; }
  startWave() {
    const w = ++this.wave, type = this.types[w - 1]; const world = this.w = new World((this.seed + w * 104729) >>> 0, { weapon: this.weapon, keep: this.keep, hp: this.coat(this.weapon) + (this.pk.hp || 0), heat: this.heat, live: this.o.live, dmgIn: this.o.dmgIn, assist: this.o.assist });
    const p = world.p; if (!this.keep) { this.boot(p); } world.moveType = m => MOVES[m]?.t; world.scale = { hp: (TUNE.hp0 + TUNE.hpG * (w - 1)), dmg: (TUNE.dmg0 + TUNE.dmgG * (w - 1)) }; world.wm = TUNE.w[this.weapon] * (1 + EDGE * this.edge) * (1 + .06 * ((this.rank(this.weapon) >= 1) + (this.rank(this.weapon) >= 4))); this.thief = null; world.tokens = 2 + (w >= 7) + (w >= 13) + (w >= 17) + (this.heat >= 3 ? 1 : 0); world.stats.nohit = true;
    this.type = type; this.state = 'fight'; this.over = 0; this.queue = []; this.maxOn = 5 + Math.floor(w / 5); this.gap = 0; this.clock = 0; this.t0 = 0;
    if (type === 'boss') { const i = w / 5 - 1, id = this.bosses[i]; world.scale.bossHp = TUNE.boss[i] * (this.o.bossHpM || 1); world.scale.dmg = TUNE.bdmg + i * TUNE.bdmgG; world.ps = this.heat >= 4 || (this.o.met?.[id] || 0) >= 2; const b = world.spawn(id, 0, -5, { at: 1, tier: 1 }); this.boss = b; if (this.heat >= 10 && !b.phase) { b.phase = 1; b.trans = 1; b.max = b.hp = Math.round(b.max * 1.1); } b.spawnT = this.o.introSeen?.[id] ? 60 : 110; world.emit('boss', { e: b, seen: !!this.o.introSeen?.[id] }); if (this.heat >= 6) world.heatAdds = 1; }
    else { this.boss = null; const L = this.compose(w, type);
      if (type === 'duel') { const heavy = this.rng.pick(MON_IDS.filter(m => MON[m].th >= 3 && !MON[m].pair && m !== 'secretary' && m !== 'sealbearer')); this.queue = [{ id: heavy, tier: Math.min(3, this.tierFor(w) + 1), affix: this.affix(12), hpM: 2.6 }]; if (w > 9) this.queue.push({ id: this.rng.pick(['signet', 'nib', 'quillback', 'jack']), tier: this.tierFor(w), affix: null, hpM: 1.6 }); }
      else this.queue = L;
      if (type === 'endure') { this.clock = 60 * (32 + w); this.pool = L.map(l => l.id); }
      const thief = type === 'hunt' || type === 'normal' && w > 1 && this.rng.chance(.35);
      if (type === 'volatile') for (const q of this.queue) q.affix = 'cod'; if (type === 'dark') { world.rules.fast = 1.12; p.spd *= 1; }
      const first = type === 'ambush' ? 99 : type === 'duel' ? 2 : 2 + (w > 3) + (w > 9); this.spawnSome(Math.min(first, this.maxOn + (type === 'ambush' ? 2 : 0)));
      if (thief) { this.thiefT = 60 * 26; this.thief = this.spawnAt({ id: 'lickflap', tier: 1, affix: null, hpM: 3.4 }); this.thief.thief = 1; this.thief.def = { ...this.thief.def, n: 'Mail Thief', r: .5 }; this.thief.gen = thiefAI(this.thief, world); this.thief.def.ai = thiefAI; world.emit('thief', { e: this.thief }); } }
    p.fire('wave'); world.emit('wave', { w, type }); return world;
  }
  boot(p) { const pk = this.pk; if (pk.shield) p.shield = 1; if (pk.lives) p.lives += pk.lives; if (pk.spd) p.spd = 1 + pk.spd; const s = this.o.startMove || { opener: 'papercut', stamp: 'hook', pen: 'inkwell', shears: 'airmail', mailbag: 'match', franker: 'rts', candle: 'sealwax', umbrella: 'postmark' }[this.weapon]; if (s && this.o.startMove !== null) p.give(s, 0); if (this.rank(this.weapon) >= 5) { const l = UP_IDS.map(k => UPS[k]).filter(u => u.kind === 'weapon' && u.w === this.weapon && u.r < 3); if (l.length) p.addUp(this.rng.pick(l).id); } }
  spawnAt(q) { const a = this.rng.r(0, TAU), r = this.rng.r(6, 11), w = this.w; return w.spawn(q.id, Math.sin(a) * r, Math.cos(a) * r, q); }
  spawnSome(n) { while (n-- > 0 && this.queue.length) this.spawnAt(this.queue.shift()); }
  step(inp) {
    const w = this.w; w.step(inp); this.time++;
    if (w.dead) { if (this.state === 'fight') { this.state = 'dead'; this.finish(false); } return; }
    if (this.state !== 'fight') return; const n = w.count();
    if (this.type === 'endure') { this.clock--; if (this.clock > 0) { if (n < Math.min(7, 3 + this.wave * .25) && ++this.gap > 40) { this.gap = 0; this.spawnAt(this.queue.length ? this.queue.shift() : { id: this.rng.pick(this.pool), tier: this.tierFor(this.wave) }); } } else if (this.clock === 0) { this.queue.length = 0; for (const e of w.en) if (e.alive) w.kill(e, {}); } }
    else { if (this.queue.length && (n <= 1 || n < this.maxOn - 1 && ++this.gap > 200)) { this.gap = 0; this.spawnSome(n <= 1 ? 2 + (this.wave > 8) : 1); }
      if (this.thief) { if (this.thief.alive) { this.thiefT--; if (this.thiefT <= 0) { this.thief.alive = false; this.thief.deadT = 0; w.give(this.thief); w.emit('thiefgone', { e: this.thief }); this.thief = null; } } else if (!this.bonus) { this.bonus = 1; w.emit('thiefcaught', {}); } }
      const late = this.type === 'boss' ? 320 : 130; if (w.t === late * 60) { this.late = 1; w.late = 1; w.tokens++; w.emit('overdue', {}); } if (w.t > late * 60) { if ((w.t - late * 60) % 1500 === 0 && w.tokens < 9) w.tokens++; if (w.t % Math.max(34, 80 - ((w.t - late * 60) / 260 | 0)) === 0) { const p = w.p, h = p.hist[Math.max(0, p.hist.length - 8)] || [p.x, p.z], k = this.noteK || .9, x = p.x + (p.x - h[0]) * k + this.rng.r(-.6, .6), z = p.z + (p.z - h[1]) * k + this.rng.r(-.6, .6); if (Math.hypot(x, z) < 13) { w.zone({ own: null, tied: false, atk: 'Overdue notice', pierce: 1, sh: 'c', x, z, r: Math.min(3.1, 1.9 + (w.t - late * 60) / 9000), dmg: 12 + (w.t - late * 60) / 240, warn: 46, skin: 'stamp' }); w.emit('tell', { e: { def: { n: 'Overdue', fam: 'brass' }, x, z }, name: 'Overdue notice', warn: 46, x, z }); } } if (w.t % 540 === 0 && n < 7) this.spawnAt({ id: this.wave > 9 ? this.rng.pick(['lickflap', 'razorgram', 'crane']) : 'lickflap', tier: 3 }); }
      if (w.heatAdds && this.boss?.alive && w.t % 660 === 360 && n < 4) this.spawnAt({ id: 'lickflap', tier: 2 }); }
    if (w.count() === 0 && !this.queue.length && (this.type !== 'endure' || this.clock <= 0) || this.boss && !this.boss.alive) { if (!this.over) { this.over = 1; for (const z of w.zones) z.dead = true; for (const q of w.pr) if (q.foe) q.life = 0; for (const e of w.en) if (e.alive) w.kill(e, {}); w.emit('clear', { boss: !!this.boss }); } if (++this.over > (this.boss ? 110 : 34)) this.endWave(); }
  }
  addStats() { const s = this.w.stats, t = this.total; for (const k of ['kills', 'perfect', 'dealt', 'taken']) t[k] += s[k]; t.parry += s.parry || 0; t.best = Math.max(t.best, s.best); for (const g of ['moveDmg', 'reacts']) for (const k in s[g]) t[g][k] = (t[g][k] || 0) + s[g][k]; }
  endWave() {
    const w = this.w, p = w.p; this.addStats(); p.fire('waveend'); let e = 3 + this.wave; if (w.stats.nohit) { e += 3; p.heal(p.max * .08, 'Clean wave'); } if (this.boss) { e += 14 + this.wave; p.heal(p.max * (this.heat >= 6 ? .3 : .5), "Boss"); if (this.o.onBoss) this.o.onBoss(this.boss.id); } if (this.priority) e += 6; this.earned += e; this.log.push({ w: this.wave, type: this.type, t: w.t, taken: w.stats.taken });
    this.keep = p.save(); this.p = p; this.box = this.o.box ? this.o.box({ boss: !!this.boss, thief: !!this.bonus, weapon: this.weapon, wave: this.wave }) : null; this.fresh = this.box && (this.box.kind === 'move' || this.box.kind === 'up') ? this.box : null; if (this.wave >= WAVES) { this.state = 'won'; this.finish(true); return; }
    this.rng = new Rng((this.seed ^ 0x9e37) + this.wave * 7919); this.big = (!!this.boss) || this.priority || this.bonus; this.priority = false; this.bonus = 0; this.state = 'offer'; this.makeOffer();
  }
  finish(won) { if (!won) this.addStats(); this.earned += won ? 60 + this.heat * 10 : 4; this.won = won; }
  // ───────── offers
  canOffer(u, p, tags) {
    if (this.banned.includes(u.id)) return false; if (u.once && p.up[u.id]) return false; if ((p.up[u.id] || 0) >= 1 && !['thick_skin', 'tea_break'].includes(u.id)) return false; if (u.kind === 'weapon') return u.w === p.wid; if (u.bad && u.bad.includes(p.wid)) return false; if (u.kind === 'mod') return p.moves.some(m => m && m.id === u.move && !m.mods[u.key]);
    if (this.o.ups && u.lock && !this.o.ups.includes(u.id)) return false; if (u.cond && !u.cond(p)) return false; if (u.need) return u.all ? u.need.every(t => tags[t]) : u.need.some(t => tags[t]); return true;
  }
  makeOffer(re) {
    const p = this.p, r = this.rng, tags = buildTags(p), out = []; const have = p.moves.filter(m => m).length; const mv = (this.o.moves || MOVE_IDS).filter(m => !p.moves.some(q => q && q.id === m) && !this.banned.includes(m)); const ups = UP_IDS.map(k => UPS[k]).filter(u => this.canOffer(u, p, tags));
    const held = this.held && !re ? this.held : null; if (held) { out.push(held); this.held = null; }
    if (this.fresh && !re) { const f = this.fresh, u = UPS[f.id]; if (f.kind === 'move' && !p.moves.some(q => q && q.id === f.id)) out.push({ kind: 'move', id: f.id, n: MOVES[f.id].n, d: MOVES[f.id].d, r: 1, t: MOVES[f.id].t, fresh: 1 }); else if (f.kind === 'up' && this.canOffer(u, p, tags)) out.push({ ...u, fresh: 1 }); this.fresh = null; }
    const has = o => out.some(x => x.id === o.id); const syn = tg => (tg || []).reduce((s, t) => s + Math.min(2, tags[t] || 0), 0);
    const drawMove = () => { const m = r.weighted(mv.filter(m => !has({ id: m })), m => 1 + .5 * syn(MTAG[m])); return m && { kind: 'move', id: m, n: MOVES[m].n, d: MOVES[m].d, r: 1, t: MOVES[m].t }; };
    const drawUp = f => { const l = ups.filter(u => !has(u) && (!f || f(u))); if (!l.length) return null; const u = r.weighted(l, u => ({ 1: 10, 2: 5, 3: this.big ? 4 : .7 + this.pity * .22, 4: 2.2 })[u.r] * (u.kind === 'mod' ? .8 : u.kind === 'weapon' ? 1.6 : 1) * (1 + .3 * syn(u.tags))); return { ...u }; };
    // One grade a row: every upgrade on the table is worth about the same, so the choice is about your build and never about which card is rarer.
    const moves = !this.big && r.chance([1, .8, .6, .5, 0][have]); let n = Math.min(moves ? 3 : have === 4 && !this.big && r.chance(.3) ? 1 : 0, mv.length); const P3 = .05 + this.pity * .035, x = r.next(); let g = this.big || x < P3 ? 3 : x < P3 + .09 && this.wave > 2 ? 4 : x < P3 + .47 ? 2 : 1; if (ups.filter(u => u.r === g).length < 3) g = g === 4 || g === 3 ? 2 : 1;
    while (out.length < OFFER) { const wp = out.filter(u => u.kind === 'weapon').length; let o = n-- > 0 ? drawMove() : (wp > 0 && drawUp(u => u.kind === 'weapon' && (u.r !== 3 || g === 3))) || drawUp(u => u.r === g) || drawUp(u => u.r === 2 || u.r === 1); if (!o) o = drawMove(); if (!o) break; out.push(o); }
    if (this.edge < EDGE_MAX && !this.banned.includes('edge') && !out.some(o => o.kind === 'edge') && r.chance(this.big ? .15 : .4)) { const i = out.findIndex(o => !o.fresh && o !== held); if (i >= 0) out[i] = { kind: 'edge', id: 'edge', n: `Sharpen the ${WPN[this.weapon].n}`, d: `Every strike hits ${Math.round(EDGE * 100)}% harder. Level ${this.edge} to ${this.edge + 1}, up to ${EDGE_MAX}.`, r: 1, tags: ['fin'] }; }
    // healing competes with power
    if (p.hp < p.max * .6 && this.wave % 5 !== 0 && r.chance(this.pity % 2 === 0 ? .55 : .3)) out[out.findLastIndex(o => !o.fresh)] = { kind: 'heal', id: 'heal', n: 'Tea and Toast', d: 'Skip the upgrade. Heal ' + Math.round(p.max * .4) + '.', r: 1, tags: [] };
    if (out.some(o => o.r === 3)) this.pity = 0; else this.pity++;
    for (const o of out) { o.syn = o.kind === 'edge' ? [] : o.kind === 'mod' ? [MOVES[o.move].n] : this.synNames(p, o.kind === 'move' ? MTAG[o.id] : o.tags); }
    this.offer = r.shuffle(out); return this.offer;
  }
  // pick an interrupted run back up at the offer that followed its last finished wave
  restore() { this.w = new World(this.seed, { weapon: this.weapon, keep: this.keep }); this.p = this.w.p; this.picked = this.o.save.picked || []; const s = this.o.save; if (s.pending) { this.big = s.big; this.state = 'offer'; const ok = o => o && (o.kind === 'heal' || o.kind === 'edge' || (o.kind === 'move' ? MOVES[o.id] : UPS[o.id])); if (Array.isArray(s.offer) && s.offer.length && s.offer.every(ok)) { this.offer = s.offer; if (this.held) this.held = this.offer.find(o => o.id === this.held.id) || this.held; } else this.makeOffer(); } else this.state = 'ready'; }
  synNames(p, tg) { const l = []; if (!tg) return l; if (tg.includes('fin')) l.push(WPN[this.weapon].n); for (const m of p.moves) if (m && MTAG[m.id].some(t => tg.includes(t))) l.push(MOVES[m.id].n); for (const id in p.up) if (l.length < 3 && UPS[id].tags.some(t => tg.includes(t))) l.push(UPS[id].n); return l.slice(0, 3); }
  reroll() { if (this.rerolls <= 0) return false; this.rerolls--; this.makeOffer(true); return true; }
  banish(i) { if (this.banishes <= 0 || !this.offer[i] || this.offer[i].kind === 'heal') return false; this.banishes--; this.banned.push(this.offer[i].id); const o = this.offer; const keep = o.filter((_, k) => k !== i); this.makeOffer(true); const f = this.offer.find(x => !keep.some(k => k.id === x.id)); this.offer = keep; if (f) this.offer.splice(i, 0, f); return true; }
  hold(i) { if (!this.offer[i] || this.offer[i].kind === 'heal') return false; this.held = this.held === this.offer[i] ? null : this.offer[i]; return true; }
  // returns 'slot' when a fifth move needs a sacrifice
  choose(i, slot) {
    const o = this.offer[i], p = this.p; if (!o) return false; this.picked = this.picked || []; if (this.held === o) this.held = null;
    if (o.kind === 'move') { let s = p.moves.findIndex(m => !m); if (s < 0) { if (slot === undefined) return 'slot'; s = slot; } p.give(o.id, s); }
    else if (o.kind === 'edge') this.edge = Math.min(EDGE_MAX, this.edge + 1); else if (o.kind === 'heal') p.heal(p.max * .4, 'Tea'); else if (o.kind === 'mod') { const m = p.moves.find(m => m && m.id === o.move); if (m) m.mods[o.key] = 1; p.up[o.id] = 1; } else { p.addUp(o.id); if (o.legend) { const l = UP_IDS.map(k => UPS[k]).filter(u => u.r === 3 && this.canOffer(u, p, buildTags(p))); if (l.length) { const g = this.rng.pick(l); p.addUp(g.id); this.gift = g; } } }
    this.picked.push(o.id); this.keep = p.save(); this.offered = null; this.state = 'ready'; return true;
  }
  skip() { this.earned += 4; this.state = 'ready'; }
  save() { return { v: 1, edge: this.edge, box: this.box, pending: this.state === 'offer', offer: this.state === 'offer' ? this.offer : null, big: this.big, picked: this.picked || [], seed: this.seed, weapon: this.weapon, heat: this.heat, wave: this.wave, keep: this.keep, rerolls: this.rerolls, banishes: this.banishes, banned: this.banned, held: this.held, pity: this.pity, earned: this.earned, total: this.total, bosses: this.bosses, types: this.types, time: this.time, log: this.log }; }
}
function* thiefAI(e, w) { e.lookAt = 0; for (;;) { const a = Math.atan2(e.x - w.p.x, e.z - w.p.z); const edge = Math.hypot(e.x, e.z) > R - 2.2; const g = edge ? Math.atan2(-e.x, -e.z) + (e.uid & 1 ? 1 : -1) : a + Math.sin(w.t * .03) * .7; e.face = g; e.mvx = Math.sin(g) * .085; e.mvz = Math.cos(g) * .085; if (e.an !== 'walk') w.pose(e, 'walk', 1e9); yield 6; } }
