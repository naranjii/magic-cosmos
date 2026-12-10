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
// pl3: the camera's planet's ice (share of the globe frozen, from the poles; 1: all of it), volcanism, the rain where
// the camera is (0-1) and whether it falls as snow. gy: up to eight geysers and volcanoes near the camera (map x,
// height, map z; kind + a seed in the fraction: 0 geyser, 1 volcano; below 0: none)
struct G { vp: mat4x4f, sm: mat4x4f, cam: vec4f, right: vec4f, up: vec4f, fwd: vec4f, sun: vec4f, res: vec4f, mis: vec4f,
  sr0: vec4f, sr1: vec4f, sr2: vec4f, sa: vec4f, pl: vec4f, pl2: vec4f, wt: vec4f, pl3: vec4f, bn: vec4f, bd: array<vec4f, 96>,
  gy: array<vec4f, 8>, fl: array<vec4f, 64>, an: array<vec4f, 25>, gn: vec4f, gx: array<vec4f, 48>, nb: array<vec4f, 8>, wc: vec4f, hp: array<vec4f, 2> };
// hp: what is happening in the sky (see happen in space.js): where from the camera (star cells) and its kind (0 none,
// 1 a supernova, 2 a gamma-ray burst, 3 a star torn apart by a galaxy's black hole); how bright, how far through it, a seed.
// gn: how many galaxies are in gx, how thick the camera's galaxy is where it is (1 at home), how bright galaxies are.
// gx: three vec4 per galaxy: centre from the camera (star cells) and radius; normal of its disc and kind + 4 tint
// + 16 shape (0 plain, 1 barred, 2 ring, 3 lenticular, 4 dwarf, 5 merging);
// arms, twist, phase of the arms, brightness (see galaxyOf in space.js)
// an: the land animals of the camera's planet, four vec4 for each of up to six kinds (bn.w holds 32 times their
// number, plus the number of kinds in fl): body length, body radius, leg length, head radius; neck length, how far the
// neck is raised, tail length, legs + 10 x extra (1 a shell, 2 wool); colour and glow; lowest and highest ground,
// how many go together, speed (those whose ground lies below 0 live on the beds of lakes). an[24]: the colour of its insects and how many there are (0-1)
// fl: what grows on the camera's planet, four vec4 for each of up to twelve kinds (their number is bn.w): shape, height,
// trunk radius, crown radius; crown colour and glow; trunk colour and how thickly it stands; lowest and highest ground,
// steepest ground (y of the normal), class (0 tree, 1 bush, 2 fungus, 3 mineral) + .5 if frost leaves it be.
// Up to sixteen kinds now, and the buildings of the planet's peoples are among them: class 4 for the first people, 5
// for the second; for those the lowest ground is 1 for the one great building in the middle of a settlement and the
// highest ground is the radius of the settlement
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
  let hz = hazeC(rd, g.sa.xyz) * mix(vec3f(1.), vec3f(.52, .46, .86) * mix(1., .8, ss(1200., 6000., g.cam.y)), ss(300., 900., g.cam.y)) * (.03 + .97 * dk);
  // under rain the air greys; in a dust storm it takes the colour of the dust
  return mix(hz, mix(vec3f(dot(hz, vec3f(.3))) * .7, vec3f(.95, .6, .3) * dot(hz, vec3f(.4)), step(1.5, g.pl3.w)), g.pl3.z * .75);
}
fn fogD(c: vec3f, wp: vec3f, dk: f32) -> vec3f {
  let v = bend(wp) - g.cam.xyz; let d = length(v); let rd = v / d;
  // (a dust storm hides what is more than a few hundred metres off)
  let T = exp(-airTau(rd.y, d) - d * .006 * g.pl3.z * step(1.5, g.pl3.w));
  return c * T + hazeL(rd, dk) * (1. - T);
}
fn ambA(p: vec3f, n: vec3f) -> vec3f {
  let up = n.y * .5 + .5;
  // sea glow from below, sky from above, a warm wash from the horizon; in space only the nebula is left
  return mix(mix(vec3f(.27, .52, .64), vec3f(.50, .62, 1.15), up) * 1.25 + vec3f(.50, .28, .36) * (1. - abs(n.y)) * .7, mix(vec3f(.07, .03, .10), vec3f(.10, .07, .20), up), ss(220., 520., p.y));
}
fn uwK() -> f32 { return .04 + .96 * dayK(g.sa.y) * (1. - .5 * g.pl3.z); }
fn fogIn(ro: vec3f, rd: vec3f, d: f32, z: f32, sun: vec3f) -> vec3f {
  let k = mix(KD, KDF, z);
  let a = sg(z) - k * rd.y;
  let I = (1. - exp(-a * d)) / a;
  let mu = max(dot(rd, sun), 0.);
  let m2 = mu * mu;
  return mix(WCOL, PCOL, z) * g.wt.rgb * uwK() * sg(z) * exp(k * ro.y) * I * (1.22 + .3 * m2 * m2);
}
`;

const S_B = S_G + /*wgsl*/`
// 0, but not to the shader compiler (the time is never below 0): added to the count of a loop it keeps the loop a
// loop. Written out turn by turn, as the compiler does with a fixed count, the big shaders took it half a minute each.
fn zi() -> i32 { return i32(min(g.cam.w, 0.)); }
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
@group(0) @binding(10) var tNz: texture_3d<f32>;
fn shUV(p: vec3f) -> vec3f { let s = g.sm * vec4f(p, 1.); return vec3f(s.x * .5 + .5, .5 - s.y * .5, s.z - .0007); }
fn shadow1(p: vec3f) -> f32 { if (p.y > 0. || max(abs(p.x), abs(p.z)) > 215.) { return 1.; } let s = shUV(p); return textureSampleCompareLevel(tSh, sS, s.xy, s.z); }
fn shadow4(p: vec3f) -> f32 {
  if (p.y > 0. || max(abs(p.x), abs(p.z)) > 215.) { return 1.; }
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
fn sunE(y: f32, z: f32) -> vec3f { if (y > 0.) { return SUNA * dayK(g.sa.y) * (1. - .55 * g.pl3.z); } return SUNC * uwK() * exp(kd(z) * (min(y, 0.) / g.sun.y)) * (.5 + .5 * sat(-y / 30.)); }
fn vol(p: vec3f) -> vec4f { if (max(abs(p.x), abs(p.z)) > 190.) { return vec4f(1., 1., 0., 0.); } return textureSampleLevel(tV, sC, (p - vec3f(-192., -56., -192.)) / vec3f(384., 60., 384.), 0.); }
fn amb(p: vec3f, n: vec3f, sky: f32, z: f32) -> vec3f {
  if (p.y > 0.) { return ambA(p, n) * (.05 + .95 * dayK(g.sa.y)) * (1. - .25 * g.pl3.z); }
  let up = n.y * .5 + .5;
  return mix(vec3f(.22, .60, .80), vec3f(.34, .56, .82), z) * g.wt.rgb * uwK() * exp(kd(z) * min(p.y, 0.) * 1.2) * (.3 + .7 * sky) * (.24 + .76 * up * up) * 1.3 * (.55 + .45 * sat(-p.y / 30.)) + vec3f(.003, .010, .016);
}
fn zone(p: vec3f) -> f32 { return mix(g.sun.w, textureSampleLevel(tM, sC, p.xz / 384. + .5, 0.).b, .2); }
fn side(p: vec3f, n: vec3f, open: f32, z: f32) -> vec3f { if (p.y > 0.) { return vec3f(0.); } return mix(WCOL, PCOL, z) * g.wt.rgb * uwK() * exp(kd(z) * min(p.y, 0.)) * open * (1. - abs(n.y)) * .7; }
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
  if (mat >= 4 && mat != 8) { alb = hueR(alb, g.wt.w); emi = hueR(emi, g.wt.w); }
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
  o.col = hueR(col, g.wt.w); o.pr = pr; o.sd = vec2f(s1, s2); o.spc = hueR(spc, g.wt.w);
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
// UP: 0 in the two pipelines made first, for under water only: without what is seen from above the water (most of
// this shader) they are compiled in a moment, and from below they draw the same. The whole ones take their place.
override UP: f32 = 1.;
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let v = i.wp - g.cam.xyz; let d = length(v); let V = v / d;
  let ay = max(g.cam.y, 0.);
  let fl = select(ss(260., 60., d), ss(150. + ay * 4., 25. + ay, d), g.cam.y > 0.);
  let s = (textureSample(tW, sR, i.wp.xz / 13.).ba + textureSample(tW, sR, i.wp.zx / 4.7 + .2).ba * .7 + textureSample(tW, sR, i.wp.xz / 37. + .6).ba * .8) * fl;
  let sw = textureSample(tW, sR, i.wp.zx / 211. + vec2f(.3, g.cam.w * .002)).ba;
  if (UP > .5 && g.cam.y > 0.) { return fin(fogD(seaTop(i.wp, s, sw), i.wp, dayK(g.sa.y))); }
  let n = normalize(vec3f(-s.x * .8, -1., -s.y * .8));
  let ci = sat(dot(V, -n));
  let k = 1. - 1.769 * (1. - ci * ci);
  let win = ss(0., .22, k);
  let rr = refract(V, n, 1.33);
  let sd = max(dot(rr, g.sun.xyz), 0.);
  let fr = pow(1. - sqrt(max(k, 0.)), 5.);
  let sky = (vec3f(.30, .78, 1.) * g.wt.rgb * uwK() * 1.3 * clamp(1. + 3.8 * (s.x * .6 - s.y * .8), .25, 3.) + vec3f(1., .95, .85) * (pow(sd, 60.) * 1.3 + pow(sd, 500.) * 12.)) * (1. - fr);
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
  if (UP > .5 && g.cam.y > 0.) {
    let R = g.pl.x; let r0 = R + g.cam.y; let dm = r0 * length(rd.xz);
    if (rd.y < 0. && dm < R) {
      let t = -r0 * rd.y - sqrt(R * R - dm * dm); let T = exp(-airTau(rd.y, t));
      let nu = toSpace((vec3f(0., r0, 0.) + rd * t) / R); let rs = toSpace(rd); let dk = dayK(dot(nu, g.pl2.xyz));
      let pc = planetC(nu, rs, R, u32(g.pl.y), g.pl.z, g.pl2.w, i32(g.pl.w), g.pl2.xyz, 0., 0., g.pl3.x, g.pl3.y) * T + hazeL(rd, dk) * (1. - T);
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
// ---- galaxies: the same density as galD in space.js (star cells, in the galaxy's own frame: y up from its disc)
const GTN = array<vec3f, 3>(vec3f(1., .74, .46), vec3f(.58, .74, 1.), vec3f(1., .6, .82));
fn armK(q: vec3f, R: f32, C: vec4f, sh: f32) -> f32 { let r = length(q.xz); return .5 + .5 * cos(C.x * (atan2(q.z, q.x) - C.y * log(1. + r / (.05 * R))) - C.z - sh); }
fn galD(q: vec3f, R: f32, ty: f32, C: vec4f, sh: f32) -> f32 {
  let r = length(q.xz);
  if (ty > 1.5 && ty < 2.5) { return 1.8 * exp(-sqrt(r * r + q.y * q.y * 2.6) / (.17 * R)); }
  var disc = exp(-r / (.3 * R)) * exp(-abs(q.y) / (.02 * R + .012 * r)) * ss(1.3 * R, .85 * R, r);
  var arm = .5 + .5 * sin(q.x * 7. / R + C.z) * sin(q.z * 5. / R + 2. * C.z);
  let ak = armK(q, R, C, 0.);
  if (ty < 1.5) { arm = ak * ak * ak; }
  var d = 0.;
  if (sh > 2.5 && sh < 3.5) { arm = 1.; }
  if (sh > .5 && sh < 1.5) { disc *= .3 + .7 * ss(.2 * R, .4 * R, r); }
  // (a ring: the disc faint, its light gathered into a ring six tenths out)
  if (sh > 1.5 && sh < 2.5) { arm = .4; disc *= .4; let u = (r - .62 * R) / (.06 * R); d += 1.5 * exp(-u * u) * exp(-abs(q.y) / (.015 * R)); }
  d += disc * (.15 + .85 * arm) * 1.6 + select(.8, 2.5, ty < 1.5) * exp(-(r * r + q.y * q.y * 2.) / (.01 * R * R));
  // (a bar of old stars whose ends meet the arms)
  if (sh > .5 && sh < 1.5) {
    let a = C.z / C.x + C.y * 1.946; let u = (q.x * cos(a) + q.z * sin(a)) / (.33 * R); let v = (q.z * cos(a) - q.x * sin(a)) / (.07 * R); let w = q.y / (.04 * R);
    let b = 1. - u * u - v * v - w * w; if (b > 0.) { d += 4. * b * b; }
  }
  // (merging: two long tails, the heart of the other galaxy off to one side)
  if (abs(sh - 5.) < .5) {
    let k = pow(ak, 8.); let cq = q - vec3f(.55, .05, .3) * R; let c2 = dot(cq, cq) / (R * R);
    d += 1.2 * k * exp(-r / (.9 * R)) * ss(.5 * R, .9 * R, r) * ss(2.3 * R, 1.6 * R, r) * exp(-abs(q.y) / (.03 * R));
    d += 4. * exp(-c2 / .006) + .8 * exp(-c2 / .04) * exp(-abs(cq.y) / (.03 * R));
  }
  return d;
}
// the colour of its light: a gold core, the arms in the galaxy's tint, rose knots of young stars along the arms
fn galC(q: vec3f, R: f32, ty: f32, tint: i32, C: vec4f, sh: f32) -> vec3f {
  let r = length(q.xz) / R; var c = mix(vec3f(1., .8, .55), GTN[tint], ss(.04, .3, r));
  // (a ring blue with young stars and pink knots; a lenticular disc all old gold light)
  if (sh > 1.5 && sh < 2.5) { let k = exp(-pow((r - .62) / .08, 2.)); c = mix(c, vec3f(.55, .72, 1.) * 1.3, k * .85); if (k > .1) { c += vec3f(1.2, .3, .6) * k * ss(.6, .8, vN(q * (40. / R))) * 2.; } return c; }
  if (sh > 2.5 && sh < 3.5) { return mix(vec3f(1., .8, .55), vec3f(1., .86, .66), ss(.04, .5, r)); }
  if (ty < 1.5) { let ak = armK(q, R, C, 0.); c = mix(c, vec3f(.55, .72, 1.) * 1.3, ak * ak * ak * ss(.12, .4, r) * .75); let a = pow(ak, 12.); if (a > .02) { c += vec3f(1.2, .3, .6) * a * ss(.6, .8, vN(q * (40. / R))) * 2.; } }
  if (abs(sh - 5.) < .5) { let cq = q / R - vec3f(.55, .05, .3); c = mix(c, vec3f(1., .8, .55), exp(-dot(cq, cq) / .02)); }
  return c;
}
// dust lanes on the inner edge of the arms
fn galDust(q: vec3f, R: f32, C: vec4f) -> f32 {
  let r = length(q.xz);
  let k = 3e-3 / R * 3200. * (pow(armK(q, R, C, .45), 6.) * .8 + .25) * exp(-abs(q.y) / (.011 * R)) * exp(-r / (.4 * R)) * ss(.04, .12, r / R);
  if (k < 1e-6) { return 0.; }
  return k * (.5 + vN(q * (60. / R)));
}
// a galaxy the camera is in or near: its light marched along the ray through its disc
fn galMarch(lo: vec3f, ld: vec3f, R: f32, ty: f32, tint: i32, C: vec4f, sh: f32, jit: f32) -> vec3f {
  let b = dot(lo, ld); let rr = select(1.4, 2.4, abs(sh - 5.) < .5) * R; let dsc = b * b - (dot(lo, lo) - rr * rr);
  if (dsc <= 0.) { return vec3f(0.); }
  var t0 = max(-b - sqrt(dsc), 0.); var t1 = -b + sqrt(dsc);
  let H = select(.16, .55, ty > 1.5 && ty < 2.5) * R;
  if (abs(ld.y) > 1e-5) { let ta = (-H - lo.y) / ld.y; let tb = (H - lo.y) / ld.y; t0 = max(t0, min(ta, tb)); t1 = min(t1, max(ta, tb)); }
  else if (abs(lo.y) > H) { return vec3f(0.); }
  if (t1 <= t0) { return vec3f(0.); }
  let dt = (t1 - t0) / 32.; var T = 1.; var L = vec3f(0.);
  for (var k = 0; k < 32 + zi(); k++) {
    let q = lo + ld * (t0 + (f32(k) + jit) * dt);
    L += galC(q, R, ty, tint, C, sh) * galD(q, R, ty, C, sh) * T * dt;
    if (ty < 1.5 && (sh < 1.5 || sh > 3.5)) { T *= exp(-galDust(q, R, C) * dt); }
  }
  // (the nearer the heart of the galaxy the camera is, the more the light along a ray through the heart is pressed
  // down: from a system deep in the bulge, or beside the black hole, a glow and not a white-out)
  return L / (1. + 14. * max(L.r, max(L.g, L.b)) / R * ss(.6 * R, .1 * R, length(lo)));
}
// every galaxy in the list as seen along rd: marched when near, its disc as a surface further off, a smudge when tiny
fn galaxies(rd: vec3f, px: f32) -> vec3f {
  var c = vec3f(0.); let n = i32(g.gn.x); let jit = fract(sin(dot(rd, vec3f(12.9898, 78.233, 37.719))) * 43758.5453);
  for (var i = 0; i < n; i++) {
    let A = g.gx[i * 3]; let B = g.gx[i * 3 + 1]; let C = g.gx[i * 3 + 2];
    let ty = B.w % 4.; let tint = i32(B.w / 4.) % 4; let sh = floor(B.w / 16.); let R = A.w; let nn = B.xyz;
    let ax = select(vec3f(1., 0., 0.), vec3f(0., 1., 0.), abs(nn.y) < .9); let t1 = normalize(cross(ax, nn)); let t2 = cross(nn, t1);
    let o = -A.xyz; let d = length(o);
    let lo = vec3f(dot(o, t1), dot(o, nn), dot(o, t2)); let ld = vec3f(dot(rd, t1), dot(rd, nn), dot(rd, t2));
    if (d < 3. * R) { c += galMarch(lo, ld, R, ty, tint, C, sh, jit) * C.w; continue; }
    let ca = dot(rd, A.xyz) / d; let ar = R / d;
    if (ar < px * 3.) { let s = max(ar * .5, px); c += GTN[tint] * C.w * .25 * R * (ar * ar) / (s * s) * exp(-2. * (1. - ca) / (s * s)); continue; }
    if (ca < cos(min(ar * select(1.5, 2.5, abs(sh - 5.) < .5), 1.5))) { continue; }
    var L = vec3f(0.);
    if (abs(ld.y) > 1e-4) {
      let t = -lo.y / ld.y;
      if (t > 0.) { let q = lo + ld * t; let r = length(q.xz); L += galC(q, R, ty, tint, C, sh) * galD(vec3f(q.x, 0., q.z), R, ty, C, sh) * min(2. * (.02 * R + .012 * r) / abs(ld.y), 2. * R); }
    }
    // (an elliptical heavy enough, in a cluster, bends the light of a galaxy far behind it into blue arcs round it)
    if (sh > 5.5) {
      let mm = sqrt(2. * max(1. - ca, 0.)); let e1 = normalize(cross(A.xyz, select(vec3f(0., 1., 0.), vec3f(1., 0., 0.), abs(A.y) > .9 * d))); let e2 = cross(A.xyz / d, e1);
      let an = atan2(dot(rd, e2), dot(rd, e1) + 1e-9); let sdv = C.z;
      let arc = exp(-pow((mm - .5 * ar - .03 * ar * sin(an * 3. + sdv)) / (.015 * ar), 2.)) * pow(ss(-.2, .9, sin(an * 2. + sdv * 3.)), 2.);
      if (mm > ar * .1) { L += vec3f(.45, .65, 1.) * arc * R * .5 * (.6 + .4 * sin(an * 23. + sdv)); }
    }
    // its bulge (all of an elliptical) as a ball of light
    let bb = length(o - rd * dot(o, rd));
    L += vec3f(1., .8, .55) * select(2.5 * .177, 1.8 * .5, ty > 1.5 && ty < 2.5) * R * exp(-bb * bb / select(.01, .04, ty > 1.5 && ty < 2.5) / (R * R));
    c += L * C.w;
  }
  // (from outside its own galaxy the eye opens up: the others show brighter)
  return c * g.gn.z * (1. + 2.5 * (1. - min(g.gn.y, 1.)));
}
// ---- nebulae (nebOf in space.js): up to four, two vec4 each: centre from the camera (star cells) and radius; kind,
// seed, hue, brightness. Kinds: 0 gas glowing round young stars, 1 dust lit blue by a star, 2 the shell a dying star blew
// off, 3 a dark cloud, 7 the clumps a Wolf-Rayet star threw off, 8 a Bok globule, 9 a bubble blown by a star's wind (a
// seed over 100: round a real star, already drawn). Each is marched along the ray where it meets its ball, so the camera can fly into one.
// its gas (x) and dust (y) at q (in radii): broad clouds, threads through them, dark lanes
fn nebD(q: vec3f, kind: f32, sd: f32) -> vec2f {
  let r = length(q);
  let n1 = textureSampleLevel(tNz, sR, q * .5 + vec3f(sd * .071, sd * .113, sd * .037), 0.).r;
  let n2 = textureSampleLevel(tNz, sR, q * 1.4 + vec3f(sd * .053, -sd * .029, sd * .091), 0.).r;
  if (kind > 1.5 && kind < 2.5) {
    if (fract(sd * 7.31) > .5) {
      // (two lobes: the shell far out along the axis, pinched in to a bright waist round the star)
      let c = abs(q.y) / max(r, .001); let sr = mix(.2, .88, pow(c, 1.6)) + .1 * (n1 - .5);
      return vec2f(exp(-pow((r - sr) / .08, 2.)) * (.3 + 1.4 * n2) * .8 + exp(-pow((length(q.xz) - .22) / .05, 2.) - q.y * q.y * 200.) * .9, 0.);
    }
    let rs = length(q * vec3f(1., .78, 1.));
    return vec2f(exp(-pow((rs - .6 - .14 * n1) / .1, 2.)) * (.3 + 1.4 * n2) * .8, 0.);
  }
  // a bubble: one thin round shell, smooth, a little brighter on one side where it runs into thicker gas
  if (kind > 8.5) { return vec2f(exp(-pow((r - .86 - .04 * n1) / .025, 2.)) * (.5 + .8 * n2) * (.6 + .5 * q.x) * .5, 0.); }
  // a Bok globule: a small dark knot, thickest in the middle, with lumpy edges
  if (kind > 7.5) { let d = sat((.95 - r - .35 * (n2 - .5)) * 3.); return vec2f(d * .02, d * d * 30.); }
  let n3 = textureSampleLevel(tNz, sR, q * 3.3 + vec3f(-sd * .041, sd * .067, sd * .019), 0.).r;
  let fl = 1. - abs(2. * n3 - 1.);
  // a Wolf-Rayet nebula: a thick broken shell of clumps and threads
  if (kind > 6.5) {
    let rr = r + .25 * (n1 - .5); let cl = ss(.45, .75, n2 * .55 + n3 * .6);
    return vec2f(exp(-pow((rr - .7) / .13, 2.)) * (.015 + 1.6 * cl * cl * (.4 + pow(fl, 4.))), 0.);
  }
  // a supernova's remnant: a hollow shell of tangled filaments, ragged at its edge, a faint glow inside
  if (kind > 5.5) {
    let n4 = textureSampleLevel(tNz, sR, q * 8. + vec3f(sd * .031, sd * .047, -sd * .023), 0.).r; let f2 = 1. - abs(2. * n4 - 1.);
    let rr = r + .14 * (n1 - .5); let fil = pow(fl, 5.) * (.3 + 2. * pow(f2, 6.));
    return vec2f(exp(-pow((rr - .8) / .06, 2.)) * (.01 + .5 * fil) * (.3 + n2) + exp(-pow((r - .35) / .3, 2.)) * .01 * n2, 0.);
  }
  if (kind > 2.5) { return vec2f(sat((n1 * .85 + n2 * .5 - .47 - .35 * r * r) * 4.), 0.); }
  let d = sat((n1 * .85 + n2 * .5 - .6 - .45 * r * r) * 3.6) * (.18 + 1.5 * fl * fl * fl);
  return vec2f(d, d * ss(.52, .68, n2) * 5.);
}
// ---- a star cluster (kinds 4 and 5): o the camera from its centre, in radii. Its stars lie on 14 shells round the
// centre, thicker further in; each shell the ray meets is cut into cells, a star near the middle of some of them, so
// they shift against each other as the camera moves and it can be flown through. Where they are too small to tell
// apart, a glow of their summed light.
fn cluster(o: vec3f, rd: vec3f, kind: f32, sd: f32, R: f32) -> vec3f {
  let px = 2. * g.up.w * g.res.w; let gl = kind > 4.5; let b = dot(o, rd); let oo = dot(o, o);
  let K = select(6., 16., gl); let c0 = select(.3, .12, gl);
  var L = vec3f(0.);
  for (var s = 0; s < 14 + zi(); s++) {
    let rs = (f32(s) + .5) / 14.; let dsc = b * b - (oo - rs * rs); if (dsc <= 0.) { continue; }
    let den = 1. / (1. + rs * rs / (c0 * c0)); let N = max(K * rs * 2., 2.);
    for (var e = 0; e < 2 + zi(); e++) {
      let t = -b + select(-1., 1., e == 1) * sqrt(dsc); if (t <= 0.) { continue; }
      let p = (o + rd * t) / rs * N + f32(s) * 7.31 + sd; let i = floor(p); let h = h3(i); let k = h3(i + 3.7);
      if (h.z > den * select(.5, .9, gl)) { continue; }
      let dl = p - i - (.25 + .5 * h); let rp = px * t * N / rs; let r = max(rp, .03);
      let m = exp(-dot(dl, dl) / (r * r)) * .009 / (r * r) * ss(.6, .25, rp);
      let col = select(mix(vec3f(.62, .78, 1.), vec3f(1., .95, .85), k.y * .5), mix(vec3f(1., .72, .4), vec3f(1., .9, .7), k.y), gl);
      L += col * m * (.3 + 3. * pow(k.x, 6.)) * select(3.5, 1., gl);
    }
  }
  // the glow: the light of the whole ball summed along the ray, kept where the stars are too small to see one by one
  let bb = oo - b * b; let far = .04 + .96 * ss(.15, .6, px * sqrt(oo) * K * 2.);
  L += select(vec3f(.6, .75, 1.), vec3f(1., .78, .5), gl) * (exp(-bb / (c0 * c0 * 2.)) * select(.3, 1.2, gl) + exp(-bb * 4.) * .08) * far * ss(1., .5, sqrt(bb)) * step(b, 0.);
  return L;
}
fn nebula(rd: vec3f, i: i32, jit: f32) -> vec4f {
  let A = g.nb[i * 2]; let B = g.nb[i * 2 + 1];
  let o = -A.xyz / A.w; let b = dot(o, rd); let dsc = b * b - (dot(o, o) - 1.);
  if (dsc <= 0.) { return vec4f(0., 0., 0., 1.); }
  let t0 = max(-b - sqrt(dsc), 0.); let t1 = -b + sqrt(dsc);
  if (t1 <= 0.) { return vec4f(0., 0., 0., 1.); }
  let kind = B.x; let sd = B.y; let hue = B.z;
  if (kind > 3.5 && kind < 5.5) { return vec4f(cluster(o, rd, kind, sd, A.w) * B.w, 1.); }
  let dt = (t1 - t0) / 22.; var T = 1.; var L = vec3f(0.);
  let rim = mix(vec3f(1., .18, .32), vec3f(.85, .22, .85), hue);
  let ab = select(select(select(select(.9, 1.3, kind > .5), .15, kind > 1.5), 6., kind > 2.5), .1, kind > 5.5 && kind != 8.);
  for (var k = 0; k < 22 + zi(); k++) {
    let q = o + rd * (t0 + (f32(k) + jit) * dt); let r = length(q);
    let dd = nebD(q, kind, sd); let d = dd.x; if (d < .002) { continue; }
    var c = mix(vec3f(.3, .95, .85), rim, ss(.04, .38, r)) * (1. + 2. * exp(-r * r * 14.));
    if (kind > .5) { c = vec3f(.32, .52, 1.) * (.25 + 1.6 * exp(-r * r * 4.)); }
    if (kind > 1.5) { c = mix(vec3f(.35, 1., .9), vec3f(1., .42, .18), ss(.5, .75, r)) * .45; }
    if (kind > 2.5) { c = vec3f(.55, .34, .22) * .22 * ss(.3, 1., r); }
    if (kind > 5.5) { c = mix(vec3f(.2, .8, 1.), vec3f(1., .25, .45), ss(.62, .92, r + .1 * sin(q.x * 9. + q.y * 7.))) * 1.3; }
    // (Wolf-Rayet: red clumps of hydrogen, blue-green where the star's light is hardest; a bubble: blue within, pink without)
    if (kind > 6.5) { c = mix(vec3f(.3, .8, 1.), vec3f(1., .28, .4), ss(.5, .78, r + .1 * hue)) * 1.4; }
    if (kind > 7.5) { c = vec3f(1., .45, .3) * .3; }
    if (kind > 8.5) { c = mix(vec3f(.4, .85, 1.), vec3f(1., .4, .6), ss(.2, .9, .5 + .5 * q.x + .3 * hue)) * 1.6; }
    L += c * d * T * dt; T *= exp(-(d * ab + dd.y) * dt);
  }
  // the star that lights it: a reflection nebula's, a dying star's white dwarf; in a remnant, the pulsar it left
  if (kind > 5.5) { let m = length(o - rd * dot(o, rd)); if (dot(o, rd) < 0.) { L += vec3f(.75, .88, 1.) * exp(-m * m / 6e-5) * (1. + 6. * pow(.5 + .5 * cos(g.cam.w * 14.), 40.)) * 2.; } }
  if (kind > .5 && kind < 2.5 && sd < 99.5) { let m = length(o - rd * dot(o, rd)); if (dot(o, rd) < 0.) { L += vec3f(.8, .9, 1.) * exp(-m * m / 2e-4) * 4. * select(1., .5, kind > 1.5); } }
  return vec4f(L * B.w, T);
}
// ---- the black hole at the heart of a galaxy (its shadow some 64 light-years across at home). Near it the ray is
// followed as light really bends round a black hole (x'' = -1.5 h^2 x / r^5, in units of its radius rs): rays that
// pass close fall in, the others leave bent, so the sky behind is drawn twisted round a black disc. Where the ray
// crosses the plane of its galaxy between 3 and 14 rs it meets the disc of hot gas falling in, brighter on the side
// that turns toward the camera; bent over and under the hole, the far side of the disc shows round it too.
// Returns the bent direction and how much of the sky behind shows; the disc's light is added to E.
// a black hole's two jets, along its axis N both ways from P: how much of them the ray meets before bt (rs its horizon)
fn jet(rd: vec3f, P: vec3f, N: vec3f, rs: f32, bt: f32) -> f32 {
  let bb = dot(rd, N); let den = 1. - bb * bb; if (den < 1e-6) { return 0.; }
  let d = dot(rd, -P); let e = dot(N, -P); let t = (bb * e - d) / den; let s = (e - bb * d) / den;
  if (t < 0. || t > bt) { return 0.; }
  let m = length(-P + rd * t - N * s); let a = abs(s) / rs; let w = rs * (.25 + a * .03);
  // (knots of brighter gas running out along them; the one coming toward the camera brighter)
  let kn = .55 + .9 * pow(.5 + .5 * sin(a * .3 - g.cam.w * 2.5), 6.);
  return exp(-m * m / (w * w)) * ss(2.5, 7., a) * ss(160., 50., a) * kn * (1. + .7 * sign(s) * dot(N, -rd)) * sqrt(rs / w) / sqrt(max(den, .02));
}
fn bhole(rd: vec3f, P: vec3f, rs: f32, nn: vec3f, E: ptr<function, vec3f>) -> vec4f {
  var x = -P / rs; let b = dot(x, rd); let r0 = dot(x, x); let m2 = r0 - b * b;
  if (m2 > 1600. || (b > 0. && r0 > 1600.)) { return vec4f(rd, 1.); }
  if (r0 > 1600.) { x += rd * (-b - sqrt(1600. - m2)); }
  var v = rd; let hc = cross(x, v); let h2 = dot(hc, hc); var T = 1.; var pd = dot(x, nn); let t = g.cam.w;
  let e1 = normalize(cross(nn, select(vec3f(0., 0., 1.), vec3f(1., 0., 0.), abs(nn.z) > .9))); let e2 = cross(nn, e1);
  for (var k = 0; k < 110 + zi(); k++) {
    let r = length(x);
    if (r < 1.) { return vec4f(rd, 0.); }
    let dt = clamp(r * .07, .015, 3.);
    v -= 1.5 * h2 * x / (r * r * r * r * r) * dt; let xn = x + v * dt; let d1 = dot(xn, nn);
    if (d1 * pd < 0. && T > .01) {
      let c = x + (xn - x) * (pd / (pd - d1)); let rc = length(c);
      if (rc > 2.6 && rc < 15.) {
        // (in rings that turn faster further in: arcs of gas drawn out along the orbit)
        let u = normalize(cross(nn, c)); let an = atan2(dot(c, e2), dot(c, e1)) * .477 - t * .9 / pow(rc, 1.5);
        let n1 = textureSampleLevel(tNz, sR, vec3f(rc * .16, an, .31), 0.).r; let n2 = textureSampleLevel(tNz, sR, vec3f(rc * .55, an * 2., .73), 0.).r;
        let pr = ss(2.6, 3.6, rc) * ss(15., 8., rc);
        let bo = pow(max(1. + 1.4 * sqrt(.5 / rc) * dot(u, -normalize(v)), .05), 3.);
        let tk = pow(3. / rc, .75) * pow(bo, .33);
        let col = mix(mix(vec3f(.9, .22, .05), vec3f(1., .62, .3), sat(tk * 1.2)), vec3f(.85, .9, 1.), ss(.9, 1.6, tk));
        let a = pr * (.3 + .7 * ss(.3, .7, n1)) * (.45 + 1.1 * n2 * n2);
        *E += col * (a * tk * tk * bo * 4.5) * T; T *= 1. - sat(a * .9);
      }
    }
    pd = d1; x = xn;
    if (r > 41. && dot(x, v) > 0.) { break; }
  }
  return vec4f(normalize(v), T);
}
// ---- the cosmic web in the sky: the same field as webF in space.js (the same hash, bit for bit), marched along the
// ray from the camera out to some 150 web cells (90 million light-years). Seen from between the galaxies, the threads
// the galaxies string along glow faintly, the knots where they meet brighter and warmer.
fn wh(x: i32, y: i32, z: i32, k: i32) -> f32 {
  var h = x * 374761393 + y * 668265263 + z * 1440662683 + k * i32(2246822519u);
  h = (h ^ i32(u32(h) >> 13u)) * 1274126177; h = h ^ i32(u32(h) >> 16u);
  return f32(u32(h)) * 2.3283064e-10;
}
fn wv(p: vec3f, k: i32) -> f32 {
  let i = vec3i(floor(p)); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(mix(wh(i.x, i.y, i.z, k), wh(i.x + 1, i.y, i.z, k), u.x), mix(wh(i.x, i.y + 1, i.z, k), wh(i.x + 1, i.y + 1, i.z, k), u.x), u.y),
             mix(mix(wh(i.x, i.y, i.z + 1, k), wh(i.x + 1, i.y, i.z + 1, k), u.x), mix(wh(i.x, i.y + 1, i.z + 1, k), wh(i.x + 1, i.y + 1, i.z + 1, k), u.x), u.y), u.z);
}
// (its knots, where the field is highest, are the clusters of galaxies, filled with hot gas)
fn webSky(rd: vec3f) -> vec3f {
  var L = vec3f(0.); var t = .3; var B = 0.; let jit = fract(sin(dot(rd, vec3f(41.3, 289.1, 113.7))) * 43758.5453);
  for (var k = 0; k < 48 + zi(); k++) {
    let dt = t * .13; let p = g.wc.xyz + rd * (t + jit * .12 * dt);
    if (k % 5 == 0) { let q = p / 65.; let r1 = 1. - abs(2. * wv(q, 13) - 1.); let r2 = 1. - abs(2. * wv(q + vec3f(5.1, -2.7, 0.), 14) - 1.); B = pow(r1 * r2, 5.); }
    let q = p / 4.5; let r1 = 1. - abs(2. * wv(q, 11) - 1.); let r2 = 1. - abs(2. * wv(q + vec3f(7.3, 0., 0.), 12) - 1.);
    let f = min(1., pow(r1 * r2, 2.2) * (.15 + 1.4 * sqrt(B)));
    let d = f * f;
    // in the knots, the clusters of galaxies: the hot gas that fills the space between them, a broad violet haze
    let hg = ss(.45, .95, f);
    L += (mix(vec3f(.5, .6, 1.), vec3f(1., .78, .55), ss(.45, .85, f)) * d + vec3f(.55, .4, 1.15) * hg * hg * 1.5) * dt / (1. + t * .06);
    t += dt;
  }
  // (kept faint: threads one reads against the dark, not a veil over it; what piles up along a ray is pressed down)
  let W = L * .03; return W / (1. + 5. * max(W.r, max(W.g, W.b)));
}
fn ringA(r: f32) -> f32 { return ss(1.32, 1.38, r) * ss(2.4, 2.3, r) * (.3 + .7 * (.5 + .5 * sin(r * 43.)) * (.55 + .45 * sin(r * 13. + 1.))) * (1. - .85 * ss(.035, .0, abs(r - 1.86))); }
// sv: how much shows of the bright stars, of the dense faint field and of the nebula
// a happening in the sky: a point of light past anything else there, with a halo round it; a supernova blue-white,
// yellowing and reddening as it fades; a burst violet-white; a star being torn apart blue
fn happening(rd: vec3f, px: f32) -> vec3f {
  let A = g.hp[0]; let B = g.hp[1]; if (A.w < .5 || B.x <= 0.) { return vec3f(0.); }
  let dir = normalize(A.xyz); let m2 = 2. * max(1. - dot(rd, dir), 0.); if (m2 > .02) { return vec3f(0.); }
  let s = px * 2.2; let m = sqrt(m2);
  var col = mix(vec3f(.75, .88, 1.), mix(vec3f(1., .82, .5), vec3f(1., .45, .3), ss(.5, 1., B.y)), ss(.05, .5, B.y));
  if (A.w > 1.5) { col = vec3f(.85, .78, 1.); } if (A.w > 2.5) { col = vec3f(.55, .78, 1.); }
  // (a cross of light, as from any bright point through an eye or a lens, turned by the seed)
  let e1 = normalize(cross(dir, select(vec3f(0., 1., 0.), vec3f(1., 0., 0.), abs(dir.y) > .9))); let e2 = cross(dir, e1);
  let a = atan2(dot(rd, e2), dot(rd, e1) + 1e-9) + B.z; let sp = select(0., pow(abs(cos(a * 2.)), 900.) * exp(-m / (px * 14.)) * .35, m > px * .3);
  return col * B.x * (exp(-m2 / (s * s)) * 2. + exp(-m / (px * 6.)) * .15 + sp);
}
fn space(rd0: vec3f, full: bool, sv: vec3f) -> vec3f {
  let px = 2. * g.up.w * g.res.w;
  // (the baked nebula and the field of stars belong to the galaxy the camera is in: thinner where it is thin, gone
  // between the galaxies)
  let inG = min(g.gn.y, 1.);
  // bent first round a black hole near enough
  var rd = rd0; var E = vec3f(0.); var Tb = 1.;
  if (full) {
    for (var i = 0; i < i32(g.gn.x); i++) {
      let A = g.gx[i * 3]; if (length(A.xyz) < 3. * A.w) { let l = bhole(rd0, A.xyz, .004 * A.w / 2.6, g.gx[i * 3 + 1].xyz, &E); rd = l.xyz; Tb = l.w; }
    }
  }
  // The eye adapts: near a sun the sky behind everything (the field of stars, the nebula's glow, the web) sinks well
  // back, and comes up to full strength only out in the dark between the stars; the things in it (galaxies, the clouds
  // of gas, a black hole's disc) sink back too, but less, so they can still be found. By how large the system's sun
  // looks (always the first body).
  let S0 = g.bd[0]; let glare = ss(.0002, .006, select(0., S0.w / max(length(S0.xyz), S0.w), g.bn.x > .5 && i32(g.bd[1].x) == 1));
  let adB = mix(1., .4, glare); let adO = mix(1., .72, glare);
  var c = textureSampleLevel(tN, sC, rd, 0.).rgb * sv.z * inG * adB;
  if (full) {
    c += (stars(rd, 34., px) + stars(rd.zxy, 85., px) * .8) * sv.x * inG * adB;
    if (sv.y > .001) { c += stars(rd.yzx, 170., px) * sv.y * .22 * inG * adB; }
    c += galaxies(rd, px) * sv.x * adO + happening(rd, px) * max(sv.x, .3);
    if (inG < .95) { c += webSky(rd) * (1. - inG) * g.wc.w * sv.x * adB; }
    let nN = i32(g.gn.w); let jit = fract(sin(dot(rd, vec3f(12.9898, 78.233, 37.719))) * 43758.5453);
    for (var i = 0; i < nN; i++) { let nb = nebula(rd, i, jit); c = c * mix(1., nb.w, sv.x) + nb.rgb * sv.x * adO; }
  }
  return c * Tb + E * max(sv.x, .2) * adO;
}
// ---- the bodies: every sun, planet, moon and remnant near enough to matter, from the list in the uniforms
// (g.bd, four vec4 each: place from the camera and radius; kind, seed, palette or colour, ring or beams; height of the
// relief, sea level; where its light comes from). Kinds: 1 sun, 2 planet, 3 moon, 4 supernova shell, 5 only the ring
// (of the planet the camera is on), 6 comet (its third vec4: which way it moves, how awake it is), 7 rogue world,
// 8 ruins (palette: which kind; third vec4: its axis), 9 a derelict ship (third vec4: its axis), 10 a wormhole's mouth
// (palette: the colour of the star at its other end). Planets are coloured by the same formula their ground is made from.
const BAX = vec3f(.3162, .9487, 0.);
// (0 yellow, 1 blue, 2 red giant, 3 white dwarf, 4 orange, 5 brown dwarf, 6 white, 7 violet, 8 carbon red, 9 red dwarf)
const STC = array<vec3f, 10>(vec3f(1., .70, .36), vec3f(.42, .66, 1.), vec3f(1., .30, .10), vec3f(.85, .92, 1.), vec3f(1., .52, .2), vec3f(.36, .12, .07), vec3f(1., .93, .8), vec3f(.6, .5, 1.), vec3f(1., .13, .04), vec3f(1., .26, .09));
// The face of a star (k: yellow, blue, red giant, white dwarf). Its gas turns faster at the equator than near the poles.
// Granules: cells of gas welling up, bright in their middle with dark lanes between (a red giant's are huge and slow).
// Spots in a belt either side of the equator, dark with a paler fringe, and bright faculae round them. Darker and
// redder towards the limb. A white dwarf is small, smooth and fierce.
// the cells of a star's skin: hot gas wells up in the middle of each and sinks, cooler and darker, along its edges.
// x: how far inside a cell (0 on the lane between two), y: a number of the cell's own
fn gran(p: vec3f, t: f32) -> vec2f {
  let c0 = floor(p - .5); var d1 = 9.; var d2 = 9.; var id = 0.;
  for (var i = 0; i < 8 + zi(); i++) {
    let c = c0 + vec3f(f32(i & 1), f32((i >> 1) & 1), f32(i >> 2)); let hh = h3(c + 3.7);
    let r = p - c - .5 - .38 * sin(hh * 6.283 + t * (.6 + hh.zxy)); let d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hh.x; } else if (d < d2) { d2 = d; }
  }
  return vec2f(sqrt(d2) - sqrt(d1), id);
}
fn sunS(n: vec3f, rd: vec3f, k: i32, sd: f32) -> vec3f {
  let gi = k == 2 || k == 8; let t = g.cam.w; let f = select(1., .3, gi); let slow = select(1., .25, gi);
  let lon = t * .015 * slow * (1. - .45 * n.y * n.y); let cs = cos(lon); let sn = sin(lon);
  let m = vec3f(n.x * cs - n.z * sn, n.y, n.x * sn + n.z * cs);
  let w = vN(m * 5. * f + sd);
  let ga = gran(m * 26. * f + w * 1.5, t * .5 * slow); let gb = gran(m * 61. * f + 9.1, t * .8 * slow);
  let g2 = ss(0., .3, gb.x) * (.6 + .4 * gb.y); let gr = ss(.02, .34, ga.x) * (.62 + .38 * ga.y) * .74 + g2 * .26;
  let sp0 = vN(m * 4.5 * f + sd * 3.1); let belt = mix(exp(-pow((abs(n.y) - .3) / .2, 2.)), 1., select(0., .7, gi));
  let pen = ss(.60, .66, sp0) * belt * select(1., .2, k == 3); let um = ss(.67, .72, sp0) * belt * select(1., .2, k == 3);
  var c = STC[k] * (.7 + 3.2 * gr * gr) * (1. - .5 * pen) * (1. - .8 * um);
  c += STC[k] * 2.2 * ss(.5, .6, sp0) * (1. - pen) * pow(g2, 3.) * belt + vec3f(3.) * pow(gr, 7.) * select(1., .25, gi) * (1. - pen);
  if (k == 3) { c = STC[3] * (3. + 2. * g2 * g2); }
  // (the small cool suns are dimmer: a red dwarf's face is a deep ember, an orange dwarf's between it and a sun's)
  c *= select(select(1., .8, k == 4), .5, k == 9);
  // a brown dwarf never lit: a dull ember under bands of cloud that drift past one another, with a storm or two
  if (k == 5) { let bd = .5 + .5 * sin(n.y * 19. + w * 2.5 + sin(n.y * 7.) * 2.); c = STC[5] * (.5 + 1.6 * bd * bd + 1.2 * ss(.62, .7, sp0)) + vec3f(.5, .1, .02) * pow(gr, 4.) * .5; }
  // a carbon star is sooty: dark clouds of it drift over the face
  if (k == 8) { c *= 1. - .6 * ss(.45, .7, vN(m * 2.2 + sd + t * .004)); }
  let mu = sat(dot(n, -rd));
  return mix(c * vec3f(1., .55, .3), c, pow(mu, .5)) * (.25 + .75 * pow(mu, .55));
}
// craters at one scale: p is the point on the ball times the scale. In each cell of a grid one crater, a bowl with a
// raised rim; the fresh ones have a bright halo thrown out round them. x: height, y: halo.
fn crat(p: vec3f, sd: f32) -> vec2f {
  let c0 = floor(p - .5); var h = 0.; var ej = 0.;
  for (var i = 0; i < 8 + zi(); i++) {
    let c = c0 + vec3f(f32(i & 1), f32((i >> 1) & 1), f32(i >> 2)); let hh = h3(c + sd);
    let r = .1 + .2 * hh.z * hh.z; let d = length(p - c - .25 - .5 * hh) / r;
    if (d < 1.7) {
      let rim = exp(-pow((d - 1.) / .16, 2.)) * .22;
      h += select(rim, (d * d - 1.) * .5 + rim, d < 1.) * r * ss(1.7, 1.4, d);
      ej += step(.72, hh.x) * exp(-max(d - 1., 0.) * 3.) * step(.9, d) * ss(1.7, 1.4, d);
    }
  }
  return vec2f(h, ej);
}
// a moon's ground at n (kind k: 0 cratered, 1 ice, 2 volcanic, 3 rust): its height in radii, and marks for the colours
// (y: maria, cracks, calderas or canyons; z: the bright halos of fresh craters)
fn moonH(n: vec3f, sd: f32, k: i32) -> vec3f {
  let b = vN(n * 3. + sd) * .5 + vN(n * 8. - sd) * .3 + vN(n * 21. + sd) * .2;
  let c1 = crat(n * 4., sd); let c2 = crat(n * 10., sd + 7.); let c3 = crat(n * 26., sd + 13.);
  let ch = c1.x / 4. + c2.x / 10. + c3.x / 26.; let ej = max(c1.y, max(c2.y, c3.y * .6));
  if (k == 1) {
    // ice: a smooth shell, split by long dark cracks
    let w = vN(n * 2. + sd) * 2.; let ln = max(ss(.035, 0., abs(vN(n * 5. + sd + w) - .5)), ss(.02, 0., abs(vN(n * 12. - sd + w) - .5)) * .7);
    return vec3f(b * .004 + ch * .2 - ln * .003, ln, ej * .3);
  }
  if (k == 2) {
    // volcanic: plains of sulphur, pocked with dark calderas
    let cal = ss(.7, .76, vN(n * 7. + sd * 1.7));
    return vec3f(b * .012 + ch * .12 - cal * .01, cal, 0.);
  }
  if (k == 3) {
    // rust: dusty highlands cut by long canyons
    let can = ss(.06, 0., abs(vN(n * 3. + sd * 2. + vN(n * 7.) * .5) - .5)) * ss(.4, .6, vN(n * 1.5 - sd));
    return vec3f(b * .03 + ch * .6 - can * .02, can, ej * .5);
  }
  // cratered: grey highlands, and dark smooth seas of old lava where craters are few
  let ma = ss(.52, .6, vN(n * 2.2 + sd * 1.3) * .7 + vN(n * 6. + sd) * .3);
  return vec3f(b * .02 * (1. - .7 * ma) + ch * (1. - .65 * ma) - ma * .008, ma, ej * (1. - .5 * ma));
}
// a moon as a ball: lit by its star (L) with no air to soften it, its ground's relief felt in the light
fn moonS(n: vec3f, rd: vec3f, L: vec3f, sd: f32, k: i32, e0: f32) -> vec3f {
  let e = clamp(e0, .0012, .02); let t1 = normalize(cross(n, select(vec3f(0., 1., 0.), vec3f(1., 0., 0.), abs(n.y) > .9))); let t2 = cross(n, t1);
  let h0 = moonH(n, sd, k); let ha = moonH(normalize(n + t1 * e), sd, k).x; let hb = moonH(normalize(n + t2 * e), sd, k).x;
  let nb = normalize(n - (t1 * (ha - h0.x) + t2 * (hb - h0.x)) / e * 1.6);
  let lit = sat(dot(nb, L)) * sat(dot(n, L) * 8. + .25) * 1.15 + .01; let tx = vN(n * 60. + sd) * .25 + .85; let t = g.cam.w;
  var a = vec3f(0.); var em = vec3f(0.);
  if (k == 1) {
    a = mix(mix(vec3f(.5, .58, .7), vec3f(.68, .72, .78), vN(n * 9. + sd)), vec3f(.36, .17, .12), h0.y * .85) * tx;
    em = vec3f(1.) * pow(sat(dot(reflect(rd, nb), L)), 50.) * .5 * sat(dot(n, L) * 8.);
  } else if (k == 2) {
    let sv = vN(n * 4. + sd * 2.); let fr = ss(.6, .75, vN(n * 9. - sd));
    a = mix(mix(mix(vec3f(.8, .68, .25), vec3f(.85, .4, .12), ss(.35, .65, sv)), vec3f(.9, .9, .82), fr * .7), vec3f(.05, .04, .04), h0.y) * tx;
    // lava in the calderas, brightest in the middle, breathing
    em = vec3f(2.4, .55, .08) * ss(.5, 1., h0.y) * ss(.78, .86, vN(n * 7. + sd * 1.7)) * (.7 + .3 * sin(t * .8 + sv * 30.)) + vec3f(1.2, .2, .03) * h0.y * ss(.04, 0., abs(vN(n * 40.) - .5)) * .6;
  } else if (k == 3) {
    a = mix(mix(vec3f(.5, .24, .14), vec3f(.72, .5, .36), ss(.3, .7, vN(n * 5. + sd))), vec3f(.2, .1, .08), h0.y * .7) * tx;
    a = mix(a, vec3f(.9, .92, .95), ss(.86, .92, abs(n.y) + .05 * vN(n * 12.)));
  } else {
    let tint = mix(vec3f(.5, .49, .5), vec3f(.55, .5, .44), fract(sd * .37));
    a = tint * (.75 + .5 * vN(n * 14. + sd)) * (1. - .55 * h0.y) * tx;
  }
  a = a * (1. + .8 * h0.z);
  return a * lit + em;
}
fn cloudK(n: vec3f) -> f32 { let w = vN(n * 7. + 2.); return ss(.5, .74, vN(n * 5. + vec3f(g.cam.w * .004, 0., 0.) + w) * .6 + vN(n * 14. + g.cam.w * .006) * .4) * .85; }
// a planet seen as a ball: n its surface normal (in space), rs how much of the sun its ring hides there
fn planetC(n: vec3f, rd: vec3f, R: f32, sd: u32, amp: f32, sea: f32, pi: i32, L: vec3f, rs: f32, air: f32, ice: f32, v: f32) -> vec3f {
  let xz = vec2f(atan2(n.x, n.y), asin(clamp(n.z, -1., 1.))) * R;
  let h = landP(xz, R, sd, amp, sea, v); let fz = frozenK(xz.y, R, ice);
  let e = vN(n * 40.); let b = pi * 9; let lit = ss(-.12, .35, dot(n, L)) * (1. - .7 * rs);
  var c = mix(landC(h, .9 - .3 * ss(60., 260., h) * e, .5, e, vN(n * 9. + 3.), pi), PALS[b + 5], fz * .85) * (lit * 1.5 + .012);
  // seas: shallows paler, the deeps darker; frozen, a sheet of ice; on a scorched world, lava
  if (h < 0.) { c = mix(PALS[b + 6] * mix(1.7, .65, ss(0., -260., h)) * (3.2 * lit + .03 + select(0., 2.5, pi == 4)) + SUNA * pow(sat(dot(reflect(rd, n), L)), 60.) * lit * .8, vec3f(.78, .86, .95) * (lit * 1.4 + .015), fz); }
  c += vec3f(2., .5, .08) * volcF(xz, R, sd, v).y * .8;
  if (pi == 4) { c += vec3f(1.5, .35, .05) * ss(.04, .0, abs(vN(n * 13.) - .5)) * (1.1 - lit) * step(0., h); }
  c = mix(c, vec3f(.92, .93, 1.) * (lit * 1.5 + .03), cloudK(n) * select(1., .25, pi == 4));
  // auroras, on worlds with a strong field: a ragged oval of light round each pole, on the night side
  if (fract(f32(sd) * .618) < .45 && pi != 4) {
    let lo = atan2(n.x, n.y); let wob = vN(vec3f(cos(lo) * 2., sin(lo) * 2., g.cam.w * .05 + f32(sd)));
    let ov = exp(-pow((abs(n.z) - .9 - .05 * wob) / .016, 2.)) * .7;
    c += mix(vec3f(.1, 1., .45), vec3f(.75, .2, .9), ss(.4, .8, vN(vec3f(cos(lo) * 5., sin(lo) * 5., g.cam.w * .1)))) * ov * (1. - lit) * (.4 + 1.2 * vN(vec3f(cos(lo) * 40., sin(lo) * 40., g.cam.w * .5)));
  }
  return c + PALS[b + 8] * pow(1. - sat(dot(n, -rd)), 3.) * (.1 + lit) * 1.3 * air;
}
// how bright a comet's tail is along ray rd: it leaves the head P along a, bending by q towards its end, len long, w0
// wide at the head and widening by wk of the way out; st: its seed, for the streaks
fn ctail(rd: vec3f, P: vec3f, a: vec3f, q: vec3f, len: f32, w0: f32, wk: f32, bt: f32, st: f32) -> f32 {
  let ab = dot(rd, a); let sn = max(sqrt(max(1. - ab * ab, 0.)), .25);
  let s = clamp((ab * dot(rd, P) - dot(a, P)) / max(1. - ab * ab, 1e-4), 0., len); let u = s / len;
  // (a point of the tail behind the camera or past what hides it: its distance from the nearest end of the ray)
  let C = P + a * s + q * (u * u * len);
  let w = w0 + wk * s; let d = length(C - rd * clamp(dot(C, rd), 0., bt));
  let str = .45 + .9 * vN(vec3f(u * 18. - g.cam.w * .2, st, dot(C - P, cross(a, rd)) / (w * sn) * 1.5));
  // from inside the tail it is a thin haze all round, fainter than it looks from outside
  let sc = clamp(-dot(a, P), 0., len); let wc = w0 + wk * sc; let ins = mix(.22, 1., ss(.4, 1.6, length(P + a * sc) / wc));
  return exp(-d * d / (w * w)) * pow(1. - u, 1.5) * ss(0., .03, u) * str * min(w0 * 6. / w, 1.) / sn * ins;
}
// a ringworld broken into arcs, round centre P (from the camera), radius R, axis n: x colour, w how much it covers
fn ringworld(rd: vec3f, P: vec3f, R: f32, n: vec3f, sd: f32, px: f32, bt: f32) -> vec4f {
  let H = R * .05; let ro = -P; let rp = ro - n * dot(ro, n); let dp = rd - n * dot(rd, n);
  let a = dot(dp, dp); let b = dot(rp, dp); let c = dot(rp, rp) - R * R; let D = b * b - a * c;
  if (D < 0. || a < 1e-8) { return vec4f(0.); }
  let e1 = normalize(cross(n, select(vec3f(1., 0., 0.), vec3f(0., 0., 1.), abs(n.x) > .9))); let e2 = cross(n, e1);
  for (var k = 0; k < 2 + zi(); k++) {
    let t = (-b + select(-1., 1., k == 1) * sqrt(D)) / a;
    if (t <= 0. || t > bt) { continue; }
    let q = ro + rd * t; let hh = dot(q, n) / H; let qp = q - n * dot(q, n); let an = atan2(dot(qp, e2), dot(qp, e1));
    let ca = vec3f(cos(an) * 3., sin(an) * 3., sd);
    let fw = px * t / H * 2.;
    let keep = ss(.40, .43, vN(ca) + .02 * vN(ca * 9.)) * ss(.5 + fw, .5 - fw, abs(hh));
    if (keep < .01) { continue; }
    let inw = -qp / R; let f = vec3f(an * 60. / 3.14159, hh * 6., sd);
    var col: vec3f;
    if (dot(rd, inw) > 0.) {
      // its outer face, away from the star: dark plating and the last few lights
      col = vec3f(.035, .035, .045) * (.6 + .8 * vN(f * vec3f(4., 1., 1.))) + vec3f(1., .7, .4) * pow(vN(f * vec3f(25., 8., 1.)), 14.) * 2.;
    } else {
      // its inner face, lit full by the star: land and seas gone wild, under cloud, and the walls at its edges
      let w = vN(f * vec3f(.6, 1., 1.) + 3.) * .65 + vN(f * vec3f(2.5, 4., 1.)) * .35;
      col = mix(vec3f(.05, .14, .3), mix(vec3f(.16, .3, .1), vec3f(.45, .38, .25), ss(.62, .8, w)), ss(.48, .52, w));
      col = mix(col, vec3f(.9), ss(.55, .75, vN(f * vec3f(1.5, 3., 1.) + g.cam.w * .02)) * .7);
      col = mix(col, vec3f(.3, .3, .34), ss(.36, .44, abs(hh))) * 1.6;
    }
    return vec4f(col, keep);
  }
  return vec4f(0.);
}
// a shell begun round a star and never finished: radius R round P, built most on the side its axis n points to
fn dshell(rd: vec3f, P: vec3f, R: f32, n: vec3f, sd: f32, px: f32, bt: f32) -> vec4f {
  let b = dot(P, rd); let m2 = dot(P, P) - b * b;
  if (m2 > R * R) { return vec4f(0.); }
  let hc = sqrt(R * R - m2);
  for (var k = 0; k < 2 + zi(); k++) {
    let t = b + select(-hc, hc, k == 1);
    if (t <= 0. || t > bt) { continue; }
    let nn = (rd * t - P) / R;
    let bu = dot(nn, n) * .5 + .5 + (vN(nn * 3. + sd) - .5) * .7;
    // panels on the faces of a cube blown up to the sphere, eight by eight on each
    let an = abs(nn); var fc = select(0., 3., nn.x < 0.); var uv = nn.yz / an.x;
    if (an.y > an.x && an.y > an.z) { fc = select(1., 4., nn.y < 0.); uv = nn.xz / an.y; } else if (an.z > an.x) { fc = select(2., 5., nn.z < 0.); uv = nn.xy / an.z; }
    let g2 = uv * 4.; let ce = vec3f(floor(g2), fc * 7.); let fr = fract(g2);
    let ed = min(min(fr.x, 1. - fr.x), min(fr.y, 1. - fr.y)); let fw = px * t / R * 4. * 1.5;
    let hp = h3(ce + sd);
    let pan = step(hp.x, ss(.45, .75, bu)) * ss(.03, .03 + fw, ed);
    let str = ss(.35, .55, bu) * ss(.04 + fw, .04, ed) * .9;
    let cov = max(pan, str);
    if (cov < .01) { continue; }
    var col = vec3f(.3, .31, .35) * select(.08, 1.2, dot(rd, nn) > 0.);
    if (pan > .5) {
      if (dot(rd, nn) > 0.) { col = vec3f(.85, .7, .48) * (.25 + .35 * hp.y + .2 * vN(nn * 40.)) * (.6 + .4 * ss(0., .15, ed)); }
      else { col = vec3f(.03, .032, .04) * (.7 + .6 * vN(nn * 30.)) + vec3f(1., .65, .35) * pow(h3(vec3f(floor(g2 * 6.), fc + sd)).x, 30.) * 3.; }
    }
    return vec4f(col, cov);
  }
  return vec4f(0.);
}
// a derelict ship, as a distance: p in units of its half-length, its long axis along x. A spine with tanks, a bridge
// at the bow, an engine bell aft, and a wheel on four spokes with a third of it torn away.
fn wreckD(p: vec3f, sd: f32) -> f32 {
  let rr = length(p.yz); let a = atan2(p.z, p.y);
  var d = max(rr - .06 - .03 * step(p.x, -.15), abs(p.x) - .8);
  d = min(d, length(p - vec3f(.8, 0., 0.)) - .13);
  d = min(d, max(abs(rr - .1 - (-.78 - p.x) * 1.1) - .012, max(-.98 - p.x, p.x + .78)));
  d = min(d, length(vec3f(abs(p.x + .4) - .14, p.y, p.z)) - .125);
  let wh = max(length(vec2f(rr - .5, p.x - .15)) - .05, (.44 - vN(vec3f(cos(a), sin(a), sd) * 1.7)) * .6);
  let sk = max(length(vec2f(p.x - .15, min(abs(p.y), abs(p.z)))) - .016, rr - .5);
  d = min(d, min(wh, sk));
  // a hole blown in the bridge
  return max(d, .11 - length(p - vec3f(.86, .09, .05)));
}
fn wreck(rd: vec3f, P: vec3f, R: f32, n: vec3f, sd: f32, px: f32, bt: f32, L: vec3f) -> vec4f {
  let b = dot(P, rd); let m2 = dot(P, P) - b * b;
  if (m2 > R * R) { return vec4f(0.); }
  let hc = sqrt(R * R - m2); let t0 = max(b - hc, 0.); let t1 = min(b + hc, bt);
  if (t1 <= t0) { return vec4f(0.); }
  // its own frame, tumbling slowly end over end
  let e1 = normalize(cross(n, select(vec3f(1., 0., 0.), vec3f(0., 0., 1.), abs(n.x) > .9))); let e2 = cross(n, e1);
  let ca = cos(g.cam.w * .03 + sd); let sa = sin(g.cam.w * .03 + sd); let a0 = n * ca + e2 * sa; let a2 = e2 * ca - n * sa;
  let ro = vec3f(dot(-P, a0), dot(-P, e1), dot(-P, a2)) / R; let rl = vec3f(dot(rd, a0), dot(rd, e1), dot(rd, a2));
  let Ll = vec3f(dot(L, a0), dot(L, e1), dot(L, a2));
  var s = t0 / R; var hit = false;
  for (var k = 0; k < 48 + zi(); k++) {
    let d = wreckD(ro + rl * s, sd);
    if (d < max(.0015, px * s)) { hit = true; break; }
    s += d; if (s > t1 / R) { break; }
  }
  if (!hit) { return vec4f(0.); }
  let q = ro + rl * s; let e = max(.003, px * s * 2.); let d0 = wreckD(q, sd);
  let nl = normalize(vec3f(wreckD(q + vec3f(e, 0., 0.), sd) - d0, wreckD(q + vec3f(0., e, 0.), sd) - d0, wreckD(q + vec3f(0., 0., e), sd) - d0));
  // plating in panels, scorched in patches; a very few lights still burn
  let pn = h3(floor(q * vec3f(22., 30., 30.)) + sd).x; let sc = ss(.45, .7, vN(q * 5. + sd));
  var col = mix(vec3f(.34, .35, .38), vec3f(.2, .13, .09), sc) * (.65 + .5 * pn) * (max(dot(nl, Ll), 0.) * 1.5 + .025 + .05 * sat(nl.y * .5 + .5));
  col += vec3f(1., .75, .4) * step(.996, h3(floor(q * vec3f(90., 70., 70.)) + sd).y) * (.6 + .4 * sin(g.cam.w * 3. + pn * 40.)) * 1.5;
  return vec4f(col, 1.);
}
// A giant planet: no ground, only cloud in bands round the axis its rings lie about, each band sliding past its
// neighbours, with storms that last and lightning on the night side. k: 0 tan and brown with a great red storm, 1 pale
// gold, 2 calm cyan, 3 deep blue with a dark storm and white streaks, 4 scorched (its clouds glow), 5 pearl, 6 puffed
// up in pale haze. Three colours each: the dark belts, the bright zones, the storm. e: a pixel's width on the ball.
const GNT = array<vec3f, 21>(
  vec3f(.40, .22, .12), vec3f(.86, .74, .57), vec3f(.80, .20, .08),
  vec3f(.60, .47, .27), vec3f(.92, .81, .55), vec3f(.97, .93, .82),
  vec3f(.33, .64, .70), vec3f(.55, .86, .87), vec3f(.92, .98, .98),
  vec3f(.07, .16, .58), vec3f(.18, .36, .88), vec3f(.02, .04, .20),
  vec3f(.04, .025, .035), vec3f(.15, .06, .05), vec3f(1., .4, .1),
  vec3f(.58, .58, .63), vec3f(.87, .87, .92), vec3f(.97, .97, 1.),
  vec3f(.68, .46, .60), vec3f(.92, .76, .83), vec3f(1., .9, .95));
fn gturn(n: vec3f, a: f32) -> vec3f { let c = cos(a); let s = sin(a); return n * c + cross(BAX, n) * s + BAX * dot(BAX, n) * (1. - c); }
fn giantS(n: vec3f, rd: vec3f, L: vec3f, sd: f32, k: i32, rs: f32, e: f32) -> vec3f {
  let t = g.cam.w; let y = dot(n, BAX); let calm = select(1., .3, k == 2 || k == 5 || k == 6);
  let nb = 5. + 5. * fract(sd * .371); let bi = y * nb; let sp = sin(bi * 1.7 + sd);
  // the whole turns; each band slides at its own speed (the clouds are looked up twice, half a beat apart, and the two
  // blended, so the sliding never winds them up)
  let base = t * .006; let ph = fract(t / 500. + vec2f(0., .5)); let wq = 1. - abs(2. * ph - 1.);
  let m0 = gturn(n, base + sp * ph.x * 2.); let m1 = gturn(n, base + sp * ph.y * 2.);
  let w = vN(m0 * 5. + sd) * wq.x + vN(m1 * 5. + sd + 7.) * wq.y;
  let fine = ss(.03, .006, e);
  let w2 = (vN(m0 * vec3f(14.) + sd * 2.) * wq.x + vN(m1 * vec3f(14.) + sd * 2. + 7.) * wq.y) * fine + .5 * (1. - fine);
  let bv = .5 + .5 * sin(bi * 3.14159 + ((w - .5) * 2.6 + (w2 - .5) * 1.2) * calm + sin(bi * .7 + sd) * 1.5);
  var alb = mix(GNT[k * 3], GNT[k * 3 + 1], ss(.25, .75, bv));
  // thin streaks along the bands, and festoons where a belt meets a zone
  let st = vN(vec3f(y * 70., w * 3., sd)) * fine + .5 * (1. - fine);
  alb *= (.82 + .36 * st * mix(1., .4, 1. - calm)) * (1. - .25 * calm * ss(.35, .5, bv) * ss(.65, .5, bv) * ss(.5, .75, w2));
  // the poles darker and bluer
  alb = mix(alb, alb * vec3f(.6, .68, .85), ss(.6, .95, abs(y)));
  // storms: ovals that turn with their own band; the first a great one on the giants that have it
  for (var j = 0; j < 3 + zi(); j++) {
    let hh = h3(vec3f(sd, f32(j) * 3.7, 2.)); let ys = (hh.x - .5) * 1.1; let big = select(.35, 1., j == 0 && (k == 0 || k == 3));
    if (calm < .5 && j > 0) { break; }
    let r = (.05 + .05 * hh.z) * (1. + 1.4 * big) * select(1., .5, calm < .5);
    let ms = gturn(n, base + sin(ys * nb * 1.7 + sd) * t * .004 - hh.y * 6.283);
    let e1 = normalize(cross(BAX, vec3f(0., 0., 1.))); let cc = normalize(e1 * sqrt(1. - ys * ys) + BAX * ys);
    let dy = y - ys; let dv = ms - cc; let dh = sqrt(max(dot(dv, dv) - dy * dy, 0.));
    let q = vec2f(dh, dy * 1.9) / r; let d2 = dot(q, q);
    if (d2 < 4.) {
      let sw = .5 + .5 * sin(atan2(q.y, dot(dv, cross(BAX, cc)) / r) * 2. + sqrt(d2) * 7. - t * .05);
      let sc = mix(GNT[k * 3 + 2], select(GNT[k * 3 + 1], GNT[k * 3], k == 3), .25 * sw);
      alb = mix(alb, sc, exp(-d2 * 1.6) * mix(.55, .95, big) * ss(.6, .1, e / r * 3.));
    }
  }
  // (a deep-blue giant's white streaks of high cloud)
  if (k == 3) { alb = mix(alb, vec3f(.9, .95, 1.), ss(.72, .8, vN(vec3f(m0.x * 3., y * 26., m0.z * 3.) + sd)) * .7 * fine); }
  let lit = ss(-.1, .45, dot(n, L)) * (1. - .7 * rs); let mu = sat(dot(n, -rd));
  var c = alb * (lit * 1.05 + .006) * (.45 + .55 * pow(mu, .45));
  // lightning in the storm bands of the night side
  if (k == 0 || k == 3) {
    let cell = floor(m0 * 26.); let fl = h3(cell + floor(t * 2.5) * .37 + sd);
    c += vec3f(.75, .85, 1.) * step(.9965, fl.x) * ss(.45, .6, w) * (1. - lit) * fine * 3. * (1. - ss(.5, .9, abs(y)));
  }
  // scorched: the belts glow from within, brightest where the star stands overhead
  if (k == 4) {
    let hot = ss(.75, .2, bv) * (.35 + .9 * w2 * w);
    c += vec3f(1.5, .36, .06) * hot * (.35 + .5 * ss(-.3, 1., dot(n, L))) + vec3f(1.5, .6, .25) * pow(sat(dot(n, L)), 4.) * .12;
  }
  // the haze at the limb
  let rim = select(select(vec3f(.9, .75, .55), vec3f(.4, .7, 1.), k == 2 || k == 3), select(vec3f(1., .45, .2), vec3f(1., .8, .9), k == 6), k == 4 || k == 6);
  return c + rim * pow(1. - mu, select(3., 1.6, k == 6)) * (.06 + lit) * select(.7, 1.2, k == 6);
}
// A belt of small bodies round the system's centre P (P.w its outer radius, Q.w the inner as a share of it; S.x its
// half thickness, S.y how dense it is), in the plane the worlds circle in. Kinds (Q.z): 0 silicate, 1 carbonaceous,
// 2 metallic, 3 icy (a Kuiper belt), 4 a disc of dust round a young star. From afar it is a ring of dust lit by the
// star, gapped and clumped, brightest looking back towards the star (fine dust throws light forwards); from within,
// a field of rocks all round, each alone in a cell of a grid walked along the ray, those too far to make out glinting.
const BLC = array<vec3f, 6>(vec3f(.95, .78, .58), vec3f(.5, .42, .36), vec3f(.85, .86, .92), vec3f(.62, .78, 1.), vec3f(1.1, .68, .42), vec3f(.8, .5, .4));
const BRC = array<vec3f, 6>(vec3f(.52, .45, .37), vec3f(.24, .21, .19), vec3f(.6, .6, .64), vec3f(.78, .86, .95), vec3f(.6, .45, .35), vec3f(.4, .25, .2));
// how much of the belt there is at p (from the system's centre): the ring, its gaps and clumps, thinning off its plane.
// tw > 5: trojans, only round the two points 60 degrees either side of a0 (where their giant is), on its orbit, which
// is tilted by tw - 10 (it rises and falls by that share of its radius as it goes round)
fn beltD(p0: vec3f, R0: f32, R1: f32, H: f32, sd: f32, a0: f32, tw: f32) -> f32 {
  var p = p0; let r = length(p.xz); let u = (r - R0) / (R1 - R0); if (u < 0. || u > 1.) { return 0.; }
  let a = atan2(p.z, p.x);
  if (tw > 5.) {
    p.y -= (tw - 10.) * sin(a) * r;
    let d = abs(abs(fract((a - a0) / 6.2831853 + .5) - .5) * 6.2831853 - 1.0471976);
    let lobe = exp(-d * d / .09) * (.7 + .3 * exp(-pow((u - .5) / .25, 2.)));
    return lobe * (.55 + .9 * vN(vec3f(u * 7., a * 9., sd))) * exp(-p.y * p.y / (H * H));
  }
  let gaps = .45 + .55 * ss(.04, .2, abs(fract(u * 5.3 + sd * .13) - .5)) * (.75 + .25 * sin(u * 61. + sd));
  let clump = .55 + .9 * vN(vec3f(u * 9., a * 5., sd));
  return ss(0., .12, u) * ss(1., .7, u) * gaps * clump * exp(-p.y * p.y / (H * H));
}
fn belt(rd: vec3f, c0: vec3f, P: vec4f, Q: vec4f, S: vec4f, px: f32, bt: f32) -> vec3f {
  var c = c0; let o = -P.xyz; let R1 = P.w; let R0 = P.w * Q.w; let H = S.x; let k = i32(Q.z); let sd = Q.y;
  // the dust: along the ray as far as it stays within the slab |y| < 2.5 H and inside the ring's outer edge
  var ta = 0.; var tb = bt; let hs = 2.5 * H + select(0., abs(S.w - 10.) * R1, S.w > 5.);
  if (abs(rd.y) > 1e-6) { let ya = (-hs - o.y) / rd.y; let yb = (hs - o.y) / rd.y; ta = max(min(ya, yb), 0.); tb = min(max(ya, yb), bt); }
  else if (abs(o.y) > hs) { tb = -1.; }
  let a2 = dot(rd.xz, rd.xz); let bq = dot(o.xz, rd.xz); let cq = dot(o.xz, o.xz) - R1 * R1; let dc = bq * bq - a2 * cq;
  if (dc > 0. && a2 > 1e-9) { let sq = sqrt(dc); ta = max(ta, (-bq - sq) / a2); tb = min(tb, (-bq + sq) / a2); } else { tb = -1.; }
  if (tb > ta) {
    let dt = (tb - ta) / 12.; var acc = 0.; var tau = 0.;
    for (var j = 0; j < 12 + zi(); j++) {
      let p = o + rd * (ta + (f32(j) + .5) * dt); let d = beltD(p, R0, R1, H, sd, S.z, S.w); let r = max(length(p), 1.);
      let fw = pow(sat(dot(-rd, p / r)), 8.);
      acc += d * min(R0 * R0 / (r * r), 2.) * (.55 + select(.9, 3., k == 4) * fw) * dt; tau += d * dt;
    }
    let gain = S.y * select(.12, .3, k == 4) / H;
    c = c * exp(-tau * gain * select(.15, .5, k == 1)) + BLC[k] * (1. - exp(-acc * gain)) * select(.75, 1.4, k == 4);
  }
  // the rocks, from within or near the belt (a debris disc's are too fine to make out)
  let rc = length(o.xz);
  if (k != 4 && abs(o.y) < hs + .5 * H && rc > R0 * .9 && rc < R1 * 1.1) {
    let cs = 6000.; var cell = floor(o / cs); let st = sign(rd); let ad = max(abs(rd), vec3f(1e-6));
    var tm = ((cell + max(st, vec3f(0.))) * cs - o) / select(rd, vec3f(1e-6), abs(rd) < vec3f(1e-6)); let td = cs / ad;
    tm = select(tm, vec3f(1e30), abs(rd) < vec3f(1e-6));
    var tc0 = 0.;
    for (var j = 0; j < 28 + zi(); j++) {
      if (tc0 > bt) { break; }
      let hh = h3(cell + vec3f(sd * 1.7, sd * .3, 11.)); let C = (cell + .2 + .6 * h3(cell * 1.31 + sd)) * cs;
      if (hh.x < beltD(C, R0, R1, H, sd, S.z, S.w) * S.y * .45) {
        let rr = cs * (.012 + .09 * pow(hh.y, 4.)); let oc = C - o; let tcc = dot(oc, rd); let d2 = dot(oc, oc) - tcc * tcc;
        let L = normalize(-C); let lit = min(R0 * R0 / dot(C, C), 2.) * 1.8;
        let col = BRC[k] * (.75 + .5 * hh.z); let fade = ss(28. * cs * .95, 28. * cs * .4, tcc);
        if (tcc > 0. && tcc < bt) {
          if (d2 < rr * rr) {
            // a lumpy rock, turning slowly on itself; a metallic one shines where the star catches it
            let th = tcc - sqrt(rr * rr - d2); let n0 = normalize(o + rd * th - C);
            let sp = g.cam.w * (.05 + .2 * hh.z); let cr = cos(sp); let sr = sin(sp); let nq = vec3f(n0.x * cr - n0.z * sr, n0.y, n0.x * sr + n0.z * cr);
            let n = normalize(n0 + (vec3f(vN(nq * 3. + hh * 9.), vN(nq * 3. + 4. + hh * 9.), vN(nq * 3. + 8. + hh * 9.)) - .5) * 1.1);
            let lam = sat(dot(n, L)); let spec = select(0., pow(sat(dot(reflect(-L, n), -rd)), 24.) * 1.5, k == 2);
            let pit = .75 + .25 * vN(nq * 14. + hh * 5.);
            c = mix(c, col * pit * (lam * lit + .012) + vec3f(spec * lit), fade);
            break;
          }
          let w = max(tcc * px, 1.);
          c += col * lit * exp(-d2 / (w * w * 1.5)) * min(rr / w, 1.) * fade;
        }
      }
      // on to the next cell along the ray
      if (tm.x < tm.y && tm.x < tm.z) { tc0 = tm.x; cell.x += st.x; tm.x += td.x; }
      else if (tm.y < tm.z) { tc0 = tm.y; cell.y += st.y; tm.y += td.y; }
      else { tc0 = tm.z; cell.z += st.z; tm.z += td.z; }
    }
  }
  return c;
}
// c0: what is behind; nothing further than tmax is drawn
fn bodies(rd: vec3f, c0: vec3f, px: f32, tmax: f32) -> vec3f {
  var c = c0; var bt = tmax; var bi = -1; var ba = 0.; let n = i32(g.bn.x); let t = g.cam.w;
  for (var i = 0; i < n; i++) {
    let P = g.bd[i * 4]; let Q = g.bd[i * 4 + 1]; let ty = i32(Q.x);
    let b = dot(P.xyz, rd);
    if ((ty > 3 && ty != 6 && ty != 7 && ty != 11) || (b < 0. && dot(P.xyz, P.xyz) > P.w * P.w)) { continue; }
    let dm = length(cross(P.xyz, rd));
    if (ty == 1 && b > 0.) {
      // a sun's corona; from far away a steady point of light to steer by
      // (the point comes up out of the sky's own stars as the sun is neared, from a star cell off: the suns of the
      // cells around are listed only that far, and would else spring up at full strength close by)
      // (a variable swells and fades in a slow beat)
      let col = STC[i32(Q.z)] * select(1., 1. + .45 * sin(t * .25), ty == 1 && Q.w > 3.5 && Q.w < 4.5);
      // (seen from near, the glow round the limb is held back so that what stands off it shows)
      c += col * (exp(-max(dm - P.w, 0.) / (P.w * .3)) * mix(.9, .3, ss(30., 300., P.w / (b * px))) + pow(P.w / max(dm, P.w), 2.5) * .16 + exp(-pow(dm / (b * px * 1.8), 2.)) * 3. * ss(3., .8, P.w / (b * px)) * ss(5e7, 2e7, b));
      if (P.w > b * px * 10. && dm > P.w * .97 && dm < P.w * 2.4) {
        // From near: prominences, tongues of gas standing off the limb where the field holds them up (tall and slow on
        // a red giant, none on a white dwarf); streamers, the rays of the corona; and now and then a flare
        let k = i32(Q.z); let q = normalize(rd * b - P.xyz); let hg = max(dm - P.w, 0.) / P.w;
        // (a flare star's eruptions are far greater; a Wolf-Rayet star's gas streams off it; a brown dwarf has none)
        let pk = select(select(select(1., .5, k == 1), 1.8, k == 2 || k == 8), 0., k == 3 || k == 5) * select(1., 2.2, k == 7) * select(1., 2.6, Q.w > 4.5);
        let ar = pow(sat(vN(q * 5. + Q.y + vec3f(0., t * .02, 0.)) * 1.6 - .5), 2.);
        let fl = vN(q * 24. + vec3f(0., -t * .12 - hg * 5., Q.y));
        c += mix(vec3f(1.3, .3, .12), col, .35) * ar * exp(-hg / (.05 + .28 * ar * pk)) * (.35 + 1.3 * fl) * 5. * pk * ss(.97, 1., dm / P.w);
        c += col * pow(vN(q * 8. + Q.y * 2.), 3.) * exp(-hg / .6) * select(.5, 1.2, k == 1) * ss(.97, 1.02, dm / P.w);
        let ft = t * .04 + Q.y; let fp = normalize(h3(vec3f(floor(ft), Q.y, 1.)) - .5); let fx = fract(ft);
        c += vec3f(1.2, 1., .85) * exp(-fx * 6.) * ss(0., .04, fx) * exp(-length(q - fp) * 7.) * exp(-hg / .3) * 5. * pk;
      }
      if (Q.w > .5 && Q.w < 2.5) {
        // a white dwarf sweeps two beams around; a pulsar spins them many times faster, and flashes each time one
        // passes over the camera
        let ps = Q.w > 1.5; let wv = t * select(.9, 7., ps);
        let ax = normalize(vec3f(sin(wv) * select(.5, 1.2, ps), 1., cos(wv) * select(.5, 1.2, ps))); let cr = cross(rd, ax); let cl = max(length(cr), 1e-4);
        let s = dot(cross(P.xyz, rd), cr) / (cl * cl);
        let bw = P.w * 1.2 + abs(s) * select(0., .012, ps);
        c += col * exp(-abs(dot(P.xyz, cr)) / cl / bw) * sqrt(P.w * 1.2 / bw) * exp(-abs(s) / (P.w * select(70., 200., ps))) * step(0., dot(P.xyz + ax * s, rd)) * select(1.6, 3., ps);
        if (ps) {
          let fl = pow(abs(dot(ax, normalize(P.xyz))), 80.);
          c += vec3f(.8, .9, 1.) * fl * (exp(-dm / (P.w * 40.)) * 2. + exp(-pow(dm / (b * px * 2.), 2.)) * 10. + .04);
        }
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
    if (ty == 1) { bc = sunS(nr, rd, i32(Q.z), Q.y) * select(1., 1. + .45 * sin(t * .25), Q.w > 3.5 && Q.w < 4.5); }
    else if (ty == 6) { bc = moonS(nr, rd, L, Q.y, 0, px * max(bt, 0.) / P.w) * .6 + vec3f(.5, .7, 1.) * pow(vN(nr * 5. + t * .3), 4.) * S.w * 2.; }
    else if (ty == 7) {
      // a rogue world: no sun, only the faint light of the stars round it and its own warmth glowing through cracks
      let e = vN(nr * 6. + Q.y) * .6 + vN(nr * 19.) * .4;
      let cr = ss(.05, .0, abs(vN(nr * 8. + Q.y * 3. + e) - .5)) * ss(.5, .75, vN(nr * 3. - Q.y));
      bc = mix(vec3f(.02, .025, .04), vec3f(.07, .08, .1), e) * (.4 + .6 * sat(nr.y * .5 + .5)) + vec3f(1., .3, .07) * cr * (.35 + .15 * sin(t * .5 + Q.y))
        + vec3f(.25, .35, .65) * pow(1. - sat(dot(nr, -rd)), 4.) * .3;
    }
    else if (ty == 3) { bc = moonS(nr, rd, L, Q.y, i32(Q.z), px * max(bt, 0.) / P.w); }
    else {
      var rs = 0.;
      if (Q.w > .5) { let sr = -dot(p, BAX) / dot(L, BAX); if (sr > 0.) { rs = ringA(length(p + L * sr) / P.w); } }
      if (ty == 11) { bc = giantS(nr, rd, L, Q.y, i32(Q.z), rs, px * max(bt, 0.) / P.w); } else {
      bc = planetC(nr, rd, P.w, u32(Q.y), S.x, S.y, i32(Q.z), L, rs, 1., S.z, S.w); }
    }
    c = mix(c, bc, ba);
  }
  for (var i = 0; i < n; i++) {
    let P = g.bd[i * 4]; let Q = g.bd[i * 4 + 1]; let ty = i32(Q.x);
    if ((ty == 2 || ty == 5 || ty == 3 || ty == 11) && Q.w > .5) {
      // a ring, in the planet's shadow on the far side
      let dn = dot(rd, BAX); let tr = dot(P.xyz, BAX) / dn;
      if (tr > 0. && tr < bt) {
        let q = rd * tr - P.xyz; let r = length(q) / P.w;
        if (r < 2.5) {
          let L = g.bd[i * 4 + 3].xyz; let qs = dot(q, L); let b = select(i32(Q.z), 0, ty == 11) * 9;
          let sh = select(1., ss(P.w * .93, P.w * 1.07, length(q - L * qs)), qs < 0.);
          var rc = mix(PALS[b + 5], PALS[b + 7], ss(1.4, 2.3, r)); if (ty == 3) { rc = mix(vec3f(.75, .8, .9), vec3f(.9, .7, .5), fract(Q.y * .37)); }
          if (ty == 11) { let gk = i32(Q.z) * 3; rc = mix(GNT[gk + 1], mix(GNT[gk], vec3f(.8, .82, .9), .4), ss(1.4, 2.3, r)) * 1.2; }
          c = mix(c, rc * (.06 + sh) * .7, ringA(r) * (.55 + .35 * sin(r * 97.)) * ss(2.4, 2.2, r) * ss(0., .04, abs(dn)));
        }
      }
    }
    if (ty == 6 && dot(P.xyz, P.xyz) < P.w * P.w * 1e10) {
      // a comet: a head of gas round it, and two tails blown from the star: a straight blue one of gas and a curved
      // pale gold one of dust, lagging behind the way it moves
      let S = g.bd[i * 4 + 2]; let L = g.bd[i * 4 + 3].xyz; let act = S.w; let b = dot(P.xyz, rd);
      if (b > 0. && b < bt) {
        let dm = length(cross(P.xyz, rd)); let rc = P.w * (5. + 30. * act);
        c += vec3f(.75, .92, 1.) * (exp(-dm / rc * 2.5) * (.05 + 1.4 * act) + exp(-pow(dm / (b * px * 1.5), 2.)) * (.3 + 2.5 * act));
      }
      if (Q.w > .5) {
        // a sungrazer has broken up: five pieces strung out behind and ahead along its path, each a small head of gas
        for (var k = 0; k < 5 + zi(); k++) {
          let hk = h3(vec3f(f32(k), Q.y, 3.)); let B = P.xyz + S.xyz * (f32(k) - 2.2 + hk.x) * 5e4 + (hk - .5) * 1.2e4; let b2 = dot(B, rd);
          if (b2 > 0. && b2 < bt) {
            let d2 = length(cross(B, rd));
            c += vec3f(.8, .92, 1.) * (exp(-d2 / (P.w * (3. + 14. * act))) * (.05 + 1.1 * act) + exp(-pow(d2 / (b2 * px * 1.3), 2.)) * (.3 + 2. * act)) * (.4 + .6 * hk.y);
          }
        }
      }
      if (act > .01) {
        c += vec3f(.3, .6, 1.4) * act * .8 * ctail(rd, P.xyz, -L, vec3f(0.), 7e5 * act, 3000., .06, bt, Q.y);
        let dd = normalize(-L - S.xyz * .3);
        c += vec3f(1., .82, .55) * act * 1.1 * ctail(rd, P.xyz, dd, -S.xyz * .45, 5.5e5 * act, 4500., .2, bt, Q.y + 9.);
      }
    }
    // (only near enough for 32-bit floats to tell the two stars apart; this far off it is all one point anyway)
    if (ty == 1 && Q.w > 2.5 && Q.w < 3.5 && dot(P.xyz, P.xyz) < P.w * P.w * 1e9) {
      // a white dwarf feeding on its twin (always the list's first body): a stream of gas falls off the twin, curves
      // round, and spirals into a hot disc round the dwarf, white at its heart and orange at its rim
      let D = g.bd[0].xyz; let Rd = g.bd[0].w; let ab = normalize(P.xyz - D); let N = normalize(vec3f(0., 1., .2));
      let tg = normalize(cross(N, ab));
      // (drawn from where it meets the disc back to the twin, so it is brightest where it falls in)
      let st = D + ab * Rd * .95; let en = P.xyz + tg * P.w * 2.6; let ln = length(en - st);
      c += vec3f(1., .6, .3) * ctail(rd, en, (st - en) / ln, tg * .2, ln * 1.02, Rd * .05, .03, bt, 3.) * 5.;
      let dn = dot(rd, N);
      if (abs(dn) > 1e-4) {
        let tr = dot(P.xyz, N) / dn;
        if (tr > 0. && tr < bt) {
          let q = rd * tr - P.xyz; let r = length(q) / P.w;
          if (r > 1. && r < 4.) {
            let an = atan2(dot(q, tg), dot(q, ab));
            let sw = vN(vec3f(cos(an - t * 1.5 / pow(r, 1.5) - log(r) * 3.) * 3., sin(an - t * 1.5 / pow(r, 1.5) - log(r) * 3.) * 3., r * 2.));
            c += mix(vec3f(.9, .95, 1.4) * 4., vec3f(1.2, .45, .12), ss(1.2, 3.5, r)) * (.35 + .9 * sw) * ss(1., 1.25, r) * ss(4., 2.6, r) * (.4 + .6 / max(abs(dn), .2) * .3);
          }
        }
      }
    }
    // (ruins too far off to cover a pixel are skipped: squared distances that far would overflow)
    if (ty == 8 && dot(P.xyz, P.xyz) < P.w * P.w * 1e8) {
      // ruins: what someone built and left (see the functions above); the beacons pulse one after another along a row
      let S = g.bd[i * 4 + 2]; let v = i32(Q.z);
      if (v == 2) {
        for (var k = 0; k < 9 + zi(); k++) {
          let B = P.xyz + S.xyz * (f32(k) - 4.) * P.w * .2; let b2 = dot(B, rd);
          if (b2 > 0. && b2 < bt) {
            let dm = length(cross(B, rd)); let pu = exp(-fract(t * .25 - f32(k) / 9.) * 9.);
            c += mix(vec3f(1., .5, .18), vec3f(.8, .9, 1.), pu * .6) * (exp(-pow(dm / (b2 * px * 1.6), 2.)) * (.5 + 4. * pu) + exp(-dm / (P.w * .05)) * pu * 1.2 + exp(-dm / (P.w * .006)) * (.4 + 2. * pu));
          }
        }
        // the thread they hang on, a pulse of light running along it
        let A0 = P.xyz - S.xyz * P.w * .8; let ab = dot(rd, S.xyz); let ln = P.w * 1.6;
        let s = clamp((ab * dot(rd, A0) - dot(S.xyz, A0)) / max(1. - ab * ab, 1e-4), 0., ln); let C = A0 + S.xyz * s;
        let tc = dot(C, rd);
        if (tc > 0. && tc < bt) {
          let w = max(P.w * .002, tc * px * 1.2); let d = length(cross(C, rd));
          c += vec3f(1., .55, .2) * exp(-d * d / (w * w)) * (P.w * .002 / w) * (.25 + 2.5 * exp(-fract(t * .25 - s / ln) * 9.));
        }
      } else {
        var r: vec4f;
        if (v == 0) { r = ringworld(rd, P.xyz, P.w, S.xyz, Q.y, px, bt); } else { r = dshell(rd, P.xyz, P.w, S.xyz, Q.y, px, bt); }
        c = mix(c, r.xyz, r.w);
      }
    }
    if (ty == 3 && Q.z > 1.5 && Q.z < 2.5 && dot(P.xyz, P.xyz) < P.w * P.w * 1e6) {
      // a volcanic moon's plumes: umbrellas of gas thrown up from two vents, pale blue where the star lights them
      let L = g.bd[i * 4 + 3].xyz;
      for (var k = 0; k < 2 + zi(); k++) {
        let v = normalize(h3(vec3f(Q.y, f32(k), 5.)) - .5); let B = P.xyz + v * P.w * 1.1; let b2 = dot(B, rd);
        if (b2 > 0. && b2 < bt) {
          let d2 = length(cross(B, rd)) / P.w; let up = dot(rd * b2 - P.xyz, v) / P.w - 1.;
          c += vec3f(.55, .7, 1.) * exp(-pow(d2 / .13, 2.)) * ss(-.02, .06, up) * (.25 + .2 * vN(vec3f(d2 * 30., up * 20. - t * .5, f32(k)))) * sat(dot(v, L) * 3. + .8) * .9;
        }
      }
    }
    if (ty == 9 && dot(P.xyz, P.xyz) < P.w * P.w * 1e7) {
      let r = wreck(rd, P.xyz, P.w, g.bd[i * 4 + 2].xyz, Q.y, px, bt, g.bd[i * 4 + 3].xyz);
      c = mix(c, r.xyz, r.w);
    }
    if (ty == 10 && dot(P.xyz, P.xyz) < P.w * P.w * 1e9) {
      // A wormhole's mouth: a ball that shows the sky of the place it leads to. Through its middle that sky is seen
      // straight; towards its rim the light has been bent further and further round the throat, so the far sky is
      // wound up there in rings. The star of the far system shines through, and a thin ring of light marks the rim.
      let b = dot(P.xyz, rd); let dm = length(cross(P.xyz, rd)); let R = P.w; let u = dm / R;
      if (b > 0. && b - sqrt(max(R * R - dm * dm, 0.)) < bt) {
        if (u < 1.) {
          let nr = normalize(rd * (b - sqrt(R * R - dm * dm)) - P.xyz); let cx = cross(nr, rd); let ax = cx / max(length(cx), 1e-5);
          let al = 1.3 * u * u / (1.04 - u);
          let d1 = rd * cos(al) + cross(ax, rd) * sin(al); let d2 = vec3f(d1.z, -d1.x, d1.y);
          let fs = normalize(vec3f(.3, .2, 1.)); let mu = max(dot(d1, fs), 0.);
          var w = space(d2, true, vec3f(1.)) * 1.6 + STC[i32(Q.z)] * (pow(mu, 3000.) * 40. + pow(mu, 40.) * .5 + pow(mu, 4.) * .06);
          w += vec3f(.5, .7, 1.) * pow(u, 10.) * .8;
          c = mix(c, w, ss(1., .985, u));
        }
        c += vec3f(.6, .8, 1.) * (exp(-pow((u - 1.) / .012, 2.)) * 1.5 + exp(-max(u - 1., 0.) * 6.) * .08 * step(1., u) + exp(-pow(dm / (b * px * 1.5), 2.)) * .8);
      }
    }
    if (ty == 4) {
      // what a supernova left: a shell of glowing filaments, hollow, that can be flown into
      let b = dot(P.xyz, rd); let dm = length(cross(P.xyz, rd));
      if (dm < P.w) {
        let hc = sqrt(P.w * P.w - dm * dm); let t0 = max(b - hc, 0.); let t1 = min(b + hc, bt);
        if (t1 > t0) {
          let dt = (t1 - t0) / 12.; var acc = vec3f(0.);
          for (var k = 0; k < 12 + zi(); k++) {
            let q = (rd * (t0 + (f32(k) + .5) * dt) - P.xyz) / P.w; let r = length(q); let d = q / max(r, 1e-4);
            let f = vN(d * 4. + Q.y); let f2 = vN(d * vec3f(9., 30., 9.) + 5. + f * 3.); let f3 = vN(d * 70. + f * 4.);
            let sh = exp(-pow((r - .8 - .1 * f) / .035, 2.)) * pow(f2, 3.) * (2. + 6. * pow(f3, 4.)) + exp(-pow((r - .55) / .2, 2.)) * .03 * f + exp(-r * r / .012) * .5;
            acc += mix(mix(vec3f(.08, .70, .85), vec3f(.95, .16, .50), ss(.35, .65, f)), vec3f(1., .80, .45), ss(.7, .95, f3) * .8) * sh;
          }
          c += acc * dt / P.w * 4.5;
        }
      }
    }
    if (ty == 12) { c = belt(rd, c, P, Q, g.bd[i * 4 + 2], px, bt); }
    if (ty == 13 && dot(P.xyz, P.xyz) < P.w * P.w * 1e13) {
      // A black hole of a star's mass. Near it the light bends (bhole, as round a galaxy's heart): the sky behind is
      // drawn twisted round its shadow; something solid behind it only darkens. Its disc of gas, brighter on the side
      // turning toward the camera; one feeding on its star draws a stream off it; some throw out two jets.
      let S = g.bd[i * 4 + 2]; let N = normalize(S.xyz); let b = dot(P.xyz, rd); let dm = length(cross(P.xyz, rd));
      if (b > 0. && b < bt) {
        if (dm < 40. * P.w) {
          var E = vec3f(0.); let l = bhole(rd, P.xyz, P.w, N, &E); let k = ss(40., 30., dm / P.w);
          // (only the sky behind is bent: the glow laid over it, of a star near, stays, darkened in the shadow)
          if (bi < 0) { c = (c - c0) * mix(1., l.w, k) + mix(c0, space(l.xyz, true, vec3f(1.)) * l.w, k); } else { c *= mix(1., l.w, k); }
          c += E * S.w;
        }
        // (from far, a point of its disc's light to find it by)
        c += vec3f(1., .62, .35) * exp(-pow(dm / (b * px * 1.5), 2.)) * ss(3., .8, 15. * P.w / (b * px)) * S.w * 2.;
      }
      if (Q.w > .5) { c += vec3f(.55, .72, 1.3) * jet(rd, P.xyz, N, P.w, bt) * 1.6 * S.w; }
      if (Q.z > .5 && Q.z < 1.5 && dot(P.xyz, P.xyz) < P.w * P.w * 1e10) {
        let D = g.bd[0].xyz; let Rd = g.bd[0].w; let ab = normalize(P.xyz - D); let tg = normalize(cross(N, ab));
        let st = D + ab * Rd * .95; let en = P.xyz + tg * P.w * 13.; let ln = length(en - st);
        c += vec3f(1., .72, .5) * ctail(rd, en, (st - en) / ln, tg * .2, ln * 1.02, P.w * .7, .012, bt, 3.) * 1.4;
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
  for (var i = 0; i < 12 + zi(); i++) {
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
  var c = sp;
  // auroras, on worlds with a strong field: by night near the poles, curtains of light high up, green below and
  // violet above, their rays flickering (three sheets of them, one over the other, give the curtains their height)
  if (g.pl.x > 1. && rd.y > .02 && y0 < .2 * g.pl.x && fract(g.pl.y * .618) < .45 && g.pl.w != 4.) {
    let k = (1. - dk) * ss(.74, .9, abs(sin(g.cam.z / g.pl.x)));
    if (k > .01) {
      let tm = g.cam.w; var au = vec3f(0.);
      for (var j = 0; j < 3 + zi(); j++) {
        let p = rd.xz / (rd.y + .1 + .07 * f32(j)); let w = vN(vec3f(p * .6, tm * .03));
        let cu = pow(sat(1. - abs(vN(vec3f(p.x * 1.1 + w * 2.5, p.y * .35, tm * .02)) - .5) * 6.), 2.);
        au += mix(vec3f(.08, 1., .4), vec3f(.65, .15, .85), f32(j) * .5) * cu * (.35 + .65 * vN(vec3f(p.x * 26., p.y * 5., tm * .5))) * (1. - .25 * f32(j));
      }
      c += au * k * 1.5 * ss(.02, .2, rd.y) * ss(.2, .06, y0 / g.pl.x);
    }
  }
  if (g.bn.z > 0. && rd.y > .01 && y0 < 1450.) {
    // a deck 1.5 km up: where the ray meets it, back on the flat map, the weather says how much cloud there is
    let R = g.pl.x; let r0 = R + max(y0, 0.); let q = rd * shell(r0, rd.y, 1500.).y + vec3f(0., r0, 0.); let hz = max(length(q.xz), 1e-3);
    let pm = g.cam.xz + q.xz / hz * atan2(hz, q.y) * R; let per = 6.2831853 * R; let sd = u32(g.pl.y);
    let w = wetF(pm, R, sd) + (pf(pm / per, i32(max(floor(per / 420. + .5), 1.)), 3, sd + 47u) - .5) * .3;
    let mu = max(dot(rd, g.sa.xyz), 0.);
    let cc = mix(vec3f(1.), vec3f(.36, .38, .44), ss(.6, .82, w)) * (SUNA * (.42 + .5 * pow(mu, 6.)) * dk + hazeL(vec3f(0., 1., 0.), dk) * .5 + .02);
    c = mix(c, cc, ss(.5, .66, w) * g.bn.z * ss(.01, .1, rd.y));
  }
  return c * T + hazeL(rd, dk) * (1. - T);
}
// the sea and every lake seen from above: the sky mirrored in dark water. s, sw: wave slopes sampled by the caller
// plates of crust adrift: cells whose middles wander slowly. x: how far from the nearest seam, y: the plate's own number
fn plates(p: vec2f, t: f32) -> vec2f {
  let c = floor(p); var f1 = 9.; var f2 = 9.; var id = 0.;
  for (var j = -1; j <= 1; j++) {
    for (var i = -1; i <= 1; i++) {
      let o = vec2f(f32(i), f32(j)); let h = h3(vec3f(c + o, 7.));
      let q = o + .5 + .36 * sin(t * (.08 + .12 * h.z) + 6.283 * h.xy) - (p - c); let d = dot(q, q);
      if (d < f1) { f2 = f1; f1 = d; id = h.z; } else if (d < f2) { f2 = d; }
    }
  }
  return vec2f(sqrt(f2) - sqrt(f1), id);
}
// Lava: plates of dark crust adrift on the glow, splitting along bright seams that open and close; here and there it
// wells up molten with no crust at all. (Far off, the seams run together into an even glow.)
fn lavaC(wp: vec3f, dk: f32, fr: f32) -> vec3f {
  let t = g.cam.w; let d = length(wp - g.cam.xyz); let far = ss(200., 1800., d);
  let w = vec2f(vN(vec3f(wp.xz * .02, t * .01)), vN(vec3f(wp.xz * .02 + 31., t * .01))); let p = wp.xz * .06 + w * 1.6;
  let P1 = plates(p, t); let P2 = plates(p * 3.3 + 5., t * 1.7);
  let well = ss(.66, .82, vN(vec3f(wp.xz * .009, t * .006) + 9.));
  let seam = max(ss(.1, 0., P1.x), ss(.09, 0., P2.x) * .45 * ss(.3, .7, P1.y));
  let heat = mix(sat(seam + well), .13 + .7 * well, far);
  let crust = vec3f(.05, .04, .038) * (.45 + .7 * P1.y + .4 * vN(vec3f(p * 14., 3.))) * (.12 + dk) * (1. + 2. * fr);
  let glow = mix(vec3f(1.25, .17, .012), vec3f(2.8, 1.25, .3), pow(heat, 3.)) * heat * (.85 + .2 * sin(t * .6 + P1.y * 25.));
  return crust * (1. - heat) + glow;
}
// rings on the water where rain falls: in each cell of two grids a drop lands now and then, and a ring runs out from it
fn rings(p: vec2f) -> vec2f {
  var o = vec2f(0.);
  for (var l = 0; l < 2 + zi(); l++) {
    let q = p * (1.1 + .6 * f32(l)) + f32(l) * 17.3; let h = h3(vec3f(floor(q), f32(l)));
    let ph = fract(g.cam.w * (.8 + .5 * h.z) + h.x * 7.); let v = fract(q) - .5 - (h.xy - .5) * .5; let d = max(length(v), 1e-3);
    o += v / d * sin((d - ph * .45) * 55.) * exp(-pow((d - ph * .45) / .05, 2.)) * (1. - ph);
  }
  return o;
}
fn seaTop(wp: vec3f, s: vec2f, sw: vec2f) -> vec3f {
  let V = normalize(wp - g.cam.xyz); let L = sunAt(wp); let dk = dayK(L.y);
  var rr = vec2f(0.); let rk = g.pl3.z * step(g.pl3.w, .5) * ss(70., 25., length(wp - g.cam.xyz));
  if (rk > .01) { rr = rings(wp.xz) * rk * .9; }
  let nu = normalize(vec3f(-s.x * .5 - sw.x * .16 + rr.x, 1., -s.y * .5 - sw.y * .16 + rr.y));
  var R = reflect(V, nu); R.y = abs(R.y) + .02; R = normalize(R);
  let fr = .05 + .95 * pow(1. - sat(dot(-V, nu)), 4.);
  let pb = i32(g.pl.w) * 9;
  if (pb == 36) { return lavaC(wp, dk, fr); }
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
fn lw(i: i32, n: i32) -> u32 { return u32(i + 64 * n) % u32(n); }
fn lhw(x: u32, z: u32, sd: u32) -> f32 { var h = x * 374761393u + z * 668265263u + sd * 2246822519u; h = (h ^ (h >> 13u)) * 1274126177u; h = h ^ (h >> 16u); return f32(h) * 2.3283064e-10; }
fn pn(p: vec2f, n: i32, sd: u32) -> f32 {
  let q = p * f32(n); let i = floor(q); let f = q - i; let u = f * f * (3. - 2. * f); let x = i32(i.x); let z = i32(i.y);
  // (the lattice is wrapped once for each corner coordinate and not inside every hash: the same numbers as lh gives,
  // with far less for the shader compiler to chew, which this noise, used everywhere, was most of)
  let x0 = lw(x, n); let x1 = lw(x + 1, n); let z0 = lw(z, n); let z1 = lw(z + 1, n);
  return mix(mix(lhw(x0, z0, sd), lhw(x1, z0, sd), u.x), mix(lhw(x0, z1, sd), lhw(x1, z1, sd), u.x), u.y);
}
fn pf(p: vec2f, n0: i32, oct: i32, sd: u32) -> f32 {
  var a = .5; var s = 0.; var n = n0;
  // (the count is not a constant to the compiler (the time is never below 0), so this stays a loop and is not
  // written out octave by octave at every place the land's height is asked for)
  let no = oct + zi();
  for (var i = 0; i < no; i++) { s += a * pn(p, n, sd + u32(i)); n *= 2; a *= .5; }
  return s / (1. - 2. * a);
}
// a planet of radius R: seed sd, relief amp times as high as at home, the share sea of its range under water. The
// lattice has a whole number of cells around the planet, as many as keep the features the size they are at home.
// A volcano: one may stand in each cell of a grid about 2.4 km wide (a whole number of cells around the planet),
// with odds that grow with the planet's volcanism v. x: height it adds, y: its crater (lava), z: on its cone (0-1).
// volcF in world.js is the same.
fn volcF(xz: vec2f, R: f32, sd: u32, v: f32) -> vec3f {
  if (v <= 0.) { return vec3f(0.); }
  let per = 6.2831853 * R; let nc = max(floor(per / 2400. + .5), 1.); let cs = per / nc; let n = i32(nc);
  let c = floor(xz / cs); let ci = vec2i(c);
  if (lh(ci.x, ci.y, n, sd + 50u) > v * .12) { return vec3f(0.); }
  let ctr = (c + .3 + .4 * vec2f(lh(ci.x, ci.y, n, sd + 51u), lh(ci.x, ci.y, n, sd + 52u))) * cs;
  let d = length(xz - ctr) / (.27 * cs);
  if (d >= 1.) { return vec3f(0.); }
  var y = pow(1. - d, 1.8);
  if (d < .12) { let q = d / .12; y = .794 - .18 * (1. - q * q); }
  return vec3f((220. + 380. * lh(ci.x, ci.y, n, sd + 53u)) * min(1., R / 8000. + .3) * y, ss(.11, .05, d), 1. - d);
}
// a planet of radius R: seed sd, relief amp times as high as at home, the share sea of its range under water,
// volcanism v. Every lake and sea has a depth of its own: the ground below 0 is pushed down by a factor from 0.3 to
// 2.4 that drifts across the planet. Around where the map begins lies the home sea (its own floor, see world.js),
// ringed by shore.
// The weather: a field of wetness (0-1) in patches about 2.6 km wide that drift east at 10 m/s. Where it is high
// clouds stand, it rains, and the low ground floods. wetF in world.js is the same.
fn wetF(xz: vec2f, R: f32, sd: u32) -> f32 {
  let per = 6.2831853 * R;
  return pf(xz / per + vec2f(g.cam.w * 10. / per, 0.), i32(max(floor(per / 2600. + .5), 1.)), 3, sd + 45u);
}
fn landP(xz: vec2f, R: f32, sd: u32, amp: f32, sea: f32, v: f32) -> f32 {
  let p = xz / (6.2831853 * R); let k = R / 8000.;
  let n = pf(p, i32(floor(46. * k + .5)), 5, sd + 1u); let rg = 1. - abs(2. * pf(p, i32(floor(120. * k + .5)), 4, sd + 9u) - 1.);
  var h = ((n - sea) * 560. + rg * rg * 200. * ss(.46, .7, n)) * amp + (pf(p, i32(floor(1900. * k + .5)), 3, sd + 17u) - .5) * 16. * ss(.42, .52, n);
  // Water has worn the land: along the lines where a broad noise crosses its middle the ground falls away into
  // valleys, and in the lowlands the valley floor is cut below the water line, a river from lake to lake and to the sea
  let rv = abs(pf(p, i32(floor(26. * k + .5)), 3, sd + 40u) - .5);
  if (h > 0.) { h -= ss(.1, 0., rv) * min(h * .45, 40.); }
  let rw = ss(.02, .004, rv) * ss(170., 30., h);
  h = mix(h, min(h, -2.5 - 3. * rw), rw);
  if (h < 0.) { h *= mix(.3, 2.4, pf(p, i32(floor(70. * k + .5)), 2, sd + 30u)); }
  h += volcF(xz, R, sd, v).x;
  // Floods: where the weather is wettest the water rises up to 5 m over the low ground. (The sea is kept at height 0
  // everywhere, so it is the low ground that is lowered: seen from there it is the same.)
  h -= 5. * ss(.66, .8, wetF(xz, R, sd)) * ss(80., 20., h);
  let r = length(xz);
  return mix(-70., mix(4., h, ss(180., 950., r)), ss(175., 180., r));
}
fn landH(xz: vec2f) -> f32 { return landP(xz, g.pl.x, u32(g.pl.y), g.pl.z, g.pl2.w, g.pl3.y); }
// Where a people will build: each has its ground (0 anywhere dry and lowish, 1 by the shore, 2 in the hills, 3 the
// middle heights). The two peoples' numbers ride in a slot the figure of a person has no use for (see life.js).
fn siteOk(c: vec2f, who: f32) -> bool {
  let hC = landH(c); let code = i32(g.an[21].y + .5); let st = select(code % 4, (code / 4) % 4, who > .5);
  let lo = select(select(select(2., 2., st == 1), 40., st == 2), 10., st == 3); let hi = select(select(select(140., 45., st == 1), 180., st == 2), 110., st == 3);
  return hC > lo && hC < hi && length(c) > 320.;
}
// Towns: the middle of the settlement of cell tc (x, y), what it is (z: 0 none, 1 lived in, 2 a ruin) and whose (w);
// whether the ground there can carry one is asked apart (siteOk), for that costs the height of the land.
fn townC(tc: vec2i, nsi: i32, ts: f32, sd: u32) -> vec4f {
  let hh = lh(tc.x, tc.y, nsi, sd + 180u);
  if (hh >= .55) { return vec4f(0.); }
  return vec4f((vec2f(tc) + .3 + .4 * vec2f(lh(tc.x, tc.y, nsi, sd + 181u), lh(tc.x, tc.y, nsi, sd + 182u))) * ts, select(1., 2., hh >= .45), step(.5, lh(tc.x, tc.y, nsi, sd + 183u)));
}
fn roadD(p: vec2f, a: vec4f, b: vec4f) -> f32 {
  if (a.z == 0. || b.z == 0.) { return 1e9; }
  let ab = b.xy - a.xy; return length(p - a.xy - ab * clamp(dot(p - a.xy, ab) / dot(ab, ab), 0., 1.));
}
// how bare the ground at p is trodden: the yard of a town, and the roads to the towns of the four cells next to it
fn trod(p: vec2f) -> f32 {
  let per = 6.2831853 * g.pl.x; let nS = max(floor(per / 640. + .5), 1.); let ts = per / nS; let nsi = i32(nS); let sd = u32(g.pl.y);
  let tc = vec2i(floor(p / ts)); let A = townC(tc, nsi, ts, sd); var t = 0.;
  if (A.z > 0.) { let d = length(p - A.xy); if (d < 52.) { if (siteOk(A.xy, A.w)) { t = ss(52., 14., d) * select(.7, .3, A.z > 1.5); } } }
  let pw = p + 7. * vec2f(sin(p.y * .023), sin(p.x * .019)); var dm = 1e9; var a = A; var b = A;
  let B = townC(tc + vec2i(1, 0), nsi, ts, sd); var d = roadD(pw, A, B); if (d < dm) { dm = d; b = B; }
  let C = townC(tc + vec2i(0, 1), nsi, ts, sd); d = roadD(pw, A, C); if (d < dm) { dm = d; b = C; }
  let D = townC(tc - vec2i(1, 0), nsi, ts, sd); d = roadD(pw, D, A); if (d < dm) { dm = d; b = D; }
  let E = townC(tc - vec2i(0, 1), nsi, ts, sd); d = roadD(pw, E, A); if (d < dm) { dm = d; b = E; }
  if (dm < 3.6) { if (siteOk(a.xy, a.w) && siteOk(b.xy, b.w)) { t = max(t, ss(3.6, 1.6, dm) * .7); } }
  return t;
}
// how frozen the planet is at map latitude z: ice spreads from the poles over the share ice of the globe
fn frozenK(z: f32, R: f32, ice: f32) -> f32 { if (ice > .995) { return 1.; } return ss(1. - ice - .015, 1. - ice + .015, abs(sin(z / R))); }
// the odds that kind s of the planet's ground cover (see fl) grows at p0, where the ground is h high, its normal has
// y = up, cold is how frozen it is and vf how much of a volcano's cone
fn floraW(s: i32, p0: vec2f, h: f32, up: f32, cold: f32, vf: f32) -> f32 {
  let q = g.fl[s * 4 + 3]; let cls = floor(q.w); let span = q.y - q.x; let per = 6.2831853 * g.pl.x;
  var w = g.fl[s * 4 + 2].w * ss(q.x, q.x + .6 + .08 * span, h) * (1. - ss(q.y - .3 * span, q.y, h)) * ss(q.z - .08, q.z + .04, up);
  let pt = pf(p0 / per, i32(max(floor(per / (260. + 90. * f32(s % 4)) + .5), 1.)), 2, u32(g.pl.y) + 130u + u32(s));
  let th = select(select(select(.6, .56, cls < 2.5), .44, cls < 1.5), .5, cls < .5);
  w *= ss(th - .06, th + .2, pt);
  if (q.w - cls < .25) { w *= 1. - .92 * cold; }
  if (cls < 2.5) { w *= 1. - ss(.02, .15, vf); }
  return w;
}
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
  o.wp = vec3f(p.x, select(max(h, 0.), h, g.cam.y < 0.), p.y); o.h = h;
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
  if (g.cam.y < 0.) {
    // the bed of a lake, from under water: sand where it is flat, rock where it is steep, weed meadows in the shallows,
    // lit through the waves (the same water and light as the home sea)
    var sb = mix(PALS[pi * 9 + 4] * (.38 + .5 * hg), PALS[pi * 9] * (.6 + .8 * hg), ss(.75, .45, up));
    sb = mix(sb, PALS[pi * 9 + 2] * (.6 + hg), ss(.55, .75, B.a * .6 + big * .5) * ss(.8, .95, up) * ss(-45., -4., h) * .75);
    let ca = caus(i.wp, dist); let E = sunE(i.wp.y, 0.);
    sb *= mix(vec3f(1.), vec3f(.55, .8, .9), ss(-4., -50., h));
    let cc = sb * (E * sat(dot(n, g.sun.xyz)) * (.3 + mix(ca, vec3f(.33), ss(15., 70., dist)) * 1.4) + amb(i.wp, n, 1., 0.) * 1.1);
    return fin(fog(cc, i.wp, 0.));
  }
  let vf = volcF(i.wp.xz, g.pl.x, u32(g.pl.y), g.pl3.y); let fz = frozenK(i.wp.z, g.pl.x, g.pl3.x);
  var alb = landC(h, up, hg, big, big2, pi) * (.88 + .24 * hs(floor(h * .12 + big * 4.)) * (1. - far) * (1. - ss(.6, .8, up))) * mix(.7, 1.2, ss(-10., 160., h - (big - .5) * 70.));
  // snow towards the poles; dark basalt on the cones of volcanoes
  alb = mix(alb, PALS[pi * 9 + 5] * (.75 + .3 * hg), fz * ss(.3, .7, up) * .9);
  alb = mix(alb, vec3f(.07, .06, .065) * (.6 + .8 * hg), ss(0., .35, vf.z) * .85);
  // heather in speckles on the meadows
  alb = mix(alb, PALS[pi * 9 + 2].brg * 1.2 * (.5 + hg), ss(.58, .8, B.a * .55 + A.a * .45) * ss(.42, .6, big) * .5 * ss(.74, .9, up) * ss(250., 130., h));
  // woods: shade and litter under the trees; and from afar, where the trees themselves are no longer drawn, their colour
  let nsF = i32(g.bn.w) % 32;
  if (nsF > 0 && h > .35) {
    var wood = 0.; var wc = vec3f(0.); let cold = max(fz, ss(230., 300., h));
    for (var s = 0; s < nsF; s++) {
      if (g.fl[s * 4 + 3].w < 1.) { let w = floraW(s, i.wp.xz, h, up, cold, vf.z); wood += w; wc += w * g.fl[s * 4 + 1].rgb; }
    }
    if (wood > 0.) {
      let cover = min(wood * 1.6, 1.);
      alb = mix(alb * (1. - .5 * cover), wc / wood * (.3 + .3 * hg), cover * .85 * ss(700., 1500., dist));
    }
  }
  // where people live the ground is trodden bare, and old roads run from town to town, also to those that stand empty
  if ((i32(g.an[21].w) / 10000) % 10 == 6 && dist < 1500. && h > .5) {
    let tr = trod(i.wp.xz) * ss(.6, .82, up) * ss(1500., 900., dist);
    alb = mix(alb, (alb * .35 + vec3f(.15, .115, .08)) * (.7 + .5 * hg), tr * (.75 + .25 * hg));
  }
  // by night the land keeps a little of the nebula's light
  var c = alb * (SUNA * dk * sat(dot(n, L)) * 1.15 * (1. - .55 * g.pl3.z) + ambA(vec3f(0.), n) * dk * .7 * (1. - .25 * g.pl3.z) + vec3f(.05, .04, .09) * (1. - dk));
  // a crater full of lava, and glowing seams down the cone
  let crk = ss(.04, .0, abs(B.a - .5)) * ss(.15, .6, vf.z) * ss(500., 80., dist);
  c += vec3f(2.2, .55, .08) * (vf.y * (.75 + .5 * sin(g.cam.w * .7 + A.a * 9.)) + crk * .5 * (1.1 - dk));
  if (pi == 4) {
    // (the cooled crust of old flows is cracked into plates, and the fire shows in the cracks)
    let pcr = plates(i.wp.xz * .1, 0.).x;
    let fz = (ss(.07, .0, pcr) * ss(.35, .6, big) + ss(.03, .0, abs(big2 - .5)) * .6) * ss(3000., 600., dist);
    c += vec3f(1.6, .38, .05) * fz * (.5 + .5 * sin(g.cam.w * .6 + big * 20.)) * (1.2 - .7 * dk) * ss(900., 150., dist) + vec3f(.5, .1, .02) * ss(.03, .0, abs(big2 - .5)) * (1. - dk);
    // heat bleeding into the rock round the cracks, and the glow of the lava sea on its shore
    c += vec3f(.22, .045, .01) * (ss(.3, .0, pcr) * ss(.35, .6, big) * ss(3000., 600., dist) + ss(14., 0., h) * 2.) * (1.1 - dk);
  }
  let fl2 = textureSample(tD, sR, i.wp.xz * .004 + vec2f(g.cam.w * .003, 0.)).a;
  if (h < .5) {
    let wk = ss(.5, -.5, h);
    if (pi == 4) {
      // a sea of lava: a slow crust drifting on fire
      // (far off the crust pattern is finer than a pixel: there it fades to its mean)
      c = mix(c, lavaC(i.wp, dk, .05), wk);
    } else {
      // water: pale shallows at the shore, darker over the deeps, a wash of the sky's colour, bluer seen from high up
      let w = seaTop(i.wp, s, sw) * mix(1., .72, ss(-10., -160., h)) + (PALS[pi * 9 + 6] * 2. * ss(-5., 0., h) + PALS[pi * 9 + 7] * .06 + PALS[pi * 9 + 6] * 1.8 * ss(800., 8000., g.cam.y)) * dk;
      c = mix(c, w, wk);
      // frozen: a sheet of ice with cracks, lit from above
      let cr = ss(.025, 0., abs(B.a - .5)) + ss(.02, 0., abs(A.a - .5)) * .5;
      let ic = (vec3f(.72, .82, .92) * (.75 + .3 * hg) - cr * .22) * (SUNA * dk * sat(L.y) * 1.1 + ambA(vec3f(0.), vec3f(0., 1., 0.)) * dk * .8 + vec3f(.05, .05, .1) * (1. - dk))
        + SUNA * dk * pow(sat(dot(reflect(normalize(i.wp - g.cam.xyz), vec3f(0., 1., 0.)), L)), 40.) * .5;
      c = mix(c, ic, fz * wk);
    }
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

// ---------------------------------------------------------------- kelp of the lakes
// 72 x 72 cells of 2.4 m around the camera; a strand grows in a cell where the water is deep enough and a patchy
// noise says so, as tall as the water lets it. Each world turns its colour its own way.
const W_WEED = () => S_B + LAND_FN + /*wgsl*/`
struct WO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) uv: vec2f, @location(2) @interpolate(flat) col: vec3f };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> WO {
  var o: WO; let cs = 2.4; let sd = u32(g.pl.y); let t = g.cam.w; let n = 1048576;
  let c = floor(g.cam.xz / cs) + vec2f(f32(ii % 72u), f32(ii / 72u)) - 36.; let ci = vec2i(c);
  let h1 = lh(ci.x, ci.y, n, sd + 81u); let h2 = lh(ci.x, ci.y, n, sd + 82u); let h3 = lh(ci.x, ci.y, n, sd + 83u);
  let p0 = (c - .3 + 1.6 * vec2f(h1, h2)) * cs; let gh = landH(p0); let per = 6.2831853 * g.pl.x;
  let H = min(-gh - 1.2, 3. + 13. * h3 * h3);
  if (gh > -3.5 || H < 1.5 || length(p0) < 186. || pf(p0 / per, i32(max(floor(per / 90. + .5), 1.)), 2, sd + 80u) < .52) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let v = f32(vi >> 1u) / 7.; let u = f32(vi & 1u) * 2. - 1.; let a = h1 * 6.283 + v * 3.;
  let sw = vec2f(sin(t * .55 + h2 * 9. + v * 2.2), cos(t * .43 + h1 * 7. + v * 1.7)) * v * v * H * .09;
  let w = (.2 + .5 * h2 * h2) * (.3 + sin(3.1416 * sqrt(v))) * (1. + .4 * sin(v * 19. + h3 * 20.));
  let p = vec3f(p0.x + sw.x, gh + v * H, p0.y + sw.y) + vec3f(cos(a), 0., sin(a)) * u * w;
  o.cp = g.vp * vec4f(p, 1.); o.wp = p; o.uv = vec2f(u, v);
  o.col = hueR(mix(vec3f(.05, .13, .03), vec3f(.17, .15, .03), h3), g.wt.w + (h1 - .5) * .5);
  return o;
}
@fragment fn fs(i: WO) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz); let ca = caus2(i.wp, dist);
  let alb = i.col * (.55 + .6 * i.uv.y) * (.7 + .3 * ss(0., .3, abs(i.uv.x)));
  let E = sunE(i.wp.y, 0.);
  let c = alb * (E * (.35 + ca * .9) + amb(i.wp, vec3f(0., 1., 0.), 1., 0.) * 1.4) + alb * vec3f(1.4, 1.3, .6) * E * .35 * i.uv.y;
  return fin(fog(c, i.wp, 0.));
}
`;

// ---------------------------------------------------------------- ground cover: trees, bushes, fungi and minerals
// Two square fields of 128 x 128 cells around the camera: cells of 5.5 m near, and of 22 m beyond them out to 1.4 km
// (there one plant stands for a clump). At most one thing grows in a cell. Each frame W_BAKE works out, one pixel per
// cell, what grows there: the ground's height and slope at a jittered point in the cell, then for each kind the
// planet has its odds there (its band of heights, the slope, frost, and a patchy noise of its own, so kinds gather
// in woods and veins). W_FLORA then draws one small mesh per cell (a trunk and four balls, see KIT in main.js) and
// pulls it into the shape of its kind. Nothing is stored: a plant is where its cell says it is.
const FLN = /*wgsl*/`
override CS = 5.5;
// the cell of pixel or instance ij, and the first near cell
fn cellOf(ij: vec2i) -> vec2i { return vec2i(floor(g.cam.xz / CS)) - 64 + ij; }
fn cellP(c: vec2i) -> vec3f {
  let sd = u32(g.pl.y) + select(110u, 120u, CS > 10.); let n = 1048576;
  let h1 = lh(c.x, c.y, n, sd); let h2 = lh(c.x, c.y, n, sd + 1u);
  return vec3f((vec2f(c) + .15 + .7 * vec2f(h1, h2)) * CS, h1);
}
`;
// Animals go in herds. The land is cut into cells of 40 m, 32 x 32 of them around the camera; a cell may hold one
// herd of up to four animals, of a kind that lives at the height of the cell's middle. Each animal wanders on a path
// of its own around the middle of its cell, so where it is depends only on the cell and the time: nothing is stored
// and the same herd is found in the same place. Each frame fsB works out for each animal the ground under it; vsB
// builds its body (a mesh of three balls and eight tubes: body, head, shell or wool, neck, tail, six legs).
const BEN = /*wgsl*/`
// pixel or instance ij: its cell (x, y) and which of the herd it is (z)
fn beastCell(ij: vec2i) -> vec3i { return vec3i(vec2i(floor(g.cam.xz / 40.)) - 16 + (ij >> vec2u(1u)), (ij.x & 1) + 2 * (ij.y & 1)); }
// where animal c is (x, y) and which way it is going (z, w), for a kind that moves at sp m/s
fn beastP(c: vec3i, sp: f32) -> vec4f { return beastPt(c, sp, g.cam.w); }
fn beastPt(c: vec3i, sp: f32, t: f32) -> vec4f {
  let n = 1048576; let sd = u32(g.pl.y) + 150u + u32(c.z) * 7u;
  let a = lh(c.x, c.y, n, sd) * 6.283; let b = lh(c.x, c.y, n, sd + 1u) * 6.283;
  let w1 = sp / 13.; let w2 = w1 * .73; let m = f32(c.z) * 1.57 + a;
  return vec4f((vec2f(c.xy) + .5) * 40. + vec2f(sin(t * w1 + a), sin(t * w2 + b)) * 13. + 4. * vec2f(cos(m), sin(m)),
    cos(t * w1 + a) * w1, cos(t * w2 + b) * w2);
}
// how many of kind z live now (1 in an ordinary year; see ecology in life.js): an[k*4+3].z holds 800 times that plus
// the size of a herd
fn popN(z: f32) -> f32 { return floor(z / 8.) / 100.; }
// the kind of herd in cell cc (-1: none)
fn beastKind(cc: vec2i) -> i32 {
  let ctr = (vec2f(cc) + .5) * 40.;
  if (length(ctr) < 240.) { return -1; }
  let hc = landH(ctr); let r = lh(cc.x, cc.y, 1048576, u32(g.pl.y) + 160u); var acc = 0.; let nb = i32(g.bn.w) / 32;
  // the people of a settlement walk in and about it (they are the sixth kind, marked by what they wear: see vsB)
  if (nb == 6 && (i32(g.an[21].w) / 10000) % 10 == 6 && hc > 1.) {
    let per = 6.2831853 * g.pl.x; let nS = max(floor(per / 640. + .5), 1.); let ts = per / nS; let tc = vec2i(floor(ctr / ts)); let nsi = i32(nS); let sd = u32(g.pl.y);
    if (lh(tc.x, tc.y, nsi, sd + 180u) < .45) {
      let tm = (vec2f(tc) + .3 + .4 * vec2f(lh(tc.x, tc.y, nsi, sd + 181u), lh(tc.x, tc.y, nsi, sd + 182u))) * ts;
      if (length(ctr - tm) < 88.) { if (siteOk(tm, step(.5, lh(tc.x, tc.y, nsi, sd + 183u)))) { return 5; } }
    }
  }
  for (var s = 0; s < nb; s++) { let q = g.an[s * 4 + 3]; acc += .14 * (.5 + .5 * popN(q.z)) * step(q.x, hc) * step(hc, q.y); if (r < acc) { return s; } }
  return -1;
}
// 0 grazes, 1 hunts, 2 eats anything
fn dietOf(s: i32) -> i32 { return (i32(g.an[s * 4 + 1].w) / 100) % 10; }
const DIR8 = array<vec2i, 8>(vec2i(1, 0), vec2i(1, 1), vec2i(0, 1), vec2i(-1, 1), vec2i(-1, 0), vec2i(-1, -1), vec2i(0, -1), vec2i(1, -1));
// Hunts. Time runs in windows of 36 s; in some of them the hunters of cell cc go after the herd of a cell next to it
// (which: DIR8), if that is prey to them (grazers on land, not much bigger). -1: no hunt
fn huntOf(cc: vec2i, k: i32, w: i32) -> i32 {
  if (k < 0) { return -1; }
  if (dietOf(k) != 1) { return -1; }
  let sd = u32(g.pl.y);
  if (lh(cc.x + w * 17, cc.y - w * 5, 1048576, sd + 170u) > .55) { return -1; }
  let o = min(i32(lh(cc.x + w * 17, cc.y - w * 5, 1048576, sd + 171u) * 8.), 7);
  let pk = beastKind(cc + DIR8[o]);
  if (pk < 0) { return -1; }
  if (dietOf(pk) == 1 || dietOf(pk) == 3 || g.an[pk * 4 + 3].y < 0. || g.an[pk * 4].x > g.an[k * 4].x * 1.6) { return -1; }
  return o;
}
// whether the hunt of cell cc in window w ends in a kill
fn caught(cc: vec2i, w: i32) -> bool { return lh(cc.x - w * 13, cc.y + w * 3, 1048576, u32(g.pl.y) + 172u) < .5; }
`;
const W_BAKE = S_B + LAND_FN + FLN + BEN + /*wgsl*/`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let none = vec4f(0., -1., 0., 0.); let far = CS > 10.;
  let c = cellOf(vec2i(fc.xy));
  // the far field leaves out the cells that lie wholly inside the near one, and the near one keeps only those
  let nb = vec2i(floor(g.cam.xz / 5.5)) - 64; var c4 = c * 4; if (!far) { c4 = (c >> vec2u(2u)) * 4; }
  let inside = all(c4 >= nb) && all(c4 + 4 <= nb + 128);
  if (!far && !inside) { return none; }
  // (the far field starts inside the near one, where the near plants begin to shrink away)
  if (far && length((vec2f(c) + .5) * CS - g.cam.xz) < 270.) { return none; }
  let cp = cellP(c); let p0 = cp.xy; let R = g.pl.x; let sd = u32(g.pl.y);
  let h = landH(p0);
  if (h < .35 || length(p0) < 200.) { return none; }
  let e = 1.5;
  let up = normalize(vec3f(landH(p0 - vec2f(e, 0.)) - landH(p0 + vec2f(e, 0.)), 2. * e, landH(p0 - vec2f(0., e)) - landH(p0 + vec2f(0., e)))).y;
  let vf = volcF(p0, R, sd, g.pl3.y).z; let cold = max(frozenK(p0.y, R, g.pl3.x), ss(230., 300., h));
  let per = 6.2831853 * R; let n = 1048576;
  let h3 = lh(c.x, c.y, n, sd + 112u); let h4 = lh(c.x, c.y, n, sd + 113u);
  // Settlements: the land is cut into cells about 640 m wide; in some of them one of the planet's peoples has
  // built, round a middle that lies on dry, lowish ground. who: which people; dC: how far this point is from the middle
  let nS = max(floor(per / 640. + .5), 1.); let ts = per / nS; let tc = vec2i(floor(p0 / ts)); let nsi = i32(nS);
  // History that can be seen: one town in six stands empty and in ruins (the chronicle says why); every town buries
  // its dead together at one side (gv: how thickly the graves stand here); and by three in ten a battle was fought,
  // where stones stand for the fallen round a tall one (mon: this is its cell).
  var town = 0.; var who = 0.; var dC = 1e9; var mid = false; var ruin = false; var gv = 0.; var mon = false; var mem = false; var clr = 0.; var hsh = 0.; var wc0 = 40.; let th = lh(tc.x, tc.y, nsi, sd + 180u);
  if (th < .55) {
    let ctr = (vec2f(tc) + .3 + .4 * vec2f(lh(tc.x, tc.y, nsi, sd + 181u), lh(tc.x, tc.y, nsi, sd + 182u))) * ts; let w0 = step(.5, lh(tc.x, tc.y, nsi, sd + 183u));
    if (siteOk(ctr, w0)) {
      town = 1.; ruin = th >= .45; dC = length(p0 - ctr); who = w0; mid = all(vec2i(floor(ctr / CS)) == c);
      // (the woods stand back from the graves and from the field: clr)
      let ga = lh(tc.x, tc.y, nsi, sd + 185u) * 6.2831853; let gd = vec2f(cos(ga), sin(ga)); let dg = length(p0 - ctr - gd * 78.);
      clr = ss(30., 18., dg);
      if (!far) { gv = ss(17., 13., dg) * .7; }
      // How its people lay a town out (hsh: how thickly the houses stand here): 0 a cluster thinning to the edge;
      // 1 a ring round an open yard; 2 two rows along a street; 3 steads far apart, left among the trees
      var lay = 0; var R0 = 60.; let ns0 = i32(g.bn.w) % 32;
      for (var s2 = 0; s2 < ns0; s2++) { let q2 = g.fl[s2 * 4 + 3]; if (abs(q2.w - 4. - who) < .25 && q2.x < .5) { lay = i32(q2.z + .5); R0 = q2.y; } }
      hsh = ss(R0, R0 * .35, dC);
      if (lay == 1) { hsh = ss(.3 * R0, .42 * R0, dC) * ss(.88 * R0, .7 * R0, dC) * 1.8; }
      if (lay == 2) { let dv = p0 - ctr; let ax = abs(dot(dv, gd)); hsh = step(5., ax) * step(ax, 14.) * ss(1.5 * R0, 1.1 * R0, abs(dot(dv, vec2f(-gd.y, gd.x)))) * 2.2; }
      if (lay == 3) { hsh = ss(1.6 * R0, .7 * R0, dC) * .4; wc0 = 14.; }
      // by six towns in ten a monument stands near the middle (in the yard, or in the street), to a work its people
      // remember (mem: this is its cell); the houses leave it room
      if (!far && lh(tc.x, tc.y, nsi, sd + 187u) < .6) { let mc = ctr + vec2f(-gd.y, gd.x) * 16.; let dm = length(p0 - mc); hsh *= ss(5., 9., dm); clr = max(clr, ss(10., 6., dm)); mem = all(vec2i(floor(mc / CS)) == c); }
      if (lh(tc.x, tc.y, nsi, sd + 184u) < .3) {
        let bc = ctr - gd * 100.; let db = length(p0 - bc); clr = max(clr, ss(44., 30., db));
        if (!far) { gv = max(gv, ss(29., 20., db) * .25); mon = all(vec2i(floor(bc / CS)) == c); }
      }
    }
  }
  var acc = 0.; var pick = -1.; let ns = i32(g.bn.w) % 32; var flag = 0.;
  for (var s = 0; s < ns; s++) {
    let q = g.fl[s * 4 + 3]; var w = 0.;
    if (q.w >= 4.) {
      // buildings: the great one in the middle, the others thick about it and thinning to the edge
      if (town > 0. && abs(q.w - 4. - who) < .25 && h < 200.) {
        if (q.x > .5) { w = select(0., 10., mid); }
        else if (mon || mem) { w = 10.; }
        else if (gv > 0.) { w = gv * step(.72, up); }
        else if (up > .9 && !mid) { w = g.fl[s * 4 + 2].w * select(1., 6., far) * hsh * step(7., dC); }
      }
    } else {
      // (the woods stand back from a settlement)
      w = floraW(s, p0, h, up, cold, vf) * mix(1., ss(wc0, wc0 * 3., dC), town) * (1. - clr);
      if (far) { w = select(0., min(w * 1.8, 1.), q.w < 1.); }
    }
    w = min(w, 10.);
    acc += w;
    if (pick < 0. && h3 < acc) { pick = f32(s); if (q.w >= 4.) { flag = select(select(select(select(0., 1., ruin), 2., gv > 0. && q.x < .5), 3., mon && q.x < .5), 4., mem && q.x < .5); } }
  }
  // (a building's size carries what it is: 8 more for a ruin, 16 for a grave, 24 for a battle stone, 32 for a monument)
  return vec4f(h, pick, .75 + .5 * h4 + 8. * flag, fract(h4 * 57.) * 6.2831853);
}
// the animals: two pixels per animal (see BEN): its ground, kind, size and what it is doing (0 wandering, 1 grazing,
// 2 hunting, 3 fleeing, 4 eating), then where it is and which way it goes
@fragment fn fsB(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let none = vec4f(0., -1., 0., 0.); let px = vec2i(fc.xy); let c = beastCell(vec2i(px.x >> 1u, px.y)); let n = 1048576; let sd = u32(g.pl.y);
  let k = beastKind(c.xy);
  if (k < 0) { return none; }
  let Q = g.an[k * 4 + 3]; let N = popN(Q.z);
  // fewer of them in lean years, more in fat ones
  if (f32(c.z) >= max(1., (Q.z % 8.) * N + .3)) { return none; }
  let t = g.cam.w; let w = i32(floor(t / 36.)); let ph = fract(t / 36.);
  let ch = ss(.12, .42, ph) * (1. - ss(.85, 1., ph));
  var P = beastP(c, Q.w); var st = 0.; let diet = dietOf(k);
  var sc = .8 + .4 * lh(c.x + c.z * 7, c.y, n, sd + 161u);
  // the fourth of a herd is a young one
  if (c.z == 3) { sc *= .55; }
  // now and then a grazer stands with its head down
  if (diet != 1 && sin(t * .23 + f32(c.z) * 1.7 + lh(c.x, c.y, n, sd + 162u) * 6.) > .35) { st = 1.; }
  // People: by night most are indoors; by day three in five stand where their work is (which work: see vsB, and
  // houseBeing in saga.js, which finds the being that is doing it), the others and the children walk about
  if (k == 5 && (i32(g.an[21].w) / 10000) % 10 == 6) {
    if (g.sa.y < -.1 && lh(c.x + c.z * 7, c.y, n, sd + 163u) > .25) { return none; }
    if (c.z != 3 && fract(f32(c.x * 5 + c.y * 3 + c.z * 7) * .618) >= .4) { P = beastPt(c, Q.w, 0.); P = vec4f(P.xy, normalize(P.zw + 1e-5)); st = 1.; }
  }
  let hu = huntOf(c.xy, k, w);
  if (hu >= 0) {
    // hunters run down the weakest of the other herd; if they catch it they stay to eat
    let tc = c.xy + DIR8[hu]; let tk = beastKind(tc); let T = beastP(vec3i(tc, 0), g.an[tk * 4 + 3].w);
    let side = vec2f(f32(c.z & 1) - .5, f32(c.z >> 1u) - .5) * 3.;
    P = vec4f(mix(P.xy, T.xy + side, ch), normalize(mix(P.zw, T.xy - P.xy, ch) + 1e-5));
    st = select(select(st, 2., ch > .05), 4., caught(c.xy, w) && ph > .55 && ph < .88);
  } else if (ch > .02) {
    // prey: is a hunting herd next door after this one?
    for (var d = 0; d < 8 + zi(); d++) {
      let hc = c.xy - DIR8[d];
      if (huntOf(hc, beastKind(hc), w) == d) {
        if (c.z == 0) {
          // the weakest runs, and may be taken
          if (caught(hc, w) && ph > .55) { return none; }
          st = 3.;
        } else {
          let H = beastP(vec3i(hc, 0), g.an[beastKind(hc) * 4 + 3].w); let away = normalize(P.xy - H.xy + 1e-3);
          P = vec4f(P.xy + away * 16. * ch, away); st = 3.;
        }
        break;
      }
    }
  }
  let h = landH(P.xy); let band = Q.xy;
  // (land animals keep out of the water, those of the lake beds keep in it)
  if (h < min(band.x, .4) || h > select(-1.5, 1e6, band.y > 0.)) { return none; }
  if ((px.x & 1) == 1) { return P; }
  return vec4f(h, f32(k), sc, st);
}
`;
// the shapes: for each, how much of the height is trunk, then for each of the four balls where it sits (x, z in crown
// radii, y in heights), how far it leans outwards, its radius across and its half height (crown radii), and what it
// is pulled into: 0 a ball, 1 a cone, 2 a dome, 3 a ball that hangs down, 4 a crystal, 5 a boulder
const SHAPES = [
  [.7, 0, .78, 0, 0, 1, .85, 0, .6, .62, .2, 0, .7, .6, 0, -.5, .66, .35, 0, .68, .58, 0, -.1, .6, -.6, 0, .66, .56, 0],
  [.6, 0, .38, 0, 0, 1, .95, 1, 0, .56, 0, 0, .82, .85, 1, 0, .74, 0, 0, .62, .72, 1, 0, .9, 0, 0, .4, .6, 1],
  [.95, 0, .98, 0, 0, 1, .22, 2, .55, .9, .3, 0, .6, .18, 2, -.5, .88, -.35, 0, .62, .18, 2, -.1, .93, .6, 0, .5, .16, 2],
  [.75, 0, .8, 0, 0, .85, .7, 0, .55, .62, .1, 0, .5, .55, 3, -.35, .6, .45, 0, .5, .6, 3, -.2, .62, -.5, 0, .5, .5, 3],
  [.95, 0, 1, 0, 0, .75, .35, 2, .5, .95, .2, .5, .42, .3, 0, -.45, .96, .25, .5, .4, .28, 0, 0, .94, -.5, .5, .4, .28, 0],
  [.7, 0, .8, 0, 0, .35, 1.6, 4, .4, .6, .1, .6, .25, 1, 4, -.3, .55, .35, .7, .22, .9, 4, -.15, .6, -.4, .65, .22, .9, 4],
  [1, .6, .97, 0, 1.7, .22, .9, 0, -.2, .97, .57, 1.7, .22, .9, 0, -.5, .97, -.33, 1.7, .22, .9, 0, .18, .97, -.57, 1.7, .22, .9, 0],
  [0, 0, .5, 0, 0, .9, .75, 0, .6, .4, .2, 0, .6, .55, 0, -.5, .4, .4, 0, .6, .5, 0, -.1, .4, -.6, 0, .55, .5, 0],
  [1, 0, 1, 0, 0, 1, .55, 2, 1.3, .1, .4, 0, .45, .3, 2, -.9, .08, 1, 0, .35, .25, 2, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, .5, 0, 0, .3, 1, 4, .5, .3, .2, .6, .22, .7, 4, -.4, .3, .4, .8, .2, .65, 4, -.1, .25, -.5, .7, .18, .6, 4],
  [0, 0, .3, 0, 0, 1, .7, 5, .8, .2, .3, 0, .55, .45, 5, -.6, .2, .6, 0, .5, .4, 5, -.2, .15, -.8, 0, .4, .3, 5],
  // buildings: 11 a round hut under a pointed roof, 12 a tower under a dome with a ball on top, 13 a low dome house
  [.55, 0, .78, 0, 0, 1, .45, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [.85, 0, .85, 0, 0, 1, 1.1, 2, 0, 1.08, 0, 0, .25, .25, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [.3, 0, .3, 0, 0, 1, .8, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]];
const wf = (x) => { const s = String(x); return s.includes('.') ? s : s + '.'; };
const W_FLORA = () => S_B + LAND_FN + FLN + BEN + /*wgsl*/`
@group(1) @binding(0) var tF: texture_2d<f32>;
const TRH = array<f32, ${SHAPES.length}>(${SHAPES.map((s) => wf(s[0])).join(', ')});
const LOA = array<vec4f, ${SHAPES.length * 4}>(${SHAPES.map((s) => [0, 1, 2, 3].map((l) => 'vec4f(' + s.slice(1 + l * 7, 5 + l * 7).map(wf).join(', ') + ')').join(', ')).join(',\n  ')});
const LOB = array<vec3f, ${SHAPES.length * 4}>(${SHAPES.map((s) => [0, 1, 2, 3].map((l) => 'vec3f(' + s.slice(5 + l * 7, 8 + l * 7).map(wf).join(', ') + ')').join(', ')).join(',\n  ')});
struct FO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) lp: vec3f,
  @location(3) @interpolate(flat) col: vec4f, @location(4) k: vec2f, @location(5) an: vec4f };
// lean v over towards the direction d (in the ground plane) by the angle whose cosine and sine are cs
fn lean(v: vec3f, d: vec2f, cs: vec2f) -> vec3f {
  let a = dot(v.xz, d); let b = v.xz - d * a; let al = a * cs.x + v.y * cs.y;
  return vec3f(b.x + d.x * al, v.y * cs.x - a * cs.y, b.y + d.y * al);
}
@vertex fn vs(@location(0) p: vec3f, @location(1) nq: vec4f, @builtin(instance_index) ii: u32) -> FO {
  var o: FO; o.cp = vec4f(0., 0., 2., 1.);
  let ij = vec2i(i32(ii % 128u), i32(ii / 128u)); let tx = textureLoad(tF, ij, 0);
  if (tx.y < 0.) { return o; }
  let cp = cellP(cellOf(ij)); let h1 = cp.z;
  let s = i32(tx.y + .5) * 4; let A = g.fl[s]; let shape = i32(A.x); var ef = 1. - ss(.8, 1., length(vec2f(ij) - 63.5) / 64.);
  if (CS > 10.) { ef *= ss(.8, 1., length(cp.xy - g.cam.xz) / 352.); }
  if (ef < .02) { return o; }
  let hk = i32(floor(tx.z / 8.));
  let sc = ef * (tx.z - 8. * f32(hk)) * select(1., select(1.7, 1.25, g.fl[s + 3].w >= 4.), CS > 10.);
  let H = A.y * sc; let cr = A.w * sc; let part = i32(round(nq.w * 8.));
  var q: vec3f; var nn = nq.xyz; var ao = 1.; var fa = 0.; var col = g.fl[s + 2].rgb; var glow = 0.; var col0 = col; var wl = vec3f(0.);
  if (part == 0) {
    let th = select(TRH[shape], 1., hk > 1);
    if (th <= 0.) { return o; }
    var rr = A.z * sc * mix(1., select(.55, .9, shape > 10), p.y);
    if (shape == 4) { rr = A.z * sc * (.5 + .6 * sin(3.1 * sqrt(p.y))); }
    q = vec3f(p.x * rr, p.y * H * th - .25, p.z * rr);
    if (shape == 6) { q.x += H * .14 * p.y * p.y; }
    ao = .22 + .78 * p.y; col *= .6;
    // walls: faces that show, and lit from within
    if (shape > 10) { col *= 1.15; fa = 2.; glow = g.fl[s + 1].w; ao = .3 + .7 * sat(p.y * H * th / 1.6); wl = vec3f(atan2(p.z, p.x), p.y * H * th, 1.); }
    if (shape == 8) { glow = g.fl[s + 1].w * .25; }
    if (hk == 1) {
      // a ruin: the walls stand to uneven heights, the roof is gone
      let f = .2 + .55 * hs(floor(atan2(p.z, p.x) * 2.5) * 7.3 + h1 * 91.); q.y = p.y * H * th * f - .25; wl.y *= f;
    } else if (hk == 4) {
      // a monument: a block for a base and a tall shaft (the light it carries is the first ball: below)
      let k4 = i32(p.y * 3. + .5); let r4 = select(select(select(1.5, 1.25, k4 > 0), .5, k4 > 1), .34, k4 > 2); let y4 = select(select(select(0., 1., k4 > 0), 1.3, k4 > 1), 8.6, k4 > 2);
      q = vec3f(p.x * r4 * ef, ef * y4 - .25, p.z * r4 * ef); fa = 1.; wl = vec3f(0.); ao = .5 + .5 * sat(y4 / 3.);
    } else if (hk > 1) {
      // a grave: a slab of stone; a battle stone: a tall one
      let big = hk == 3; let gr = ef * select(.5, .85, big) * (1. - select(.15, .5, big) * p.y);
      q = vec3f(p.x * gr, ef * p.y * select(1. + .8 * h1, 6.5, big) - .2, p.z * gr * select(.32, 1., big)); fa = 1.; wl = vec3f(0.); ao = .45 + .55 * p.y;
    }
  } else if (hk == 4 && part == 1) {
    q = vec3f(0., ef * 9., 0.) + p * .62 * ef; fa = 1.; ao = 1.; col = vec3f(1., .78, .42); glow = 1.4;
  } else {
    if (hk > 0) { return o; }
    let l = shape * 4 + part - 1; let LA = LOA[l]; let LB = LOB[l];
    if (LB.x <= 0.) { return o; }
    let kind = i32(LB.z); var v = p; let t = p.y * .5 + .5; let e = p.xz / max(length(p.xz), 1e-4);
    // crowns are lumpy
    if (kind == 0 || kind == 3) { v = p * (.82 + .36 * hs(dot(p, vec3f(41.3, 17.9, 63.1)) + f32(part) + h1 * 5.)); }
    if (kind == 1) { let rc = (1. - t) * (.85 + .3 * hs(dot(p, vec3f(41.3, 17.9, 63.1)) + f32(part))); v = vec3f(e.x * rc, p.y, e.y * rc); nn = normalize(vec3f(e.x, .5, e.y)); }
    if (kind == 2 && p.y < 0.) { v.y = p.y * .2; }
    if (kind == 3 && p.y < 0.) { v.y *= 2.6; }
    if (kind == 4) { let r4 = min(1., (1. - abs(p.y)) * 2.5); v = vec3f(e.x * r4, p.y, e.y * r4); fa = 1.; }
    if (kind == 5) { v = p * (.7 + .5 * hs(dot(p, vec3f(12.9, 78.2, 37.7)) + h1 * 10.)); v.y = max(v.y, -.35); fa = 1.; }
    v *= vec3f(LB.x, LB.y, LB.x) * cr;
    let dl = length(LA.xz);
    if (LA.w != 0. && dl > 0.) { let cs = vec2f(cos(LA.w), sin(LA.w)); v = lean(v, LA.xz / dl, cs); nn = lean(nn, LA.xz / dl, cs); }
    q = vec3f(LA.x * cr, LA.y * H, LA.z * cr) + v;
    if (shape == 6) { q.x += H * .14; }
    ao = select(.5, .4, kind == 3) + .5 * t;
    // boulders take some of the colour of the rock around them, and sit deep
    if (kind == 5) { col0 = PALS[i32(g.pl.w) * 9 + 1]; q.y -= .25 * LB.y * cr; ao = .35 + .65 * t; }
    col = mix(g.fl[s + 1].rgb, col0, select(0., .3, kind == 5)) * (.8 + .4 * hs(f32(part) + h1 * 7.)); glow = g.fl[s + 1].w;
    if (g.fl[s + 3].w < 2.) { col = mix(col, PALS[i32(g.pl.w) * 9 + 3] * 1.5, .2); }
    if (shape > 10) { fa = 1.; glow *= .25; }
  }
  if (hk > 0 && !(hk == 4 && part == 1)) { glow = 0.; col = mix(col, vec3f(.34, .33, .31) * (.8 + .4 * h1), select(.55, select(.92, .6, hk == 4), hk > 1)); }
  let ya = tx.w; let cy = cos(ya); let sy = sin(ya);
  q = vec3f(q.x * cy - q.z * sy, q.y, q.x * sy + q.z * cy); nn = vec3f(nn.x * cy - nn.z * sy, nn.y, nn.x * sy + nn.z * cy);
  // the wind
  if (shape < 9) { let w = vec2f(sin(g.cam.w * .9 + ya * 3.), cos(g.cam.w * .7 + ya * 5.)) * .012 * max(q.y, 0.); q += vec3f(w.x, 0., w.y); }
  let wp = vec3f(cp.x, tx.x, cp.y) + q;
  o.wp = wp; o.n = nn; o.lp = mix(q + h1 * 30., wl, wl.z); o.col = vec4f(col, glow); o.k = vec2f(fa, ao);
  o.cp = g.vp * vec4f(bend(wp), 1.);
  return o;
}
// an animal
@vertex fn vsB(@location(0) p: vec3f, @location(1) nq: vec4f, @builtin(instance_index) ii: u32) -> FO {
  var o: FO; o.cp = vec4f(0., 0., 2., 1.);
  let ij = vec2i(i32(ii % 64u), i32(ii / 64u)); let tx = textureLoad(tF, ij * vec2i(2, 1), 0);
  if (tx.y < 0.) { return o; }
  let s = i32(tx.y + .5) * 4; let A = g.an[s]; let B = g.an[s + 1]; let c = beastCell(ij); let P = textureLoad(tF, ij * vec2i(2, 1) + vec2i(1, 0), 0);
  // grazing and eating stand still with the head down; hunters and their prey run
  let still = tx.w == 1. || tx.w == 4.; let run = select(1., 2.6, tx.w == 2. || tx.w == 3.);
  // (they shrink away at the edge of their field instead of popping out)
  let sc = tx.z * (1. - ss(.75, 1., length(vec2f(ij) - 31.5) / 32.)); let bl = A.x * sc; let br = A.y * sc; let ll = A.z * sc; let hr = A.w * sc;
  let legs = i32(B.w) % 10; let extra = (i32(B.w) / 10) % 10; let pat = (i32(B.w) / 1000) % 10; let feat = (i32(B.w) / 10000) % 10; let part = i32(round(nq.w * 16.));
  // its legs keep step with its speed; two-legged ones hop
  let ph = select(g.cam.w * g.an[s + 3].w / max(A.z, .15) * 1.6 * run, 0., still) + f32(c.z) * 2.;
  let mv = select(1., 0., still);
  // the short-legged ones go like lizards: the back winds from side to side and the legs stand out
  let low = ss(1.5, .7, A.z / max(A.y, .01));
  var y0 = ll + br + abs(sin(ph)) * .04 * ll;
  let folk = feat == 6;
  if (legs == 2 && !folk) { y0 += abs(sin(ph * .5)) * ll * .9; }
  // it breathes
  let bq = br * (1. + .03 * sin(g.cam.w * 1.9 + f32(c.z) * 1.3));
  let na = select(B.y * 1.4, -.75, still); var hd = vec3f(bl * .5 + hr * .6 + B.x * sc * cos(na), y0 + B.x * sc * sin(na) + br * .2, 0.);
  var q: vec3f; var nn = nq.xyz; var col = g.an[s + 2].rgb * .7; var ao = .6 + .4 * nq.y; var pc = part;
  // a person stands upright: the head over the shoulders, skin where the robe does not cover (each a shade of its own)
  let hw = fract(f32(c.x * 5 + c.y * 3 + c.z * 7) * .618);
  // what this one is about (wk): 0 walks with a staff, 1 carries a jar on the head, 2 strikes at a block with a tool,
  // 3 is bent to the ground over a basket, 4 stands; a child (5) has nothing in hand. atw: it is at that work now.
  var wk = i32(hw * 5.); if (c.z == 3) { wk = 5; }
  let atw = folk && still && g.sa.y > -.1 && (wk == 2 || wk == 3);
  let sg = .5 + .5 * sin(g.cam.w * 5.5 + hw * 40.); let sh1 = vec3f(0., y0 + br * .66, br * .66);
  let hand1 = sh1 + vec3f(ll * mix(.22, .5, sg), ll * mix(.4, -.3, sg), br * .1); let skin = mix(vec3f(.5, .36, .27), vec3f(.2, .13, .1), fract(f32(c.x * 7 + c.y * 13 + c.z * 5) * .381)) * 1.3;
  let cloth = col * (.8 + .5 * fract(f32(c.x * 3 + c.y * 5 + c.z * 11) * .273));
  if (folk) { hd = vec3f(bl * .08, y0 + br * 1.08 + hr * .8, 0.); col = skin; }
  if (part == 0) {
    // a deep chest, a belly drawn up behind, a back that rises a little between
    let u = p.x; let dn = step(p.y, 0.);
    q = vec3f(0., y0 + bq * .07 * (1. - u * u), 0.) + p * vec3f(bl * .5, bq * (1. + .16 * u * dn), bq * .9 * (1. + .1 * u));
    q.z += sin(ph + u * 2.2) * br * .16 * low * mv;
    // (a person's chest stands upright, broad at the shoulders, and is clothed)
    if (folk) { q = vec3f(0., y0 + br * .15, 0.) + p * vec3f(bq * .42, br * .9, bq * .58 * (1. + .2 * p.y)); col = cloth; pc = 13; }
  } else if (part == 1) {
    // the head narrows to a muzzle
    let mz = max(p.x, 0.) * select(1., .25, folk);
    q = hd + vec3f(p.x * hr * (1.15 + .55 * mz), p.y * hr * (1. - .38 * mz) - mz * hr * .14, p.z * hr * (1. - .45 * mz));
    // hair over the top and the back of the head: dark, brown, fair or grey
    if (folk) { let hq = fract(f32(c.x * 11 + c.y * 17 + c.z * 3) * .4142); var hair = vec3f(.07, .055, .05); if (hq > .45) { hair = vec3f(.24, .15, .08); } if (hq > .75) { hair = vec3f(.46, .36, .2); } if (hq > .9) { hair = vec3f(.44, .43, .42); }
      col = mix(col, hair, ss(-.1, .1, p.y * .8 - p.x * .75 - .3)); }
  } else if (part == 2) {
    if (extra == 0) { return o; }
    q = vec3f(0., y0 + br * .3, 0.) + p * vec3f(bl * .52, bq * select(1.2, 1.45, extra == 1), bq * 1.3);
    if (folk) {
      // the robe: it hangs from the shoulders, drawn in at the belt, wide at the hem (a short tunic on some), and
      // the hem swings with the step
      let e = p.xz / max(length(p.xz), 1e-4); let t = .5 - .5 * p.y; let top = y0 + br * 1.08; let bot = mix(y0 - ll - br + .2 * ll, y0 - br * .95, step(.7, fract(hw * 13.7)));
      let rr = br * mix(.78, .95, t) * (1. - .16 * exp(-(t - .4) * (t - .4) * 123.)) * min(1., sqrt(max(1. - p.y * p.y, 0.)) * mix(1.7, 4., t));
      q = vec3f(e.x * rr * .8 + sin(ph) * ll * .1 * t * t * mv, mix(top, bot, t), e.y * rr); nn = normalize(vec3f(e.x, .3, e.y)); col = cloth; pc = 13;
    }
    else if (extra == 2) { q += nq.xyz * br * .07 * sin(p.x * 9. + 1.) * sin(p.y * 8.) * sin(p.z * 9. + 2.); pc = 15; }
    col *= select(1.15, .55, extra == 1);
  } else if (part == 3) {
    // the neck: thick at the shoulders, hanging a little on its way to the head
    var a = vec3f(bl * .38, y0 + br * .2, 0.);
    if (folk) { a = vec3f(0., y0 + br * .8, 0.); }
    q = mix(a, hd, p.y) - vec3f(0., sin(p.y * 3.14159) * B.x * sc * .1, 0.) + vec3f(0., p.x, p.z) * mix(min(br * .62, hr * 1.15), hr * .62, p.y); nn = vec3f(0., nq.x, nq.z);
  } else if (part == 4) {
    // the tail: it hangs in a curve and a wave runs down it
    if (B.z <= 0.) { return o; }
    let a = vec3f(-bl * .45, y0 + br * .1, sin(ph - 2.2) * br * .16 * low * mv); let tl = B.z * sc;
    q = a + vec3f(-.85 * p.y, -.55 * p.y * p.y, sin(ph * .5 - p.y * 2.6) * .32 * p.y) * tl + vec3f(0., p.x, p.z) * br * (.32 + .3 * low) * (1. - p.y * .9); nn = vec3f(0., nq.x, nq.z);
  } else if (part < 11) {
    let j = part - 5;
    if (j >= legs) { return o; }
    let side = f32(j & 1) * 2. - 1.; let row = j >> 1u; let rows = max(legs / 2, 1);
    let x = select((f32(row) / f32(max(rows - 1, 1)) - .5) * bl * .7, 0., rows == 1);
    let lp = ph + f32((j & 1) ^ (row & 1)) * 3.14159;
    let sw = sin(lp) * ll * .35;
    // the foot is lifted as it swings forward; the leg bends at the knee, thick above and thin below, on a paw
    let hip = vec3f(x, y0 - br * .3, side * br * select(.6, .34, folk)); let foot = vec3f(x + sw, y0 - ll - br + max(cos(lp), 0.) * ll * .16 * mv, side * br * (.75 + .9 * low));
    let kb = select(1., -1., rows > 1 && row == rows - 1);
    let rr = max(br * .3, .035) * mix(.36, 1., p.y * p.y) * (1. + .35 * step(p.y, .01));
    q = mix(foot, hip, p.y) + vec3f(kb * ll * .13, ll * .1 * low, side * ll * .35 * low) * sin(p.y * 3.14159) + vec3f(p.x, 0., p.z) * rr; col *= .72; ao = .45 + .55 * p.y;
  } else {
    // what it wears on its head
    let k = part - 11; let side = f32(k & 1) * 2. - 1.; let t = p.y; let ring = vec3f(p.x, 0., p.z);
    if (folk) {
      // arms: they swing against the legs
      if (k > 1) {
        // what some carry: a staff in the right hand, or a jar on the head
        if (k == 2 && wk == 0) { q = vec3f(ll * .28, (y0 + br * 1.5) * t, br * 1.15) + ring * .022; pc = 14; }
        // at work: the tool in the hand that strikes, and the block it strikes; or the basket on the ground
        else if (k == 2 && atw && wk == 2) { q = hand1 + normalize(hand1 - sh1) * (.04 + .5 * t) + ring * .028 * (1. + 2.4 * step(.72, t)); pc = 14; }
        else if (k == 3 && atw && wk == 2) { q = vec3f(ll * .66, .44 * t, br * .2) + ring * .17; col = vec3f(.3, .29, .27); pc = 12; }
        else if (k == 2 && atw && wk == 3) { q = vec3f(ll * .95, .3 * t, 0.) + ring * (.19 + .09 * t); col = vec3f(.36, .27, .15); pc = 12; }
        else if (k == 3 && wk == 1) { q = hd + vec3f(0., hr * (.85 + 1.5 * t), 0.) + ring * hr * (.55 + .5 * sin(t * 2.6)); col = vec3f(.42, .25, .17); pc = 12; }
        else { return o; }
      } else {
        // arms in sleeves to below the elbow: they swing against the legs; the one with the staff holds it out
        let sh = vec3f(0., y0 + br * .66, side * br * .66); var sw = sin(ph + f32(k) * 3.14159) * ll * .3;
        if (k == 1 && wk == 0) { sw = ll * .3; }
        var hand = sh + vec3f(sw, -ll * .76, side * br * .22);
        // one hand up at the jar; the hand that strikes; both hands down at the basket
        if (k == 0 && wk == 1) { hand = hd + vec3f(0., hr * .95, side * hr * .95); }
        if (atw && wk == 2 && k == 1) { hand = hand1; }
        if (atw && wk == 3) { hand = sh + vec3f(ll * .12, -ll * .72, side * br * .1); }
        q = mix(sh, hand, t) + vec3f(.06 * sin(t * 3.14159) * ll, 0., 0.) + ring * max(br * .13, .03) * mix(1.15, .7, t) * (1. + .4 * step(.95, t)); pc = 11;
        col = mix(cloth, skin, step(.66, t));
      }
    } else if (feat == 1 && k < 2) {
      let e = hr * (1. + 1.4 * ss(.6, 1.2, A.z / max(A.x, .01)));
      q = hd + vec3f(-hr * .25, hr * .65, side * hr * .55) + vec3f(-.45 * t, 1.05 * t, side * .4 * t) * e + vec3f(p.x * .22, 0., p.z) * hr * .42 * sin(3.14159 * (.18 + .82 * t)); pc = 11;
    } else if (feat == 2 && k < 2) {
      q = hd + vec3f(hr * .05, hr * .72, side * hr * .42) + vec3f(-sin(t * 1.5) * .55, t, side * sin(t * 2.2) * .4) * hr * 1.5 + ring * hr * .2 * (1. - t * .9); pc = 14;
    } else if (feat == 3 && k < 2) {
      q = hd + vec3f(hr * .85, -hr * .4, side * hr * .45) + vec3f(t, t * t * 1.1 - sin(t * 3.14159) * .35, side * t * .3) * hr * 1.5 + vec3f(0., p.x, p.z) * hr * .17 * (1. - t * .85); pc = 14;
    } else if (feat == 4) {
      let f = f32(k);
      q = hd + vec3f(hr * (.55 - f * .42), hr * (.78 - f * .06), 0.) + vec3f(-.5 * t, 1.25 - f * .12, 0.) * t * hr + vec3f(p.x, 0., p.z * .16) * hr * .42 * (1. - t); pc = 12;
      col = col * .5 + g.an[s + 2].gbr * .9 + .1;
    } else if (feat == 5) {
      let b0 = hd + vec3f(-hr * .1, hr * .78, side * hr * .38); let e = hr * 1.9;
      if (k < 2) { q = b0 + vec3f(-.3 * t + .5 * t * t, 1.5 * t, side * (.45 * t + .5 * t * t)) * e + ring * hr * .13 * (1. - t * .65); }
      else { q = b0 + vec3f(-.025, .75, side * .35) * e + vec3f(.75 * t, .5 * t + .3 * t * t, side * .12 * t) * e * .7 + ring * hr * .09 * (1. - t * .7); }
      pc = 14;
    } else { return o; }
    if (pc == 14) { col = vec3f(.62, .57, .47); }
  }
  // at work the back is bent: a little over the block, low over the basket (the legs stay)
  if (atw && (part < 5 || part == 11 || part == 12 || (wk == 2 && part == 13))) {
    let be = select(.22 + .1 * sg, .95 + .08 * sin(g.cam.w * 2.3 + hw * 9.), wk == 3); let pv = y0 - br * .5;
    let a2 = be * clamp((q.y - pv) / (br * .9), 0., 1.); let dy = q.y - pv; q = vec3f(q.x * cos(a2) + dy * sin(a2), pv - q.x * sin(a2) + dy * cos(a2), q.z);
  }
  let d = normalize(P.zw + vec2f(1e-5, 0.));
  let w = vec3f(q.x * d.x - q.z * d.y, q.y, q.x * d.y + q.z * d.x);
  nn = vec3f(nn.x * d.x - nn.z * d.y, nn.y, nn.x * d.y + nn.z * d.x);
  let wp = vec3f(P.x, tx.x, P.y) + w;
  o.wp = wp; o.n = nn; o.lp = (q - vec3f(0., y0, 0.)) / max(bl, .05) * 6. + f32(c.z) * 3.1; o.col = vec4f(col, g.an[s + 2].w); o.k = vec2f(0., ao);
  o.an = vec4f(p, f32(1 + pc + 16 * pat + select(0, 128, folk)));
  o.cp = g.vp * vec4f(bend(wp), 1.);
  return o;
}
@fragment fn fs(i: FO) -> @location(0) vec4f {
  let fn0 = cross(dpdx(i.wp), dpdy(i.wp));
  let n0 = normalize(i.n);
  let D = mix(textureSample(tD, sR, i.lp.xy * .31), textureSample(tD, sR, i.lp.xz * .31), n0.y * n0.y);
  let rd = normalize(i.wp - g.cam.xyz);
  var n = n0;
  // an animal's coat: pale below and dark along the back, and over that the stripes, spots, scales or patches of its
  // kind; eyes and a nose on its head; plates on a shell; what glows, glows along the marks
  var col = i.col; var eye = 0.; var bsp = 0.; var gm = 1.; let isA = i.an.w > .5;
  if (isA) {
    let code = i32(i.an.w + .5) - 1; let pt = code % 16; let pa = code / 16; let up = n0.y; var m = 0.; var c3 = col.rgb;
    if (pt != 14 && pt != 12 && pt != 13) {
      let side = ss(-.75, -.1, up);
      if (pa == 1) { m = ss(.15, .6, sin(i.lp.x * 6.5 + (D.r - .5) * 5. + sin(i.lp.y * 2.5) * 1.3)) * side; }
      else if (pa == 2) {
        let s3 = i.lp * 2.4; let ce = floor(s3); let hk = dot(ce, vec3f(1., 57., 113.));
        m = ss(.3, .2, length(s3 - ce - .32 - .36 * vec3f(hs(hk), hs(hk + .37), hs(hk + .71)))) * side;
      } else if (pa == 3) { m = ss(.45, .9, up) * .8; }
      else if (pa == 4) {
        let uv = vec2f(i.lp.x, i.lp.y * .8 + i.lp.z * .6) * 6.; let rw = floor(uv.y); let f = fract(vec2f(uv.x + .5 * rw, uv.y));
        let e = ss(.28, .52, length(f - vec2f(.5, .38))); c3 *= 1.18 - .6 * e; bsp = .7 * (1. - e); m = ss(.5, .9, up) * .35;
        if (col.a > .25) { gm = mix(2.4, .18, e); }
      } else if (pa == 5) {
        let s3 = i.lp * .85 + (D.r - .5) * .5; let ce = floor(s3); let hk = dot(ce, vec3f(1., 57., 113.));
        let pk = ss(.46, .36, length(s3 - ce - .5 - .2 * (vec3f(hs(hk), hs(hk + .37), hs(hk + .71)) - .5))) * step(.35, hs(hk + .9));
        c3 = mix(c3, c3 * .4 + vec3f(.34, .32, .28), pk * side);
      }
      c3 *= 1. - .62 * m;
      if (col.a > .25 && (pa == 1 || pa == 2)) { gm = mix(.18, 2.4, m); }
      // the belly pale, the back dark
      c3 = mix(c3, c3 * 1.3 + .05, ss(-.15, -.85, up)) * mix(1., .84, ss(.3, .95, up));
    }
    if (pt == 1) {
      let a = normalize(i.an.xyz); let de = length(a - normalize(vec3f(.5, .34, .72 * sign(a.z))));
      eye = ss(.2, .15, de); var nose = ss(.84, .93, a.x) * ss(-.5, -.1, a.y) * .8;
      // (a person: smaller eyes that look ahead, a mouth, no dark nose)
      if (pa >= 8) { let dp = length(a - normalize(vec3f(.8, .12, .42 * sign(a.z)))); eye = ss(.11, .075, dp); nose = ss(.035, .015, abs(a.y + .33)) * ss(.2, .12, abs(a.z)) * step(0., a.x) * .6; }
      c3 = mix(c3, vec3f(.012), max(eye, nose)) * mix(1., .6, ss(.3, .2, de) * (1. - eye) * step(f32(pa), 7.5));
    } else if (pt == 2) {
      let uv = i.an.xz * 2.6 + i.an.y; let rw = floor(uv.y); let f = abs(fract(vec2f(uv.x + .5 * rw, uv.y)) - .5); let mx = max(f.x, f.y);
      c3 *= (1. - .6 * ss(.4, .49, mx)) * (.8 + .5 * ss(.5, .1, mx)); bsp = .5;
    } else if (pt == 15) { c3 *= .7 + .7 * D.a; }
    else if (pt == 14) { bsp = .6; c3 *= .8 + .4 * i.an.y; }
    else if (pt == 13) { c3 *= (.75 + .5 * D.r) * (1. + .3 * ss(.55, .62, abs(fract(i.an.y * 2.5) - .5) * 2.) * step(i.an.y, -.2)); }
    col = vec4f(c3, col.a);
  }
  // crystals and boulders show their faces
  if (i.k.x > .5) { n = normalize(fn0); if (dot(n, rd) > 0.) { n = -n; } }
  let L = sunAt(i.wp); let dk = dayK(L.y); let nd = dot(n, L);
  let kf = min(i.k.x, 1.);
  let dif = mix(sat(nd * .72 + .14), sat(nd), kf);
  let alb = col.rgb * (.24 + .36 * D.b) * mix(.55 + .45 * ss(.3, .55, D.r), select(1., .85 + .3 * D.r, isA), max(kf, f32(isA)));
  if (g.cam.y < 0.) {
    // on the bed of a lake: the light of the water
    return fin(fog(alb * i.k.y * 2. * (sunE(i.wp.y, 0.) * sat(dot(n0, g.sun.xyz) * .6 + .4) * .7 + amb(i.wp, n0, 1., 0.) * 1.2), i.wp, 0.));
  }
  var c = alb * (SUNA * dk * dif * (1. - .55 * g.pl3.z) + ambA(vec3f(0.), n) * dk * .7 * (1. - .25 * g.pl3.z) + vec3f(.05, .04, .09) * (1. - dk)) * i.k.y;
  if (i.k.x > 1.5) {
    // a wall: a door and windows in the middle of each of its six sides, a row to every floor, lit by night
    let fx = abs(fract(i.lp.x * .9549 + .5) - .5); let fy = fract((i.lp.y - .9) / 3.);
    let win = step(fx, .11) * step(fy, .3) * step(.9, i.lp.y);
    c = mix(c, c * .25 + vec3f(1.7, .95, .4) * i.col.a * (.12 + 1.5 * (1. - dk)), win);
    return fin(fogD(c, i.wp, dk));
  }
  c += SUNA * dk * pow(sat(dot(reflect(rd, n), L)), 24.) * .5 * kf * (.12 + i.col.a);
  if (isA) {
    // a sheen on scales, shell and horn, a glint in the eye, and the soft light round the edge of a coat
    let rf = sat(dot(reflect(rd, n), L)); let fr = pow(1. - sat(dot(n, -rd)), 3.);
    c += SUNA * dk * (pow(rf, 40.) * (.06 + .5 * bsp) + pow(rf, 180.) * 5. * eye) * i.k.y;
    c += alb * (ambA(vec3f(0.), n) * .9 + SUNA * .35 * sat(nd + .4)) * dk * fr * (1. - eye) * i.k.y;
  }
  // what glows, glows most by night
  c += col.rgb * col.a * gm * (.08 + 1.6 * (1. - dk)) * (.5 + D.a);
  return fin(fogD(c, i.wp, dk));
}
`;

// insects: 48 x 48 cells of 3 m around the camera, a speck of light in some of them, flitting about its cell
const W_BUGS = () => S_B + LAND_FN + /*wgsl*/`
struct BO { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) col: vec3f };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> BO {
  var o: BO; o.cp = vec4f(0., 0., 2., 1.); let n = 1048576; let sd = u32(g.pl.y) + 170u; let t = g.cam.w;
  let c = vec2i(floor(g.cam.xz / 3.)) - 24 + vec2i(i32(ii % 48u), i32(ii / 48u));
  let h1 = lh(c.x, c.y, n, sd); let h2 = lh(c.x, c.y, n, sd + 1u); let h3 = lh(c.x, c.y, n, sd + 2u);
  if (h3 > g.an[24].w * .45) { return o; }
  let p0 = (vec2f(c) + vec2f(h1, h2)) * 3. + vec2f(sin(t * .7 + h1 * 40.), cos(t * .9 + h2 * 40.)) * 1.2;
  let wp = vec3f(p0.x, max(landH(p0), 0.) + .4 + 2. * fract(h1 * 13.) + .4 * sin(t * 1.3 + h2 * 30.), p0.y);
  if (length(p0) < 200.) { return o; }
  let d = distance(wp, g.cam.xyz); let uv = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.;
  o.cp = g.vp * vec4f(bend(wp) + (g.right.xyz * uv.x + g.up.xyz * uv.y) * (.05 + .04 * h2) * (1. + d * .03), 1.); o.uv = uv;
  o.col = g.an[24].rgb * ss(72., 40., d) * (.2 + 1.4 * (1. - dayK(sunAt(wp).y))) * (.6 + .4 * sin(t * 5. + h1 * 50.));
  return o;
}
@fragment fn fs(i: BO) -> @location(0) vec4f { let a = sat(1. - dot(i.uv, i.uv)); return vec4f(i.col * a * a, 0.); }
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
// rain (or snow) in a box around the camera, as much of it as g.pl3.z says (the draw count). Streaks along the fall
@vertex fn vsRain(@builtin(vertex_index) vi: u32, @location(0) a: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w; let em = step(2.5, g.pl3.w); let du = step(1.5, g.pl3.w) * (1. - em); let sn = min(g.pl3.w, 1.); let B = 34.;
  // (dust: grains like snow's, driven flat and fast by the wind; embers: sparks that rise, swaying)
  let fall = mix(mix(mix(11., 1.4, sn), .6, du), -2.2, em); let wind = vec3f(1.8, 0., 1.) * mix(mix(mix(1., .4, sn), 9., du), .5, em);
  var p = a.xyz * B + (wind - vec3f(0., fall, 0.)) * t + sn * .5 * vec3f(sin(t * .7 + a.x * 40.), 0., cos(t * .6 + a.z * 40.));
  p = g.cam.xyz + (fract((p - g.cam.xyz) / B + .5) - .5) * B;
  let v = p - g.cam.xyz; let d = max(length(v), .01);
  let dir = normalize(wind - vec3f(0., fall, 0.)); let side = normalize(cross(dir, v / d));
  let w = p + mix(dir * q.y * .42 + side * q.x * max(.006, d * .0008), (g.right.xyz * q.x + g.up.xyz * q.y) * max(.035, d * .0013), sn);
  o.cp = g.vp * vec4f(bend(w), 1.); o.uv = q; o.wp = p;
  o.pr = vec4f(ss(B * .5, B * .3, d) * ss(1.5, 5., d) * (1. - step(p.y, 0.)), sn, du, em * (.3 + .7 * hs(a.x * 91. + floor(t * 3. + a.z * 50.))));
  return o;
}
@fragment fn fsRain(i: VO) -> @location(0) vec4f {
  let r = mix(abs(i.uv.x), length(i.uv), i.pr.y);
  let L = (ambA(vec3f(0.), vec3f(0., 1., 0.)) + SUNA * .15) * (.1 + .9 * dayK(g.sa.y));
  return vec4f(mix(mix(vec3f(.5, .56, .62) * .09, vec3f(.7), i.pr.y), vec3f(.75, .45, .2) * .35, i.pr.z) * L * ss(1., .1, r) * i.pr.x * step(i.pr.w, 0.) + vec3f(3., .8, .12) * i.pr.w * ss(1., .1, r) * i.pr.x, 0.);
}
// Plumes: 160 sprites for each emitter in g.gy. A geyser erupts for about 9 s every 40-60 s, a jet of water and a
// cloud of steam that drifts off; a volcano always smokes and throws up embers.
struct PO { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) col: vec4f };
@vertex fn vsPlume(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> PO {
  var o: PO; let e = g.gy[ii / 160u]; let k = f32(ii % 160u); let q = quad(vi); let t = g.cam.w;
  if (e.w < 0.) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let sd = fract(e.w) * 100.; let h1 = hs(k * 1.37 + sd); let h2 = hs(k * 2.11 + sd * 3.); let h3 = hs(k * .73 + sd * 7.);
  let wind = vec3f(1., 0., .5); let dk = dayK(g.sa.y); let lt = SUNA * dk * .45 + vec3f(.06, .06, .08);
  var p = e.xyz; var sz = 1.; var col = vec4f(0.);
  if (e.w < 1.) {
    let per = 40. + 20. * fract(sd * .317); let ph = (t + sd * 13.) % per; let on = ss(0., 1.2, ph) * ss(9.5, 7., ph);
    if (k < 90.) {
      let lf = fract(t * .5 + h1); let tt = lf * 2.6; let v0 = (20. + 12. * h2) * on;
      p += vec3f((h2 - .5) * 2.4 * tt, max(v0 * tt - 4.9 * tt * tt, 0.), (h3 - .5) * 2.4 * tt);
      sz = .4 + tt * .6; let a = .5 * on * (1. - lf) * step(.05, v0);
      col = vec4f(vec3f(.85, .9, .95) * lt * 2. * a, a);
    } else {
      let lf = fract(t * .05 + h1); let act = max(on, ss(28., 9., ph));
      p += vec3f((h2 - .5) * 8., 3. + lf * 38. * (.4 + .6 * act), (h3 - .5) * 8.) + wind * lf * 22.;
      sz = 2.5 + lf * 11.; let a = .22 * (1. - lf) * ss(0., .1, lf) * act * ss(0., 6., p.y - e.y);
      col = vec4f((vec3f(.9) * lt + ambA(vec3f(0.), vec3f(0., 1., 0.)) * dk * .5) * 1.1 * a, a);
    }
  } else {
    if (k < 110.) {
      let lf = fract(t * .018 + h1);
      p += vec3f((h2 - .5) * 40. * lf, 10. + lf * 520., (h3 - .5) * 40. * lf) + wind * lf * lf * 260.;
      sz = 12. + lf * 80.; let a = .55 * (1. - lf) * ss(0., .06, lf);
      col = vec4f((vec3f(.16, .14, .14) * lt * 2.5 + vec3f(1.2, .3, .05) * ss(.18, 0., lf) * .8) * a, a);
    } else {
      let lf = fract(t * .3 + h1); let tt = lf * 5.; let v = 30. + 25. * h3;
      p += vec3f((h2 - .5) * 14. * tt, max(v * tt - 4.9 * tt * tt, -5.), (hs(k * 3.3 + sd) - .5) * 14. * tt);
      sz = 1.2 + 1.5 * h1;
      col = vec4f(vec3f(2.6, .8, .15) * (1. - lf) * 2.5, 0.);
    }
  }
  let v = p - g.cam.xyz; let d = max(length(v), .01);
  let T = exp(-airTau(v.y / d, d));
  o.cp = g.vp * vec4f(bend(p + (g.right.xyz * q.x + g.up.xyz * q.y) * sz), 1.); o.uv = q; o.col = col * T;
  return o;
}
@fragment fn fsPlume(i: PO) -> @location(0) vec4f {
  let r = dot(i.uv, i.uv); let m = exp(-r * 3.) * (1. - ss(.7, 1., r));
  return min(i.col * m, vec4f(12.));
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
    let far = max(abs(p.x), abs(p.z));
    let vis = select(textureSampleCompareLevel(tSh, sS, vec2f(s.x * .5 + .5, .5 - s.y * .5), s.z - .0006), 1., far > 215.);
    let q = p.xz - sx.xz * (p.y / sx.y);
    let pat = ss(.3, .7, textureSampleLevel(tW, sR, q / 27., 2.5).r) * ss(.15, .6, textureSampleLevel(tW, sR, q.yx / 11. + .3, 2.).r);
    let o = select(textureSampleLevel(tV, sC, (p - vec3f(-192., -56., -192.)) / vec3f(384., 60., 384.), 0.).r, 1., far > 190.);
    let mist = sat(1. - (o - .5) * 3.4);
    acc += exp(-sgz * t + k * (p.y / sx.y)) * (vis * (.012 + pat * 6.) * (1. + 1.2 * mist * mist));
  }
  let mu = max(dot(rd, sx), 0.);
  let ph = mix(.2 + 2.0 * mu * mu * mu, .8, g.sun.w);
  let wc = mix(WCOL + vec3f(.04, .07, .05), PCOL + vec3f(.28, .16, .12), g.sun.w) * g.wt.rgb * uwK();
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
  let wb = g.sr0.w;
  if (wb > .005) {
    // streaks towards the middle of the view
    var sb = c;
    for (var i = 1; i < 10; i++) { sb += textureLoad(tS, vec2i(clamp(fc.xy + (g.res.xy * .5 - fc.xy) * wb * f32(i) * .016, vec2f(0.), g.res.xy - 1.)), 0).rgb; }
    c = sb * .1;
  }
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
  // (a warm lift in the shadows; far above any ground it follows the light, so empty space stays black)
  c = mix(vec3f(l), c, .93) + vec3f(.008, .002, 0.) * mix(1., sat(l * 25.), ss(1500., 1e5, g.cam.y));
  c = pow(max(c, vec3f(0.)), vec3f(1. / 2.2));
  let n = ign(fc.xy) + ign(fc.xy + 37.) - 1.;
  return vec4f(c + n / 255., 1.);
}
`;
