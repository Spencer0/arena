// World: one fight. Fixed 60Hz ticks. Everything that can hurt the player is a Zone or a Projectile,
// both telegraphed by construction. Rendering/audio read `ev` and state; they never write.
import { Rng, clamp, len, dist, angTo, wrap, turn, inShape, TAU, PI } from './math.js';
import { Player } from './player.js';
import { MON } from './monsters.js';
import { BOSS } from './bosses.js';
import { REACT } from './reactions.js';
import { MOVES } from './moves.js';

export const R = 13;            // arena radius: identical in every skin
export const MIN_WARN = 26;     // ticks (.43s): no telegraph may ever be shorter
export const LETHAL_WARN = 38;  // ticks (.63s): for anything over 24 damage
let uid = 1;

export class World {
  constructor(seed, o = {}) {
    uid = 1; this.rng = new Rng(seed); this.t = 0; this.ev = []; this.live = !!o.live;
    this.en = []; this.pr = []; this.zones = []; this.fz = []; this.objs = []; this.later = [];
    this.freeze = 0; this.slowT = 0; this.ets = 1; this.tokens = 2; this.tokUse = 0; this.tick2 = 0;
    this.heat = o.heat || 0; this.wm = 1;  this.tierUp = 0; this.dmgIn = o.dmgIn ?? 1; this.rules = {};
    this.stats = { hits: 0, dealt: 0, taken: 0, kills: 0, perfect: 0, reacts: {}, moveDmg: {}, src: {}, combo: 0, best: 0, hitsBy: {} };
    this.tilt = { x: 0, z: 0 }; this.words = null; this.rails = [];
    this.p = new Player(this, o);
    this.discovered = null;
  }
  emit(k, o) { if (this.live) { o = o || {}; o.k = k; this.ev.push(o); } }
  after(t, fn, own) { this.later.push({ t, fn, own, at0: this.t }); } // enemy-time delay, dropped if owner dies or is interrupted
  // ───────── per-tick
  step(inp) {
    const p = this.p; this.t++;
    p.read(inp);
    if (this.freeze > 0) { this.freeze--; return; }
    if (this.slowT > 0) { this.slowT--; this.ets = .3; } else this.ets = Math.min(1, this.ets + .08);
    p.tick(inp);
    const dt = this.ets * (this.rules.fast || 1); this.dt = dt;
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; if (l.own && (!l.own.alive || l.own.cancel > l.at0)) { this.later.splice(i, 1); continue; } if ((l.t -= dt) <= 0) { this.later.splice(i, 1); l.fn(); } }
    for (let i = 0; i < this.en.length; i++) this.tickEnemy(this.en[i], dt);
    this.separate();
    this.tickZones(dt); this.tickProj(dt); this.tickFields(dt); this.tickObjs(dt);
    let j = 0; for (const e of this.en) if (e.alive || e.deadT < 1) this.en[j++] = e; this.en.length = j;
  }
  count() { let n = 0; for (const e of this.en) if (e.alive && !e.def.part) n++; return n; }
  // ───────── enemies
  spawn(id, x, z, o = {}) {
    const d = MON[id] || BOSS[id]; const s = this.scale || { hp: 1, dmg: 1 };
    const d0 = len(x - this.p.x, z - this.p.z); // never on top of the player
    if (d0 < 4.5 && !o.at) { const a = Math.atan2(x - this.p.x, z - this.p.z); x = this.p.x + Math.sin(a) * 4.5; z = this.p.z + Math.cos(a) * 4.5; }
    const l = len(x, z), m = R - d.r; if (l > m && !o.out) { x *= m / l; z *= m / l; }
    const e = { uid: uid++, id, def: d, tier: clamp((o.tier || 1), 1, 3), x, z, px: x, pz: z, vx: 0, vz: 0, mvx: 0, mvz: 0, face: Math.atan2(this.p.x - x, this.p.z - z), r: d.r,
      hp: 0, max: 0, poise: d.poise, pmax: d.poise, st: {}, wait: 0, alive: true, deadT: 0, an: 'idle', at: 0, ad: 1, stun: 0, air: 0, spawnT: o.instant ? 0 : 42, inv: 0, res: 0, spd: d.spd || 3,
      cancel: 0, tok: 0, boss: !!BOSS[id], affix: o.affix || null, affix2: o.affix2 || null, minor: !!o.minor, mass: d.mass || 1, own: o.own || null, data: {}, flash: 0, cd: {}, phase: 0, fly: !!d.fly, dmgM: s.dmg, turn: d.turn || .09 };
    e.max = e.hp = Math.round(d.hp * (o.hpM || 1) * (e.boss ? (s.bossHp || 1) : s.hp * (1 + .22 * (e.tier - 1))));
    for (const a of [o.affix, o.affix2]) if (a) AFFIX[a]?.init?.(this, e);
    if (o.data) Object.assign(e.data, o.data);
    if (d.init) d.init(e, this);
    e.gen = d.ai(e, this, e.tier); this.en.push(e);
    this.emit('spawn', { e }); return e;
  }
  pose(e, an, d = 30) { e.an = an; e.at = 0; e.ad = d; }
  tell(e, name, warn, big) { e.atk = name; this.emit('tell', { e, name, warn, big, x: e.x, z: e.z }); }
  // attack tokens: monsters take turns
  take(e, c = 1) { if (e.tok) return true; const cap = this.tokens + (this.rules.tok || 0); if (this.tokUse + c > cap && this.tokUse > 0) return false; if (this.p.hurtInv > 20) return false; e.tok = c; this.tokUse += c; return true; }
  give(e) { if (e.tok) { this.tokUse -= e.tok; e.tok = 0; } }
  target(e) { let b = this.p, bd = 1e9; for (const o of this.objs) if (o.k === 'decoy' && !o.dead) { const d = dist(e, o); if (d < 9 && d < bd) { b = o; bd = d; } } if (b === this.p && this.p.hiddenT > 0) return this.p.ghost; return b; }
  interrupt(e) { e.cancel = this.t; this.give(e); for (const z of this.zones) if (z.own === e && z.t < z.warn && z.tied) z.dead = true; for (let i = this.later.length - 1; i >= 0; i--) if (this.later[i].own === e && !this.later[i].free) this.later.splice(i, 1); e.mvx = e.mvz = 0; e.chg = null; if (e.alive) e.gen = e.def.ai(e, this, e.tier, true); e.wait = 0; e.guard = 0; e.open = 0; if (e.hidden && !e.boss) e.hidden = 0; e.cancelled = (e.cancelled || 0) + 1; }
  stagger(e, t) {
    if (e.boss) return; const res = Math.max(.25, 1 - e.res * .2); t = Math.round(t * res); if (t < 5) return;
    this.interrupt(e); e.stun = Math.max(e.stun, t); e.res = Math.min(4, e.res + 1); this.pose(e, 'hurt', t);
  }
  tickEnemy(e, dt) {
    e.px = e.x; e.pz = e.z; e.at += dt; if (e.flash > 0) e.flash--;
    if (!e.alive) { e.deadT += dt / 26; e.x += e.vx * dt; e.z += e.vz * dt; e.vx *= .9; e.vz *= .9; this.clampE(e); return; }
    if (e.spawnT > 0) { e.spawnT -= dt; return; }
    if (e.inv > 0) e.inv -= dt; if (e.res > 0) e.res -= dt / 150;
    const s = e.st; let slow = 1;
    if (s.ink > 0) { s.ink -= dt; slow *= .72; }
    if (s.slow > 0) { s.slow -= dt; slow *= .5; }
    if (s.haste > 0) { s.haste -= dt; slow *= 1.3; }
    if (s.tied > 0) s.tied -= dt; if (s.stampT > 0) { s.stampT -= dt; if (s.stampT <= 0) s.stamp = 0; }
    if (s.burn > 0) { const b = Math.floor(s.burn / 20); s.burn -= dt; if (Math.floor(s.burn / 20) !== b) { this.hit(e, { dmg: 2.4 * (this.p.up.kindling ? 1.7 : 1) * (s.candle ? 1.4 : 1), src: 'status', dot: 1 }); if (s.candle) for (const o of this.near(e, 2.6)) if (o !== e && !(o.st.burn > 0)) this.apply(o, 'fire', 120); } if (s.burn <= 0) s.candle = 0; if (!e.alive) return; }
    if (e.affix) AFFIX[e.affix]?.tick?.(this, e, dt); if (e.affix2) AFFIX[e.affix2]?.tick?.(this, e, dt); if (e.def.tick) e.def.tick(e, this, dt);
    e.poise = Math.min(e.pmax, e.poise + dt * e.pmax / 600);
    // physical impulses decay independently of steering
    e.x += (e.vx + 0) * dt; e.z += e.vz * dt; const imp = len(e.vx, e.vz); e.vx *= 1 - .13 * dt; e.vz *= 1 - .13 * dt;
    if (imp > .16 && !e.boss) this.collide(e, imp);
    if (e.air > 0) { e.air -= dt; if (e.air <= 0) { e.air = 0; this.emit('land', { e }); e.stun = Math.max(e.stun, 14); } this.clampE(e); return; }
    if (s.wax > 0) { s.wax -= dt; if (s.wax <= 0) this.emit('waxoff', { e }); this.clampE(e); return; }
    if (e.stun > 0) { e.stun -= dt; if (e.stun <= 0) this.pose(e, 'idle'); this.clampE(e); return; }
    if (e.broken > 0) { e.broken -= dt; if (e.broken <= 0) { e.poise = e.pmax = Math.round(e.pmax * 1.2); this.pose(e, 'idle'); this.emit('unbreak', { e }); } this.clampE(e); return; }
    // steering
    e.x += e.mvx * slow * dt; e.z += e.mvz * slow * dt;
    if (e.lookAt !== 0 && !e.def.part || e.def.part && e.lookAt) { const g = this.target(e); e.face = turn(e.face, angTo(e, g), e.turn * (e.lookAt ?? 1) * dt * slow); }
    e.wait -= dt * (slow > 1 ? slow : Math.max(slow, .8));
    let guard = 0;
    while (e.wait <= 0 && e.alive && guard++ < 4) { const g = e.gen, r = g.next(); if (e.gen !== g) break; if (r.done) { e.gen = e.def.ai(e, this, e.tier); this.give(e); e.wait += 1; } else e.wait += r.value || 1; }
    if (e.chg) this.tickCharge(e, dt);
    this.clampE(e);
  }
  // body-attack: owner moves along a telegraphed line; hits by contact
  tickCharge(e, dt) {
    const c = e.chg; const sp = c.v * dt; e.x += Math.sin(c.rot) * sp; e.z += Math.cos(c.rot) * sp; c.d -= sp;
    if (!c.done && dist(e, this.p) < c.r) { if (this.p.take(c.dmg * e.dmgM, { own: e, atk: e.atk, x: e.x, z: e.z, warn: c.warn })) c.done = true; }
    for (const o of this.en) if (o !== e && o.alive && !o.boss && c.ff && dist(o, e) < o.r + c.r && !c.set.has(o)) { c.set.add(o); this.hit(o, { dmg: c.dmg * 1.6, h: 2, kx: Math.sin(c.rot) * .3, kz: Math.cos(c.rot) * .3, src: 'foe' }); }
    for (const o of this.objs) if (o.solid && !o.dead && dist(o, e) < o.r + c.r) { this.hitObj(o, 99, e); if (!e.boss) { e.chg = null; this.stagger(e, 60); this.react('crash', e); } else { this.hit(e, { dmg: 10, poise: 40, src: 'env' }); this.react('crash', e); } return; }
    if (c.d <= 0 || len(e.x, e.z) > R - e.r + .02 && c.wall) { e.chg = null; if (len(e.x, e.z) > R - e.r - .05) this.emit('thud', { x: e.x, z: e.z }); }
  }
  clampE(e) { if (e.out) return; const l = len(e.x, e.z), m = R - e.r; if (l > m) { const imp = len(e.vx, e.vz); if (imp > .2 && !e.boss) { if (e.alive && !(e.splat > this.t)) { e.splat = this.t + 40; e.vx = e.vz = 0; this.hit(e, { dmg: 10, src: 'env', h: 1 }); this.react('pigeonhole', e); this.stagger(e, 34); } } e.x *= m / l; e.z *= m / l; } }
  collide(e, imp) { for (const o of this.en) if (o !== e && o.alive && !(o.air > 0) && o.spawnT <= 0 && dist(o, e) < o.r + e.r && !(e.bump > this.t)) { e.bump = this.t + 24; const kx = e.vx * .8, kz = e.vz * .8; this.hit(e, { dmg: 7, src: 'env' }); this.hit(o, { dmg: 9 + (this.p.up.pileup ? 12 : 0), src: 'env', h: 1, kx: o.boss ? 0 : kx, kz: o.boss ? 0 : kz }); this.react('pileup', o); e.vx *= .3; e.vz *= .3; if (e.st.burn > 0) this.apply(o, 'fire', 120); if (e.st.ink > 0) this.apply(o, 'ink', 240); break; } }
  separate() {
    const E = this.en, n = E.length;
    for (let i = 0; i < n; i++) { const a = E[i]; if (!a.alive || a.out || a.air > 0) continue; for (let j = i + 1; j < n; j++) { const b = E[j]; if (!b.alive || b.out || b.air > 0) continue; const dx = b.x - a.x, dz = b.z - a.z, m = a.r + b.r + .15, d2 = dx * dx + dz * dz; if (d2 < m * m && d2 > 1e-6) { const d = Math.sqrt(d2), o = (m - d) * .3 / d, ma = b.mass / (a.mass + b.mass); a.x -= dx * o * ma; a.z -= dz * o * ma; b.x += dx * o * (1 - ma); b.z += dz * o * (1 - ma); } } }
    const p = this.p; if (p.state !== 'dodge' && !(p.hiddenT > 0)) for (const e of E) { if (!e.alive || e.out || e.air > 0 || e.spawnT > 0 || e.def.soft) continue; const dx = p.x - e.x, dz = p.z - e.z, m = e.r + p.r * .8, d2 = dx * dx + dz * dz; if (d2 < m * m && d2 > 1e-6) { const d = Math.sqrt(d2); p.x += dx / d * (m - d) * .5; p.z += dz / d * (m - d) * .5; } }
  }
  near(o, r) { const a = []; for (const e of this.en) if (e.alive && !e.hidden && e.spawnT <= 0 && len(e.x - o.x, e.z - o.z) < r + e.r) a.push(e); return a; }
  inside(s) { const a = []; for (const e of this.en) if (e.alive && !e.hidden && e.spawnT <= 0 && inShape(s, e.x, e.z, e.r)) a.push(e); return a; }
  nearest(o, r = 99, not) { let b = null, bd = r; for (const e of this.en) if (e.alive && !e.hidden && e.spawnT <= 0 && !(not && not.has(e))) { const d = len(e.x - o.x, e.z - o.z) - e.r; if (d < bd) { bd = d; b = e; } } return b; }
  // ───────── damage to enemies: every friendly source funnels through here
  hit(e, o) {
    if (!e.alive || e.inv > 0 || e.hidden || e.spawnT > 0) { if (e.alive && o.src === 'atk') this.emit('tink', { e }); return 0; }
    const p = this.p, s = e.st, h = o.h || 0; let d = o.dmg;
    if (e.armored) { this.emit('block', { e }); if (o.src === 'atk') p.hitC = true; d *= .12; if (e.def.proxy) { return this.hurtE(e.own, d, { ...o, el: null }); } return this.hurtE(e, d, o); }
    if (e.def.proxy) { e.flash = 5; if (e.own.hidden || !e.own.alive) return 0; if (e.own.armored) { e.own.armored = false; const r = this.hit(e.own, { ...o, dmg: d * e.def.proxy, at: e }); e.own.armored = true; return r; } return this.hit(e.own, { ...o, dmg: d * e.def.proxy, at: e }); }
    if (o.src !== 'status' && o.src !== 'foe') { d *= p.dmgMul(e, o); const heft = MOVES[o.id]?.heft; if (heft) { d *= heft; if (!o.dot && d >= 34 && p.icd('punch', 12)) { this.freeze = Math.max(this.freeze, 5); this.shake?.(.3); } } if (o.src === 'atk') { d *= this.wm; if (p.wid === 'franker' || p.wid === 'candle') d *= len(e.x - p.x, e.z - p.z) - e.r < 3 ? 1.25 : .5; } }
    if (e.guard && (o.src === 'atk' || o.src === 'proj' || o.src === 'move') && h < 2) { const a = Math.atan2((o.fx ?? p.x) - e.x, (o.fz ?? p.z) - e.z); if (Math.abs(wrap(a - e.face)) < e.guard) { this.emit('block', { e }); e.poise -= (o.dmg || 0) * .5; return this.hurtE(e, d * .12, o); } }
    if (e.shieldBy && e.shieldBy.alive && h < 2 && o.src !== 'status') { d *= .25; this.emit('block', { e }); }
    if (e.plates > 0 && o.src !== 'status') { if (h >= 1) { e.plates--; this.emit('plate', { e }); } d *= .4; }
    if (o.src !== 'status') {
      if (s.wax > 0 && h >= 2) { d += 16 * (s.lacquer ? 2 : 1) + (e.boss ? 0 : 6) + (p.up.brittle ? 12 : 0); s.wax = 0; s.lacquer = 0; this.react('shatter', e); for (let i = 0; i < (p.up.brittle ? 8 : 5); i++) { const a = this.rng.r(0, TAU); this.shot({ x: e.x, z: e.z, a, v: .28, dmg: 6, life: 26, r: .3, skin: 'shard', src: 'proj', skip: e }); } }
      if (s.stamp > 0 && (o.src === 'move' || o.src === 'obj' || o.fin || o.pop)) { const n = s.stamp; s.stamp = 0; s.stampT = 0; d += 11 * n * (p.up.postal_inspector ? 1.5 : 1); p.refund(26 * n * (p.up.registered_mail ? 1.8 : 1)); this.react('cancelled', e); if (p.up.chain_cancel) for (const q of this.near(e, 4)) if (q !== e) { q.st.stamp = Math.min(3, (q.st.stamp || 0) + 1); q.st.stampT = 420; } }
      if (e.air > 0 && h >= 2) { d *= 1.4; e.air = 1; e.vx = e.vz = 0; this.react('deadweight', e); this.blast(e.x, e.z, 2.4, { dmg: 12, h: 1, k: .2, src: 'env', skip: e }); }
      if (o.el) this.apply(e, o.el, o.elT || 0, o);
      if (!e.alive) return 0;
      if (e.broken > 0) d *= 1.35;
    }
    // poise & reaction
    if (!o.dot) {
      let pd = (o.poise ?? o.dmg) * (p.up.heavy_hands && h ? 1.4 : 1); if (e.boss && e.broken > 0) pd = 0; e.poise -= pd;
      const m = 1 / e.mass;
      if (!e.boss) { e.vx += (o.kx || 0) * m; e.vz += (o.kz || 0) * m; if ((o.kx || o.kz) && s.tied > 0 && !o.tied) this.yank(e, o.kx || 0, o.kz || 0); }
      if (o.launch && !e.boss && e.mass < 4) { this.interrupt(e); e.air = Math.max(e.air, o.launch / Math.max(1, e.mass * .7)); this.pose(e, 'air', e.air); this.emit('launch', { e }); }
      if (e.boss) { if (e.poise <= 0 && !(e.broken > 0) && !e.noBreak) { e.broken = 200; e.poise = 0; this.interrupt(e); this.pose(e, 'broken', 200); this.emit('break', { e }); this.freeze = Math.max(this.freeze, 6); p.refund(120); p.fire('break', e); } }
      else if (o.stun) this.stagger(e, o.stun); else if (e.poise <= 0) { e.poise = e.pmax; this.stagger(e, 44); this.emit('stagger', { e }); } else if (h >= 1 && !(e.armorT > this.t) && e.mass < 2.5) this.stagger(e, h === 2 ? 26 : 15);
      else if (!e.tok && e.mass < 2 && e.stun <= 0 && o.src === 'atk') this.stagger(e, 9);
    }
    return this.hurtE(e, d, o);
  }
  hurtE(e, d, o) {
    d = Math.max(1, d); if (e.cap) d = Math.min(d, e.cap); e.hp -= d; e.flash = 5;
    if (e.boss && !e.def.part && e.phase < 2) { const g = e.max * (e.phase === 0 ? .66 : .33); if (e.hp <= g) { e.hp = g; e.phase++; e.trans = 1; e.broken = 0; this.interrupt(e); e.inv = 62; e.poise = e.pmax; for (const z of this.zones) if (!z.boss) z.dead = true; for (const q of this.pr) if (q.foe) q.life = 0; for (const x of this.en) if (x.own === e) this.interrupt(x); this.emit('phase', { e, phase: e.phase }); this.freeze = Math.max(this.freeze, 8); this.p.refund(200); } } this.stats.dealt += d; const key = o.id || o.src; this.stats.moveDmg[key] = (this.stats.moveDmg[key] || 0) + d;
    this.emit('hit', { e, d, h: o.h || 0, src: o.src, x: (o.at || e).x, z: (o.at || e).z, el: o.el, dot: o.dot, kx: o.kx, kz: o.kz, fin: o.fin });
    if (!o.dot && o.src !== 'foe') this.p.onHit(e, o, d);
    if (e.hp <= 0) this.kill(e, o); return d;
  }
  kill(e, o = {}) {
    if (!e.alive) return; if (e.def.onDeath && e.def.onDeath(e, this, o)) return; if (e.affix && AFFIX[e.affix]?.death?.(this, e)) return; if (e.affix2 && AFFIX[e.affix2]?.death?.(this, e)) return;
    this.interrupt(e); e.alive = false; e.hp = 0; e.deadT = 0; const m = 1.6; e.vx = clamp((o.kx || 0) * m, -.4, .4); e.vz = clamp((o.kz || 0) * m, -.4, .4); this.pose(e, 'die', 26);
    if (!e.minor) this.stats.kills++; this.emit('kill', { e, fin: o.fin, src: o.src, last: this.count() === 0 });
    if (e.st.stamp > 0 && this.p.up.forward_mail) { const n = this.nearest(e, 7); if (n) { n.st.stamp = Math.min(3, (n.st.stamp || 0) + e.st.stamp); n.st.stampT = 420; } }
    if (this.heat >= 7 && !e.boss && !e.minor) this.zone({ sh: 'c', x: e.x, z: e.z, r: 1.7, warn: 60, dmg: 12, atk: 'Last Words', own: null, src: e });
    this.p.fire('kill', e, o);
    if (e.boss) { for (const z of this.zones) z.dead = true; for (const q of this.pr) if (q.foe) q.life = 0; for (const x of this.en) if (x.own === e && x.alive) { x.alive = false; x.deadT = 0; this.pose(x, 'die', 26); } this.tilt.x = this.tilt.z = 0; this.words = null; for (const b of this.objs) if (b.k === 'iron' || b.k === 'lever' || b.k === 'letter') b.dead = true; }
  }
  yank(e, kx, kz) { let n = 0; for (const q of this.en) if (q !== e && q.alive && q.st.tied > 0) { this.hit(q, { dmg: 6 + (this.p.up.parcel_string ? 8 : 0), kx, kz, src: 'env', tied: 1 }); n++; } if (n) this.react('package', e); }
  blast(x, z, r, o) { this.emit('blast', { x, z, r, el: o.el, h: o.h }); if ((o.h || 0) >= 1) this.wash(x, z, r); let n = 0; for (const e of this.near({ x, z }, r)) { if (e === o.skip) continue; const a = Math.atan2(e.x - x, e.z - z), k = o.k || 0; this.hit(e, { ...o, kx: Math.sin(a) * k, kz: Math.cos(a) * k, fx: x, fz: z }); n++; } for (const b of this.objs) if (!b.dead && b !== o.skipObj && len(b.x - x, b.z - z) < r + b.r) this.pushObj(b, Math.atan2(b.x - x, b.z - z), (o.k || .1) * 1.2, o); return n; }
  wash(x, z, r) { for (const q of this.zones) if (q.wash && !q.dead && len(q.x - x, q.z - z) < r + q.r * .6) { q.dead = true; this.emit('wash', { x: q.x, z: q.z, r: q.r }); } }
  react(id, e) { this.stats.reacts[id] = (this.stats.reacts[id] || 0) + 1; this.emit('react', { id, x: e.x, z: e.z, n: REACT[id]?.n }); this.p.fire('react', e, id); }
  apply(e, el, t = 0, o = {}) {
    const s = e.st, p = this.p, B = e.boss; if (!e.alive || e.spawnT > 0) return;
    if (el === 'ink') {
      if (s.burn > 0) { s.burn = 0; s.candle = 0; this.react('smoke', e); for (const q of this.near(e, 2.8)) { q.st.slow = 120; if (!q.boss) this.stagger(q, 40); else q.poise -= 14; } }
      else { if (s.wax > 0) { s.lacquer = 1; this.react('lacquer', e); } s.ink = Math.max(s.ink || 0, t || 300); }
    } else if (el === 'fire') {
      if (s.wax > 0) { s.wax = 0; this.react('meltdown', e); this.field('hotwax', e.x, e.z, 2.2, 200); s.burn = t || 180; }
      else if (s.ink > 0) { s.ink = 0; s.burn = t || 180; this.react('blackfire', e); this.blast(e.x, e.z, 2.8 + (p.up.volatile ? 1 : 0), { dmg: 18 + (p.up.volatile ? 10 : 0), k: .12, h: 1, src: 'env' }); for (const q of this.near(e, 2.8)) if (q !== e && !(q.st.ink > 0)) q.st.burn = Math.max(q.st.burn || 0, 120); }
      else s.burn = Math.max(s.burn || 0, t || 180);
    } else if (el === 'wax') {
      if (s.burn > 0) { if (!s.candle) { s.candle = 1; s.burn = Math.max(s.burn, 300); this.react('candle', e); } }
      else if (B) { e.poise -= 12; s.slow = Math.max(s.slow || 0, 60); }
      else if (e.res < 3.2) { if (s.ink > 0) { s.stamp = Math.min(3, (s.stamp || 0) + 1); s.stampT = 420; t = (t || 90) * 1.4; this.react('blackseal', e); } this.interrupt(e); s.wax = Math.max(s.wax || 0, Math.round((t || 90) / Math.max(1, e.mass * .6) * (p.up.slow_set ? 1.4 : 1))); e.res = Math.min(4, e.res + 1.2); this.emit('wax', { e }); }
      else s.slow = 60;
    } else if (el === 'bolt') {
      if (s.ink > 0 && !o.arc) { let n = 0; for (const q of this.en) if (q !== e && q.alive && q.st.ink > 0 && dist(q, e) < 9) { this.emit('arc', { a: e, b: q }); this.hit(q, { dmg: 10, el: 'bolt', arc: 1, src: 'env', stun: 24 }); n++; } this.react('short', e); if (!B) this.stagger(e, 30); }
      if (s.tied > 0 && !o.arc) { for (const q of this.en) if (q !== e && q.alive && q.st.tied > 0) { this.emit('arc', { a: e, b: q }); this.hit(q, { dmg: 9, el: 'bolt', arc: 1, src: 'env' }); } this.react('livewire', e); }
    } else if (el === 'stamp') { s.stamp = Math.min(3 + (p.up.triplicate ? 2 : 0), (s.stamp || 0) + 1); s.stampT = 420; this.emit('stamp', { e }); }
    else if (el === 'tied') { s.tied = Math.max(s.tied || 0, t || 360); this.emit('tie', { e }); }
    else if (el === 'slow') s.slow = Math.max(s.slow || 0, t || 120);
    if (el !== 'tied' && el !== 'slow') p.fire('status', e, el);
  }
  // ───────── enemy danger zones
  zone(o) {
    const dmg = (o.dmg || 0); let warn = Math.max(o.warn ?? 40, dmg > 24 ? LETHAL_WARN : MIN_WARN); if (o.pool) warn = Math.max(o.warn ?? 45, MIN_WARN);
    const z = Object.assign({ t: 0, act: 4, tied: true, rot: 0, hit: false, uid: uid++, dead: false, r: 1, w: 1, len: 1, a: .5, r0: 0 }, o, { warn, dmg });
    if (z.own) { z.atk = z.atk || z.own.atk; z.m = z.own.dmgM; } else z.m = this.scale?.dmg || 1;
    if (z.own && z.att) z.off = wrap(z.rot - z.own.face), z.ox = 0;
    if (!z.free && this.unfair(z)) z.warn += 24;           // fairness governor
    this.zones.push(z); this.emit('zone', { z }); return z;
  }
  // would this impact land inside the dodge recovery of another, with nowhere to stand?
  unfair(z) {
    if (z.pool) return false; let clash = null; const T = z.warn;
    for (const o of this.zones) if (!o.dead && !o.pool && o.t < o.warn) { const g = Math.abs(o.warn - o.t - T); if (g > 5 && g < 26) { (clash = clash || []).push(o); } }
    if (!clash) return false; const p = this.p; let ok = 0; const reach = Math.min(4.5, T * .11);
    for (let i = 0; i < 17; i++) { const rr = i === 0 ? 0 : i < 9 ? reach : reach * .5, a = i * TAU / 8, x = p.x + Math.sin(a) * rr, y = p.z + Math.cos(a) * rr; if (len(x, y) > R - .5) continue; if (inShape(z, x, y)) continue; let bad = false; for (const c of clash) if (inShape(c, x, y)) { bad = true; break; } if (!bad) ok++; }
    return ok < 2;
  }
  // convenience: attack whose marking follows the owner's facing until `lock` ticks before impact
  tickZones(dt) {
    const p = this.p; let j = 0;
    for (const z of this.zones) {
      if (z.dead) { this.emit('zoneoff', { z }); continue; }
      const was = z.t; z.t += dt;
      if (z.att && z.own && z.t < z.warn - (z.lock ?? 14)) { z.x = z.own.x + Math.sin(z.own.face) * (z.fwd || 0); z.z = z.own.z + Math.cos(z.own.face) * (z.fwd || 0); z.rot = z.own.face + z.off; }
      if (z.track && z.t < z.warn - (z.lock ?? 20)) { const g = this.target(z.own || p); const k = z.track * dt; const dx = g.x - z.x, dz = g.z - z.z, l = len(dx, dz); if (l > k) { z.x += dx / l * k; z.z += dz / l * k; } }
      if (z.spin) z.rot += z.spin * dt; if (z.vx || z.vz) { z.x += (z.vx || 0) * dt; z.z += (z.vz || 0) * dt; }
      if (z.fn) z.fn(z, dt);
      if (z.t >= z.warn) {
        if (was < z.warn) { this.emit('boom', { z }); if (z.on) z.on(z); if (z.ff !== undefined && z.ff) for (const e of this.inside(z)) if (e !== z.own && !e.boss) this.hit(e, { dmg: z.dmg * 1.4, h: 1, src: 'foe', kx: (e.x - z.x) * .08, kz: (e.z - z.z) * .08 }); for (const o of this.objs) if (!o.dead && o.hp && inShape(z, o.x, o.z, o.r * .5)) this.hitObj(o, z.dmg, z.own); }
        if (z.pool) {
          if (z.t > z.warn + z.life) { this.emit('zoneoff', { z }); continue; }
          if (inShape(z, p.x, p.z) && !p.flying) { if (z.slow) p.slowT = 6; if (z.dmg && !((z.next || 0) > z.t)) { if (p.take(z.dmg * z.m, { atk: z.atk, own: z.own, x: z.x, z: z.z, warn: z.warn, soft: 1 })) z.next = z.t + (z.every || 34); } }
        } else {
          if (!z.hit && z.dmg && inShape(z, p.x, p.z) && z.t <= z.warn + z.act) { const r = p.take(z.dmg * z.m, { own: z.own, atk: z.atk, x: z.x, z: z.z, warn: z.warn, grab: z.grab, melee: z.att, k: z.k, pierce: z.pierce }); if (r) { z.hit = true; if (z.onHit) z.onHit(z, r); } }
          if (z.t > z.warn + z.act) { if (z.end) z.end(z); this.emit('zoneoff', { z }); continue; }
        }
      }
      this.zones[j++] = z;
    }
    this.zones.length = j;
  }
  // ───────── projectiles (foe=true hurts the player)
  shoot(e, o) { const a = o.a ?? e.face; return this.addProj({ foe: true, own: e, atk: o.atk || e.atk, x: e.x + Math.sin(a) * (o.off ?? e.r), z: e.z + Math.cos(a) * (o.off ?? e.r), r: .34, dmg: 12, life: 170, m: e.dmgM, ...o, a }); }
  shot(o) { return this.addProj({ foe: false, r: .3, dmg: 8, life: 60, src: 'proj', ...o }); }
  addProj(o) { const v = o.v ?? .12; const q = Object.assign({ t: 0, uid: uid++, vx: Math.sin(o.a) * v, vz: Math.cos(o.a) * v, set: null, px: o.x, pz: o.z }, o, { v }); if (this.pr.length < 260) this.pr.push(q); this.emit('shoot', { q }); return q; }
  tickProj(dt) {
    const p = this.p; let j = 0;
    for (const q of this.pr) {
      q.px = q.x; q.pz = q.z; let d = q.foe ? dt * (this.inBubble(q) ? .12 : 1) : 1; q.t += d;
      if (q.hold > 0) { q.hold -= d; if (q.hold <= 0 && q.aimP) { q.a = angTo(q, this.target(q.own || p)); q.vx = Math.sin(q.a) * q.v; q.vz = Math.cos(q.a) * q.v; } this.pr[j++] = q; continue; }
      if (q.acc) { q.v = Math.max(q.vmin ?? -9, Math.min(q.vmax || .4, q.v + q.acc * d)); q.vx = Math.sin(q.a) * q.v; q.vz = Math.cos(q.a) * q.v; }
      if (q.curve) { q.a += q.curve * d; q.vx = Math.sin(q.a) * q.v; q.vz = Math.cos(q.a) * q.v; }
      if (q.hom && q.t < (q.homT || 90)) { const g = q.foe ? this.target(q.own || p) : (q.tg?.alive && !q.tg.hidden ? q.tg : (q.tg = this.nearest(q, 14, q.set))); if (g) { q.a = turn(Math.atan2(q.vx, q.vz), angTo(q, g), q.hom * d); q.vx = Math.sin(q.a) * q.v; q.vz = Math.cos(q.a) * q.v; } }
      if (q.back && q.t > q.back) { const g = q.foe ? q.own : p; if (!g || q.foe && !g.alive) q.life = 0; else { q.a = angTo(q, g); const v = Math.abs(q.v) * 1.1; q.vx = Math.sin(q.a) * v; q.vz = Math.cos(q.a) * v; if (dist(q, g) < .6) { if (q.onBack) q.onBack(q); q.life = 0; } } }
      q.x += q.vx * d; q.z += q.vz * d; if (q.fn) q.fn(q, d);
      let dead = q.t > q.life || (len(q.x, q.z) > R + 1.2 && !q.far);
      if (!dead) for (const o of this.objs) if (!o.dead && (o.blocks || (!q.foe && o.k === 'parcel') || (q.foe && o.k === 'decoy')) && len(o.x - q.x, o.z - q.z) < o.r + q.r) { if (q.foe) { if (!q.pierceW) { dead = true; this.hitObj(o, q.dmg, q.own); if (o.mirror) this.reflect(q, 1); this.emit('fizz', { q }); } } else if (o.k === 'parcel') { this.pushObj(o, Math.atan2(q.vx, q.vz), .22, { el: q.el, src: 'proj', trig: 1 }); dead = !q.pierce; } }
      if (!dead && q.foe) {
        if (len(q.x - p.x, q.z - p.z) < q.r + .22 && !p.flying) { const r = p.take(q.dmg * (q.m || 1), { own: q.own, atk: q.atk, x: q.x - q.vx * 9, z: q.z - q.vz * 9, proj: q, warn: 40 }); if (r === 'reflect') { this.pr[j++] = q; continue; } if (r) { dead = !q.pierce; } }
      } else if (!dead) {
        if (!q.el) for (const f of this.fz) if ((f.k === 'fire' || f.k === 'ink' || f.k === 'hotwax' || f.k === 'wax') && len(f.x - q.x, f.z - q.z) < f.r) { q.el = f.k === 'hotwax' ? 'fire' : f.k; this.react('dipped', q); break; }
        for (const e of this.en) if (e.alive && !e.hidden && e.spawnT <= 0 && e !== q.skip && !(q.set && q.set.has(e)) && len(e.x - q.x, e.z - q.z) < e.r + q.r) {
          const kk = q.k ?? .05, n = this.hit(e, { dmg: q.dmg, h: q.h || 0, el: q.el, kx: Math.sin(Math.atan2(q.vx, q.vz)) * kk, kz: Math.cos(Math.atan2(q.vx, q.vz)) * kk, src: q.src, id: q.id, fin: q.fin, pop: q.pop, stun: q.stun, fx: q.x - q.vx * 5, fz: q.z - q.vz * 5, launch: q.launch }); if (q.onHit) q.onHit(q, e, n);
          (q.set = q.set || new Set()).add(e); if (!q.pierce) { dead = true; break; } if (q.pierce > 0 && --q.pierce === 0) { dead = true; break; }
        }
      }
      if (dead) { if (q.end) q.end(q); this.emit('projoff', { q }); continue; }
      this.pr[j++] = q;
    }
    this.pr.length = j;
  }
  reflect(q, m = 1) { q.foe = false; const g = q.own?.alive && !q.own.hidden ? q.own : this.nearest(q, 20); q.a = g ? angTo(q, g) : Math.atan2(-q.vx, -q.vz); q.v = Math.max(.3, Math.abs(q.v) * 1.8); q.vx = Math.sin(q.a) * q.v; q.vz = Math.cos(q.a) * q.v; q.dmg = Math.max(14, q.dmg * 1.6) * m; q.src = 'move'; q.id = 'reflect'; q.acc = q.curve = q.hom = q.back = 0; q.hold = 0; q.fn = null; q.end = null; q.t = 0; q.life = 90; q.h = 1; q.set = null; q.skin2 = 1; this.react('returned', q); }
  inBubble(q) { for (const f of this.fz) if (f.k === 'slow' && len(f.x - q.x, f.z - q.z) < f.r) return true; return false; }
  // ───────── friendly fields: ink, fire, wax, hotwax, slow, tube
  field(k, x, z, r, life, o = {}) {
    if (k === 'fire') for (const f of this.fz) if (f.k === 'ink' && len(f.x - x, f.z - z) < f.r + r) { f.life = 0; f.dead = 1; this.react('blackfire', f); this.blast(f.x, f.z, f.r + .8, { dmg: 16, el: 'fire', h: 1, k: .1, src: 'env' }); this.fz.push({ k: 'fire', x: f.x, z: f.z, r: f.r, life: 150, t: 0, uid: uid++ }); }
    if (k === 'fire') for (const f of this.fz) if (f.k === 'wax' && !f.dead && len(f.x - x, f.z - z) < f.r + r) { f.k = 'hotwax'; f.life = Math.max(f.life, 200); this.react('meltdown', f); }
    const f = { k, x, z, r: r * (this.p.up.wide_margins ? 1.25 : 1), life: life * (this.p.up.wide_margins ? 1.25 : 1), t: 0, uid: uid++, ...o }; this.fz.push(f); if (this.fz.length > 26) this.fz.shift(); this.emit('field', { f }); return f;
  }
  tickFields(dt) {
    const p = this.p; let j = 0;
    for (const f of this.fz) {
      f.t++; if (f.dead || f.t > f.life) continue; if (f.fn) f.fn(f);
      if (f.t % 15 === 1) for (const e of this.near(f, f.r)) { if (e.fly && f.k !== 'slow' && f.k !== 'fire') continue; if (f.k === 'ink') { if (e.st.burn > 0 || !(e.st.ink > 60)) this.apply(e, 'ink', 150); } else if (f.k === 'fire') { this.hit(e, { dmg: 3, src: 'field', dot: 1, id: f.id }); this.apply(e, 'fire', 90); } else if (f.k === 'wax') { if (!(f.done = f.done || new Set()).has(e)) { f.done.add(e); this.apply(e, 'wax', 100); } } else if (f.k === 'hotwax') { this.hit(e, { dmg: 5, src: 'field', dot: 1, id: f.id }); this.apply(e, 'slow', 30); this.apply(e, 'fire', 90); } else if (f.k === 'slow') e.st.slow = Math.max(e.st.slow || 0, 20); }
      if (f.k === 'tube') { const s = Math.sin(f.rot), c = Math.cos(f.rot); const on = q => { const dx = q.x - f.x, dz = q.z - f.z, a = dx * s + dz * c; return a > 0 && a < f.len && Math.abs(dx * c - dz * s) < 1.1; }; for (const e of this.en) if (e.alive && !e.boss && on(e)) { e.vx += s * .03 / e.mass; e.vz += c * .03 / e.mass; if (e.st.tied > 0 && f.t % 20 === 0) this.yank(e, s * .12, c * .12); } for (const q of this.pr) if (on(q)) { if (!q.foe) { if (!q.tubed) { q.tubed = 1; q.dmg *= 1.5; q.life += 30; q.vx += s * .2; q.vz += c * .2; this.react('express', q); } } else { q.vx += s * .012; q.vz += c * .012; q.a = Math.atan2(q.vx, q.vz); } } if (on(p)) { p.x += s * .06; p.z += c * .06; } for (const o of this.objs) if (on(o)) { o.vx += s * .02; o.vz += c * .02; } }
      this.fz[j++] = f;
    }
    this.fz.length = j;
  }
  // ───────── friendly objects: parcel, wall, pillar, decoy, weight, beacon, clerk, lamp
  obj(k, x, z, o = {}) { const l = len(x, z), m = R - .6; if (l > m) { x *= m / l; z *= m / l; } const b = Object.assign({ k, x, z, px: x, pz: z, vx: 0, vz: 0, r: .55, life: 600, t: 0, uid: uid++, hp: 0 }, o); const same = this.objs.filter(q => q.k === k && !q.dead); if (same.length >= (o.max || 3)) this.breakObj(same[0]); this.objs.push(b); this.emit('obj', { b }); return b; }
  tickObjs(dt) {
    let j = 0; const p = this.p;
    for (const b of this.objs) {
      b.px = b.x; b.pz = b.z; b.t++; if (!b.dead && b.t > b.life) this.breakObj(b, 1); if (b.dead) { this.emit('objoff', { b }); continue; }
      const v = len(b.vx, b.vz); if (v > .001) { b.x += b.vx; b.z += b.vz; b.vx *= .93; b.vz *= .93; const l = len(b.x, b.z), m = R - b.r; if (l > m) { b.x *= m / l; b.z *= m / l; const nx = b.x / m, nz = b.z / m, dn = b.vx * nx + b.vz * nz; b.vx -= 1.8 * dn * nx; b.vz -= 1.8 * dn * nz; } if (v > .1) for (const e of this.near(b, b.r)) if (!(b.hset || (b.hset = new Set())).has(e)) { b.hset.add(e); this.hit(e, { dmg: 14 + (this.p.up.bulk_rate ? 10 : 0), h: 1, kx: b.vx, kz: b.vz, src: 'obj', id: b.id }); this.react('rush', b); if (b.k === 'parcel') this.breakObj(b); else { b.vx *= -.3; b.vz *= -.3; } break; } } else if (b.hset) b.hset = null;
      if (b.dead) { this.emit('objoff', { b }); continue; }
      if (b.solid) { const c = q => { const dx = q.x - b.x, dz = q.z - b.z, m = b.r + q.r * .8, d2 = dx * dx + dz * dz; if (d2 < m * m && d2 > 1e-6) { const d = Math.sqrt(d2); q.x += dx / d * (m - d); q.z += dz / d * (m - d); } }; if (p.state !== 'dodge') c(p); for (const e of this.en) if (e.alive && !e.fly && !e.out && !e.boss) c(e); }
      if (b.fn) b.fn(b); if (b.dead) { this.emit('objoff', { b }); continue; } this.objs[j++] = b;
    }
    this.objs.length = j;
  }
  pushObj(b, a, k, o) { if (b.onPush) b.onPush(b, o); if (b.fixed) { if (b.k === 'wall' && o.h >= 2) this.breakObj(b); return; } if (b.k === 'parcel') { if (o.el === 'fire' || o.el === 'bolt') { b.big = 1; this.react('fireworks', b); return this.breakObj(b); } } b.vx += Math.sin(a) * k * 1.5; b.vz += Math.cos(a) * k * 1.5; b.hset = null; this.emit('shove', { b }); }
  hitObj(b, d, own) { if (b.dead || !b.hp) return; b.hp -= d; b.flash = 5; this.emit('objhit', { b }); if (b.onHurt) b.onHurt(b, own, d); if (b.hp <= 0) this.breakObj(b); }
  breakObj(b, expired) { if (b.dead) return; b.dead = true; this.emit('objbreak', { b }); if (b.onBreak) b.onBreak(b, expired); }
  shake(a) { this.emit('shake', { a }); }
}
// ───────── special variants: each changes behaviour and wears a visible badge
export const AFFIX = {
  express: { n: 'Express', d: 'Moves and recovers a third faster.', init: (w, e) => { e.st.haste = 1e9; } },
  registered: { n: 'Registered', d: 'Three wax plates. Finishers and heavy hits crack them.', init: (w, e) => { e.plates = 3; } },
  perfumed: { n: 'Perfumed', d: 'Leaves a cloying trail. Do not stand in it.', tick: (w, e, dt) => { e.trail = (e.trail || 0) - dt; if (e.trail <= 0 && e.stun <= 0) { e.trail = 70; w.zone({ sh: 'c', x: e.x, z: e.z, r: 1.1, pool: 1, warn: 40, life: 150, dmg: 6, atk: 'Perfume trail', own: e, tied: false, free: 1 }); } } },
  insured: { n: 'Insured', d: 'Gets up once. Claims are only paid once.', death: (w, e) => { if (e.paid) return false; e.paid = 1; e.hp = e.max * .4; e.inv = 40; w.interrupt(e); e.stun = 40; w.pose(e, 'hurt', 40); w.emit('revive', { e }); return true; } },
  cod: { n: 'C.O.D.', d: 'Bursts when it dies. So does anything standing near it.', death: (w, e) => { w.zone({ sh: 'c', x: e.x, z: e.z, r: 2.6, warn: 48, dmg: 18, atk: 'C.O.D. burst', ff: 1, own: null }); return false; } },
  oversize: { n: 'Oversize', d: 'Bigger, heavier, and the floor rings when it lands a blow.', init: (w, e) => { e.r *= 1.35; e.mass *= 2; e.max = e.hp = e.hp * 1.35; e.big = 1.35; }, tick: (w, e) => { if (e.tok && !e.rang) e.rang = 1; else if (!e.tok && e.rang) { e.rang = 0; if (!(e.stun > 0)) w.zone({ sh: 'o', x: e.x, z: e.z, r0: 1.6, r: 3.4, warn: 40, dmg: 10, atk: 'Oversize aftershock', own: e }); } } },
};
