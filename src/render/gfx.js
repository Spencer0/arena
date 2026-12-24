// Shared renderer: one toon shader for every solid thing, a tiny one-bone-per-vertex rig, planar shadows.
// Lighting is done in gamma space on purpose: that is what the console generation we are quoting did.
import * as THREE from 'three';
THREE.ColorManagement.enabled = false;
export { THREE };
export const MAXB = 26;
export const G = { // globals shared by reference across every material
  uKey: { value: new THREE.Vector3(.45, .8, .38).normalize() }, uKeyC: { value: new THREE.Color(1, .95, .85) }, uSky: { value: new THREE.Color(.5, .55, .7) }, uGnd: { value: new THREE.Color(.35, .28, .25) }, uRim: { value: new THREE.Color(.8, .9, 1) }, uFog: { value: new THREE.Color(.1, .1, .15) }, uFogR: { value: new THREE.Vector2(26, 60) },
  uLP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 1, 0, 1)) }, uLC: { value: [0, 1, 2, 3].map(() => new THREE.Color(0, 0, 0)) }, uTime: { value: 0 }, uLift: { value: new THREE.Vector4(1, 1, 1, 0) }, uRes: { value: new THREE.Vector2(1, 1) }, uTex: { value: null }, uExc: { value: 0 }, uMood: { value: 0 },
};
// finish(): grade, vignette and dither, folded into every shader so no fullscreen pass is needed.
export const FINISH = `
uniform vec4 uLift; uniform vec2 uRes; uniform float uMood;
vec3 finish(vec3 c){ vec2 q=gl_FragCoord.xy/uRes-.5; float v=1.-dot(q,q)*(.55+uMood*.35); c*=v; c=c*uLift.rgb+uLift.a; c=max(c,0.); vec3 k=max(c-.72,0.); c=min(c,.72)+.28*(1.-exp(-k*2.6)); c=mix(c,c*c*(3.-2.*c),.35); c+= (fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)/160.; return c; }`;
const VS = `
#define NB ${MAXB}
uniform mat4 uB[NB]; attribute float aB; attribute vec3 aC; attribute vec4 aM; varying vec3 vC,vN,vP; varying vec2 vU; varying vec4 vM; varying float vH;
void main(){ mat4 b=uB[int(aB+.5)]; vec4 p=b*vec4(position,1.); vN=normalize(mat3(b)*normal); vP=p.xyz; vC=aC; vU=uv; vM=aM; vH=position.y; gl_Position=projectionMatrix*viewMatrix*p; }`;
const FS = `
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uTex; uniform vec3 uKey,uKeyC,uSky,uGnd,uRim,uFog; uniform vec2 uFogR; uniform vec4 uLP[4]; uniform vec3 uLC[4]; uniform vec4 uFlash; uniform float uDis,uTime,uGlow; uniform vec3 uTint; uniform float uFade;
varying vec3 vC,vN,vP; varying vec2 vU; varying vec4 vM; varying float vH;
${FINISH}
void main(){
  vec4 t=texture(uTex,vec3(vU,vM.x)); if(uDis>0.){ float n=t.a*.6+fract(sin(dot(floor(vP.xz*9.)+floor(vP.y*9.),vec2(12.9,4.1)))*437.)*.4; if(n<uDis) discard; if(n<uDis+.12){ gl_FragColor=vec4(finish(vec3(1.,.93,.7)),1.); return; } }
  vec3 base=vC*uTint*(t.rgb*1.25); vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vP); if(dot(N,V)<-.12) N=-N; float nl=dot(N,uKey);
  float w=nl*.5+.5; float ramp=smoothstep(.36,.62,w)*.72+w*.28;                    // wrapped diffuse through a soft two-step ramp
  vec3 amb=mix(uGnd,uSky,N.y*.5+.5); vec3 c=base*(amb+uKeyC*ramp);
  vec3 H=normalize(uKey+V); float sp=pow(max(dot(N,H),0.),mix(8.,70.,vM.y)); sp=mix(sp,smoothstep(.35,.5,sp),.7); c+=uKeyC*sp*vM.y*vM.z*(.35+base);
  float env=smoothstep(.1,.9,reflect(-V,N).y*.5+.5); c+=vM.z*vM.z*.35*mix(uGnd,uSky,env)*(.4+base);       // cheap sky/ground environment for metal and glass
  float f=pow(1.-max(dot(N,V),0.),3.); c+=uRim*f*(.35+.65*smoothstep(-.2,.6,N.y+dot(N.xz,uKey.xz)*-.6))*.75;
  for(int i=0;i<4;i++){ vec3 L=uLP[i].xyz-vP; float d=length(L); float a=max(0.,1.-d/uLP[i].w); c+=base*uLC[i]*a*a*(.45+.55*max(dot(N,L/d),0.)); }
  c=mix(c,vC*uTint*1.5,vM.w)*(1.+uGlow*vM.w); c=mix(c,uFlash.rgb,uFlash.a);
  float fg=smoothstep(uFogR.x,uFogR.y,distance(cameraPosition,vP)); c=mix(c,uFog,fg);
  gl_FragColor=vec4(finish(c),uFade);
}`;
const SHV = `
#define NB ${MAXB}
uniform mat4 uB[NB]; attribute float aB; uniform vec3 uKey; varying float vA;
void main(){ vec4 p=uB[int(aB+.5)]*vec4(position,1.); float h=max(p.y,0.); vec2 k=uKey.xz/uKey.y*.8; p.xz-=k*h; vA=1.-clamp(h/7.,0.,.8); p.y=.012; gl_Position=projectionMatrix*viewMatrix*p; }`;
const SHF = `uniform float uSh; varying float vA; void main(){ gl_FragColor=vec4(.05,.04,.1,uSh*vA); }`;
const gu = {}; for (const k in G) gu[k] = G[k];
const ident = () => Array.from({ length: MAXB }, () => new THREE.Matrix4());
export function toon(o = {}) { return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, side: o.side ?? THREE.DoubleSide, transparent: !!o.fade, uniforms: { ...gu, uB: { value: ident() }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uDis: { value: 0 }, uGlow: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uFade: { value: 1 } } }); }
export function shadowMat(uB) { return new THREE.ShaderMaterial({ vertexShader: SHV, fragmentShader: SHF, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp, uniforms: { uB, uKey: G.uKey, uSh: { value: .34 } } }); }

// ───── hand-painted-style detail textures: layer index = material
export const M = { cloth: 0, paper: 1, wood: 2, metal: 3, wax: 4, ink: 5, stone: 6, glass: 7, leather: 8, glow: 9, skin: 10, script: 11 };
const PROP = [[.15, .1], [.1, .12], [.25, .2], [.9, 1], [.7, .75], [.95, .9], [.3, .2], [1, .9], [.4, .35], [0, 0], [.2, .2], [.1, .1]];
export function buildTextures() {
  const S = 128, N = 12, data = new Uint8Array(S * S * 4 * N); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const noise = (freq, seed) => { const g = []; let q = seed; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < freq * freq; i++) g.push(r()); return (x, y) => { x *= freq; y *= freq; const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, f = t => t * t * (3 - 2 * t), G2 = (i, j) => g[(j % freq) * freq + (i % freq)]; return (G2(a, b) * (1 - f(u)) + G2(a + 1, b) * f(u)) * (1 - f(v)) + (G2(a, b + 1) * (1 - f(u)) + G2(a + 1, b + 1) * f(u)) * f(v); }; };
  const n4 = noise(4, 11), n8 = noise(8, 23), n16 = noise(16, 37), n32 = noise(32, 51), T = 6.28318;
  const f = [
    (x, y) => .74 + .05 * Math.sin(x * T * 16) * Math.sin(y * T * 16) + .1 * n8(x, y), (x, y) => .76 + .06 * n32(x, y) + .05 * n4(x, y) - (n16(x, y) > .86 ? .05 : 0), (x, y) => .66 + .14 * Math.sin((x * 6 + n4(x, y) * .9) * T) * .5 + .12 * n16(x, y / 4) - (y * 2 % 1 < .025 ? .25 : 0), (x, y) => .68 + .14 * n32(x / 8 % 1, y) + .12 * n4(x, y), (x, y) => .72 + .14 * n4(x, y) + .04 * n16(x, y), (x, y) => .66 + .2 * n4(x, y), (x, y) => .66 + .14 * n8(x, y) + .08 * n32(x, y) - ((y * 4 % 1 < .04 || (x * 2 + (Math.floor(y * 4) % 2) * .5) % 1 < .02) ? .16 : 0), (x, y) => .8 + .1 * Math.abs(Math.sin((x + y) * T)), (x, y) => .64 + .16 * n16(x, y) + .06 * n32(x, y), () => .8, (x, y) => .76 + .06 * n8(x, y),
    (x, y) => { const l = y * 9, r = l % 1, k = Math.floor(l); const ink = r > .35 && r < .62 && x > .08 && x < .62 + .3 * n8(k / 9, .3) && Math.sin(x * T * 13 + Math.sin(x * T * 5 + k) * 3) * .14 + .48 - r > -.05 && Math.sin(x * T * 13 + Math.sin(x * T * 5 + k) * 3) * .14 + .48 - r < .07 && n16(x, k / 9) > .28; return .78 + .04 * n16(x, y) - (ink ? .42 : 0); }];
  for (let l = 0; l < N; l++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = Math.max(0, Math.min(1, f[l](x / S, y / S))) * 255, i = (l * S * S + y * S + x) * 4; data[i] = v; data[i + 1] = v * (l === 1 || l === 11 ? .985 : 1); data[i + 2] = v * (l === 1 || l === 11 ? .95 : 1); data[i + 3] = n16(x / S, y / S) * 255; }
  const t = new THREE.DataArrayTexture(data, S, S, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; G.uTex.value = t; return t;
}

// ───── geometry builder. Everything in the game is built from bevelled, tapered primitives merged per rig.
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _n = new THREE.Vector3();
function bevelBox(w, h, d, b) { // chamfered box: 24 face verts + bevel strips, via a rounded-corner subdivided box
  b = Math.min(b, w / 2.05, h / 2.05, d / 2.05); const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), p = g.attributes.position, half = [w / 2, h / 2, d / 2]; const n = g.attributes.normal; const map = v => { const s = Math.sign(v), a = Math.abs(v); return a > .4 ? [s, 1] : [s, 0]; };
  for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], inn = [0, 0, 0], off = [0, 0, 0]; for (let k = 0; k < 3; k++) { const [s, e] = map(v[k]); inn[k] = s * (half[k] - b); off[k] = e ? s : 0; } const l = Math.hypot(...off) || 1; p.setXYZ(i, inn[0] + off[0] / l * b, inn[1] + off[1] / l * b, inn[2] + off[2] / l * b); n.setXYZ(i, off[0] / l, off[1] / l, off[2] / l); }
  // face verts keep averaged normals: reads as a soft, hand-smoothed edge
  return g; }
const cache = {}; const prim = (k, f) => cache[k] || (cache[k] = f());
export class Build {
  constructor() { this.bones = []; this.idx = {}; this.P = []; this.N = []; this.C = []; this.U = []; this.B = []; this.M4 = []; this.I = []; this.pre = null; }
  bone(n, parent, x = 0, y = 0, z = 0) { this.idx[n] = this.bones.length; this.bones.push({ n, p: parent ? this.idx[parent] : -1, x, y, z }); if (this.bones.length > MAXB) throw Error('bones ' + n); return this; }
  add(g, bone, x, y, z, col, o = {}) {
    const p = g.attributes.position, n = g.attributes.normal, bi = typeof bone === 'number' ? bone : this.idx[bone]; if (bi === undefined) throw Error('bone ' + bone); const base = this.P.length / 3; const m = o.m ?? M.cloth, pr = PROP[m]; _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); _q.setFromEuler(_e); _m.compose(_v.set(x, y, z), _q, new THREE.Vector3(o.sx || 1, o.sy || 1, o.sz || 1)); if (this.pre) _m.premultiply(this.pre); const nm = new THREE.Matrix3().getNormalMatrix(_m); _c.set(col); const c0 = [_c.r, _c.g, _c.b]; const cr = _c.r, cg = _c.g, cb = _c.b;
    g.computeBoundingBox(); const y0 = g.boundingBox.min.y, y1 = g.boundingBox.max.y || 1; const sc = o.ts || .55; const tp = o.taper;
    for (let i = 0; i < p.count; i++) { const ky = (p.getY(i) - y0) / Math.max(1e-5, y1 - y0); let px = p.getX(i), pz = p.getZ(i); if (tp !== undefined) { const t = 1 + (tp - 1) * ky; px *= t; pz *= t; } if (o.bend) pz += o.bend * ky * ky; _v.set(px, p.getY(i), pz).applyMatrix4(_m); _n.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(nm).normalize(); this.P.push(_v.x, _v.y, _v.z); this.N.push(_n.x, _n.y, _n.z); const ao = (o.flat ? 1 : .8 + .25 * ky) * (o.shade ?? 1); this.C.push(cr * ao, cg * ao * (1 - .02 * (1 - ky)), Math.min(1, cb * ao * (1 + .06 * (1 - ky)))); const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); const gx = p.getX(i) * (o.sx || 1), gy = p.getY(i) * (o.sy || 1), gz = p.getZ(i) * (o.sz || 1); if (o.uv1) this.U.push(gx / o.uv1 + .5, gy / o.uv1 + .5); else if (ax > ay && ax > az) this.U.push(gz * sc, gy * sc); else if (ay > az) this.U.push(gx * sc, gz * sc); else this.U.push(gx * sc, gy * sc); this.B.push(bi); this.M4.push(m, pr[0], pr[1], o.glow ?? (m === M.glow ? 1 : 0)); }
    const ix = g.index; if (ix) for (let i = 0; i < ix.count; i++) this.I.push(base + ix.getX(i)); else for (let i = 0; i < p.count; i++) this.I.push(base + i); return this;
  }
  box(b, w, h, d, x, y, z, c, o = {}) { const bv = o.bv ?? Math.min(w, h, d) * .18; return this.add(prim(`b${w},${h},${d},${bv}`, () => bevelBox(w, h, d, bv)), b, x, y, z, c, o); }
  sph(b, r, x, y, z, c, o = {}) { return this.add(prim(`s${r},${o.s || 12}`, () => new THREE.SphereGeometry(r, o.s || 12, Math.round((o.s || 12) * .7))), b, x, y, z, c, o); }
  cyl(b, r0, r1, h, x, y, z, c, o = {}) { return this.add(prim(`c${r0},${r1},${h},${o.s || 10},${o.open || 0}`, () => new THREE.CylinderGeometry(r1, r0, h, o.s || 10, 1, !!o.open)), b, x, y, z, c, o); }
  cone(b, r, h, x, y, z, c, o = {}) { return this.cyl(b, r, .001, h, x, y, z, c, o); }
  tor(b, r, t, x, y, z, c, o = {}) { return this.add(prim(`t${r},${t},${o.arc || 0},${o.s || 16}`, () => new THREE.TorusGeometry(r, t, 6, o.s || 16, o.arc || Math.PI * 2)), b, x, y, z, c, o); }
  lathe(b, pts, x, y, z, c, o = {}) { return this.add(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), o.s || 14), b, x, y, z, c, o); }
  sheet(b, pts, t, x, y, z, c, o = {}) { const s = new THREE.Shape(); pts.forEach((q, i) => i ? s.lineTo(q[0], q[1]) : s.moveTo(q[0], q[1])); s.closePath(); return this.add(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, steps: 1 }).translate(0, 0, -t / 2), b, x, y, z, c, o); }
  geometry() { const g = new THREE.BufferGeometry(); const f = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); f('position', this.P, 3); f('normal', this.N, 3); f('aC', this.C, 3); f('uv', this.U, 2); f('aB', this.B, 1); f('aM', this.M4, 4); g.setIndex(this.P.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.I), 1) : new THREE.BufferAttribute(new Uint16Array(this.I), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); this.tris = this.I.length / 3; return g; }
  done(extra = {}) { return { geo: this.geometry(), bones: this.bones, idx: this.idx, ...extra }; }
}
// ───── rig instance: local TRS per bone, eased toward a target pose
export class Rig {
  constructor(model, shadow = true) {
    this.m = model; this.mat = toon(); this.uB = this.mat.uniforms.uB; this.mesh = new THREE.Mesh(model.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; const n = model.bones.length; this.rot = new Float32Array(n * 3); this.tr = new Float32Array(n * 3); this.pos = new Float32Array(n * 3); this.tp = new Float32Array(n * 3); this.scl = new Float32Array(n * 3).fill(1); this.ts = new Float32Array(n * 3).fill(1); this.local = new THREE.Matrix4(); this.root = new THREE.Matrix4();
    if (shadow) { this.sh = new THREE.Mesh(model.geo, shadowMat(this.uB)); this.sh.frustumCulled = false; this.sh.renderOrder = 1; }
  }
  add(scene) { scene.add(this.mesh); if (this.sh) scene.add(this.sh); return this; }
  remove(scene) { scene.remove(this.mesh); if (this.sh) scene.remove(this.sh); this.mat.dispose(); if (this.sh) this.sh.material.dispose(); }
  show(v) { this.mesh.visible = v; if (this.sh) this.sh.visible = v; }
  clear() { this.tr.fill(0); this.tp.fill(0); this.ts.fill(1); }
  r(n, x = 0, y = 0, z = 0) { const i = this.m.idx[n]; if (i === undefined) return; const k = i * 3; this.tr[k] += x; this.tr[k + 1] += y; this.tr[k + 2] += z; }
  t(n, x = 0, y = 0, z = 0) { const i = this.m.idx[n]; if (i === undefined) return; const k = i * 3; this.tp[k] += x; this.tp[k + 1] += y; this.tp[k + 2] += z; }
  s(n, x = 1, y = x, z = x) { const i = this.m.idx[n]; if (i === undefined) return; const k = i * 3; this.ts[k] *= x; this.ts[k + 1] *= y; this.ts[k + 2] *= z; }
  // k: easing toward target this frame (1 = snap)
  apply(x, y, z, face, scale, k) {
    const { rot, tr, pos, tp, scl, ts } = this; for (let i = 0; i < tr.length; i++) { rot[i] += (tr[i] - rot[i]) * k; pos[i] += (tp[i] - pos[i]) * k; scl[i] += (ts[i] - scl[i]) * k; }
    _e.set(0, face, 0); _q.setFromEuler(_e); this.root.compose(_v.set(x, y, z), _q, _n.set(scale, scale, scale)); const B = this.m.bones, u = this.uB.value;
    for (let i = 0; i < B.length; i++) { const b = B[i], j = i * 3; _e.set(rot[j], rot[j + 1], rot[j + 2], 'YXZ'); _q.setFromEuler(_e); this.local.compose(_v.set(b.x + pos[j], b.y + pos[j + 1], b.z + pos[j + 2]), _q, _n.set(scl[j], scl[j + 1], scl[j + 2])); u[i].multiplyMatrices(b.p < 0 ? this.root : u[b.p], this.local); }
  }
  at(n, out, x = 0, y = 0, z = 0) { return out.set(x, y, z).applyMatrix4(this.uB.value[this.m.idx[n]]); }
}
export function staticMesh(build) { const mat = toon(); const m = new THREE.Mesh(build.geometry(), mat); m.frustumCulled = false; return m; }
