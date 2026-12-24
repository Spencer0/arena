// Deterministic maths. The simulation never touches Math.random or the clock.
export const TAU = Math.PI * 2, PI = Math.PI;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const len = (x, z) => Math.sqrt(x * x + z * z);
export const dist = (a, b) => len(a.x - b.x, a.z - b.z);
export const wrap = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };
export const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z); // 0 faces +z, +x is +90deg
export const turn = (a, b, m) => { const d = wrap(b - a); return wrap(a + clamp(d, -m, m)); };
export class Rng {
  constructor(s) { this.s = (s >>> 0) || 1; }
  next() { let t = this.s += 0x6D2B79F5; this.s |= 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  r(a, b) { return a + (b - a) * this.next(); }
  i(n) { return Math.floor(this.next() * n); }
  pick(a) { return a[this.i(a.length)]; }
  chance(p) { return this.next() < p; }
  sgn() { return this.next() < .5 ? -1 : 1; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.i(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  weighted(a, f) { let t = 0; for (const x of a) t += f(x); let r = this.next() * t; for (const x of a) { r -= f(x); if (r <= 0) return x; } return a[a.length - 1]; }
}
// Shape test shared by telegraph rendering and damage, so a marking's edge IS the danger's edge.
// c circle(r) | o ring(r0..r) | l line(len,w from origin along rot) | k cone(r, half-angle a) | x outside of circle(r)
export function inShape(s, x, z, pad = 0) {
  const dx = x - s.x, dz = z - s.z;
  switch (s.sh) {
    case 'c': return dx * dx + dz * dz < (s.r + pad) * (s.r + pad);
    case 'o': { const d = len(dx, dz); return d < s.r + pad && d > s.r0 - pad; }
    case 'x': return dx * dx + dz * dz > (s.r - pad) * (s.r - pad);
    case 'l': { const sn = Math.sin(s.rot), cs = Math.cos(s.rot), f = dx * sn + dz * cs, r = dx * cs - dz * sn; return f > -pad && f < s.len + pad && Math.abs(r) < s.w / 2 + pad; }
    case 'k': { const d = len(dx, dz); if (d > s.r + pad) return false; if (d < pad + .05) return true; return Math.abs(wrap(Math.atan2(dx, dz) - s.rot)) < s.a + Math.asin(Math.min(1, pad / d)); }
  }
  return false;
}
