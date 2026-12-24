// The Carrier. State machine: free | atk | move | dodge | hurt | hold (weapon stance) | reload | dead
import { clamp, len, dist, angTo, wrap, turn, inShape, TAU, PI } from './math.js';
import { WPN } from './weapons.js';
import { MOVES } from './moves.js';
import { UPS } from './upgrades.js';

export const A = { ATK: 1, DODGE: 2, M0: 4, M1: 8, M2: 16, M3: 32, TGT: 64 };
export const SPEED = .127, BUF = 11, DODGE_T = 20, DODGE_REC = 7, IFR = 14;

export class Player {
  constructor(w, o = {}) {
    this.w = w; this.x = 0; this.z = 3; this.px = 0; this.pz = 3; this.vx = 0; this.vz = 0; this.face = PI; this.aim = PI; this.r = .42;
    this.max = o.hp || 100; this.hp = this.max; this.state = 'free'; this.t = 0; this.step = 0; this.chain = 0; this.idle = 99;
    this.buf = 0; this.bufT = 0; this.held = 0; this.inv = 0; this.hurtInv = 0; this.moves = [null, null, null, null];
    this.up = {}; this.hooks = {}; this.muls = []; this.wid = o.weapon || 'opener'; this.wd = WPN[this.wid]; this.stance = 0; this.mom = 0; this.ammo = 6; this.stock = 0;
    this.claim = 0; this.claimT = 0; this.claimM = 1; this.otExt = 0; this.linkK = ''; this.linkT = 0; this.replyT = 0; this.dodgeHeat = 0; this.dodgeCool = 0; this.emp = 0; this.shield = 0; this.hiddenT = 0; this.slowT = 0; this.hasteT = 0; this.armorT = 0; this.parryT = 0; this.icds = {}; this.hist = []; this.combo = 0; this.comboT = 0; this.keen = 0; this.lastMove = null; this.an = 'idle'; this.at = 0; this.ad = 1; this.spd = 1; this.cdRate = 1; this.assist = o.assist ?? 1; this.ghost = { x: 0, z: 0, r: .4 }; this.lives = 0; this.rec = null; this.tg = null; this.casts = 0; this.dmgTaken = 1; this.claim = 0;
    if (o.keep) this.load(o.keep);
  }
  pose(an, d) { this.an = an; this.at = 0; this.ad = d; }
  addUp(id) { const u = UPS[id]; this.up[id] = (this.up[id] || 0) + 1; if (u.get) u.get(this, this.w); this.rebuild(); }
  rebuild() { this.hooks = {}; this.muls = []; for (const id in this.up) { const u = UPS[id]; if (!u) continue; if (u.on) for (const k in u.on) (this.hooks[k] = this.hooks[k] || []).push([u.on[k], id]); if (u.mul) this.muls.push([u.mul, id]); } }
  fire(ev, a, b) { const h = this.hooks[ev]; if (h) for (const [f, id] of h) f(this.w, this, a, b, this.up[id]); }
  icd(id, t) { if ((this.icds[id] || 0) > this.w.t) return false; this.icds[id] = this.w.t + t; return true; }
  give(id, slot) { const m = { id, cd: 0, max: MOVES[id].cd, mods: {}, n: 0 }; this.moves[slot] = m; return m; }
  mod(k) { for (const m of this.moves) if (m && m.mods[k]) return true; return false; }
  refund(t) { for (const m of this.moves) if (m && m.cd > 0) { m.cd -= t; if (m.cd <= 0) { m.cd = 0; this.w.emit('ready', { m }); } } }
  heal(n, src) { if (this.state === 'dead' || this.w.late) return; if (this.up.vegetarian) n *= .5; const h = Math.min(this.max, this.hp + n) - this.hp; if (h > 0) { this.hp += h; this.w.emit('heal', { n: h, src }); } }
  read(inp) {
    this.inp = inp; const pr = inp.pressed;
    if (pr) { let a = pr & A.DODGE ? A.DODGE : 0; if (!a) for (const b of [A.M0, A.M1, A.M2, A.M3, A.ATK]) if (pr & b) { a = b; break; } if (a && !(this.buf === A.DODGE && a !== A.DODGE && this.bufT > 5)) { this.buf = a; this.bufT = BUF; } if (pr & A.TGT) this.cycle(); }
    this.held = inp.held;
  }
  cycle() { const l = this.w.near(this, 14).sort((a, b) => a.uid - b.uid); if (!l.length) return; const i = l.indexOf(this.lock); this.lock = i < 0 ? l[0] : i === l.length - 1 ? null : l[i + 1]; this.w.emit('lock', { e: this.lock }); }
  // soft targeting: main stick or mouse decides, proximity breaks ties
  pick(range = 6, base) {
    const w = this.w, i = this.inp; let dir = base ?? (i.aim ?? (len(i.mx, i.mz) > .3 ? Math.atan2(i.mx, i.mz) : this.face)); const mouse = i.aim != null; const wid = mouse ? .55 + .35 * this.assist : .7 + .75 * this.assist;
    if (this.lock && this.lock.alive && !this.lock.hidden && !mouse) return { a: angTo(this, this.lock), e: this.lock };
    let b = null, bs = 1e9; for (const e of w.en) { if (!e.alive || e.hidden || e.spawnT > 0) continue; const d = dist(this, e) - e.r; if (d > range) continue; const da = Math.abs(wrap(angTo(this, e) - dir)); const close = d < 1.2 ? (mouse ? .7 : 1.6) : 0; if (da > wid + close) continue; const s = d * .55 + da * (mouse ? 7 : 3.2) - (e.def.prio || 0) * .2; if (s < bs) { bs = s; b = e; } }
    if (!b && !mouse) b = w.nearest(this, range >= 8 ? range : 2.4); // running away and firing still means 'at them'
    if (!b) return { a: dir, e: null };
    const a = angTo(this, b); return { a: mouse ? dir + clamp(wrap(a - dir), -.22 * this.assist, .22 * this.assist) : a, e: b };
  }
  dmgMul(e, o) { let m = 1; if (this.emp > 0 && (o.src === 'atk')) m *= 1.5; if (this.replyT > 0 && (o.src === 'move' || o.src === 'proj' || o.src === 'obj')) m *= 1.35; for (const [f, id] of this.muls) m *= 1 + f(this.w, this, e, o, this.up[id]); return m; }
  onHit(e, o, d) { if (this.claimT > 0 && this.claim > 0) { const h = Math.min(this.claim, Math.min(12, d * .35) * (this.claimM || 1)); this.claim -= h; this.heal(h, 'claim'); } if (this.otExt > 0 && this.hasteT > 0) { this.otExt--; this.hasteT = Math.min(300, this.hasteT + 14); }
    const w = this.w; w.stats.hits++; this.combo++; this.comboT = 150; if (this.combo > w.stats.best) w.stats.best = this.combo;
    if (o.src === 'atk') { this.hitC = true; this.refund(13 + (o.fin ? 14 : 0)); if (this.wd.onHit) this.wd.onHit(w, this, e, o); }
    if (o.fin) this.fire('fin', e, o); if (o.src === 'atk') this.fire('atk', e, o); this.fire('hit', e, o);
    if (o.src === 'atk') { const f = o.fin ? 5 : o.h ? 3 : 2; w.freeze = Math.max(w.freeze, Math.min(f, 5)); }
  }
  // returns 0 when avoided
  take(dmg, o) {
    const w = this.w; if (this.state === 'dead') return 0;
    if (this.inv > 0) {
      if (this.state === 'dodge' && this.t <= 10 && !this.pdone && !o.soft) { this.pdone = true; this.perfect(o); }
      return 0;
    }
    if (this.hurtInv > 0 || this.hiddenT > 0) return 0;
    if (this.parryT > 0 && !o.soft) { this.parryT = 0; w.emit('parry', { x: this.x, z: this.z }); w.stats.parry = (w.stats.parry || 0) + 1; this.inv = Math.max(this.inv, 14); this.refund(60); if (o.proj) { w.reflect(o.proj, this.mod('certified') ? 2 : 1); } else if (o.own?.alive) { w.hit(o.own, { dmg: 18, h: 2, poise: 46, src: 'move', id: 'rts', stun: 60, kx: Math.sin(angTo(this, o.own)) * .25, kz: Math.cos(angTo(this, o.own)) * .25 }); w.react('returned', o.own); } if (this.mod('round_robin')) w.blast(this.x, this.z, 3.4, { dmg: 14, h: 1, k: .2, src: 'move', id: 'rts' }); this.fire('parry', o.own); this.emp = 90; return o.proj ? 'reflect' : 0; }
    if (this.wd.guard && !o.soft && !o.pierce && (this.state === 'hold' || (this.state === 'atk' && this.cur.open && this.t <= 7))) { if (this.state === 'atk') { this.go('hold'); this.wd.hold.start(w, this); } const a = Math.atan2(o.x - this.x, o.z - this.z); if (this.up.parasol || Math.abs(wrap(a - this.face)) < 1.25) return this.wd.guard(w, this, dmg, o); }
    if (this.shield > 0) { this.shield--; this.hurtInv = 24; w.emit('shieldpop', { x: this.x, z: this.z }); w.blast(this.x, this.z, this.mod('bubble_wrap') ? 4 : 3, { dmg: 16, h: 1, k: .28, src: 'move', id: 'envelope' }); this.fire('shield'); return 0; }
    let d = dmg * w.dmgIn * this.dmgTaken; const heavy = this.state === 'atk' && this.cur?.armor; if (heavy) d *= .55; if (this.armorT > 0) { d *= .45; this.brace = Math.min(80, (this.brace || 0) + dmg); }
    for (const [f, id] of (this.hooks.guard || [])) d *= f(w, this, o, d, this.up[id]) ?? 1;
    d = Math.max(1, Math.round(d)); this.hp -= d; w.stats.taken += d; const nm = o.atk || '?'; w.stats.hitsBy[nm] = (w.stats.hitsBy[nm] || 0) + 1; if (this.claimT > 0) this.claim += d;
    this.lastHit = { atk: nm, own: o.own?.def?.n || o.src?.def?.n || null, id: o.own?.id, d, warn: o.warn || 0, t: w.t, x: this.x, z: this.z };
    if (w.onHurt) w.onHurt(this.lastHit); w.stats.nohit = false; this.combo = 0;
    if (this.hp <= 0) { if (this.lives > 0) { this.lives--; this.hp = this.max * (this.up.second_wind ? .45 : .25); this.hurtInv = 110; w.emit('revive', { x: this.x, z: this.z, p: 1 }); w.blast(this.x, this.z, 6, { dmg: 40, h: 2, k: .4, src: 'env' }); this.pose('hurt', 20); return d; } this.hp = 0; this.state = 'dead'; this.t = 0; this.pose('die', 60); w.emit('death', { hit: this.lastHit }); w.dead = true; return d; }
    this.hurtInv = o.soft ? 30 : 48; w.emit('hurt', { d, x: o.x, z: o.z, atk: nm });
    if (!o.soft && this.armorT <= 0 && !(heavy && d < 14)) { this.state = 'hurt'; this.t = 0; this.hurtD = d > 20 ? 20 : 12; this.pose('hurt', this.hurtD); const a = Math.atan2(this.x - (o.x ?? this.x), this.z - (o.z ?? this.z)); const k = Math.min(.26, .1 + d * .006) * (o.k || 1); this.vx = Math.sin(a) * k; this.vz = Math.cos(a) * k; w.freeze = Math.max(w.freeze, 4); this.mom *= .4; this.cur = null; }
    this.fire('hurt', o.own, d); return d;
  }
  perfect(o) { const w = this.w; w.stats.perfect++; w.slowT = 34 + (this.up.long_second ? 26 : 0); this.emp = 100; this.refund(80); this.dodgeHeat = 0; w.emit('perfect', { x: this.x, z: this.z }); this.fire('perfect', o.own); if (this.wd.onPerfect) this.wd.onPerfect(w, this, o); }
  canCancel(kind) { // which actions may interrupt the current one, and when
    switch (this.state) {
      case 'free': case 'hold': case 'reload': return true;
      case 'atk': { const s = this.cur, act = s.su + s.ac; if (kind === 'dodge') return this.t >= act + 1 || this.t < s.su - 1; if (kind === 'move') return this.t >= act + (this.hitC ? 0 : 5); return this.t >= act + (s.nx ?? Math.ceil(s.re * .38)); }
      case 'move': { const m = this.curM; if (kind === 'dodge') return this.t > m.su + 3; return this.t >= m.su + Math.ceil(m.re * .55); }
      case 'dodge': return kind === 'atk' ? this.t >= 11 : kind === 'dodge' && this.dodgeHeat > 0 ? this.t >= DODGE_T + this.drec - 2 : this.t >= DODGE_T - 4;
      case 'hurt': return this.t >= (kind === 'dodge' ? 8 : this.hurtD);
    } return false;
  }
  tick(inp) {
    const w = this.w; this.px = this.x; this.pz = this.z; this.t++; this.at++; this.idle++;
    if (this.state === 'dead') { this.vx *= .86; this.vz *= .86; this.x += this.vx; this.z += this.vz; this.clampP(); return; }
    if (this.inv > 0) this.inv--; if (this.hurtInv > 0) this.hurtInv--; if (this.emp > 0) this.emp--; if (this.replyT > 0) this.replyT--; if (this.parryT > 0) { this.parryT--; if (!this.parryT) w.emit('parryoff'); } if (this.armorT > 0) this.armorT--; if (this.hasteT > 0) this.hasteT--; if (this.slowT > 0) this.slowT--; if (this.claimT > 0) { this.claimT--; if (!this.claimT) this.claim = 0; }
    if (this.hiddenT > 0) { this.hiddenT--; if (!this.hiddenT) w.emit('unhide', {}); } if (this.dodgeCool > 0) this.dodgeCool--; else this.dodgeHeat = 0; if (this.comboT > 0 && !--this.comboT) this.combo = 0;
    if (w.t % 6 === 0) { this.hist.push([this.x, this.z, this.hp]); if (this.hist.length > 50) this.hist.shift(); }
    for (const m of this.moves) if (m && m.cd > 0) { m.cd -= this.cdRate; if (m.cd <= 0) { m.cd = 0; w.emit('ready', { m }); } }
    this.fire('tick'); if (this.wd.tick) this.wd.tick(w, this);
    if (this.bufT > 0) this.bufT--; else this.buf = 0;
    this.consume(w);
    const ml = Math.min(1, len(inp.mx, inp.mz)), mv = ml > .12; let sp = 0, ctl = 1;
    const base = SPEED * this.spd * (this.hasteT > 0 ? 1.25 : 1) * (this.slowT > 0 ? .6 : 1) * (this.up.light_load ? 1 + .05 * this.moves.filter(m => !m).length : 1);
    switch (this.state) {
      case 'free': sp = base; if (mv) this.face = inp.aim != null && this.idle < 24 ? this.face : turn(this.face, Math.atan2(inp.mx, inp.mz), .42); else if (inp.aim != null && this.idle > 40) this.face = turn(this.face, inp.aim, .2); if (this.at >= this.ad || this.an === 'idle' || this.an === 'run') { const a = mv ? 'run' : 'idle'; if (this.an !== a) this.pose(a, 1e9); }
        if (this.held & A.ATK && !this.buf && this.idle > 2 && this.idle < 30 && !this.wd.hold) { this.buf = A.ATK; this.bufT = 2; } if (this.idle > 34) this.step = 0; break;
      case 'dodge': { const u = this.t / DODGE_T; if (this.t <= DODGE_T) { const v = .29 * (1 - u * u * .75) * (this.up.air_mail_boots ? 1.18 : 1) * (1 - .1 * Math.min(3, this.dodgeHeat)); this.vx = Math.sin(this.dir) * v; this.vz = Math.cos(this.dir) * v; } else { sp = base * .45; } ctl = 0; if (this.t === DODGE_T) this.fire('dodgeend'); if (this.t >= DODGE_T + this.drec) this.go('free'); break; }
      case 'atk': this.atkTick(w); sp = base * (this.cur?.mv ?? .12); break;
      case 'move': { const m = this.curM; sp = base * (m.mv ?? .2); if (this.t === m.su) { this.casts++; m.use(w, this, this.slotM, this.aim, this.tg); this.fire('cast', this.slotM, m); if (this.state !== 'move') break; } if (m.tick && this.t > m.su) m.tick(w, this, this.slotM, this.t - m.su); if (this.t >= m.su + m.re) this.go('free'); break; }
      case 'hurt': ctl = 0; this.vx *= .84; this.vz *= .84; if (this.t >= this.hurtD) this.go('free'); break;
      case 'hold': sp = base * (this.wd.hold.mv || .5) * (this.up.parasol && this.wid === 'umbrella' ? 1.8 : 1); if (inp.aim != null) this.face = turn(this.face, inp.aim, .25); else if (mv) this.face = turn(this.face, Math.atan2(inp.mx, inp.mz), .2); this.wd.hold.tick(w, this, this.held & A.ATK); break;
      case 'reload': sp = base * .85; if (mv) this.face = turn(this.face, Math.atan2(inp.mx, inp.mz), .3); this.wd.reload(w, this); break;
    }
    if (ctl) { const tx = inp.mx * sp, tz = inp.mz * sp, k = mv ? .5 : .42; this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k; if (this.push) { this.vx += this.push.x; this.vz += this.push.z; this.push = null; } }
    if (w.rules.ice && this.state === 'free') { this.vx += (this.px - this.x) * 0; }
    this.x += this.vx + w.tilt.x * w.ets; this.z += this.vz + w.tilt.z * w.ets; this.clampP();
  }
  clampP() { const l = len(this.x, this.z), m = 13 - this.r; if (l > m) { this.x *= m / l; this.z *= m / l; } }
  go(s) { this.state = s; this.t = 0; if (s === 'free') { this.idle = 0; this.cur = null; this.curM = null; if (this.an !== 'run') this.pose('idle', 1e9); } }
  consume(w) {
    const b = this.buf; if (!b) return;
    if (b === A.DODGE) { if (this.canCancel('dodge')) { this.buf = 0; this.dodge(w); } }
    else if (b === A.ATK) { if (this.wd.press && this.wd.press(w, this)) { this.buf = 0; return; } if (this.state === 'reload' || this.state === 'hold') return; if (this.canCancel('atk')) { const fromD = this.state === 'dodge'; this.buf = 0; this.attack(w, fromD); } }
    else {
      const i = b === A.M0 ? 0 : b === A.M1 ? 1 : b === A.M2 ? 2 : 3, m = this.moves[i];
      if (!m) { this.buf = 0; w.emit('refuse', { why: 'empty', i }); return; }
      const d = MOVES[m.id];
      if (m.cd > 0 && !(d.recast && m.live)) { if (m.cd > this.bufT) { if (this.bufT === BUF - 1) w.emit('refuse', { why: 'cooldown', i }); if (this.bufT <= 1) this.buf = 0; } return; }
      if (this.canCancel('move')) { this.buf = 0; this.cast(w, m, d); }
    }
  }
  cast(w, m, d) {
    const t = d.self ? { a: this.pick(6).a, e: null } : this.pick(d.range || 9); this.aim = t.a; this.tg = t.e; if (!d.self || t.e) this.face = t.a;
    this.state = 'move'; this.t = 0; this.curM = d; this.slotM = m; this.cur = null; m.n++;
    if (!(d.recast && m.live)) { m.max = Math.round(d.cd * (this.up.short_notice ? .85 : 1) * (this.up.overstuffed ? 1.25 : 1)); m.cd = m.max; }
    const link = this.linkT > w.t ? this.linkK : ''; if (link === 'def' && d.t === 'atk') { this.replyT = 90; w.react('reply', this); } else if (link === 'uti' && m.cd > 0) { m.cd = Math.round(m.cd * .75); w.react('forward', this); } this.linkK = d.t; this.linkT = w.t + 150;
    this.pose(d.an || 'cast', d.su + d.re); w.emit('cast', { id: m.id, m, su: d.su, type: d.t }); if (d.su === 0) { this.casts++; d.use(w, this, m, this.aim, this.tg); this.fire('cast', m, d); }
    if (m.id !== 'ditto') this.lastMove = m.id;
  }
  dodge(w) {
    const i = this.inp; this.dir = len(i.mx, i.mz) > .25 ? Math.atan2(i.mx, i.mz) : this.face + PI;
    const heat = this.dodgeCool > 0 ? ++this.dodgeHeat : (this.dodgeHeat = 0); const h = Math.min(3, heat);
    if (this.state === 'reload') this.rl = 0; this.state = 'dodge'; this.t = 0; this.pdone = false; this.cur = null; this.curM = null;
    this.inv = Math.max(this.inv, IFR - h * 5); this.drec = DODGE_REC + h * 5 + (w.heat >= 8 ? h * 3 : 0); this.dodgeCool = DODGE_T + this.drec + 26; const back = i.mx === 0 && i.mz === 0; if (!back) this.face = this.dir;
    this.pose('dodge', DODGE_T + this.drec); w.emit('dodge', { x: this.x, z: this.z, a: this.dir, heat: h }); if (this.wd.onDodge) this.wd.onDodge(w, this); this.fire('dodge');
  }
  attack(w, fromDodge) {
    const wd = this.wd, st = wd.stances ? wd.stances[this.stance] : wd.steps; if (fromDodge && wd.da) return this.startStep(w, wd.da, -1);
    this.wasIdle = this.state === 'free' && this.idle > 6; if (this.idle > 34 && this.state === 'free') this.step = 0; if (this.step >= st.length) this.step = 0;
    if (wd.preAttack && wd.preAttack(w, this)) return; const s = st[this.step]; this.startStep(w, s, this.step); this.step++;
  }
  startStep(w, s, i) {
    const spd = (this.up.quick_hands ? .86 : 1) * (this.hasteT > 0 ? .78 : 1) * (this.keenNext ? .8 : 1); this.keenHit = this.keenNext ? 1 : 0; this.keenNext = 0;
    this.cur = spd === 1 ? { ...s } : { ...s, su: Math.max(4, Math.round(s.su * spd)), re: Math.round(s.re * spd) }; this.stepI = i;
    const t = this.pick(this.wd.range || 5.5); this.face = this.aim = t.a; this.tg = t.e; this.state = 'atk'; this.t = 0; this.hitC = false; this.set = new Set(); this.charge = 0; this.fired = false;
    this.cur.open = this.wasIdle; const gap = t.e ? dist(this, t.e) - t.e.r - (s.keep ?? .8) : 1; this.lv = s.lunge ? Math.sign(s.lunge) * clamp(gap, 0, Math.abs(s.lunge)) / Math.max(1, this.cur.su + 1) : 0; if (s.lunge < 0) this.lv = s.lunge / this.cur.su;
    this.pose(s.an, this.cur.su + this.cur.ac + this.cur.re); this.poseSu = this.cur.su; w.emit('swing', { s: this.cur, i, wid: this.wid, a: this.aim }); if (s.armor) this.armorT = Math.max(this.armorT, 0);
  }
  shapeOf(s) { const f = s.f || 0; return s.t === 'k' ? { sh: 'k', x: this.x, z: this.z, rot: this.aim, r: s.r * this.reach(), a: s.a } : s.t === 'l' ? { sh: 'l', x: this.x, z: this.z, rot: this.aim, len: s.len * this.reach(), w: s.w } : { sh: 'c', x: this.x + Math.sin(this.aim) * f, z: this.z + Math.cos(this.aim) * f, r: s.r * this.reach() }; }
  reach() { return this.up.long_arm ? 1.18 : 1; }
  atkTick(w) {
    const s = this.cur;
    if (s.charge && this.t === s.su - 2 && this.held & A.ATK && this.charge < s.charge + 26) { this.charge++; this.t--; this.at--; if (this.charge === s.charge) w.emit('charged', {}); }
    if (this.t <= s.su) { const mv = this.lv; this.x += Math.sin(this.aim) * mv; this.z += Math.cos(this.aim) * mv; }
    if (this.t >= s.su && !this.fired) { this.fired = true; w.emit('atk', { s, a: this.aim, x: this.x, z: this.z, wid: this.wid, ch: this.charge }); this.fire('swing', s); if (this.wd.onFire) this.wd.onFire(w, this, s); if (s.fn) s.fn(w, this, s); if (s.fin) this.fire('finswing', s); if (s.sh && (s.h || s.fin)) { const q = this.shapeOf(s.sh), rr = (s.sh.r || s.sh.len) * .6; w.wash(this.x + Math.sin(this.aim) * rr * .8, this.z + Math.cos(this.aim) * rr * .8, rr); } if (this.up.franked_blows) this.franked(w, s); for (const b of w.objs) if (s.sh && !b.dead && b.k !== 'beacon' && inShape(this.shapeOf(s.sh), b.x, b.z, b.r)) w.pushObj(b, this.aim, s.h ? .3 : .2, { h: s.h || 0, el: null }); }
    if (s.sh && this.t >= s.su && this.t < s.su + s.ac) { const sh = this.shapeOf(s.sh); let mul = this.keenHit ? 1.35 : 1; if (s.charge && this.charge) mul *= 1 + Math.min(1, this.charge / s.charge) * .9; if (s.charge && this.charge >= s.charge && this.charge <= s.charge + 7) { mul *= 1.35; if (!this.fc) { this.fc = 1; w.emit('firstclass', { x: sh.x, z: sh.z }); } } else this.fc = 0; if (s.charge) sh.r *= 1 + Math.min(1, this.charge / s.charge) * .35;
      for (const q of w.pr) if (q.foe && q.r < .55 && q.life > 0 && inShape(sh, q.x, q.z, q.r + .3)) { q.life = 0; q.cut = 1; w.stats.cuts = (w.stats.cuts || 0) + 1; w.emit('fizz', { q, cut: 1 }); }
      for (const e of w.inside(sh)) if (!this.set.has(e)) { this.set.add(e); let d = s.dmg * mul, h = s.h || 0, tip = 0; if (s.tip) { const q = dist(this, e) + e.r * .2, T = s.sh.len * this.reach() - s.tip * (this.up.long_form ? 1.8 : 1); if (q > T) { d *= 1.65; tip = 1; h = Math.max(h, 1); } } const a = angTo(this, e), k = (s.k ?? .06); w.hit(e, { dmg: d, h, src: 'atk', kx: Math.sin(a) * k, kz: Math.cos(a) * k, fin: s.fin, launch: s.launch, tip, el: s.el, keen: this.keenHit }); } }
    if (this.t >= s.su + s.ac && this.wd.hold && this.held & A.ATK && this.stepI >= 0 && this.canCancel('atk') && !this.buf) { this.go('hold'); this.wd.hold.start(w, this); return; }
    if (this.wd.rhythm) { const g = s.su + s.ac + 4; if (this.t === g) w.emit('glint', {}); if (this.buf === A.ATK && this.t >= g - 1 && this.t <= g + 4 && this.bufT >= BUF - 3 && !this.keenNext) { this.keenNext = 1; this.keen = Math.min(5, this.keen + 1); w.emit('keen', { n: this.keen }); } else if (this.t > g + 6) this.keen = 0; }
    if (this.t >= s.su + s.ac + s.re) this.go('free');
  }
  franked(w, s) { if (s.fin) for (let i = -1; i <= 1; i++) w.shot({ x: this.x, z: this.z, a: this.aim + i * .25, v: .3, dmg: 9, life: 40, src: 'proj', id: 'franked_blows', skin: 'letter', pierce: 2 }); }
  save() { return { max: this.max, hp: this.hp, up: this.up, moves: this.moves.map(m => m && { id: m.id, mods: m.mods }), wid: this.wid, lives: this.lives, dmgTaken: this.dmgTaken, spd: this.spd, cdRate: this.cdRate }; }
  load(k) { Object.assign(this, { max: k.max, hp: k.hp, up: { ...k.up }, wid: k.wid, lives: k.lives, dmgTaken: k.dmgTaken, spd: k.spd, cdRate: k.cdRate }); this.wd = WPN[k.wid]; this.moves = k.moves.map(m => m && { id: m.id, cd: 0, max: MOVES[m.id].cd, mods: { ...m.mods }, n: 0 }); this.rebuild(); }
}
