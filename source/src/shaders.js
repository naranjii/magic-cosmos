// ============================================================================
// WGSL sources
// ============================================================================

const W_NOISE = /*wgsl*/`
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
fn h31(p: vec3f) -> f32 { var q = fract(p * vec3f(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn h33(p: vec3f) -> vec3f { var q = fract(p * vec3f(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
fn vn(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3f(1., 0., 0.)), u.x), mix(h31(i + vec3f(0., 1., 0.)), h31(i + vec3f(1., 1., 0.)), u.x), u.y),
             mix(mix(h31(i + vec3f(0., 0., 1.)), h31(i + vec3f(1., 0., 1.)), u.x), mix(h31(i + vec3f(0., 1., 1.)), h31(i + vec3f(1., 1., 1.)), u.x), u.y), u.z);
}
fn fbm(p: vec3f, n: i32) -> f32 {
  var a = .5; var s = 0.; var q = p;
  for (var i = 0; i < n; i++) { s += a * vn(q); q = q * 2.03 + vec3f(17.1, 31.7, 5.3); a *= .5; }
  return s / (1. - 2. * a);
}
fn wor(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); var d = 9.;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { for (var z = -1; z <= 1; z++) {
    let o = vec3f(f32(x), f32(y), f32(z)); let r = o + h33(i + o) - f; d = min(d, dot(r, r));
  } } }
  return sqrt(d);
}
`;

// ---------------------------------------------------------------- terrain density (compute)
const W_DENS = W_NOISE + /*wgsl*/`
struct U { n: vec4u, o: vec4f, c: vec4u };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read_write> D: array<f32>;
@group(0) @binding(2) var<storage, read> P: array<vec4f>;
fn smax(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }
fn smin(a: f32, b: f32, k: f32) -> f32 { return -smax(-a, -b, k); }
fn seg2(p: vec2f, a: vec2f, b: vec2f) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0., 1.); return length(pa - ba * h); }
fn seg3(p: vec3f, a: vec3f, b: vec3f) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0., 1.); return length(pa - ba * h); }
fn dens(p: vec3f) -> f32 {
  let w = vec3f(fbm(p * .04 + 11., 3), fbm(p * .04 + 47., 3), fbm(p * .04 + 83., 3)) - .5;
  let q = p + w * vec3f(15., 6., 15.);
  let g0 = -45.5 + 7. * (fbm(vec3f(q.xz * .011, 3.), 4) - .5) + 1.6 * (fbm(vec3f(q.xz * .07, 9.), 3) - .5);
  let tn = 3. * (fbm(vec3f(q.xz * .09, 2.), 3) - .5);
  var dm = -1e3; var de = 1e3;
  var k = 0u;
  for (var i = 0u; i < u.c.x; i++) {
    let a = P[k]; let b = P[k + 1u]; k += 2u;
    let yr = clamp((p.y - g0) / (b.y - g0), 0., 1.3);
    var e = seg2(q.xz, a.xy, a.zw) - b.x;
    e -= b.z * ss(.3, .92, yr) + 3. * (1. - yr) * (1. - yr) - b.w * ss(.0, .5, yr) * (1. - ss(.5, 1., yr));
    dm = smax(dm, smin(-e, b.y + tn - p.y, 3.), 2.5);
    de = min(de, e);
  }
  var clr = 0.;
  let kc = (u.c.x + u.c.y + u.c.z) * 2u;
  for (var i = 0u; i < u.c.w; i++) {
    let a = P[kc + i * 2u]; let b = P[kc + i * 2u + 1u];
    clr = max(clr, 1. - ss(0., b.y, seg2(q.xz, a.xy, a.zw) - b.x));
  }
  let rad = length(p.xz) + w.x * 14.;
  let n = fbm(vec3f(q.xz * .0125, 1.7), 4);
  let ring = ss(156., 172., rad);
  let plat = max(ss(.5, .565, n) * (1. - clr), ring);
  let th = g0 + plat * mix(26. + 17. * fbm(vec3f(q.xz * .03, 5.), 2), 60., ring);
  var d = smax(g0 + 4.5 * ss(10., 0., de) - p.y, dm, 3.);
  d = smax(d, (th - p.y) * .7, 3.);
  k = u.c.x * 2u;
  for (var i = 0u; i < u.c.y; i++) {
    let a = P[k]; let b = P[k + 1u]; k += 2u;
    var r = p + w * 3. - a.xyz;
    let cs = cos(a.w); let sn = sin(a.w);
    r = vec3f(cs * r.x + sn * r.z, r.y / b.z, -sn * r.x + cs * r.z);
    d = smax(d, b.y - length(vec2f(length(r.xy) - b.x, r.z)), 1.5);
  }
  let hg = p.y - g0;
  let rk = mix(.25, 1., ss(.5, 5., hg));
  d += rk * ((.5 - wor(p * .17 + w * 2.)) * 3.4 + (.5 - wor(p * .41 + 7.)) * 1.3 + (fbm(p * .3, 3) - .5) * 2.2);
  d += rk * 2.2 * (abs(fract(p.y * .21 + w.y * 2.2) - .5) - .25);
  for (var i = 0u; i < u.c.z; i++) {
    let a = P[k]; let b = P[k + 1u]; k += 2u;
    d = smin(d, seg3(p + w * 2., a.xyz, b.xyz) - a.w, 2.);
  }
  return min(d, 3. - p.y);
}
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id >= u.n.xyz)) { return; }
  var d = dens(u.o.xyz + vec3f(id) * u.o.w);
  if (id.x == 0u || id.z == 0u || id.x == u.n.x - 1u || id.z == u.n.z - 1u || id.y == u.n.y - 1u) { d = -1.; }
  D[id.x + u.n.x * (id.y + u.n.y * id.z)] = d;
}
`;

// ---------------------------------------------------------------- fullscreen helpers
const W_FS = /*wgsl*/`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }
`;

// rock detail texture (tileable): rg = slope, b = height, a = mottling
const W_DETAIL = W_NOISE + W_FS + /*wgsl*/`
fn hp(p: vec2f, per: f32) -> f32 { return h31(vec3f(p - per * floor(p / per), per)); }
fn tn(p: vec2f, per: f32) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(hp(i, per), hp(i + vec2f(1., 0.), per), u.x), mix(hp(i + vec2f(0., 1.), per), hp(i + vec2f(1., 1.), per), u.x), u.y);
}
fn tf(uv: vec2f, per: f32, n: i32) -> f32 { var a = .5; var s = 0.; var pr = per; for (var i = 0; i < n; i++) { s += a * tn(uv * pr + f32(i) * 7.3, pr); pr *= 2.; a *= .5; } return s / (1. - 2. * a); }
fn tw(p: vec2f, per: f32) -> vec3f {
  let i = floor(p); let f = fract(p); var d = vec2f(9.); var id = 0.;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) {
    let o = vec2f(f32(x), f32(y)); let c = i + o; let cw = c - per * floor(c / per);
    let hh = h33(vec3f(cw, per)); let r = o + hh.xy - f; let l = dot(r, r);
    if (l < d.x) { d.y = d.x; d.x = l; id = hh.z; } else if (l < d.y) { d.y = l; }
  } }
  return vec3f(sqrt(d), id);
}
fn H(uv: vec2f) -> f32 {
  let wq = uv + .11 * (vec2f(tf(uv, 3., 4), tf(uv + .5, 3., 4)) - .5);
  let f = tf(wq, 3., 8);
  let r1 = 1. - abs(tf(wq + 1.7, 5., 6) * 2. - 1.);
  let cr = min(abs(tf(wq + 4.1, 4., 5) * 2. - 1.) * 7., 1.);
  let cr2 = min(abs(tf(wq.yx + 2.3, 9., 4) * 2. - 1.) * 9., 1.);
  let pt = tw(wq * 29., 29.);
  let pit = (1. - ss(.0, .34, pt.x)) * step(.62, pt.z);
  return f * .50 + r1 * r1 * .24 + cr * cr2 * .26 - pit * .07;
}
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = fc.xy / 1024.; let e = 1. / 1024.;
  let h = H(uv);
  let gx = H(uv + vec2f(e, 0.)) - H(uv - vec2f(e, 0.)); let gy = H(uv + vec2f(0., e)) - H(uv - vec2f(0., e));
  let s = clamp(vec2f(gx, gy) * 1024. * .5 * .075, vec2f(-1.), vec2f(1.));
  return vec4f(-s * .5 + .5, h, tf(uv + 3.7, 3., 5));
}
`;

// nebula, baked once into a cube map: f.x = face, f.y = size
const W_NEB = W_NOISE + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> f: vec4f;
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let q = fc.xy / f.y * 2. - 1.; let k = i32(f.x);
  var d = vec3f(1., -q.y, -q.x);
  if (k == 1) { d = vec3f(-1., -q.y, q.x); } else if (k == 2) { d = vec3f(q.x, 1., q.y); } else if (k == 3) { d = vec3f(q.x, -1., -q.y); }
  else if (k == 4) { d = vec3f(q.x, -q.y, 1.); } else if (k == 5) { d = vec3f(-q.x, -q.y, -1.); }
  d = normalize(d);
  let w = vec3f(fbm(d * 1.4 + 3., 4), fbm(d * 1.4 + 17., 4), fbm(d * 1.4 + 31., 4)) - .5;
  let p = d * 2.1 + w * 1.7;
  let a = fbm(p + 5., 7); let b = fbm(p * 1.9 + 9.3, 6); let e = fbm(d * 4.2 + w * 3. + 40., 6);
  let band = exp(-pow(dot(d, vec3f(.45, .35, -.82)) * 2.4, 2.));
  var c = vec3f(.006, .005, .016);
  c += vec3f(.60, .09, .50) * pow(ss(.44, .8, a), 2.) * 1.5;
  c += vec3f(.06, .42, .62) * pow(ss(.42, .8, b), 2.) * (.35 + band) * 1.7;
  c += vec3f(1., .42, .34) * pow(ss(.5, .82, a * b * 2.3), 2.) * 1.1;
  c += vec3f(.28, .30, .55) * band * (.2 + e) * .55;
  c *= 1. - .88 * ss(.5, .7, e) * band;
  return vec4f(c * .22, 1.);
}
`;

// blit / mip / bloom chain
const W_BLIT = W_FS + /*wgsl*/`
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
fn uvOf(fc: vec4f, k: f32) -> vec2f { return fc.xy * k / vec2f(textureDimensions(t)); }
@fragment fn fsMip(@builtin(position) fc: vec4f) -> @location(0) vec4f { return textureSampleLevel(t, s, uvOf(fc, 2.), 0.); }
fn kar(c: vec3f) -> vec4f { let w = 1. / (1. + max(c.r, max(c.g, c.b))); return vec4f(c * w, w); }
@fragment fn fsDown0(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = uvOf(fc, 2.); let e = 1. / vec2f(textureDimensions(t));
  let a = kar(min(textureSampleLevel(t, s, uv + e * vec2f(-1., -1.), 0.).rgb, vec3f(24.)));
  let b = kar(min(textureSampleLevel(t, s, uv + e * vec2f(1., -1.), 0.).rgb, vec3f(24.)));
  let c = kar(min(textureSampleLevel(t, s, uv + e * vec2f(-1., 1.), 0.).rgb, vec3f(24.)));
  let d = kar(min(textureSampleLevel(t, s, uv + e * vec2f(1., 1.), 0.).rgb, vec3f(24.)));
  let m = a + b + c + d;
  return vec4f(m.rgb / m.a, 1.);
}
@fragment fn fsDown(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = uvOf(fc, 2.); let e = 1. / vec2f(textureDimensions(t));
  return (textureSampleLevel(t, s, uv + e * vec2f(-1., -1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., -1.), 0.)
        + textureSampleLevel(t, s, uv + e * vec2f(-1., 1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., 1.), 0.)) * .25;
}
@fragment fn fsUp(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = uvOf(fc, .5); let e = .75 / vec2f(textureDimensions(t));
  return (textureSampleLevel(t, s, uv + e * vec2f(-1., -1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., -1.), 0.)
        + textureSampleLevel(t, s, uv + e * vec2f(-1., 1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., 1.), 0.)) * .25;
}
`;

// animated water texture: r = caustic, ba = surface slope
const W_WATER = W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> tm: vec4f;
fn caus(uv: vec2f, t: f32) -> f32 {
  let p = uv * 6.2831853;
  var i = p; var c = 0.;
  for (var n = 1; n <= 5; n++) {
    let tt = t * (1. - 3.5 / f32(n));
    i = p + vec2f(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    let s = sin(i.x + tt); let k = cos(i.y + tt);
    c += abs(s * k) / (1.25 * sqrt(s * s + k * k) + 1e-4);
  }
  c = 1.17 - pow(c / 5., 1.4);
  return pow(abs(c), 8.);
}
const WK = array<vec3f, 10>(vec3f(1., 2., 1.), vec3f(-2., 1., .9), vec3f(3., 1., .6), vec3f(1., -4., .5), vec3f(4., 3., .4),
  vec3f(-3., 5., .32), vec3f(6., -2., .28), vec3f(5., 7., .2), vec3f(-8., 3., .18), vec3f(2., 11., .14));
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = fc.xy / ${WATER}.; let t = tm.x;
  let c = caus(uv, t * .45 + 23.);
  let wu = uv + .02 * vec2f(sin(6.2831853 * (uv.y * 2. + .1 * t)), cos(6.2831853 * (uv.x * 3. - .07 * t)));
  var s = vec2f(0.);
  for (var i = 0; i < 10; i++) {
    let k = WK[i];
    s += k.xy * k.z * cos(dot(k.xy, wu) * 6.2831853 + t * (.5 + .35 * sqrt(length(k.xy))) * select(-1., 1., (i & 1) == 0) + f32(i) * 1.7);
  }
  return vec4f(c, c, s * .06);
}
`;

// ---------------------------------------------------------------- shared scene code
const S_G = /*wgsl*/`
// sr0-2: rows of the rotation from the camera's own frame (y up) to the fixed frame of space; sa: the sun above the
// water as the camera sees it. pl: the camera's planet (radius, seed, height of its relief, palette); pl2: where its
// light comes from (in space) and its sea level; wt: under water, the tint of its light and the turn of its colours;
// bn: number of bodies in bd, and whether the planet is the home one; bd: four vec4 per body (see bodies).
struct G { vp: mat4x4f, sm: mat4x4f, cam: vec4f, right: vec4f, up: vec4f, fwd: vec4f, sun: vec4f, res: vec4f, mis: vec4f,
  sr0: vec4f, sr1: vec4f, sr2: vec4f, sa: vec4f, pl: vec4f, pl2: vec4f, wt: vec4f, bn: vec4f, bd: array<vec4f, 96> };
// what worlds are made of: for each palette two rocks, two meadows, sand, snow, deep water, the air at the horizon and
// overhead. 0 home, 1 water world, 2 desert, 3 ice, 4 scorched (its seas are lava), 5 violet
const PALS = array<vec3f, 54>(
  vec3f(.15, .14, .17), vec3f(.30, .27, .26), vec3f(.035, .15, .07), vec3f(.13, .19, .06), vec3f(.40, .34, .25), vec3f(.80, .84, .93), vec3f(.008, .06, .095), vec3f(.95, .60, .74), vec3f(.16, .34, .95),
  vec3f(.20, .12, .26), vec3f(.45, .34, .24), vec3f(.30, .15, .36), vec3f(.52, .32, .40), vec3f(.75, .70, .55), vec3f(.88, .92, 1.), vec3f(.010, .10, .16), vec3f(.55, .85, .95), vec3f(.10, .30, .85),
  vec3f(.30, .16, .10), vec3f(.55, .36, .20), vec3f(.50, .32, .14), vec3f(.62, .45, .22), vec3f(.80, .62, .36), vec3f(.85, .72, .58), vec3f(.020, .08, .07), vec3f(1., .62, .35), vec3f(.45, .40, .60),
  vec3f(.25, .30, .38), vec3f(.50, .58, .68), vec3f(.62, .72, .82), vec3f(.80, .86, .92), vec3f(.70, .78, .85), vec3f(.95, .97, 1.), vec3f(.010, .05, .12), vec3f(.75, .88, 1.), vec3f(.20, .40, .95),
  vec3f(.06, .05, .05), vec3f(.16, .10, .08), vec3f(.10, .06, .05), vec3f(.22, .09, .04), vec3f(.30, .12, .05), vec3f(.35, .20, .16), vec3f(.30, .06, .01), vec3f(.90, .35, .15), vec3f(.22, .08, .10),
  vec3f(.10, .14, .18), vec3f(.22, .30, .32), vec3f(.02, .22, .22), vec3f(.05, .35, .30), vec3f(.55, .35, .50), vec3f(.90, .80, 1.), vec3f(.030, .02, .10), vec3f(.80, .45, .95), vec3f(.10, .55, .60));
const SIG = vec3f(.058, .0235, .0195);
const KD = vec3f(.056, .0245, .0170);
const WCOL = vec3f(.16, .58, .90);
const KDZ = vec3f(.034, .023, .018);
const PCOL = vec3f(.58, .66, .98);
const SUNC = vec3f(1.7, 1.6, 1.45);
const TAU = 6.2831853;
const LOW = ${LV > 1};
fn sat(x: f32) -> f32 { return clamp(x, 0., 1.); }
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(.06711056, .00583715)))); }
fn hs(x: f32) -> f32 { return fract(sin(x * 127.1) * 43758.5453); }
fn kd(z: f32) -> vec3f { return mix(KD, KDZ, z); }
fn sg(z: f32) -> vec3f { return mix(SIG, vec3f(.034, .026, .022), z); }
fn hueR(c: vec3f, a: f32) -> vec3f { let k = vec3f(.57735); return max(c * cos(a) + cross(k, c) * sin(a) + k * dot(k, c) * (1. - cos(a)), vec3f(0.)); }
fn fin(c: vec3f) -> vec4f { return vec4f(min(max(c, vec3f(0.)), vec3f(40.)), 1.); }
const KDF = vec3f(.043, .045, .042);
// ---- above the water: thin haze that is gone by ~400 m, then space
const SUNA = vec3f(2.5, 2.05, 1.6);
const SAS = vec3f(-.62, .50, -.60);
// transmittance of the haze along a ray of length d
fn airT(ro: vec3f, rd: vec3f, d: f32) -> f32 {
  // density falls off with height (75 m scale): integrate it between the heights of the two ends of the ray
  let a = max(ro.y, 0.) / 75.; let b = max(ro.y + rd.y * d, 0.) / 75.; let x = b - a;
  let f = select((exp(-a) - exp(-b)) / x, exp(-a), abs(x) < 1e-3);
  return exp(-.0032 * d * f);
}
fn hazeC(rd: vec3f, sun: vec3f) -> vec3f {
  let h = rd.y * .5 + .5; let b = i32(g.pl.w) * 9;
  var c = mix(PALS[b + 7], PALS[b + 8], ss(.49, .9, h));
  c = mix(PALS[b + 8] * .45, c, ss(.36, .5, h));
  let mu = max(dot(rd, sun), 0.);
  return c * .85 + vec3f(1., .8, .55) * (pow(mu, 8.) * .35 + pow(mu, 64.) * 1.2);
}
// ---- the round world. Everything is laid out flat, with height in y; on its way to the screen each point is wrapped
// onto a sphere of radius g.pl.x under the camera. Shading keeps working with the flat position. Under water nothing is
// bent: there the world is a few hundred metres across.
fn bend(p: vec3f) -> vec3f {
  if (g.res.x == 0. || g.cam.y <= 0. || g.pl.x < 1.) { return p; }
  let d = p.xz - g.cam.xz; let s = length(d);
  if (s < .01) { return p; }
  let a = s / g.pl.x; let r = g.pl.x + p.y; let h = r * sin(a) / s;
  return vec3f(g.cam.x + d.x * h, r * cos(a) - g.pl.x, g.cam.z + d.y * h);
}
fn toSpace(v: vec3f) -> vec3f { return vec3f(dot(g.sr0.xyz, v), dot(g.sr1.xyz, v), dot(g.sr2.xyz, v)); }
// the sun as it stands over the flat point p: lower and lower towards the night side
fn sunAt(p: vec3f) -> vec3f {
  let L = g.sa.xyz; let d = p.xz - g.cam.xz; let s = length(d);
  if (s < 1. || g.cam.y <= 0.) { return L; }
  let e = d / s; let a = s / g.pl.x; let lr = dot(L.xz, e); let lt = L.xz - e * lr;
  let r2 = lr * cos(a) - L.y * sin(a);
  return vec3f(e.x * r2 + lt.x, lr * sin(a) + L.y * cos(a), e.y * r2 + lt.y);
}
fn dayK(y: f32) -> f32 { return ss(-.1, .16, y); }
// where a ray from distance r0 off the planet's centre, leaving at elevation ry, is below height hh: from x to y
fn shell(r0: f32, ry: f32, hh: f32) -> vec2f {
  let b = r0 * ry; let q = b * b - (r0 - g.pl.x - hh) * (r0 + g.pl.x + hh);
  if (q < 0.) { return vec2f(1., 0.); }
  return vec2f(-b - sqrt(q), -b + sqrt(q));
}
// optical depth of the haze along a straight ray of length d from the camera
fn airTau(ry: f32, d: f32) -> f32 {
  if (g.cam.y > 30. * g.pl.x) { return 0.; }
  let r0 = g.pl.x + max(g.cam.y, 0.); let sh = shell(r0, ry, 800.); let t0 = max(sh.x, 0.); let t1 = min(sh.y, d);
  if (t1 <= t0) { return 0.; }
  var s = 0.;
  for (var i = 0; i < 6; i++) { let t = t0 + (f32(i) + .5) / 6. * (t1 - t0); s += exp(-max(sqrt(r0 * r0 + 2. * r0 * ry * t + t * t) - g.pl.x, 0.) / 75.); }
  return .0025 * (t1 - t0) * s / 6.;
}
// the glow of the air along rd: thinner and bluer from high up, dark at night (dk = 0)
fn hazeL(rd: vec3f, dk: f32) -> vec3f {
  return hazeC(rd, g.sa.xyz) * mix(vec3f(1.), vec3f(.52, .46, .86) * mix(1., .8, ss(1200., 6000., g.cam.y)), ss(300., 900., g.cam.y)) * (.03 + .97 * dk);
}
fn fogD(c: vec3f, wp: vec3f, dk: f32) -> vec3f {
  let v = bend(wp) - g.cam.xyz; let d = length(v); let rd = v / d;
  let T = exp(-airTau(rd.y, d));
  return c * T + hazeL(rd, dk) * (1. - T);
}
fn ambA(p: vec3f, n: vec3f) -> vec3f {
  let up = n.y * .5 + .5;
  // sea glow from below, sky from above, a warm wash from the horizon; in space only the nebula is left
  return mix(mix(vec3f(.27, .52, .64), vec3f(.50, .62, 1.15), up) * 1.25 + vec3f(.50, .28, .36) * (1. - abs(n.y)) * .7, mix(vec3f(.07, .03, .10), vec3f(.10, .07, .20), up), ss(220., 520., p.y));
}
fn fogIn(ro: vec3f, rd: vec3f, d: f32, z: f32, sun: vec3f) -> vec3f {
  let k = mix(KD, KDF, z);
  let a = sg(z) - k * rd.y;
  let I = (1. - exp(-a * d)) / a;
  let mu = max(dot(rd, sun), 0.);
  let m2 = mu * mu;
  return mix(WCOL, PCOL, z) * g.wt.rgb * sg(z) * exp(k * ro.y) * I * (1.22 + .3 * m2 * m2);
}
`;

const S_B = S_G + /*wgsl*/`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var sR: sampler;
@group(0) @binding(2) var sC: sampler;
@group(0) @binding(3) var sS: sampler_comparison;
@group(0) @binding(4) var tSh: texture_depth_2d;
@group(0) @binding(5) var tW: texture_2d<f32>;
@group(0) @binding(6) var tD: texture_2d<f32>;
@group(0) @binding(7) var tV: texture_3d<f32>;
@group(0) @binding(8) var tM: texture_2d<f32>;
@group(0) @binding(9) var tN: texture_cube<f32>;
fn shUV(p: vec3f) -> vec3f { let s = g.sm * vec4f(p, 1.); return vec3f(s.x * .5 + .5, .5 - s.y * .5, s.z - .0007); }
fn shadow1(p: vec3f) -> f32 { if (p.y > 0.) { return 1.; } let s = shUV(p); return textureSampleCompareLevel(tSh, sS, s.xy, s.z); }
fn shadow4(p: vec3f) -> f32 {
  if (p.y > 0.) { return 1.; }
  let s = shUV(p); let e = 1.8 / ${SHADOW}.;
  return (textureSampleCompareLevel(tSh, sS, s.xy + vec2f(-e, -e), s.z) + textureSampleCompareLevel(tSh, sS, s.xy + vec2f(e, -e), s.z)
        + textureSampleCompareLevel(tSh, sS, s.xy + vec2f(-e, e), s.z) + textureSampleCompareLevel(tSh, sS, s.xy + vec2f(e, e), s.z)) * .25;
}
fn shadow9(p: vec3f) -> f32 {
  if (LOW || p.y > 0.) { return shadow1(p); }
  let s = shUV(p); let e = 2.1 / ${SHADOW}.; var a = 0.;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { a += textureSampleCompareLevel(tSh, sS, s.xy + vec2f(f32(x), f32(y)) * e, s.z); } }
  return a / 9.;
}
fn cuv(p: vec3f) -> vec2f { return p.xz - g.sun.xz * (p.y / g.sun.y); }
fn caus(p: vec3f, d: f32) -> vec3f {
  let q = cuv(p);
  let o = vec2f(.004, .0025);
  let a = vec3f(textureSample(tW, sR, q / 3.3 + o).r, textureSample(tW, sR, q / 3.3).r, textureSample(tW, sR, q / 3.3 - o).r);
  let b = textureSample(tW, sR, q.yx / 6.9 + .37).r;
  let c = min(pow(a, vec3f(2.3)) * 5. * (.45 + b * 1.3), vec3f(4.));
  return mix(c, vec3f(.33), max(ss(35., 100., d), step(0., p.y)));
}
fn caus2(p: vec3f, d: f32) -> f32 {
  let q = cuv(p);
  let c = min(pow(textureSample(tW, sR, q / 4.1).r, 1.4) * 2.6 * (.45 + textureSample(tW, sR, q.yx / 6.9 + .37).r * 1.3), 2.6);
  return mix(c, .33, max(ss(35., 100., d), step(0., p.y)));
}
fn sunE(y: f32, z: f32) -> vec3f { if (y > 0.) { return SUNA * dayK(g.sa.y); } return SUNC * exp(kd(z) * (min(y, 0.) / g.sun.y)) * (.5 + .5 * sat(-y / 30.)); }
fn vol(p: vec3f) -> vec4f { return textureSampleLevel(tV, sC, (p - vec3f(-192., -56., -192.)) / vec3f(384., 60., 384.), 0.); }
fn amb(p: vec3f, n: vec3f, sky: f32, z: f32) -> vec3f {
  if (p.y > 0.) { return ambA(p, n) * (.05 + .95 * dayK(g.sa.y)); }
  let up = n.y * .5 + .5;
  return mix(vec3f(.22, .60, .80), vec3f(.34, .56, .82), z) * g.wt.rgb * exp(kd(z) * min(p.y, 0.) * 1.2) * (.3 + .7 * sky) * (.24 + .76 * up * up) * 1.3 * (.55 + .45 * sat(-p.y / 30.)) + vec3f(.003, .010, .016);
}
fn zone(p: vec3f) -> f32 { return mix(g.sun.w, textureSampleLevel(tM, sC, p.xz / 384. + .5, 0.).b, .2); }
fn side(p: vec3f, n: vec3f, open: f32, z: f32) -> vec3f { if (p.y > 0.) { return vec3f(0.); } return mix(WCOL, PCOL, z) * g.wt.rgb * exp(kd(z) * min(p.y, 0.)) * open * (1. - abs(n.y)) * .7; }
// skylight at most 150 m along the ray: past that, terrain and the background behind it (vsB) get the same haze
fn fog(c: vec3f, wp: vec3f, z: f32) -> vec3f {
  if (g.cam.y > 0.) { return fogD(c, wp, dayK(g.sa.y)); }
  let v = wp - g.cam.xyz; let d = length(v); let rd = v / d;
  return c * exp(-sg(z) * d) * ss(230., 185., d) + fogIn(g.cam.xyz, rd, d, z, g.sun.xyz) * (.58 + .42 * vol(g.cam.xyz + rd * min(d, 150.)).g);
}
fn qrot(q: vec4f, v: vec3f) -> vec3f { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;

// ---------------------------------------------------------------- solid meshes (terrain, rocks, set pieces, sponges, coral)
const W_SOLID = S_B + /*wgsl*/`
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f, @location(4) c: vec4f };
struct VO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) op: vec3f, @location(3) on: vec3f,
  @location(4) @interpolate(flat) m: vec4f, @location(5) @interpolate(flat) q: vec4f, @location(6) ao: f32 };
@vertex fn vs(i: VI) -> VO {
  var o: VO;
  var sc = i.a.w;
  if (i.c.x < 1.5 && i.c.z > 1.5 && g.res.x > 0.) { sc *= 1. - ss(i.c.z * .7, i.c.z, distance(i.a.xyz, g.cam.xyz) / g.mis.z); }
  var w = i.a.xyz + qrot(i.b, i.p * sc);
  var nw = qrot(i.b, i.n.xyz);
  if (i.c.x > 7.5 && i.c.x < 9.5) {
    // the belt: around the axis AX through C (see SKYC in world.js), each rock turning on itself as it goes
    let C = vec3f(0., 760., 0.); let AX = vec3f(.2095, .9713, .1124);
    let sp = g.cam.w * (.15 + i.c.y * .4); let ks = normalize(vec3f(i.c.y - .5, .6, fract(i.c.y * 7.) - .5));
    var l = w - i.a.xyz;
    l = l * cos(sp) + cross(ks, l) * sin(sp) + ks * dot(ks, l) * (1. - cos(sp));
    nw = nw * cos(sp) + cross(ks, nw) * sin(sp) + ks * dot(ks, nw) * (1. - cos(sp));
    let a = g.cam.w * i.c.w; let v = i.a.xyz - C + l;
    w = C + v * cos(a) + cross(AX, v) * sin(a) + AX * dot(AX, v) * (1. - cos(a));
    nw = nw * cos(a) + cross(AX, nw) * sin(a) + AX * dot(AX, nw) * (1. - cos(a));
  } else { w.y += sin(g.cam.w * .3 + i.c.y * 40.) * i.c.w; }
  o.cp = g.vp * vec4f(bend(w), 1.); o.wp = w; o.n = nw; o.op = i.p * i.a.w + i.c.y * 37.; o.on = i.n.xyz;
  o.m = i.c; o.q = i.b; o.ao = i.n.w;
  return o;
}
struct TP { h: f32, c: f32, n: vec3f };
fn tri(p: vec3f, n: vec3f, s: f32) -> TP {
  var w = pow(abs(n), vec3f(4.)); w /= (w.x + w.y + w.z);
  let x = textureSample(tD, sR, p.zy * s); let y = textureSample(tD, sR, p.xz * s); let z = textureSample(tD, sR, p.xy * s);
  var o: TP;
  o.h = x.b * w.x + y.b * w.y + z.b * w.z;
  o.c = x.a * w.x + y.a * w.y + z.a * w.z;
  let a = x.rg * 2. - 1.; let b = y.rg * 2. - 1.; let c = z.rg * 2. - 1.;
  o.n = vec3f(0., a.y, a.x) * w.x + vec3f(b.x, 0., b.y) * w.y + vec3f(c.x, c.y, 0.) * w.z;
  return o;
}
@fragment fn fs(i: VO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let mat = i32(i.m.x + .5); let sd = i.m.y; let fl_ = select(-1., 1., ff);
  let on = normalize(i.on) * fl_; let n0 = normalize(i.n) * fl_;
  let dist = length(i.wp - g.cam.xyz);
  let ts = select(1., i.m.z, mat >= 2);
  let rock = mat <= 1 || mat == 6 || mat == 8; let air = i.wp.y > 0.;
  let V = normalize(g.cam.xyz - i.wp);
  let A = tri(i.op, on, .1 * ts); let B = tri(i.op, on, .43 * ts); let C = tri(i.op, on, 1.9 * ts); let F = tri(i.op, on, 6.7 * ts); let fk = ss(10., 1.5, dist) * f32(rock);
  let Wd = textureSample(tD, sR, vec2f(i.op.x * .06, (i.op.y + i.op.z) * .7));
  let big = textureSample(tD, sR, i.op.xz * .013 + i.op.y * .021).a;
  let big2 = textureSample(tD, sR, i.op.zx * .031 + i.op.y * .043 + .37).a;
  var sgro = 0.;
  let sk = textureSample(tD, sR, vec2f((i.op.x + i.op.z) * .33, i.op.y * .035));
  let sk2 = textureSample(tD, sR, vec2f((i.op.x - i.op.z) * 1.1, i.op.y * .11));
  let gm = textureSample(tM, sC, i.wp.xz / 384. + .5);
  let ca = caus(i.wp, dist);
  let hg0 = A.h * .5 + B.h * .35 + C.h * .15;
  let hgt = select(hg0, mix(hg0, .36 + big * .2 + big2 * .12, ss(45., 170., dist)), air);
  var bump = 1.7; var gloss = .1; var alb = vec3f(0.); var emi = vec3f(0.); var vao = 1.; var flu = 0.;
  let flt = ss(.72, .93, n0.y);
  if (rock) {
    // layered rock: grey / olive / brown beds, warm encrustation patches, algae on up-facing parts
    let st = i.op.y * .55 + A.h * 1.6 + big * 5. + big2 * 3.;
    let bed = hs(floor(st)); let sf = fract(st); let bk = select(1., ss(240., 50., dist), air);
    alb = mix(vec3f(.11, .12, .13), vec3f(.33, .30, .25), sat(A.c * 1.5 - .25));
    alb = mix(alb, mix(vec3f(.26, .19, .10), vec3f(.20, .22, .14), bed), ss(.42, .66, big) * .7);
    alb *= mix(1., mix(.72, 1.15, bed) * (1. - .45 * ss(.12, .0, sf) * (1. - abs(on.y))), bk);
    let enc = ss(.46, .6, big2 * .6 + B.c * .5) * ss(.3, .6, hgt);
    alb = mix(alb, mix(vec3f(.34, .07, .10), vec3f(.40, .25, .07), ss(.45, .6, A.c)) * (.5 + .8 * B.h), enc * .75);
    alb = mix(alb, vec3f(.50, .50, .46) * (.5 + .7 * C.h), ss(.60, .70, B.c * .6 + C.c * .5) * .5);
    let alg = ss(-.1, .6, n0.y) * ss(.3, .52, B.c * .55 + big * .5);
    alb = mix(alb, vec3f(.035, .14, .07), alg * .8);
    alb *= (.22 + 1.3 * hgt) * mix(1., .62 + .76 * F.h, fk);
    sgro = -ss(.14, .0, sf) * (1. - abs(on.y)) * 1.2 * bk;
    if (mat == 0) {
      alb = mix(alb, vec3f(.13, .15, .14) * (.55 + .6 * B.h), flt * gm.a * .7);
      let mg = flt * sat(gm.r * 1.5 - .45 + (B.c - .5) * 1.6) * ss(.35, .6, A.h) * ss(-34., -40., i.wp.y);
      alb = mix(alb, vec3f(.20, .02, .12) * (.4 + .9 * B.h), mg * .8);
      flu = mg * .35;
      alb = mix(alb, alb * vec3f(.85, .8, 1.4) + vec3f(.015, .0, .05), gm.b * .8);
    }
    if (mat == 6) {
      // island: warmer stone, a meadow on what faces up, violet moss in patches
      alb = mix(vec3f(dot(alb, vec3f(.34))) * vec3f(.95, .88, 1.08), alb, .3) * vec3f(1.5, 1.35, 1.25);
      let gr = ss(.45, .8, n0.y) * ss(.12, .3, hgt + big * .3);
      var gc = mix(vec3f(.03, .15, .075), vec3f(.10, .20, .07), ss(.3, .7, A.c)) * (.45 + 1.1 * B.h);
      gc = mix(gc, vec3f(.20, .07, .20) * (.5 + B.h), ss(.52, .74, big2 * .6 + A.c * .45) * .8);
      alb = mix(alb, gc, gr * .93); sgro *= 1. - gr;
    }
    if (mat == 8) { alb = mix(vec3f(dot(alb, vec3f(.4))), alb, .35) * vec3f(1.05, .95, 1.2) + vec3f(.012, .008, .02); }
  } else if (mat == 7 || mat == 9) {
    // crystal: faceted, lit from within, brightest at the tips and the edges
    let hue = fract(sd * 7.31 + floor(i.ao * 1.2 + .1) * .0);
    var cc = vec3f(.2, .85, 1.);
    if (hue > .35) { cc = vec3f(.62, .28, 1.); }
    if (hue > .6) { cc = vec3f(1., .28, .66); }
    if (hue > .85) { cc = vec3f(1., .72, .25); }
    alb = cc * .12; gloss = 1.; bump = .1;
    let fr = pow(1. - sat(abs(dot(n0, V))), 2.);
    // each facet catches the inner light differently; veins and tips burn brightest
    let fc = .35 + .65 * pow(.5 + .5 * sin(dot(on, vec3f(7.1, 3.3, 5.7)) + sd * 20.), 2.);
    let vein = pow(ss(.5, .85, B.c * .6 + A.c * .5), 2.);
    emi = (cc * (.05 + 1.4 * pow(i.ao, 3.) + 1.1 * fr + 1.1 * vein) * fc + mix(cc, vec3f(1.), .5) * (pow(i.ao, 9.) * 1.1 + pow(fr, 4.) * .4))
        * (.8 + .2 * sin(g.cam.w * .7 + sd * 40. + i.ao * 3.)) * select(1.7, 4.5, i.m.z < .5);
  } else if (mat == 2) {
    // whale fluke: smooth pale stone with dark streaks running along its length
    alb = mix(vec3f(.42, .47, .48), vec3f(.10, .13, .15), ss(.40, .62, sk.a * .6 + sk2.b * .5)) * (.75 + .3 * B.h);
    alb = mix(alb, vec3f(.60, .64, .62), ss(.62, .75, sk2.a) * .5);
    gloss = .9; bump = .3;
  } else if (mat == 3) {
    alb = mix(vec3f(.13, .085, .05), vec3f(.36, .25, .14), Wd.b) * (.6 + .5 * B.h);
    let pk = fract(atan2(i.op.z, 2. - i.op.y) * 7.);
    alb *= .35 + .65 * ss(0., .12, min(pk, 1. - pk));
    alb = mix(alb, vec3f(.08, .22, .16), ss(.5, .7, A.c) * .6);
    gloss = .2; bump = .7;
  } else if (mat == 4) {
    let hue = fract(sd * 7.31);
    alb = mix(vec3f(.60, .17, .08), vec3f(.64, .35, .10), fract(hue * 3.));
    if (hue > .75) { alb = vec3f(.44, .18, .42); }
    alb *= (.45 + .75 * B.h) * (.7 + .3 * C.h);
    vao = i.ao * i.ao; gloss = .2; bump = 1.4; flu = .55;
  } else {
    let hue = fract(sd * 5.73);
    alb = mix(vec3f(.80, .08, .10), vec3f(.90, .22, .40), fract(hue * 4.));
    if (hue > .7) { alb = vec3f(.88, .42, .10); }
    if (hue > .9) { alb = vec3f(.55, .22, .75); }
    alb *= (.4 + .8 * B.h) * (.5 + .9 * i.ao * i.ao);
    alb = mix(alb, vec3f(1., .75, .6), ss(.8, 1., i.ao) * .35);
    emi = alb * .01; flu = .75; gloss = .25; bump = 1.5;
  }
  if ((mat == 4 || mat == 5) && i.wp.y < 0.) { alb = hueR(alb, g.wt.w); emi = hueR(emi, g.wt.w); }
  let rip = select(0., flt * gm.a * cos((i.wp.x * .8 + i.wp.z * .35) * 5. + A.c * 9.) * .65, mat == 0);
  let N = normalize(qrot(i.q, normalize(on + (A.n * .85 + B.n * .65 + C.n * .45 * ss(60., 12., dist) + F.n * .5 * fk) * bump + vec3f(.8, sgro, .35) * vec3f(rip, 1., rip))));
  let L = select(g.sun.xyz, sunAt(i.wp), i.wp.y > 0.);
  let v1 = vol(i.wp + n0 * 1.5); let v2 = vol(i.wp + n0 * 4.5);
  let ao = select((sat((v1.r - .5) * 8.) * .55 + sat((v2.r - .5) * 2.7) * .45) * vao, select(1., i.ao, mat == 6), air) * ss(.12, .6, hgt);
  let z = zone(i.wp);
  let E = sunE(i.wp.y, z) * shadow9(i.wp + n0 * .35);
  let ndl = sat(dot(N, L));
  let am = (amb(i.wp, N, v1.g, z) + side(i.wp, N, sat((v2.r - .5) * 2.7), z)) * ao;
  let dl = E * ndl * (.10 + mix(vec3f(.33), ca, ss(.1, .45, dot(n0, L))) * 2.5);
  var c = alb * (dl + am) + emi + alb * flu * dot(dl + am, vec3f(.1, .5, .5));
  let H = normalize(V + L);
  c += E * (.25 + ca) * pow(sat(dot(N, H)), mix(10., 70., gloss)) * gloss * ndl * 1.8;
  c += (amb(i.wp, reflect(-V, N), v1.g, z) + side(i.wp, reflect(-V, N), sat((v2.r - .5) * 2.7), z)) * ao * (.08 + gloss) * .6 * pow(1. - sat(dot(N, V)), 2.5);
  return fin(fog(c, i.wp, z));
}
`;

// ---------------------------------------------------------------- leaves (kelp, grasses, ground cover)
const W_LEAF = S_B + /*wgsl*/`
override ROWS: f32 = 7.;
override FAR: f32 = 150.;
struct LI { @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f };
struct LO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f,
  @location(3) @interpolate(flat) col: vec3f, @location(4) @interpolate(flat) pr: vec4f,
  @location(5) @interpolate(flat) sd: vec2f, @location(6) @interpolate(flat) spc: vec3f };
fn sway(p: vec2f, h: f32, t: f32) -> vec2f {
  let ph = dot(p, vec2f(.031, .017));
  let a = .024 * pow(max(h, 0.), 1.25);
  return a * (vec2f(sin(t * .5 + ph + h * .09), cos(t * .37 + ph * 1.3 + h * .07)) + .35 * vec2f(sin(t * 1.3 + ph * 3. + h * .3), cos(t * 1.1 + ph * 2. + h * .23)));
}
fn shape2(v: f32) -> f32 { return sin(3.14159 * sat(v)); }
fn pal(h: f32) -> vec3f {
  if (h < .3) { return vec3f(1., .62, .08); }
  if (h < .6) { return vec3f(.12, 1., .22); }
  if (h < .8) { return vec3f(.2, .85, 1.); }
  return vec3f(1., .3, .8);
}
@vertex fn vs(@builtin(vertex_index) vi: u32, i: LI) -> LO {
  var o: LO;
  let u = f32(vi & 1u) * 2. - 1.; let v = sin(f32(vi >> 1u) / (ROWS - 1.) * 1.5708);
  let ty = i32(i.c.x * 255. + .5); let s1 = i.c.y; let s2 = i.c.z;
  let t = g.cam.w;
  let len = i.a.w; let hA = i.b.w;
  let cy = cos(i.b.x); let sy = sin(i.b.x); let ct = cos(i.b.y); let st = sin(i.b.y);
  let d = vec3f(st * cy, ct, st * sy); let pe = vec3f(ct * cy, -st, ct * sy); let sd = vec3f(-sy, 0., cy);
  // per type: x sparkle prob, y translucency, z iridescence, w emissive
  var col = vec3f(0.); var pr = vec4f(0.); var spc = vec3f(0.); var shp = vec2f(.75, .7); var wav = 1.; var fls = 1.;
  let hsel = hs(s1 * 13.7 + s2 * 71.3);
  switch ty {
    case 0 { col = mix(vec3f(.11, .125, .022), vec3f(.04, .10, .04), s1); col = mix(col, vec3f(.25, .17, .025), step(.72, s2)); pr = vec4f(.24, .9, 0., 0.); spc = pal(hsel * .72); shp = vec2f(.5, .32); wav = 1.9; }
    case 1 { col = vec3f(.10, .11, .035); pr = vec4f(0., .2, 0., 0.); shp = vec2f(.05, .1); wav = .3; fls = .3; }
    case 2 { col = mix(vec3f(.05, .20, .16), vec3f(.12, .26, .22), s1); col = mix(col, vec3f(.30, .14, .24), step(.85, s2)); pr = vec4f(.05, 1.0, .25, 0.); spc = vec3f(.6, 1., .9); shp = vec2f(.45, .35); wav = 2.2; }
    case 3 { col = mix(vec3f(.02, .05, .065), vec3f(.05, .03, .08), s1); col = mix(col, vec3f(.09, .03, .09), step(.8, s2)); pr = vec4f(.2, .85, .55, .02); spc = mix(vec3f(.5, .35, 1.), vec3f(.2, 1., .7), step(.6, hsel)); shp = vec2f(.7, .6); wav = 2.4; }
    case 4 { col = mix(vec3f(.30, .15, .02), vec3f(.42, .25, .04), s1); pr = vec4f(.2, 1., .1, 0.); spc = vec3f(1., .85, .5); shp = vec2f(.5, .4); wav = 1.8; }
    case 5 { col = mix(vec3f(.85, .05, .40), vec3f(.60, .10, .80), step(.7, s1)); col = mix(col, vec3f(.95, .25, .55), step(.75, s2)); pr = vec4f(.22, .8, 0., .30); spc = vec3f(1., .35, .8); shp = vec2f(.6, .6); fls = 2.; }
    case 6 { col = mix(vec3f(.80, .16, .16), vec3f(.92, .36, .42), s1); pr = vec4f(.06, 1., 0., .10); spc = vec3f(1., .5, .5); shp = vec2f(.4, .3); wav = 2.; }
    case 8 { col = mix(vec3f(.04, .30, .09), vec3f(.12, .40, .22), s1); col = mix(col, vec3f(.50, .10, .42), step(.88, s2)); pr = vec4f(.04, 1., .1, 0.); spc = vec3f(.6, 1., .7); shp = vec2f(.5, .4); wav = 1.2; }
    case 9 { col = mix(vec3f(.03, .20, .15), vec3f(.10, .10, .30), s1); pr = vec4f(.3, .9, .5, .06); spc = mix(vec3f(.4, .9, 1.), vec3f(1., .5, .9), step(.5, hsel)); shp = vec2f(.6, .5); wav = 2.; }
    case 10 { col = mix(vec3f(.90, .14, .52), vec3f(1., .55, .12), step(.6, s1)); col = mix(col, vec3f(.15, .75, 1.), step(.8, s1)); pr = vec4f(.3, 1., .2, .5); spc = col; shp = vec2f(.55, .45); wav = 1.6; }
    default { col = mix(vec3f(.05, .40, .36), vec3f(.10, .52, .58), s1); pr = vec4f(.1, .9, .2, .04); spc = vec3f(.3, 1., .9); shp = vec2f(.6, .5); }
  }
  pr.x = step(hs(s1 * 91.7 + s2 * 37.1 + i.b.x), pr.x);
  let k = (i.c.w - .3) * 2.0 + sin(t * (.8 + s1) * fls + s2 * 40. + hA * .25) * .10 * fls;
  let wph = v * (3. + 5. * s2) + s1 * 30. + t * 1.1;
  let wv = sin(wph) * .12 * wav;
  let kq = k * 1.7; let ka = select(kq, .06, abs(kq) < .06);
  let sK = sin(ka * v); let cK = cos(ka * v);
  let c = i.a.xyz + len * (d * (sK / ka) + pe * ((1. - cK) / ka + wv * v));
  let sl = sK + wv + cos(wph) * .10 * wav * v * (3. + 5. * s2);
  let N = normalize(pe * cK - d * sl); let T0 = normalize(d * cK + pe * sl);
  let tw = (s1 - .5) * 2.4 * v + sin(t * .9 + s2 * 20.) * .25 * v;
  let S = sd * cos(tw) + N * sin(tw); let N2 = N * cos(tw) - sd * sin(tw);
  let shape = pow(max(sin(3.14159 * pow(v, shp.x)), 0.), shp.y);
  let shp_ = g.res.x == 0.;
  let cd = distance(i.a.xyz, g.cam.xyz); let far = FAR * g.mis.z;
  let nearK = select(1. - ss(26., 40., cd), 0., shp_);
  let farK = select((1. - ss(far * .8, far, cd)) * ss(.6, 2.2, distance(c, g.cam.xyz)) * ss(len * 1.1 + .5, len * 2.2 + 1.2, distance(i.a.xyz + d * (len * .5), g.cam.xyz)), 1., shp_);
  let ruf = sin(v * 10. + s2 * 30. + t * .6) * i.b.z * .36 * u * shape2(v) * nearK;
  var p = c + S * (u * farK * select(i.b.z * .5 * shape, select(max(i.b.z * .5, .09) * shape, 0., ty == 1), shp_));
  p += N2 * ruf;
  let sw = sway(i.a.xz, hA + (p.y - i.a.y), t);
  p.x += sw.x; p.z += sw.y;
  o.cp = g.vp * vec4f(bend(p), 1.); o.wp = p; o.n = normalize(N2 + S * u * .55 - T0 * cos(v * 10. + s2 * 30. + t * .6) * u * .7 * nearK); o.uv = vec2f(u, v);
  o.col = hueR(col, g.wt.w * step(i.a.y, 0.)); o.pr = pr; o.sd = vec2f(s1, s2); o.spc = hueR(spc, g.wt.w * step(i.a.y, 0.));
  return o;
}
struct GO { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) col: vec3f };
@vertex fn vsGl(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> GO {
  var o: GO; let q = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; let t = g.cam.w;
  var p = a.xyz; let sw = sway(a.xz, a.w, t); p.x += sw.x; p.z += sw.y;
  p += .1 * vec3f(sin(t * .7 + b.x * 50.), sin(t * .9 + b.x * 70.), cos(t * .8 + b.x * 90.));
  let d = length(p - g.cam.xyz);
  let ar = p.y > 0.;
  if (d > select(120., 400., ar) || dot(p - g.cam.xyz, g.fwd.xyz) < -1.) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let tw = pow(.5 + .5 * sin(t * (.35 + .9 * hs(b.x)) + b.x * 100.), 4.);
  let sz = min(max(b.z, d * .0026), d * .0045);
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * sz;
  o.cp = g.vp * vec4f(bend(w), 1.); o.uv = q;
  let z = zone(p);
  let lit = select(.3 + 1.8 * shadow1(p) * sunE(p.y, z).g, 1.3, ar);
  let e = b.z / sz;
  o.col = pal(b.y) * (.12 + tw * 1.7) * lit * e * e * select(exp(-SIG.g * d), airT(g.cam.xyz, (p - g.cam.xyz) / d, d), ar) * ss(.4, 1.5, d) * 17.;
  return o;
}
@fragment fn fsGl(i: GO) -> @location(0) vec4f {
  let r = dot(i.uv, i.uv);
  return vec4f(min(i.col * exp(-r * 7.) * (1. - ss(.7, 1., r)), vec3f(10.)), 0.);
}
@fragment fn fs(i: LO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  let ca = caus2(i.wp, dist);
  var n = normalize(i.n); if (!ff) { n = -n; }
  let V = normalize(g.cam.xyz - i.wp); let L = select(g.sun.xyz, sunAt(i.wp), i.wp.y > 0.);
  let z = zone(i.wp);
  let lt = textureSample(tD, sR, vec2f(i.uv.x * .13 + i.sd.x * 3.7, i.uv.y * .8 + i.sd.y * 5.3));
  let vv = vol(i.wp + vec3f(0., .8, 0.));
  let E = sunE(i.wp.y, z) * shadow1(i.wp + L * .3);
  let ndl = dot(n, L);
  var alb = i.col * (.72 + .28 * ss(0., .25, abs(i.uv.x))) * mix(.5, 1.12, i.uv.y) * (1. - .45 * ss(30., 8., dist) * ss(.6, 1., sin(i.uv.y * 40. - abs(i.uv.x) * 7. + i.sd.x * 40.))) * (.58 + .42 * ss(0., .13, abs(i.uv.x))) * (.5 + 1.0 * lt.b) * (.65 + .7 * lt.a);
  let ndv = sat(dot(n, V));
  let ir = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.1 + i.sd.x * .22 + i.uv.y * .5 + .55));
  alb = mix(alb, alb * .5 + ir * vec3f(.15, .13, .30), i.pr.z * (1. - ndv) * .8);
  let tr = (max(-ndl, 0.) * .85 + .15) * i.pr.y;
  let trc = alb * mix(vec3f(1.), vec3f(1.5, 1.4, .75), sat(i.pr.y) * (1. - i.pr.z));
  let aov = select(sat((vv.r - .5) * 6.), 1., i.wp.y > 0.) * mix(.4, 1., i.uv.y);
  let am = (amb(i.wp, n, vv.g, z) + amb(i.wp, -n, vv.g, z) * i.pr.y * .55 * vec3f(1.1, 1.15, .7) + side(i.wp, n, sat((vv.r - .5) * 4.), z) * .6) * (.3 + .7 * aov);
  var c = E * (.06 + ca * 1.5) * (alb * max(ndl, 0.) + trc * tr) + alb * am;
  let H = normalize(V + L);
  c += E * (pow(sat(dot(n, H)), 40.) * (.45 + ir * i.pr.z * 2.) + pow(sat(dot(n, H)), 9.) * .07) + am * ir * i.pr.z * pow(1. - ndv, 3.) * 1.5;
  c += E * trc * i.pr.y * pow(sat(dot(-V, L)), 3.) * 1.2;
  c += alb * i.pr.w * (.5 + 3. * dot(am + E * .3, vec3f(.1, .5, .5)));
  // sparkle: whole-leaf glints that twinkle slowly
  let tw = pow(.5 + .5 * sin(g.cam.w * (.5 + i.sd.y * 1.4) + i.sd.x * 90.), 5.);
  let m = ss(.2, .0, abs(i.uv.y - (.35 + .45 * i.sd.y))) * (1. - i.uv.x * i.uv.x);
  let lit = .35 + E.g * 1.2;
  c += i.spc * i.pr.x * (.1 + tw) * m * lit * .6;
  return fin(fog(c, i.wp, z));
}
`;

// ---------------------------------------------------------------- fish + mantas
const W_ANIM = S_B + /*wgsl*/`
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f };
struct VO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) op: vec3f, @location(3) @interpolate(flat) sd: f32, @location(4) lt: f32 };
@vertex fn vsFish(i: VI) -> VO {
  var o: VO;
  let s = i.b.x; let h = vec3f(hs(s), hs(s + .37), hs(s + .71));
  let R = i.a.w; let t = g.cam.w;
  let ta = t * i.b.y + i.b.w * 6.3 + (h.x - .5) * (26. / R);
  let ph = i.b.w * 17.;
  let P = i.a.xyz + vec3f(R * cos(ta), 2.2 * sin(3. * ta + ph), R * .6 * sin(ta));
  let T = normalize(vec3f(-R * sin(ta), 6.6 * cos(3. * ta + ph), R * .6 * cos(ta))) * sign(i.b.y);
  let S = normalize(cross(vec3f(0., 1., 0.), T)); let Up = cross(T, S);
  let off = S * ((h.y - .5) * 5. + sin(t * .6 + s * 40.) * .5) + Up * ((h.z - .5) * 3.2 + cos(t * .5 + s * 31.) * .4);
  var l = i.p * i.b.z * (.75 + .5 * h.z);
  l.z += sin(t * 9. + s * 50. + l.x * 5.) * .22 * (.25 * i.b.z - l.x);
  let w = P + off + T * l.x + Up * l.y + S * l.z;
  o.cp = g.vp * vec4f(bend(w), 1.); o.wp = w; o.n = T * i.n.x + Up * i.n.y + S * i.n.z; o.op = i.p; o.sd = s;
  o.lt = shadow1(w);
  return o;
}
@fragment fn fsFish(i: VO) -> @location(0) vec4f {
  let n = normalize(i.n); let L = select(g.sun.xyz, sunAt(i.wp), i.wp.y > 0.); let V = normalize(g.cam.xyz - i.wp);
  let z = zone(i.wp); let vv = vol(i.wp);
  var alb = mix(vec3f(.50, .68, .80), vec3f(.10, .22, .40), ss(-.05, .2, i.op.y));
  alb = mix(alb, vec3f(.95, .8, .3), step(.86, fract(i.sd * 7.7)) * .6);
  let E = sunE(i.wp.y, z) * i.lt;
  var c = alb * (E * (.25 + .75 * sat(dot(n, L))) + amb(i.wp, n, vv.g, z) * 1.3);
  c += E * pow(sat(dot(n, normalize(V + L))), 24.) * 1.6 + vec3f(.3, .6, .7) * pow(1. - sat(dot(n, V)), 3.) * .25 * vv.g;
  if (i.wp.y > 0.) { c = c * .3 + mix(vec3f(1., .62, .2), vec3f(.35, .85, 1.), step(.5, fract(i.sd * 3.3))) * 2.4; }
  return fin(fog(c, i.wp, z));
}
@vertex fn vsManta(i: VI) -> VO {
  var o: VO;
  let t = g.cam.w; let R = i.a.w; let sz = i.b.z;
  let ta = t * i.b.y + i.b.x;
  let P = i.a.xyz + vec3f(R * cos(ta), 2.5 * sin(2. * ta + i.b.w), R * .75 * sin(ta));
  let T = normalize(vec3f(-R * sin(ta), 5. * cos(2. * ta + i.b.w) * 1., R * .75 * cos(ta))) * sign(i.b.y);
  var S = normalize(cross(vec3f(0., 1., 0.), T)); var Up = cross(T, S);
  let bank = -.28 * sign(i.b.y);
  let S2 = S * cos(bank) + Up * sin(bank); Up = Up * cos(bank) - S * sin(bank); S = S2;
  let u = i.n.w; let au = abs(u);
  let fp = t * 1.25 + i.b.w * 5. - au * 1.2;
  let amp = .36 * pow(au, 1.6);
  var l = i.p;
  l.y += amp * sin(fp) - .1 * sin(t * 1.25 + i.b.w * 5.);
  let tail = ss(-.5, -1.9, l.z) * step(au, .001);
  l.x += tail * sin(t * .8 + l.z * 2.) * .12;
  let sl = (.576 * pow(au, .6) * sin(fp) - .43 * pow(au, 1.6) * cos(fp)) * sign(u);
  let ln = normalize(vec3f(i.n.x - sl * i.n.y, i.n.y + sl * i.n.x, i.n.z));
  let w = P + (S * l.x + Up * l.y + T * l.z) * sz;
  o.cp = g.vp * vec4f(bend(w), 1.); o.wp = w; o.n = S * ln.x + Up * ln.y + T * ln.z; o.op = i.p; o.sd = i.b.w;
  o.lt = 1.;
  return o;
}
@fragment fn fsManta(i: VO) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  let ca = caus(i.wp, dist);
  let tx = textureSample(tD, sR, i.op.xz * .9 + i.sd);
  let n = normalize(i.n + (vec3f(tx.r, 0., tx.g) - vec3f(.5, 0., .5)) * .5); let L = select(g.sun.xyz, sunAt(i.wp), i.wp.y > 0.); let V = normalize(g.cam.xyz - i.wp);
  let z = zone(i.wp); let vv = vol(i.wp);
  let top = ss(-.2, .25, normalize(i.n).y);
  let au = abs(i.op.x);
  let gill = ss(.25, .0, abs(au - .13) * 8.) * ss(.04, .12, i.op.z) * ss(.34, .26, i.op.z) * ss(.2, .8, sin(i.op.z * 110.));
  var belly = vec3f(.13, .17, .21) * (.6 + .6 * tx.b) * (1. - .7 * gill);
  belly = mix(belly, vec3f(.05, .08, .11), sat(ss(.45, .9, au + tx.a * .35) + ss(-.1, -.4, i.op.z + tx.b * .2) * .7));
  var back = vec3f(.04, .065, .10) + vec3f(.10, .16, .2) * ss(.5, .75, tx.a);
  back = mix(back, vec3f(.36, .46, .52), ss(.25, .0, abs(au - .26) * 3.5 + abs(i.op.z - .12) * 5.) * .8);
  var alb = mix(belly, back, top);
  let E = sunE(i.wp.y, z) * shadow4(i.wp + n * .3);
  let ndv = sat(dot(n, V));
  let ir = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.1 + tx.a * 1.5 + .55));
  let fillN = vec3f(n.x, abs(n.y) * .55 + .25, n.z);
  var c = alb * (E * sat(dot(n, L)) * (.3 + ca) + amb(i.wp, fillN, vv.g, z) * 1.1 + side(i.wp, n, 1., z) * .8);
  c += ir * vec3f(.35, .16, .6) * (.07 + .22 * tx.b) * (.4 + E.g * .2 * ca.g) * (1. - top * .3);
  c += E * pow(sat(dot(n, normalize(V + L))), 30.) * .5 * (.3 + ca);
  let sky = amb(i.wp, vec3f(0., 1., 0.), vv.g, z);
  c += alb * sky * ca * .45 * (1. - top) + sky * pow(1. - ndv, 3.) * .35;
  // sky rays carry a field of stars on their backs
  if (i.wp.y > 0.) { c += mix(vec3f(.3, .75, 1.), vec3f(1., .5, .9), tx.b) * (pow(tx.a, 6.) * 5. * top + pow(1. - ndv, 2.5) * .5); }
  return fin(fog(c, i.wp, z));
}
`;

// ---------------------------------------------------------------- water surface seen from below
const W_SURF = () => S_B + LAND_FN + S_SKY + /*wgsl*/`
struct VO { @builtin(position) cp: vec4f, @location(0) wp: vec3f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  var o: VO;
  let p = vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.;
  o.wp = vec3f(g.cam.x + p.x * 900., 0., g.cam.z + p.y * 900.);
  o.cp = g.vp * vec4f(o.wp, 1.);
  return o;
}
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let v = i.wp - g.cam.xyz; let d = length(v); let V = v / d;
  let ay = max(g.cam.y, 0.);
  let fl = select(ss(260., 60., d), ss(150. + ay * 4., 25. + ay, d), g.cam.y > 0.);
  let s = (textureSample(tW, sR, i.wp.xz / 13.).ba + textureSample(tW, sR, i.wp.zx / 4.7 + .2).ba * .7 + textureSample(tW, sR, i.wp.xz / 37. + .6).ba * .8) * fl;
  let sw = textureSample(tW, sR, i.wp.zx / 211. + vec2f(.3, g.cam.w * .002)).ba;
  if (g.cam.y > 0.) { return fin(fogD(seaTop(i.wp, s, sw), i.wp, dayK(g.sa.y))); }
  let n = normalize(vec3f(-s.x * .8, -1., -s.y * .8));
  let ci = sat(dot(V, -n));
  let k = 1. - 1.769 * (1. - ci * ci);
  let win = ss(0., .22, k);
  let rr = refract(V, n, 1.33);
  let sd = max(dot(rr, g.sun.xyz), 0.);
  let fr = pow(1. - sqrt(max(k, 0.)), 5.);
  let sky = (vec3f(.30, .78, 1.) * g.wt.rgb * 1.3 * clamp(1. + 3.8 * (s.x * .6 - s.y * .8), .25, 3.) + vec3f(1., .95, .85) * (pow(sd, 60.) * 1.3 + pow(sd, 500.) * 12.)) * (1. - fr);
  let z = zone(i.wp);
  let R = reflect(V, n);
  let refl = fogIn(i.wp, R, 300., z, g.sun.xyz) * 1.15;
  let c = mix(refl, sky, win);
  return fin(fog(c, i.wp, z));
}
// behind everything. Under water: where no terrain is drawn (it stops at ~240 m) the water looks as it does at that
// distance. Above it: the sky, and the planet itself as a smooth ball behind the terrain, whose far rings are coarse.
@vertex fn vsB(@builtin(vertex_index) i: u32) -> VO {
  var o: VO;
  let p = vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.;
  o.wp = g.fwd.xyz + g.right.xyz * (p.x * g.right.w) + g.up.xyz * (p.y * g.up.w);
  o.cp = vec4f(p, 1e-7, 1.);
  return o;
}
@fragment fn fsB(i: VO) -> @location(0) vec4f {
  let rd = normalize(i.wp);
  if (g.cam.y > 0.) {
    let R = g.pl.x; let r0 = R + g.cam.y; let dm = r0 * length(rd.xz);
    if (rd.y < 0. && dm < R) {
      let t = -r0 * rd.y - sqrt(R * R - dm * dm); let T = exp(-airTau(rd.y, t));
      let nu = toSpace((vec3f(0., r0, 0.) + rd * t) / R); let rs = toSpace(rd); let dk = dayK(dot(nu, g.pl2.xyz));
      let pc = planetC(nu, rs, R, u32(g.pl.y), g.pl.z, g.pl2.w, i32(g.pl.w), g.pl2.xyz, 0., 0.) * T + hazeL(rd, dk) * (1. - T);
      return fin(bodies(rs, pc, 2. * g.up.w * g.res.w, t));
    }
    return fin(sky(g.cam.y, rd, true));
  }
  let p = g.cam.xyz + rd * 240.;
  return fin(fog(vec3f(0.), p, zone(p)));
}
`;

// ---------------------------------------------------------------- the sky: baked nebula, stars, a ringed giant, the bodies you can fly to
// (directions here are in the fixed frame of space; `sky` takes one in the camera's frame)
const S_SKY = /*wgsl*/`
fn h3(p: vec3f) -> vec3f { var q = fract(p * vec3f(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
fn vN(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i).x, h3(i + vec3f(1., 0., 0.)).x, u.x), mix(h3(i + vec3f(0., 1., 0.)).x, h3(i + vec3f(1., 1., 0.)).x, u.x), u.y),
             mix(mix(h3(i + vec3f(0., 0., 1.)).x, h3(i + vec3f(1., 0., 1.)).x, u.x), mix(h3(i + vec3f(0., 1., 1.)).x, h3(i + vec3f(1., 1., 1.)).x, u.x), u.y), u.z);
}
fn stars(rd: vec3f, N: f32, px: f32) -> vec3f {
  let p = rd * N; let i = floor(p); let h = h3(i); let k = h3(i + 7.3);
  let dl = p - i - (.25 + .5 * h);
  let r = min(N * px * .95, .17);
  let m = exp(-dot(dl, dl) / (r * r));
  let lum = pow(k.x, 40.) * 45. + pow(k.x, 14.) * 2.5 + .012;
  let tw = .55 + .45 * sin(g.cam.w * (1.2 + 4. * k.y) + k.z * 60.);
  return mix(vec3f(1., .72, .5), vec3f(.6, .8, 1.), k.y) * (lum * m * tw);
}
fn ringA(r: f32) -> f32 { return ss(1.32, 1.38, r) * ss(2.4, 2.3, r) * (.3 + .7 * (.5 + .5 * sin(r * 43.)) * (.55 + .45 * sin(r * 13. + 1.))) * (1. - .85 * ss(.035, .0, abs(r - 1.86))); }
// sv: how much shows of the bright stars, of the dense faint field and of the nebula
fn space(rd: vec3f, full: bool, sv: vec3f) -> vec3f {
  let px = 2. * g.up.w * g.res.w;
  var c = textureSampleLevel(tN, sC, rd, 0.).rgb * sv.z;
  if (full) {
    c += (stars(rd, 34., px) + stars(rd.zxy, 85., px) * .8) * sv.x;
    if (sv.y > .001) { c += stars(rd.yzx, 170., px) * sv.y * .22; }
  }
  return c;
}
// ---- the bodies: every sun, planet, moon and remnant near enough to matter, from the list in the uniforms
// (g.bd, four vec4 each: place from the camera and radius; kind, seed, palette or colour, ring or beams; height of the
// relief, sea level; where its light comes from). Kinds: 1 sun, 2 planet, 3 moon, 4 supernova shell, 5 only the ring
// (of the planet the camera is on). Planets are coloured by the same formula their ground is made from.
const BAX = vec3f(.3162, .9487, 0.);
const STC = array<vec3f, 4>(vec3f(1., .70, .36), vec3f(.42, .66, 1.), vec3f(1., .30, .10), vec3f(.85, .92, 1.));
fn sunS(n: vec3f, rd: vec3f, k: i32) -> vec3f {
  let t = g.cam.w; let f = select(1., .35, k == 2);
  let gr = vN(n * 9. * f + t * .12) * .6 + vN(n * 27. * f - t * .17) * .4;
  return STC[k] * (1.6 + 5. * gr * gr) * (.35 + .65 * sat(dot(n, -rd))) + vec3f(3.) * pow(gr, 6.) * select(1., .3, k == 2);
}
fn moonS(n: vec3f, col: vec3f, L: vec3f) -> vec3f {
  let cr = vN(n * 6.) * .6 + vN(n * 17.) * .4;
  return col * (.5 + .7 * cr - .4 * ss(.56, .68, vN(n * 11. + 5.))) * (ss(-.08, .3, dot(n, L)) * 1.6 + .012);
}
fn cloudK(n: vec3f) -> f32 { let w = vN(n * 7. + 2.); return ss(.5, .74, vN(n * 5. + vec3f(g.cam.w * .004, 0., 0.) + w) * .6 + vN(n * 14. + g.cam.w * .006) * .4) * .85; }
// a planet seen as a ball: n its surface normal (in space), rs how much of the sun its ring hides there
fn planetC(n: vec3f, rd: vec3f, R: f32, sd: u32, amp: f32, sea: f32, pi: i32, L: vec3f, rs: f32, air: f32) -> vec3f {
  let h = landP(vec2f(atan2(n.x, n.y), asin(clamp(n.z, -1., 1.))) * R, R, sd, amp, sea);
  let e = vN(n * 40.); let b = pi * 9; let lit = ss(-.12, .35, dot(n, L)) * (1. - .7 * rs);
  var c = landC(h, .9 - .3 * ss(60., 260., h) * e, .5, e, vN(n * 9. + 3.), pi) * (lit * 1.5 + .012);
  if (h < 0.) { c = PALS[b + 6] * (3.2 * lit + .03 + select(0., 2.5, pi == 4)) + SUNA * pow(sat(dot(reflect(rd, n), L)), 60.) * lit * .8; }
  if (pi == 4) { c += vec3f(1.5, .35, .05) * ss(.04, .0, abs(vN(n * 13.) - .5)) * (1.1 - lit) * step(0., h); }
  c = mix(c, vec3f(.92, .93, 1.) * (lit * 1.5 + .03), cloudK(n) * select(1., .25, pi == 4));
  return c + PALS[b + 8] * pow(1. - sat(dot(n, -rd)), 3.) * (.1 + lit) * 1.3 * air;
}
// c0: what is behind; nothing further than tmax is drawn
fn bodies(rd: vec3f, c0: vec3f, px: f32, tmax: f32) -> vec3f {
  var c = c0; var bt = tmax; var bi = -1; var ba = 0.; let n = i32(g.bn.x); let t = g.cam.w;
  for (var i = 0; i < n; i++) {
    let P = g.bd[i * 4]; let Q = g.bd[i * 4 + 1]; let ty = i32(Q.x);
    let b = dot(P.xyz, rd);
    if (ty > 3 || (b < 0. && dot(P.xyz, P.xyz) > P.w * P.w)) { continue; }
    let dm = length(cross(P.xyz, rd));
    if (ty == 1 && b > 0.) {
      // a sun's corona; from far away a steady point of light to steer by
      let col = STC[i32(Q.z)];
      c += col * (exp(-max(dm - P.w, 0.) / (P.w * .3)) * .9 + pow(P.w / max(dm, P.w), 2.5) * .16 + exp(-pow(dm / (b * px * 1.8), 2.)) * 3. * ss(3., .8, P.w / (b * px)));
      if (Q.w > .5) {
        // a white dwarf sweeps two beams around
        let ax = normalize(vec3f(sin(t * .9) * .5, 1., cos(t * .9) * .5)); let cr = cross(rd, ax); let cl = max(length(cr), 1e-4);
        let s = dot(cross(P.xyz, rd), cr) / (cl * cl);
        c += col * exp(-abs(dot(P.xyz, cr)) / cl / (P.w * 1.2)) * exp(-abs(s) / (P.w * 70.)) * step(0., dot(P.xyz + ax * s, rd)) * 1.6;
      }
    }
    if (dm < P.w + px * max(b, 0.)) {
      let tt = b - sqrt(max(P.w * P.w - dm * dm, 0.));
      if (tt < bt) { bt = tt; bi = i; ba = sat((P.w - dm) / (max(b, 1e-3) * px) + .5); }
    }
  }
  if (bi >= 0) {
    let P = g.bd[bi * 4]; let Q = g.bd[bi * 4 + 1]; let S = g.bd[bi * 4 + 2]; let L = g.bd[bi * 4 + 3].xyz; let ty = i32(Q.x);
    let p = rd * max(bt, 0.) - P.xyz; let nr = normalize(p); var bc = vec3f(0.);
    if (ty == 1) { bc = sunS(nr, rd, i32(Q.z)); }
    else if (ty == 3) { bc = moonS(nr, mix(vec3f(.62, .58, .66), vec3f(.55, .8, .85), fract(Q.y * .37)), L); }
    else {
      var rs = 0.;
      if (Q.w > .5) { let sr = -dot(p, BAX) / dot(L, BAX); if (sr > 0.) { rs = ringA(length(p + L * sr) / P.w); } }
      bc = planetC(nr, rd, P.w, u32(Q.y), S.x, S.y, i32(Q.z), L, rs, 1.);
    }
    c = mix(c, bc, ba);
  }
  for (var i = 0; i < n; i++) {
    let P = g.bd[i * 4]; let Q = g.bd[i * 4 + 1]; let ty = i32(Q.x);
    if ((ty == 2 || ty == 5) && Q.w > .5) {
      // a ring, in the planet's shadow on the far side
      let dn = dot(rd, BAX); let tr = dot(P.xyz, BAX) / dn;
      if (tr > 0. && tr < bt) {
        let q = rd * tr - P.xyz; let r = length(q) / P.w;
        if (r < 2.5) {
          let L = g.bd[i * 4 + 3].xyz; let qs = dot(q, L); let b = i32(Q.z) * 9;
          let sh = select(1., ss(P.w * .93, P.w * 1.07, length(q - L * qs)), qs < 0.);
          c = mix(c, mix(PALS[b + 5], PALS[b + 7], ss(1.4, 2.3, r)) * (.06 + sh) * .7, ringA(r) * (.55 + .35 * sin(r * 97.)) * ss(2.4, 2.2, r) * ss(0., .04, abs(dn)));
        }
      }
    }
    if (ty == 4) {
      // what a supernova left: a shell of glowing filaments, hollow, that can be flown into
      let b = dot(P.xyz, rd); let dm = length(cross(P.xyz, rd));
      if (dm < P.w) {
        let hc = sqrt(P.w * P.w - dm * dm); let t0 = max(b - hc, 0.); let t1 = min(b + hc, bt);
        if (t1 > t0) {
          let dt = (t1 - t0) / 12.; var acc = vec3f(0.);
          for (var k = 0; k < 12; k++) {
            let q = (rd * (t0 + (f32(k) + .5) * dt) - P.xyz) / P.w; let r = length(q); let d = q / max(r, 1e-4);
            let f = vN(d * 4. + Q.y); let f2 = vN(d * vec3f(9., 30., 9.) + 5. + f * 3.); let f3 = vN(d * 70. + f * 4.);
            let sh = exp(-pow((r - .8 - .1 * f) / .035, 2.)) * pow(f2, 3.) * (2. + 6. * pow(f3, 4.)) + exp(-pow((r - .55) / .2, 2.)) * .03 * f + exp(-r * r / .012) * .5;
            acc += mix(mix(vec3f(.08, .70, .85), vec3f(.95, .16, .50), ss(.35, .65, f)), vec3f(1., .80, .45), ss(.7, .95, f3) * .8) * sh;
          }
          c += acc * dt / P.w * 4.5;
        }
      }
    }
  }
  return c;
}
// transmittance of all the air along a ray that leaves height y0 at elevation ry
fn skyT(y0: f32, ry: f32) -> f32 {
  if (g.pl.x < 1. || y0 > 30. * g.pl.x) { return 1.; }
  let r0 = g.pl.x + max(y0, 0.); let sh = shell(r0, ry, 1600.); let t0 = max(sh.x, 0.);
  if (sh.y <= t0) { return 1.; }
  let dt = (sh.y - t0) / 12.; var s = 0.;
  for (var i = 0; i < 12; i++) {
    let t = t0 + (f32(i) + .5) * dt; let h = max(sqrt(r0 * r0 + 2. * r0 * ry * t + t * t) - g.pl.x, 0.);
    s += .0032 * exp(-h / 75.) + .0069 * exp(-h / 160.);
  }
  return exp(-s * dt);
}
// what is seen from height y0 along rd (camera frame): space through the air, and the glow of the air. Higher up the
// nebula sinks into black and a dense field of faint stars comes out; at night the stars are out from the ground.
fn sky(y0: f32, rd: vec3f, full: bool) -> vec3f {
  let T = skyT(y0, rd.y); let dk = dayK(g.sa.y); let sv = mix(T, pow(T, 6.), dk); let rs = toSpace(rd);
  let sp = bodies(rs, space(rs, full, vec3f(sv, sv * max(ss(450., 2600., y0), .5 * (1. - dk)), mix(1., .3, ss(700., 4000., y0)))), 2. * g.up.w * g.res.w, 1e30);
  return sp * T + hazeL(rd, dk) * (1. - T);
}
// the sea and every lake seen from above: the sky mirrored in dark water. s, sw: wave slopes sampled by the caller
fn seaTop(wp: vec3f, s: vec2f, sw: vec2f) -> vec3f {
  let V = normalize(wp - g.cam.xyz); let L = sunAt(wp); let dk = dayK(L.y);
  let nu = normalize(vec3f(-s.x * .5 - sw.x * .16, 1., -s.y * .5 - sw.y * .16));
  var R = reflect(V, nu); R.y = abs(R.y) + .02; R = normalize(R);
  let fr = .05 + .95 * pow(1. - sat(dot(-V, nu)), 4.);
  let pb = i32(g.pl.w) * 9;
  let body = (PALS[pb + 6] + PALS[pb + 6] * 4. * sat(s.x * .5 + s.y * .4 + .3) * .12) * (.04 + .96 * dk + select(0., 3., pb == 36));
  let gl = max(dot(R, L), 0.);
  return mix(body, sky(0., R, false), fr) + SUNA * dk * (pow(gl, 220.) * 2.2 + pow(gl, 30.) * .12) * (.3 + fr);
}
`;

// ---------------------------------------------------------------- the land
// Height of the ground at a flat point (below 0: a lake, or the sea at the origin). Value noise on a lattice that wraps
// after PER = 2 pi g.pl.x in x and in z, so flying once around the planet comes back to the same place. landH in world.js
// is the same formula with the same integer hash, for the camera.
const LAND_FN = /*wgsl*/`
fn lh(ix: i32, iz: i32, n: i32, sd: u32) -> f32 {
  var h = u32(((ix % n) + n) % n) * 374761393u + u32(((iz % n) + n) % n) * 668265263u + sd * 2246822519u;
  h = (h ^ (h >> 13u)) * 1274126177u; h = h ^ (h >> 16u);
  return f32(h) * 2.3283064e-10;
}
fn pn(p: vec2f, n: i32, sd: u32) -> f32 {
  let q = p * f32(n); let i = floor(q); let f = q - i; let u = f * f * (3. - 2. * f); let x = i32(i.x); let z = i32(i.y);
  return mix(mix(lh(x, z, n, sd), lh(x + 1, z, n, sd), u.x), mix(lh(x, z + 1, n, sd), lh(x + 1, z + 1, n, sd), u.x), u.y);
}
fn pf(p: vec2f, n0: i32, oct: i32, sd: u32) -> f32 {
  var a = .5; var s = 0.; var n = n0;
  for (var i = 0; i < oct; i++) { s += a * pn(p, n, sd + u32(i)); n *= 2; a *= .5; }
  return s / (1. - 2. * a);
}
// a planet of radius R: seed sd, relief amp times as high as at home, the share sea of its range under water. The
// lattice has a whole number of cells around the planet, as many as keep the features the size they are at home.
fn landP(xz: vec2f, R: f32, sd: u32, amp: f32, sea: f32) -> f32 {
  let p = xz / (6.2831853 * R); let k = R / 8000.;
  let n = pf(p, i32(floor(46. * k + .5)), 5, sd + 1u); let rg = 1. - abs(2. * pf(p, i32(floor(120. * k + .5)), 4, sd + 9u) - 1.);
  let h = ((n - sea) * 560. + rg * rg * 200. * ss(.46, .7, n)) * amp + (pf(p, i32(floor(1900. * k + .5)), 3, sd + 17u) - .5) * 16. * ss(.42, .52, n);
  let r = length(xz);
  return mix(-30., mix(4., h, ss(172., 950., r)), ss(150., 170., r));
}
fn landH(xz: vec2f) -> f32 { return landP(xz, g.pl.x, u32(g.pl.y), g.pl.z, g.pl2.w); }
// the colour of the ground: sand at the water, meadow on gentle ground, bare rock where it is steep, snow on the
// heights. hg, big, big2: fine and broad mottling (0-1)
fn landC(h: f32, up: f32, hg: f32, big: f32, big2: f32, pi: i32) -> vec3f {
  let b = pi * 9; let hh = h + (big - .5) * 90.;
  var alb = mix(PALS[b], PALS[b + 1], big2) * (.5 + hg);
  alb = mix(alb, mix(PALS[b + 2], PALS[b + 3], ss(.3, .7, big2)) * (.5 + hg), ss(.74, .9, up) * ss(250., 130., hh) * .93);
  alb = mix(alb, PALS[b + 4] * (.6 + .6 * hg), ss(6., 1.2, h) * ss(.5, .8, up));
  return mix(alb, PALS[b + 5], ss(240., 320., hh) * ss(.45, .75, up));
}
`;
// Nine square grids of 64 x 64 cells centred on the camera, each with cells twice the size of the last (2 m to 512 m)
// and with a hole where the finer one lies. No vertex buffer: a vertex is its index. Instance = level.
const W_LAND = () => S_B + LAND_FN + S_SKY + /*wgsl*/`
struct LO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) h: f32 };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) k: u32) -> LO {
  var o: LO;
  // each level snaps to its own double cell, so its vertices stay where they are as the camera moves
  let s = 2. * exp2(f32(k)); let ij = vec2i(i32(vi % 65u), i32(vi / 65u));
  let p = floor(g.cam.xz / (2. * s)) * 2. * s + vec2f(ij - 32) * s;
  var h = landH(p);
  // the outer edge meets a ring with half as many vertices: the odd ones take the mean of their neighbours (no cracks)
  if ((ij.x == 0 || ij.x == 64) && (ij.y & 1) == 1) { h = .5 * (landH(p - vec2f(0., s)) + landH(p + vec2f(0., s))); }
  if ((ij.y == 0 || ij.y == 64) && (ij.x & 1) == 1) { h = .5 * (landH(p - vec2f(s, 0.)) + landH(p + vec2f(s, 0.))); }
  o.n = normalize(vec3f(landH(p - vec2f(s, 0.)) - landH(p + vec2f(s, 0.)), 2. * s, landH(p - vec2f(0., s)) - landH(p + vec2f(0., s))));
  o.wp = vec3f(p.x, max(h, 0.), p.y); o.h = h;
  let d = p - g.cam.xz; let q = g.cam.xz + d * min(1., 1.5 * g.pl.x / max(length(d), 1.));
  o.cp = g.vp * vec4f(bend(vec3f(q.x, o.wp.y, q.y)), 1.);
  return o;
}
@fragment fn fs(i: LO) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  let fl = ss(150. + g.cam.y * 4., 25. + g.cam.y, dist);
  let s = (textureSample(tW, sR, i.wp.xz / 13.).ba + textureSample(tW, sR, i.wp.zx / 4.7 + .2).ba * .7 + textureSample(tW, sR, i.wp.xz / 37. + .6).ba * .8) * fl;
  let sw = textureSample(tW, sR, i.wp.zx / 211. + vec2f(.3, g.cam.w * .002)).ba;
  let A = textureSample(tD, sR, i.wp.xz * .1); let B = textureSample(tD, sR, i.wp.xz * .43);
  let big = textureSample(tD, sR, i.wp.xz * .013).a; let big2 = textureSample(tD, sR, i.wp.zx * .0031 + .37).a;
  let L = sunAt(i.wp); let dk = dayK(L.y);
  // sand at the water, meadow on gentle ground, bare rock where it is steep, snow on the heights
  let far = ss(45., 170., dist);
  let n = normalize(i.n + (vec3f(A.r - .5, 0., A.g - .5) * 1.1 + vec3f(B.r - .5, 0., B.g - .5) * .7 * ss(60., 10., dist)) * (1. - far));
  // beyond a kilometre the grid is coarse: there the height is worked out again for each pixel, so coasts and snow
  // lines stay sharp all the way to the view from space
  var h = i.h;
  if (dist > 1200.) { h = mix(h, landH(i.wp.xz), ss(1200., 2500., dist)); }
  let hg = mix(A.b * .6 + B.b * .4, .36 + big * .3, far); let up = normalize(i.n).y; let pi = i32(g.pl.w);
  var alb = landC(h, up, hg, big, big2, pi) * (.88 + .24 * hs(floor(h * .12 + big * 4.)) * (1. - far) * (1. - ss(.6, .8, up))) * mix(.7, 1.2, ss(-10., 160., h - (big - .5) * 70.));
  // heather in speckles on the meadows
  alb = mix(alb, PALS[pi * 9 + 2].brg * 1.2 * (.5 + hg), ss(.58, .8, B.a * .55 + A.a * .45) * ss(.42, .6, big) * .5 * ss(.74, .9, up) * ss(250., 130., h));
  // by night the land keeps a little of the nebula's light
  var c = alb * (SUNA * dk * sat(dot(n, L)) * 1.15 + ambA(vec3f(0.), n) * dk * .7 + vec3f(.05, .04, .09) * (1. - dk));
  if (pi == 4) {
    let fz = ss(.05, .0, abs(B.a - .5 + (A.a - .5) * .5)) * ss(.35, .6, big) + ss(.03, .0, abs(big2 - .5)) * .6;
    c += vec3f(1.6, .38, .05) * fz * (.5 + .5 * sin(g.cam.w * .6 + big * 20.)) * (1.2 - .7 * dk) * ss(900., 150., dist) + vec3f(.5, .1, .02) * ss(.03, .0, abs(big2 - .5)) * (1. - dk);
  }
  if (h < .5) {
    // water: pale shallows at the shore, a wash of the sky's colour, bluer seen from high up
    let w = seaTop(i.wp, s, sw) + (PALS[pi * 9 + 6] * 2. * ss(-5., 0., h) + PALS[pi * 9 + 7] * .06 + PALS[pi * 9 + 6] * 1.8 * ss(800., 8000., g.cam.y)) * dk;
    c = mix(c, w, ss(.5, -.5, h));
  }
  if (g.cam.y > 2500.) {
    // from up here: cloud drifting over the planet (the same cloud the planet wears when seen as a ball)
    let d = i.wp.xz - g.cam.xz; let sl = max(length(d), 1e-3); let a = sl / g.pl.x;
    let nu = toSpace(vec3f(d.x / sl * sin(a), cos(a), d.y / sl * sin(a)));
    c = mix(c, vec3f(.92, .93, 1.) * (dk * 1.5 + .04), cloudK(nu) * ss(2500., 9000., g.cam.y));
  }
  return fin(fogD(c, i.wp, dk));
}
`;

// ---------------------------------------------------------------- sprites: bubbles (alpha) and drifting particles (additive)
const W_SPR = S_B + /*wgsl*/`
struct VO { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) pr: vec4f, @location(2) wp: vec3f };
fn quad(i: u32) -> vec2f { return vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.; }
@vertex fn vsBub(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w;
  let life = fract(t * b.y / b.z + b.x);
  let h = life * b.z;
  var p = a.xyz + vec3f(0., h, 0.);
  let wob = b.w * (.3 + h * .035);
  p.x += sin(t * 1.7 + b.x * 50. + h * .6) * wob + sin(h * .13 + b.x * 9.) * b.w * 2.;
  p.z += cos(t * 1.3 + b.x * 33. + h * .5) * wob + cos(h * .11 + b.x * 7.) * b.w * 2.;
  let sz = a.w * (.55 + .7 * life) * ss(0., .03, life) * ss(0., -1.2, p.y);
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * sz;
  o.cp = g.vp * vec4f(bend(w), 1.); o.uv = q; o.wp = p;
  o.pr = vec4f(b.x, sz, shadow1(p), 0.);
  return o;
}
@fragment fn fsBub(i: VO) -> @location(0) vec4f {
  let t = g.cam.w;
  let an = atan2(i.uv.y, i.uv.x + 1e-4);
  let big = ss(.04, .22, i.pr.y);
  let r = length(i.uv) / (.9 + big * .05 * sin(an * 3. + t * 5. + i.pr.x * 40.) + big * .02 * sin(an * 5. - t * 7.));
  let aa = fwidth(r) * 1.5;
  let disc = 1. - ss(1. - aa, 1., r);
  let rim = ss(.55, .98, r);
  let hl = ss(.34, .0, length(i.uv - vec2f(-.36, .42))) + .5 * ss(.2, .0, length(i.uv - vec2f(.4, -.42)));
  let z = zone(i.wp);
  let E = sunE(i.wp.y, z) * (.25 + .75 * i.pr.z);
  let hi = fogIn(i.wp, vec3f(0., 1., 0.), 80., z, g.sun.xyz) * 1.5;
  let lo = fogIn(i.wp, vec3f(0., -1., 0.), 80., z, g.sun.xyz);
  var c = mix(lo, hi, ss(-.5, .8, i.uv.y + rim * .4)) * (.5 + 1.2 * rim) + E * hl * 1.6;
  var al = disc * sat(.03 + rim * rim * rim * .9 + hl);
  let v = i.wp - g.cam.xyz; let d = length(v);
  let T = exp(-SIG.g * d) * ss(1.2, 3., d);
  c = c * T + fogIn(g.cam.xyz, v / d, d, z, g.sun.xyz) * (1. - T);
  al *= mix(.35, 1., T);
  return vec4f(min(max(c * al, vec3f(0.)), vec3f(20.)), al);
}
@vertex fn vsSnow(@builtin(vertex_index) vi: u32, @location(0) a: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w;
  let ar = g.cam.y > 0.;
  let B = select(44., 130., ar);
  var p = a.xyz * B + vec3f(t * .22, t * .05, t * .13) + .5 * vec3f(sin(t * .3 + a.x * 60.), sin(t * .23 + a.y * 50.), cos(t * .27 + a.z * 70.));
  p = g.cam.xyz + (fract((p - g.cam.xyz) / B + .5) - .5) * B;
  let d = length(p - g.cam.xyz);
  let sz = (.012 + .045 * a.w * a.w * a.w) * select(1., 1.6, ar);
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * max(sz, d * .0011);
  o.cp = g.vp * vec4f(bend(w), 1.); o.uv = q; o.wp = p;
  let fade = ss(B * .5, B * .32, d) * ss(.6, 2.5, d) * min(1., sz / (d * .0011)) * select(ss(-.3, -1.5, p.y), ss(430., 640., p.y), ar);
  let tw = .6 + .4 * sin(t * (1. + a.w * 2.) + a.x * 100.);
  o.pr = vec4f(fade * tw * select(1., .12 + 2.5 * pow(a.w, 6.), ar), shadow1(p), a.w, d);
  return o;
}
@fragment fn fsSnow(i: VO) -> @location(0) vec4f {
  let r = length(i.uv);
  let m = ss(1., .2, r);
  let z = zone(i.wp);
  var c = (sunE(i.wp.y, z) * i.pr.y * .8 + amb(i.wp, vec3f(0., 1., 0.), 1., z) * .3) * mix(vec3f(1.), vec3f(.7, 1., .9), i.pr.z) * exp(-SIG.g * i.pr.w);
  if (i.wp.y > 0.) { c = mix(vec3f(1., .75, .35), vec3f(.45, .85, 1.), step(.5, fract(i.pr.z * 7.))) * .8; }
  return vec4f(min(max(c * m * m * i.pr.x, vec3f(0.)), vec3f(8.)), 0.);
}
// aurora: three curtains winding around the sky above the islands (no buffers: all from the vertex index)
struct AO { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) s: f32, @location(2) wp: vec3f };
@vertex fn vsAur(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> AO {
  var o: AO; let k = f32(vi >> 1u) / 200.; let top = f32(vi & 1u); let s = f32(ii); let t = g.cam.w;
  let a = k * 4.8 + s * 2.3; let R = 300. + 95. * s + 55. * sin(a * 3. + t * .04 + s * 4.);
  var p = vec3f(cos(a) * R, 500. + 55. * s + 30. * sin(a * 2. + t * .07 + s), sin(a) * R);
  p.y += top * (130. + 50. * sin(a * 5. + s * 2.));
  p += top * 26. * vec3f(sin(a * 7. + t * .1), 0., cos(a * 6. - t * .08));
  o.cp = g.vp * vec4f(bend(p), 1.); o.uv = vec2f(k, top); o.s = s; o.wp = p;
  return o;
}
@fragment fn fsAur(i: AO) -> @location(0) vec4f {
  let t = g.cam.w; let x = i.uv.x * 200.; let v = i.uv.y;
  let st = pow(.5 + .5 * sin(x * 4.3 + sin(x * .6 + t * .4) * 3. + i.s * 9.), 2.) * .7 + .3 * (.5 + .5 * sin(x * 19. + t * 1.1 + v * 4.));
  let I = ss(0., .06, v) * pow(1. - v, 2.) * ss(0., .08, i.uv.x) * ss(1., .92, i.uv.x) * (.3 + st);
  let col = mix(vec3f(.12, 1., .5), vec3f(.55, .22, 1.), ss(.03, .65, v));
  return vec4f(col * I * .11 * ss(10., 70., length(i.wp - g.cam.xyz)), 0.);
}
`;

// ---------------------------------------------------------------- volumetric light shafts (half res)
const W_RAYS = S_G + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var sR: sampler;
@group(0) @binding(2) var sS: sampler_comparison;
@group(0) @binding(3) var tSh: texture_depth_2d;
@group(0) @binding(4) var tW: texture_2d<f32>;
@group(0) @binding(5) var tDp: texture_depth${AA > 1 ? '_multisampled' : ''}_2d;
@group(0) @binding(6) var tV: texture_3d<f32>;
@group(0) @binding(7) var sC: sampler;
@group(0) @binding(8) var tNz: texture_3d<f32>;
fn mist(p: vec3f) -> vec2f {
  let h = (p.y - 250.) / 230.;
  let q = p * .0042 + vec3f(g.cam.w * .0017, 0., g.cam.w * .0011);
  let n2 = textureSampleLevel(tNz, sR, q * 3.3 + .37, 0.).r;
  return vec2f(sat((textureSampleLevel(tNz, sR, q, 0.).r * .78 + n2 * .22 - .5) * 3.6) * ss(0., .3, h) * ss(1., .55, h) * ss(1300., 500., length(p.xz)), n2);
}
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let dp = textureLoad(tDp, vec2i(fc.xy) * 2, 0);
  let uv = fc.xy * 2. * g.res.zw;
  let nd = vec2f(uv.x * 2. - 1., 1. - uv.y * 2.);
  let rv = g.fwd.xyz + g.right.xyz * (nd.x * g.right.w) + g.up.xyz * (nd.y * g.up.w);
  let rl = length(rv); let rd = rv / rl;
  let zl = g.fwd.w / max(dp, 1e-6);
  if (g.cam.y > 0.) {
    if (g.bn.y < .5 || g.cam.y > 6000.) { return vec4f(0., 0., 0., zl); }
    // marched only between the heights where it lies (250 to 480 m above the round ground)
    let ro = g.cam.xyz; let L = g.sa.xyz; let r0 = g.pl.x + ro.y;
    let so = shell(r0, rd.y, 480.); let si = shell(r0, rd.y, 250.);
    var ta = max(so.x, 0.); var tb = min(so.y, zl * rl);
    if (si.y > si.x) { if (ro.y > 250.) { if (si.x > ta) { tb = min(tb, si.x); } } else { ta = max(ta, si.y); } }
    tb = min(tb, ta + 1600.);
    if (tb <= ta) { return vec4f(0., 0., 0., zl); }
    let dt = (tb - ta) / ${max(RAYN, 20)}.; let j = ign(fc.xy);
    let mu = max(dot(rd, L), 0.); let ph = .55 + 1.8 * mu * mu * mu;
    var T = 1.; var acc = vec3f(0.);
    for (var n = 0; n < ${max(RAYN, 20)}; n++) {
      // back from the true point on the ray to where it is on the flat map
      let q = rd * (ta + (f32(n) + j) * dt) + vec3f(0., r0, 0.); let hz = max(length(q.xz), 1e-3);
      let p = vec3f(ro.x + q.x / hz * atan2(hz, q.y) * g.pl.x, length(q) - g.pl.x, ro.z + q.z / hz * atan2(hz, q.y) * g.pl.x);
      let m = mist(p);
      if (m.x > .001) {
        let lit = exp(-mist(p + L * 30.).x * 2.4);
        let col = mix(vec3f(.80, .20, .78), vec3f(.12, .62, .95), ss(.25, .8, (p.y - 250.) / 230. + (m.y - .5) * .8));
        acc += T * m.x * dt * (col * .3 + mix(col, vec3f(1., .82, .6), .55) * lit * ph * 1.5);
        T *= exp(-m.x * dt * .009);
      }
    }
    return vec4f(min(acc * .009 * exp(-airTau(rd.y, ta)) * g.mis.y * 1.15 * mix(1., .45, ss(1200., 4000., ro.y)) * (.1 + .9 * dayK(L.y)), vec3f(20.)), zl);
  }
  var tm = min(zl * rl, 120.);
  if (rd.y > 1e-4) { tm = min(tm, -g.cam.y / rd.y); }
  let ro = g.cam.xyz; let sx = g.sun.xyz; let k = kd(g.sun.w); let sgz = sg(g.sun.w);
  let dt = tm / ${RAYN}.;
  let j = ign(fc.xy);
  var acc = vec3f(0.);
  for (var n = 0; n < ${RAYN}; n++) {
    let t = (f32(n) + j) * dt;
    let p = ro + rd * t;
    let s = g.sm * vec4f(p, 1.);
    let vis = textureSampleCompareLevel(tSh, sS, vec2f(s.x * .5 + .5, .5 - s.y * .5), s.z - .0006);
    let q = p.xz - sx.xz * (p.y / sx.y);
    let pat = ss(.3, .7, textureSampleLevel(tW, sR, q / 27., 2.5).r) * ss(.15, .6, textureSampleLevel(tW, sR, q.yx / 11. + .3, 2.).r);
    let o = textureSampleLevel(tV, sC, (p - vec3f(-192., -56., -192.)) / vec3f(384., 60., 384.), 0.).r;
    let mist = sat(1. - (o - .5) * 3.4);
    acc += exp(-sgz * t + k * (p.y / sx.y)) * (vis * (.012 + pat * 6.) * (1. + 1.2 * mist * mist));
  }
  let mu = max(dot(rd, sx), 0.);
  let ph = mix(.2 + 2.0 * mu * mu * mu, .8, g.sun.w);
  let wc = mix(WCOL + vec3f(.04, .07, .05), PCOL + vec3f(.28, .16, .12), g.sun.w) * g.wt.rgb;
  return vec4f(min(acc * dt * sgz * wc * SUNC * ph * g.mis.y * (1. - .55 * g.sun.w), vec3f(20.)), zl);
}
`;
// depth-aware 3x3 blur of the half-res shafts (hides the sampling dither)
const W_RBLUR = W_FS + /*wgsl*/`
@group(0) @binding(0) var tR: texture_2d<f32>;
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let p = vec2i(fc.xy); let mx = vec2i(textureDimensions(tR)) - 1;
  let c = textureLoad(tR, p, 0);
  var acc = vec3f(0.); var ws = 0.;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let r = textureLoad(tR, clamp(p + vec2i(x, y) , vec2i(0), mx), 0);
    let w = 1. / (.03 + abs(r.a - c.a) / c.a);
    acc += r.rgb * w; ws += w;
  } }
  return vec4f(acc / ws, c.a);
}
`;

// ---------------------------------------------------------------- final composite
const W_POST = S_G + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var sC: sampler;
@group(0) @binding(2) var tS: texture_2d<f32>;
@group(0) @binding(3) var tR: texture_2d<f32>;
@group(0) @binding(4) var tB: texture_2d<f32>;
@group(0) @binding(5) var tDp: texture_depth${AA > 1 ? '_multisampled' : ''}_2d;
fn tmap(x: vec3f) -> vec3f { return sat3((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14)); }
fn sat3(x: vec3f) -> vec3f { return clamp(x, vec3f(0.), vec3f(1.)); }
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  // crossing the surface: a sheet of water runs off the lens
  let sp = g.mis.w; let u0 = fc.xy * g.res.zw;
  let wo = sp * sp * vec2f(sin(u0.y * 37. + sp * 21.) + sin(u0.y * 13. - sp * 9.), cos(u0.x * 29. - sp * 17.) + 2.5) * 22. * g.res.y / 1440.;
  let px = vec2i(clamp(fc.xy + wo, vec2f(0.), g.res.xy - 1.));
  let uv = (vec2f(px) + .5) * g.res.zw;
  let zf = g.fwd.w / max(textureLoad(tDp, px, 0), 1e-6);
  // depth-aware upsample of the half-res shafts
  let h = fc.xy * .5 - .5; let b = floor(h); let f = h - b; let bi = vec2i(b);
  let mx = vec2i(textureDimensions(tR)) - 1;
  var acc = vec3f(0.); var ws = 0.;
  for (var k = 0; k < 4; k++) {
    let o = vec2i(k & 1, k >> 1);
    let r = textureLoad(tR, clamp(bi + o, vec2i(0), mx), 0);
    let bw = mix(1. - f.x, f.x, f32(o.x)) * mix(1. - f.y, f.y, f32(o.y));
    let w = (bw + .02) / (.02 + abs(r.a - zf) / zf);
    acc += r.rgb * w; ws += w;
  }
  var c = textureLoad(tS, px, 0).rgb + acc / ws;
  let bl = textureSampleLevel(tB, sC, uv, 0.).rgb;
  c = mix(c, bl, .06 + sp * .5) + bl * .03;
  c *= g.mis.x;
  let q = uv - .5;
  c *= 1. - dot(q, q) * .55;
  c = tmap(c);
  let l0 = dot(c, vec3f(.2126, .7152, .0722));
  let l = mix(l0, l0 * l0 * (3. - 2. * l0), .55);
  c *= l / max(l0, 1e-4);
  c = mix(c, vec3f(l), ss(.55, 1., l) * .1);
  c = mix(vec3f(l), c, .93) + vec3f(.008, .002, 0.);
  c = pow(max(c, vec3f(0.)), vec3f(1. / 2.2));
  let n = ign(fc.xy) + ign(fc.xy + 37.) - 1.;
  return vec4f(c + n / 255., 1.);
}
`;
