// Every device becomes the same small thing: a stick, an aim, held and pressed bits. No controller is ever assumed to be well behaved.
import { A } from './sim/player.js';
const cl = v => Math.max(-1, Math.min(1, v)), hyp = Math.hypot;
export const ACTIONS = ['atk', 'm0', 'm1', 'm2', 'm3', 'dodge', 'tgt', 'pause'];
export const ANAME = { atk: 'Strike / Confirm', m0: 'Move 1', m1: 'Move 2', m2: 'Move 3', m3: 'Move 4', dodge: 'Dodge', tgt: 'Switch target', pause: 'Pause', up: 'Move up', down: 'Move down', left: 'Move left', right: 'Move right' };
const BIT = { atk: A.ATK, m0: A.M0, m1: A.M1, m2: A.M2, m3: A.M3, dodge: A.DODGE, tgt: A.TGT };
export const KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], atk: ['Mouse0', 'KeyJ'], m0: ['KeyQ', 'Digit1'], m1: ['KeyE', 'Digit2'], m2: ['KeyR', 'Digit3'], m3: ['Mouse2', 'KeyF', 'Digit4'], dodge: ['Space', 'ShiftLeft'], tgt: ['Tab'], pause: ['Escape', 'KeyP'] };
// Standard Gamepad mapping. m0..m3 sit where the GameCube's B, X, Y and Z sit around the big A.
const STD = { atk: ['b0'], m0: ['b2'], m1: ['b1'], m2: ['b3'], m3: ['b5'], dodge: ['b6', 'b7'], tgt: ['b11', 'b4'], pause: ['b9'], sx: 0, sy: 1, cx: 2, cy: 3 };
// The Mayflash adapter in PC mode, known by heart so it needs no setup: X A B Y L R _ Z _ Start, triggers on axes 3 and 4, C-stick on 5 and 2.
const AX = (i, k) => ({ i, c: 0, lo: -k, hi: k, inv: false }), MAYFLASH = () => ({ gc: true, preset: 1, atk: ['b1'], m0: ['b2'], m1: ['b0'], m2: ['b3'], m3: ['b7'], dodge: ['a3+', 'a4+', 'b4', 'b5'], pause: ['b9'], sx: AX(0, .76), sy: AX(1, .76), cx: AX(5, .7), cy: AX(2, .7) });
const isMayflash = g => g.mapping !== 'standard' && g.buttons.length >= 10 && g.axes.length >= 6 && /0079.*184[34]|mayflash.*gamecube/i.test(g.id);
const LBL = {
  gc: { atk: 'A', m0: 'B', m1: 'X', m2: 'Y', m3: 'Z', dodge: 'L', dodge2: 'R', pause: 'START', tgt: 'C' }, xbox: { b0: 'A', b1: 'B', b2: 'X', b3: 'Y', b4: 'LB', b5: 'RB', b6: 'LT', b7: 'RT', b8: 'VIEW', b9: 'MENU', b10: 'LS', b11: 'RS' }, ps: { b0: '✕', b1: '○', b2: '□', b3: '△', b4: 'L1', b5: 'R1', b6: 'L2', b7: 'R2', b8: 'SHARE', b9: 'OPTIONS', b10: 'L3', b11: 'R3' }, nin: { b0: 'B', b1: 'A', b2: 'Y', b3: 'X', b4: 'L', b5: 'R', b6: 'ZL', b7: 'ZR', b8: '−', b9: '+', b10: 'LS', b11: 'RS' }, gen: { b0: '1', b1: '2', b2: '3', b3: '4', b4: 'L1', b5: 'R1', b6: 'L2', b7: 'R2', b8: 'SEL', b9: 'START' },
};
const KN = { Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Space: 'SPACE', ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT', Escape: 'ESC', Tab: 'TAB', Enter: 'ENTER', ControlLeft: 'CTRL', AltLeft: 'ALT', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: 'BKSP' };
export const keyName = c => KN[c] || c.replace(/^Key|^Digit|^Numpad/, '').toUpperCase().slice(0, 7);
export function family(id, map) { if (map?.gc) return 'gc'; const s = id.toLowerCase(); if (/gamecube|gc adapter|gcn|0337|mayflash|wup-028|nso.*gc/.test(s)) return 'gc'; if (/054c|dualshock|dualsense|playstation|wireless controller/.test(s)) return 'ps'; if (/057e|pro controller|joy-con|nintendo/.test(s)) return 'nin'; if (/xinput|xbox|045e/.test(s)) return 'xbox'; return 'gen'; }
export class Input {
  constructor(opt, save) { // opt: settings object with keys, pads, dead, curve, rumble, aimAssist...
    this.o = opt; this.save = save; this.dev = 'kb'; this.fam = 'kb'; this.keys = new Set(); this.kp = 0; this.mx = 0; this.my = 0; this.mouseT = -1e9; this.pad = -1; this.prev = {}; this.rest = {}; this.first = {}; this.low = {}; this.nav = []; this.navT = 0; this.navD = null; this.cap = null; this.latch = 0; this.togHeld = false; this.lost = null; this.onDev = null; this.stick = { x: 0, y: 0 }; this.cs = { x: 0, y: 0 }; this.csArm = true; this.anyT = 0; this.raw = null; this.mouseMoved = false;
    const kd = e => { if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return; if (this.cap?.key) { e.preventDefault(); const c = this.cap; this.cap = null; c.key(e.code); return; } const c = e.code; if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace'].includes(c)) e.preventDefault(); if (e.repeat) return; this.keys.add(c); this.down(c); this.use('kb'); };
    addEventListener('keydown', kd); addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.clear());
    addEventListener('mousemove', e => { const d = Math.abs(e.clientX - this.mx) + Math.abs(e.clientY - this.my); this.mx = e.clientX; this.my = e.clientY; if (d > 2) { this.mouseMoved = true; this.mouseT = performance.now(); if (d > 5 || this.dev === 'kb') this.use('kb'); } });
    addEventListener('mousedown', e => { const c = 'Mouse' + e.button; this.mx = e.clientX; this.my = e.clientY; if (this.cap?.key) { e.preventDefault(); const k = this.cap; this.cap = null; k.key(c); return; } this.mouseT = performance.now(); this.keys.add(c); if (e.target.tagName === 'CANVAS' || !e.target.closest?.('button,[data-act],input,textarea')) this.down(c); this.use('kb'); if (e.button === 1) e.preventDefault(); });
    addEventListener('mouseup', e => this.keys.delete('Mouse' + e.button)); addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('gamepadconnected', e => { for (const o of [this.rest, this.prev, this.first, this.low]) delete o[e.gamepad.index]; if (this.onPad) this.onPad(e.gamepad, true); }); addEventListener('gamepaddisconnected', e => { if (this.pad === e.gamepad.index) { this.pad = -1; if (this.dev === 'pad') { this.lost = 1; if (this.onPad) this.onPad(e.gamepad, false); } } });
  }
  clear() { this.keys.clear(); this.kp = 0; this.togHeld = false; }
  use(d, fam) { const f = d === 'kb' ? 'kb' : fam; if (this.dev !== d || this.fam !== f) { this.dev = d; this.fam = f; document.body.dataset.dev = f; if (this.onDev) this.onDev(); } this.anyT = performance.now(); }
  down(c) { const k = this.o.keys; for (const a of ACTIONS) if (k[a]?.includes(c)) { if (a === 'pause') this.nav.push('pause'); else { this.kp |= BIT[a]; } } if (c === 'Enter' || k.atk.includes(c) && !c.startsWith('Mouse') || c === 'Space') this.nav.push('ok'); if (c === 'Backspace' || c === 'Escape') this.nav.push('back'); if (k.up.includes(c)) this.nav.push('up'); if (k.down.includes(c)) this.nav.push('down'); if (k.left.includes(c)) this.nav.push('left'); if (k.right.includes(c)) this.nav.push('right'); for (const [a, n] of [['m1', 'x'], ['m2', 'y'], ['m3', 'z']]) if (k[a]?.includes(c) && !c.startsWith('Mouse')) this.nav.push(n); if (k.dodge.includes(c) && c !== 'Space') this.nav.push('r'); }
  // ── pads
  map(g) { const m = this.o.pads[g.id]; if (m) return m; if (isMayflash(g)) { this.save && setTimeout(() => this.save()); return this.o.pads[g.id] = MAYFLASH(); } if (g.mapping === 'standard') return STD; if (/xinput|xbox/i.test(g.id)) return STD; return null; }
  // An adapter shows one controller per port, plugged in or not, all with the same name. A port that has never changed is empty and is ignored.
  alive(g) { const f = this.first[g.index]; if (f === true) return true; if (!f) { this.first[g.index] = { a: [...g.axes], b: g.buttons.map(b => b.pressed) }; return g.mapping === 'standard' && g.buttons.some(b => b.pressed); } if (g.buttons.some((b, i) => b.pressed !== f.b[i])) return this.first[g.index] = true; if (g.axes.some((v, i) => Math.abs(v - f.a[i]) > .5 && Math.abs(f.a[i]) > .02)) return this.first[g.index] = true; f.a = f.a.map((v, i) => Math.abs(v) <= .02 ? g.axes[i] : v); return false; }
  read(g, src, m) { // 'b3' button, 'a5+' axis direction beyond its resting value
    if (src[0] === 'b') { const b = g.buttons[+src.slice(1)]; return b ? Math.max(b.value || 0, b.pressed ? 1 : 0) : 0; } const n = +src.slice(1, -1), v = g.axes[n] ?? 0, r = m?.rest?.[n] ?? (m?.preset ? this.low[g.index]?.[n] : this.rest[g.index]?.[n]) ?? 0; const d = src.at(-1) === '+' ? 1 : -1; const span = Math.max(.4, d > 0 ? 1 - r : 1 + r); return Math.max(0, (v - r) * d / span);
  }
  axis(g, m, k) { // axis may be a number, or a calibrated {i, c, lo, hi, inv}
    const a = m[k]; if (a === undefined || a === null) return 0; if (typeof a === 'number') { const c = this.o.centre?.[g.id]?.[k] || 0; return cl((g.axes[a] ?? 0) - c); } const v = (g.axes[a.i] ?? 0) - a.c; return cl(v > 0 ? v / Math.max(.2, a.hi - a.c) : v / Math.max(.2, a.c - a.lo)) * (a.inv ? -1 : 1);
  }
  shape(x, y) { // round dead zone, octagon-friendly outer edge, response curve
    const d = this.o.dead, l = hyp(x, y); if (l < d) return { x: 0, y: 0 }; let k = Math.min(1, (l - d) / Math.max(.1, .88 - d)); k = Math.pow(k, this.o.curve); return { x: x / l * k, y: y / l * k };
  }
  pads() { try { return [...(navigator.getGamepads?.() || [])].filter(g => g && g.connected && (g.buttons.length > 3)); } catch (e) { return []; } }
  poll() {
    let pressed = 0, held = 0; const now = performance.now(); this.raw = null; const k = this.o.keys;
    for (const g of this.pads()) {
      if (!this.rest[g.index]) this.rest[g.index] = g.axes.map(v => Math.abs(v) > .9 ? v : Math.abs(v) < .35 ? v : 0); // triggers often rest at -1; sticks rest slightly off centre
      if (this.cap?.pad) { this.cap.pad(g, this.rest[g.index]); continue; } if (!this.alive(g)) continue; const lw = this.low[g.index] = this.low[g.index] || [...g.axes]; g.axes.forEach((v, i) => { if (v < lw[i]) lw[i] = v; }); const m = this.map(g); if (!m) { const any = g.buttons.some(b => b.pressed); if (any && this.onUnknown) this.onUnknown(g); continue; }
      const p = this.prev[g.index] || (this.prev[g.index] = { v: {}, sx: 0, sy: 0 }); let act = false, pr = 0, hd = 0;
      for (const a of ACTIONS) { let v = 0; for (const s of m[a] || []) v = Math.max(v, this.read(g, s, m)); const was = p.v[a] || 0; const on = was ? v > .25 : v > (a === 'dodge' ? this.o.trig : .45); p.v[a] = on ? 1 : 0; if (on) { act = true; if (BIT[a]) hd |= BIT[a]; if (!was) { if (a === 'pause') this.nav.push('pause'); else pr |= BIT[a]; const n = { atk: 'ok', m0: 'back', m1: 'x', m2: 'y', m3: 'z', dodge: 'r' }[a]; if (n) this.nav.push(n); } } }
      const s = this.shape(this.axis(g, m, 'sx'), this.axis(g, m, 'sy')); if (hyp(s.x, s.y) > .35) act = true; const c = { x: this.axis(g, m, 'cx'), y: this.axis(g, m, 'cy') }; if (hyp(c.x, c.y) > .6) act = true;
      for (const [n, b] of [['up', 12], ['down', 13], ['left', 14], ['right', 15]]) if (m === STD && g.buttons[b]?.pressed) { if (!p[n]) { p[n] = 1; this.nav.push(n); } act = true; } else p[n] = 0;
      if (act) { this.pad = g.index; this.use('pad', family(g.id, m)); } if (this.pad === g.index && this.dev === 'pad') { pressed |= pr; held |= hd; this.stick = s; this.cs = c; this.raw = g; }
    }
    let mx = 0, mz = 0, aim = null;
    if (this.dev === 'kb') { const on = a => k[a].some(c => this.keys.has(c)); mx = (on('right') ? 1 : 0) - (on('left') ? 1 : 0); mz = (on('down') ? 1 : 0) - (on('up') ? 1 : 0); const l = hyp(mx, mz); if (l > 1) { mx /= l; mz /= l; } for (const a in BIT) if (on(a)) held |= BIT[a]; pressed |= this.kp; if (this.mouseMoved && this.o.mouseAim && this.aimAt) aim = this.aimAt(this.mx, this.my); }
    else { mx = this.stick.x; mz = this.stick.y; if (hyp(this.cs.x, this.cs.y) > .6) { const a = Math.atan2(this.cs.x, this.cs.y); if (this.o.cstick === 'aim') aim = a; else if (this.csArm) { this.csArm = false; pressed |= A.TGT; this.csDir = a; } } else if (hyp(this.cs.x, this.cs.y) < .35) this.csArm = true; }
    this.kp = 0; if (this.o.holdToggle) { if (pressed & A.ATK) { const h = this.holdable?.(); if (h) this.togHeld = !this.togHeld; else this.togHeld = false; } held = this.togHeld ? held | A.ATK : held & ~A.ATK; }
    // stick navigation with repeat
    if (this.dev === 'pad') { const x = this.stick.x, y = this.stick.y, d = hyp(x, y) > .55 ? (Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up')) : null; if (d !== this.navD) { this.navD = d; if (d) { this.nav.push(d); this.navT = now + 340; } } else if (d && now > this.navT) { this.nav.push(d); this.navT = now + 130; } }
    return { mx, mz, aim, held, pressed };
  }
  label(a) { // the correct glyph text for the device in hand
    if (this.fam === 'kb') return keyName(this.o.keys[a]?.[0] || '?'); if (this.fam === 'gc') return LBL.gc[a] || '?'; const m = this.o.pads[this.raw?.id] || STD, s = m[a]?.[a === 'dodge' ? 1 : 0] || m[a]?.[0]; return (LBL[this.fam] || LBL.gen)[s] || (s ? s.replace('b', 'BTN ').toUpperCase() : '?');
  }
  glyph(a, extra = '') { return `<b class="gl gl-${this.fam} g-${a} ${extra}" data-g="${a}">${this.label(a)}</b>`; }
  rumble(strong, weak, ms) { if (!this.o.rumble || this.dev !== 'pad') return; const g = this.pads().find(p => p.index === this.pad); const v = g?.vibrationActuator; const m = this.o.rumble; try { if (v?.playEffect) v.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong * m), weakMagnitude: Math.min(1, weak * m) })?.catch?.(() => { }); else g?.hapticActuators?.[0]?.pulse?.(Math.min(1, strong * m), ms); } catch (e) { } }
  recentre() { for (const g of this.pads()) { const m = this.map(g); if (!m) continue; for (const [k, i] of [['sx', m.sx], ['sy', m.sy], ['cx', m.cx], ['cy', m.cy]]) { const v = g.axes[typeof i === 'number' ? i : i?.i] ?? 0; if (typeof i === 'number') { (this.o.centre[g.id] = this.o.centre[g.id] || {})[k] = Math.abs(v) < .4 ? v : 0; } else if (i) i.c = v; } } this.save(); }
}
// Guided setup: "press this, now push that". Works on any pad, however its driver numbers things.
export const STEPS = [['rest', 'Put the controller down for a second. Hands off the stick and triggers.'], ['atk', 'Press the big green A'], ['m0', 'Press B, the small red one'], ['m1', 'Press X, right of A'], ['m2', 'Press Y, above A'], ['m3', 'Press Z, on the right shoulder'], ['L', 'Squeeze the left trigger, L'], ['R', 'Squeeze the right trigger, R'], ['pause', 'Press START'], ['right', 'Push the main stick all the way RIGHT and hold it'], ['down', 'Push the main stick all the way DOWN and hold it'], ['roll', 'Roll the main stick around its edge twice'], ['cright', 'Push the yellow C-stick RIGHT and hold it', 1], ['cdown', 'Push the yellow C-stick DOWN and hold it', 1]];
export class Calib {
  constructor(input, done, change) { this.in = input; this.done = done; this.change = change; this.i = 0; this.m = { gc: true, dodge: [] }; this.used = new Set(); this.t = 0; this.wait = true; this.id = null; this.P = {}; this.restv = null; this.lo = []; this.hi = []; this.hold = 0; input.cap = { pad: g => this.tick(g) }; }
  step() { return STEPS[this.i]; }
  stop(ok) { this.in.cap = null; if (ok) { this.in.o.pads[this.id] = this.m; this.in.rest = {}; this.in.prev = {}; this.in.save(); } this.done(ok); }
  next() { this.i++; this.wait = true; this.t = 0; this.hold = 0; if (this.i >= STEPS.length) this.stop(true); else this.change(); }
  skip() { if (STEPS[this.i][2] || STEPS[this.i][0] === 'roll') this.next(); }
  // Same-named ports are told apart by index. Until A is pressed every port is a candidate; the one that answers is the one we set up.
  tick(g) {
    if (this.idx !== undefined && g.index !== this.idx) return; const P = this.P[g.index] = this.P[g.index] || { sum: g.axes.map(() => 0), t: 0, wait: true, hold: 0, age: 0 };
    const ax = [...g.axes], bt = g.buttons.map(b => Math.max(b.value || 0, b.pressed ? 1 : 0)); const s = STEPS[this.i][0]; const pr = bt.findIndex(v => v > .55); if (pr >= 0 && !(P.restb?.[pr] > .5)) this.seen = `port ${g.index + 1}, button ${pr}`;
    if (s === 'rest') { P.age++; if (bt.some(b => b > .6) && P.age < 300) { P.t = 0; P.sum = ax.map(() => 0); return; } if (P.rest) { if (Object.values(this.P).every(q => q.rest) || P.age > 320) this.next(); return; } if (++P.t > 20) ax.forEach((v, i) => P.sum[i] += v); if (P.t >= 80) { P.rest = P.sum.map(v => v / 60); P.restb = bt; } return; }
    if (!P.rest) { P.rest = ax; P.restb = bt.map(() => 0); } this.restv = P.rest; this.restb = P.restb; this.t++;
    const moved = ax.map((v, i) => v - this.restv[i]); const idle = bt.every((b, i) => b < .3 || this.restb[i] > .5) && moved.every(v => Math.abs(v) < .3);
    if (s === 'atk') { if (P.wait) { if (idle) P.wait = false; return; } const b = bt.findIndex((v, i) => v > .55 && this.restb[i] < .5); if (b < 0) { P.hold = 0; return; } if (++P.hold < 3) return; this.idx = g.index; this.id = g.id; this.m.rest = [...P.rest]; this.m.atk = ['b' + b]; this.used.add('b' + b); this.next(); return; }
    if (this.wait) { if (idle) this.wait = false; else return; }
    const big = () => { let b = -1, bv = .5; moved.forEach((v, i) => { if (Math.abs(v) > bv && !this.used.has('a' + i)) { bv = Math.abs(v); b = i; } }); return b; };
    if (['m0', 'm1', 'm2', 'm3', 'pause', 'L', 'R'].includes(s)) { let src = null; const b = bt.findIndex((v, i) => v > .55 && !this.used.has('b' + i) && this.restb[i] < .5); const a = big(); if ((s === 'L' || s === 'R') && a >= 0) src = 'a' + a + (moved[a] > 0 ? '+' : '-'); else if (b >= 0) src = 'b' + b; if (!src) { this.hold = 0; return; } if (++this.hold < 3) return; if (s === 'L' || s === 'R') { this.m.dodge.push(src); if (src[0] === 'a') { this.used.add(src.slice(0, -1)); } bt.forEach((v, i) => { if (v > .55) this.used.add('b' + i); }); } else { this.m[s] = [src]; } this.used.add(src[0] === 'b' ? src : src.slice(0, -1)); this.next(); return; }
    if (s === 'roll') { this.lo = ax.map((v, i) => Math.min(this.lo[i] ?? 9, v)); this.hi = ax.map((v, i) => Math.max(this.hi[i] ?? -9, v)); if (this.t > 200) { for (const k of ['sx', 'sy']) { const a = this.m[k]; if (a) { a.lo = Math.min(a.lo, this.lo[a.i]); a.hi = Math.max(a.hi, this.hi[a.i]); } } this.next(); } return; }
    const a = big(); if (a < 0) { this.hold = 0; return; } if (++this.hold < 14) return; const k = { right: 'sx', down: 'sy', cright: 'cx', cdown: 'cy' }[s]; const v = moved[a], c = this.restv[a]; this.m[k] = { i: a, c, lo: c - Math.abs(v), hi: c + Math.abs(v), inv: v < 0 }; this.used.add('a' + a); this.next();
  }
}
export const defaults = () => ({ keys: JSON.parse(JSON.stringify(KEYS)), pads: {}, centre: {}, dead: .2, curve: 1.15, trig: .35, rumble: 1, mouseAim: true, cstick: 'target', holdToggle: false });
