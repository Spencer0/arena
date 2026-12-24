// Automated players. They see only what a person could see (after a reaction delay) and act only through inputs.
import { len, dist, angTo, wrap, inShape, Rng, TAU, PI, clamp } from '../src/sim/math.js';
import { A, SPEED } from '../src/sim/player.js';
import { MOVES } from '../src/sim/moves.js';
import { MTAG, buildTags, UPS } from '../src/sim/upgrades.js';
export const PROFILES = {
  newcomer: { react: 27, think: 9, noise: .55, lapse: .5, pad: -.35, greed: .85, mash: .25, dodge: .5, moves: .45, draft: 'rand' },
  competent: { react: 18, think: 5, noise: .22, lapse: .16, pad: .1, greed: .5, dodge: .88, moves: .8, draft: 'ok' },
  expert: { react: 13, think: 3, noise: .06, lapse: .02, pad: .3, greed: .3, dodge: 1, moves: 1, draft: 'ok' },
  aggressor: { react: 16, think: 5, noise: .18, lapse: .1, pad: .1, greed: 1, dodge: .7, moves: 1, draft: 'ok' },
  coward: { react: 18, think: 5, noise: .22, lapse: .14, pad: .4, greed: .1, dodge: .9, moves: .25, draft: 'ok', coward: 1 },
  masher: { react: 99, think: 9, noise: .8, lapse: 0, pad: 0, greed: 1, mash: 1, dodge: 0, moves: 1, draft: 'rand' },
  drafter: { react: 25, think: 8, noise: .5, lapse: .38, pad: -.2, greed: .75, mash: .1, dodge: .62, moves: .7, draft: 'best' },
  purist: { react: 13, think: 3, noise: .06, lapse: .02, pad: .3, greed: .3, dodge: 1, moves: 1, draft: 'rand' },
  pacifist: { react: 13, think: 2, noise: 0, lapse: 0, pad: .28, greed: 0, dodge: 1, moves: 0, draft: 'rand', pacifist: 1 },
};
export const SCHEMES = { gamecube: { quant: 0, aim: 0 }, gamepad: { quant: 0, aim: 0 }, keyboard: { quant: 8, aim: .1 } }; // keyboard: 8-way movement + mouse aim
// Hazards come in many object layouts; copying them into one keeps thousands of simulated runs quick.
class Flat { constructor(z) { this.sh = 'coxlk'.indexOf(z.sh); this.x = +z.x; this.z = +z.z; this.r = +(z.r || 0); this.r0 = +(z.r0 || 0); this.len = +(z.len || 0); this.w = +(z.w || 0); this.rot = +(z.rot || 0); this.a = +(z.a || 0); this.spin = +(z.spin || 0); this.sn = Math.sin(this.rot); this.cs = Math.cos(this.rot); this.pool = !!z.pool; this.mode = !!z.mode; } }
function flatIn(s, x, z, pad, turn) { const dx = x - s.x, dz = z - s.z, d2 = dx * dx + dz * dz; if (s.sh === 0) return d2 < (s.r + pad) * (s.r + pad); if (s.sh === 2) return d2 > (s.r - pad) * (s.r - pad); if (s.sh === 1) { const d = Math.sqrt(d2); return d < s.r + pad && d > s.r0 - pad; } if (s.sh === 3) { const sn = turn ? Math.sin(s.rot + turn) : s.sn, cs = turn ? Math.cos(s.rot + turn) : s.cs, f = dx * sn + dz * cs; return f > -pad && f < s.len + pad && Math.abs(dx * cs - dz * sn) < s.w / 2 + pad; } if (s.sh === 4) { const d = Math.sqrt(d2); if (d > s.r + pad) return false; if (d < pad + .05) return true; return Math.abs(wrap(Math.atan2(dx, dz) - s.rot - turn)) < s.a + Math.asin(Math.min(1, pad / d)); } return false; }
export class Bot {
  constructor(profile, seed = 1, o = {}) { this.c = { ...PROFILES[profile], ...o }; this.rng = new Rng(seed * 7 + 3); this.scheme = SCHEMES[o.scheme || 'gamecube']; this.prev = 0; this.next = 0; this.mx = 0; this.mz = 0; this.lapse = 0; this.held = 0; this.inp = { mx: 0, mz: 0, aim: null, held: 0, pressed: 0 }; this.w = null; this.holdT = 0; }
  threats(w) {
    const c = this.c, L = []; const seen = this.seen || (this.seen = new Map()); const T = w.t; const dt = Math.max(.3, w.ets);
    for (const z of w.zones) { if (z.dead) continue; let s = seen.get(z.uid); if (s === undefined) { s = T; seen.set(z.uid, s); } if (T - s < c.react) continue; if (!z.dmg && !z.body && !z.rail && !z.mode) continue; if (z.carry && z.t < z.warn - 30) continue; if (z.hit && !z.pool) continue; const soft = z.pool ? 1.1 : 1; L.push({ z, f: new Flat(z), q: null, e: null, at: Math.max(0, z.warn - z.t) / dt, until: (z.pool ? z.warn + z.life : z.warn + z.act + 3) - z.t, w: soft * (z.pool ? 1 : Math.max(8, z.dmg)) }); }
    for (const q of w.pr) { if (!q.foe || q.hold > 20) continue; let s = seen.get(q.uid); if (s === undefined) { s = T; seen.set(q.uid, s); } if (T - s < Math.min(12, c.react)) continue; L.push({ z: null, f: null, q: { x: q.x, z: q.z, vx: q.vx, vz: q.vz, r: q.r }, e: null, at: 0, until: 0, w: q.dmg }); }
    for (const e of w.en) if (e.chg && !e.chg.done) L.push({ z: null, f: null, q: null, e, at: 0, until: 0, w: 14 });
    if (seen.size > 600) seen.clear(); return L;
  }
  // danger of being at path(t) for the next H ticks
  cost(w, L, dx, dz, sp, H, iframes) {
    const p = w.p, dt = Math.max(.3, w.ets), pad = this.c.pad; let c = 0, first = 999;
    for (const t of L) {
      if (t.f) { const f = t.f; if (f.mode) continue; const a = Math.max(0, t.at), b = Math.min(H, t.until / dt); for (let k = a; k <= b; k += 5) { if (k < iframes && !f.pool) continue; let x = p.x + (dx * sp + w.tilt.x) * k, y = p.z + (dz * sp + w.tilt.z) * k; const l = Math.sqrt(x * x + y * y); if (l > 12.6) { x *= 12.6 / l; y *= 12.6 / l; } if (flatIn(f, x, y, pad, f.spin ? f.spin * k * dt : 0)) { c += t.w * (f.pool ? 1 : 1.2 + 20 / (k + 12)); if (k < first && !f.pool) first = k; if (!f.pool) break; } } }
      else if (t.q) { const q = t.q; let hit = 0; for (let k = 0; k <= Math.min(H, 48); k += 3) { if (k < iframes) continue; const x = p.x + dx * sp * k, y = p.z + dz * sp * k; if (len(q.x + q.vx * k * dt - x, q.z + q.vz * k * dt - y) < q.r + .25 + Math.max(0, pad)) { hit = 1; if (k < first) first = k; c += t.w * (1 + 14 / (k + 8)); break; } } }
      else { const e = t.e; const ch = e.chg; for (let k = 0; k < Math.min(26, ch.d / ch.v); k += 3) { if (k < iframes) continue; const x = p.x + dx * sp * k, y = p.z + dz * sp * k; if (len(e.x + Math.sin(ch.rot) * ch.v * k - x, e.z + Math.cos(ch.rot) * ch.v * k - y) < ch.r + .3) { c += 24; if (k < first) first = k; break; } } }
    }
    this.first = first; return c;
  }
  input(w) {
    const I = this.inp, c = this.c, p = w.p, r = this.rng; I.pressed = 0; if (this.w !== w) { this.w = w; this.next = 0; this.seen = null; this.lapse = 0; }
    if (c.mash && r.chance(c.mash * .3)) { const b = r.pick([1, 1, 1, 2, 4, 8, 16, 32]); I.pressed |= b; }
    if (w.t >= this.next) {
      this.next = w.t + c.think; if (this.lapse > 0) this.lapse -= c.think; else if (r.chance(c.lapse * c.think / 60)) this.lapse = r.r(20, 60);
      const L = this.lapse > 0 ? [] : this.threats(w); this.decide(w, L);
    }
    let mx = this.mx, mz = this.mz; if (this.scheme.quant && len(mx, mz) > .1) { const a = Math.round(Math.atan2(mx, mz) / (PI / 4)) * PI / 4; mx = Math.sin(a); mz = Math.cos(a); }
    I.mx = mx; I.mz = mz; I.aim = null; if (this.scheme.aim) { const e = w.nearest(p, 12); I.aim = e ? angTo(p, e) + r.r(-1, 1) * this.scheme.aim : null; }
    I.pressed |= this.press || 0; this.press = 0; if (this.holdT > 0) this.holdT--; I.held = this.holdT > 0 ? A.ATK : 0; return I;
  }
  decide(w, L) {
    const c = this.c, p = w.p, r = this.rng, H = 62; const mode = L.find(t => t.z && t.z.mode); 
    const e = this.goal(w); const E = e || { x: 0, z: 0, r: .5 };
    const here = this.cost(w, L, 0, 0, SPEED, H, 0), hereFirst = this.first; const busy = p.state === 'atk' || p.state === 'move';
    if (mode && mode.at < 20) { this.holdT = 0; if (mode.z.mode === 'STOP') { this.mx = this.mz = 0; return; } const a = Math.atan2(-p.x, -p.z) + 1; this.mx = Math.sin(a); this.mz = Math.cos(a); return; }
    const want = this.wantDist(w, e); const d = e ? dist(p, E) - E.r : 9; let best = null, bs = 1e9; const n = 16;
    for (let i = -1; i < n; i++) {
      const a = i * TAU / n, dx = i < 0 ? 0 : Math.sin(a), dz = i < 0 ? 0 : Math.cos(a); let s = this.cost(w, L, dx, dz, SPEED, H, 0) * 3; const f = this.first;
      const x = p.x + dx * 1.6, z = p.z + dz * 1.6; const nd = len(x - E.x, z - E.z) - E.r; s += Math.abs(nd - want) * (c.pacifist ? .5 : 1.3); const l = len(x, z); if (l > 11) s += (l - 11) * 3; if (i < 0) s += .2; if (c.coward || c.pacifist) for (const q of w.en) if (q.alive) { const u = len(q.x - x, q.z - z); if (u < 3.5) s += (3.5 - u) * 1.5; } s += r.r(0, c.noise);
      if (s < bs) { bs = s; best = [dx, dz, f]; }
    }
    this.mx = best[0]; this.mz = best[1]; const bf = best[2];
    // dodge when walking will not do it
    if (bf < 13 && bf > 0 || bf === 0 && here > 0) { if (r.chance(c.dodge)) { let bd = null, bb = 1e9; for (let i = 0; i < 12; i++) { const a = i * TAU / 12, dx = Math.sin(a), dz = Math.cos(a), s = this.cost(w, L, dx, dz, .16, 40, 14); const x = p.x + dx * 3.4, z = p.z + dz * 3.4; const q = s + (len(x, z) > 12.4 ? 4 : 0) + Math.abs(len(x - E.x, z - E.z) - E.r - want) * .4; if (q < bb) { bb = q; bd = [dx, dz]; } } this.mx = bd[0]; this.mz = bd[1]; this.press = A.DODGE; this.holdT = 0; return; } }
    if (c.pacifist) return;
    // defensive moves
    const danger = Math.min(hereFirst, bf); for (let i = 0; i < 4; i++) { const m = p.moves[i]; if (!m || m.cd > 0) continue; const D = MOVES[m.id]; if (r.chance(1 - c.moves * .25)) continue; if (this.useful(w, p, m, D, danger, d, e)) { this.press = [A.M0, A.M1, A.M2, A.M3][i]; return; } }
    if (!e) return; const st = p.wd; const commit = st.steps ? (st.steps[Math.min(p.step, st.steps.length - 1)]?.su || 8) + 6 : p.stance ? 18 : 8;
    const safe = danger > commit * (1.25 - c.greed * .9); const reach = this.reach(p); 
    if (p.wid === 'umbrella' && danger < 13 && danger > 0 && r.chance(c.dodge)) { this.press = A.ATK; this.holdT = 16; return; }
    if (d < reach + .5 && (safe || r.chance(c.greed * .12)) && !e.hidden) { this.press = A.ATK; if (p.wid === 'stamp' && danger > 60 && r.chance(.35)) this.holdT = 44; if (p.wid === 'mailbag' && danger > 70 && w.near(p, 3.4).length > 1 && r.chance(.3)) this.holdT = 80; if (!w.zones.length && d > 1.5) { } }
    if (p.state === 'reload' && p.rl === 1) { this.press = p.t + c.think >= 18 && p.t < 26 && r.chance(.75) ? A.ATK : 0; }
    if (d < reach) { this.mx = this.mx * .7; this.mz *= .7; }
  }
  reach(p) { return { opener: 2.6, stamp: 2.9, pen: 3.6, shears: 2.2, mailbag: 2.8, franker: 8, candle: 6.5, umbrella: 2.9 }[p.wid]; }
  wantDist(w, e) { if (this.c.pacifist) return 5; const p = w.p, q = this.c; let d = { opener: 1.5, stamp: 1.7, pen: 2.9, shears: 1.2, mailbag: 1.7, franker: 2.4, candle: 2.4, umbrella: 1.7 }[p.wid]; if (q.coward) d += w.t % 240 < 60 ? 0 : 6; return d; }
  goal(w) { let b = null, bs = 1e9; for (const e of w.en) { if (!e.alive || e.hidden || e.def.part && w.en.some(q => q.boss && !q.def.part && !q.hidden && !q.armored) && e.id !== 'mine') continue; let s = dist(e, w.p) - (e.def.prio || 0) * (this.c.react < 20 ? 1.4 : .3); if (e.armored) s += 30; if (e.shieldBy) s += 3; if (e.thief) s -= 4; if (s < bs) { bs = s; b = e; } } return b; }
  useful(w, p, m, D, danger, d, e) {
    const id = m.id, low = p.hp < p.max * .5, hot = danger < 16, calm = danger > 22, near = w.near(p, 3).length;
    switch (id) {
      case 'rts': return danger < 14; case 'envelope': return p.shield < 1 && calm; case 'copy': return danger < 30 || calm; case 'wall': return w.pr.some(q => q.foe) || near > 0 && calm; case 'fold': return danger < 14 || low; case 'insure': return calm; case 'bellows': return near > 1 || w.pr.filter(q => q.foe && dist(q, p) < 4).length > 1; case 'hold': return w.pr.length > 3 || near > 1; case 'rewind': { const h = p.hist[Math.max(0, p.hist.length - 30)]; return h && h[2] - p.hp > 22; } case 'blotter': return w.zones.some(z => z.pool && dist(z, p) < 4) || w.pr.filter(q => q.foe && dist(q, p) < 4).length > 1 || near > 1; case 'brace': return hot || near > 1;
      case 'overdraft': return p.hp > 40 && p.moves.filter(q => q && q.cd > 60).length >= 2; case 'overtime': return d < 4; case 'beacon': return m.live && !m.live.dead ? dist(m.live, p) > 3 && (hot || w.near(m.live, 3).length > 0) : calm; case 'swap': return hot && !!e; case 'intercept': return w.en.some(q => q.alive && q.tok && dist(q, p) < 8); case 'bell': return w.en.some(q => q.alive && q.tok && dist(q, p) < 8); case 'detonate': return w.en.filter(q => q.alive && (q.st.burn > 0 || q.st.ink > 0 || q.st.wax > 0 || q.st.stamp > 0 || q.st.tied > 0)).length >= Math.min(2, w.count()); case 'ditto': return p.lastMove && MOVES[p.lastMove].t === 'atk' && d < 5; case 'band': return calm && d < 4; case 'clerk': case 'lamp': case 'pigeon': return calm;
      default: return calm && d < Math.min(7.5, (D.range || 5) - .5) && !!e;
    }
  }
  // ───── drafting
  draft(run) {
    const p = run.p, k = this.c.draft, r = this.rng; const T = buildTags(p); const val = o => { if (o.kind === 'heal') return p.hp < p.max * .4 ? 9 : p.hp < p.max * .6 ? 4 : 0; let v = { 1: 2, 2: 3.5, 3: 6, 4: 1.5 }[o.r] || 2; if (o.kind === 'move') v = p.moves.some(m => !m) ? 5 : .5; if (o.kind === 'weapon') v += 1.6; const tg = o.kind === 'move' ? MTAG[o.id] : o.tags || []; v += tg.reduce((s, t) => s + Math.min(2, T[t] || 0) * .7, 0); return v + r.r(0, k === 'best' ? .2 : 3.2); };
    let i = k === 'rand' ? r.i(run.offer.length) : run.offer.map(val).reduce((b, v, j, a) => v > a[b] ? j : b, 0); if (k === 'best' && run.rerolls > 0 && val(run.offer[i]) < 5) { run.reroll(); i = run.offer.map(val).reduce((b, v, j, a) => v > a[b] ? j : b, 0); }
    if (run.choose(i) === 'slot') run.choose(i, r.i(4)); if (this.c.risk && r.chance(this.c.risk)) run.priority = true;
  }
  playRun(run, cap = 60 * 60 * 60, onTick) { run.startWave(); let n = 0; while (n++ < cap) { if (run.state === 'fight') { run.step(this.input(run.w)); if (onTick) onTick(run); } else if (run.state === 'offer') { this.draft(run); } else if (run.state === 'ready') run.startWave(); else break; } return run; }
}
