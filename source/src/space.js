// ============================================================================
// the universe: star systems, the bodies in them, and which planet the camera belongs to
// ============================================================================
// Space is a grid of cells SYS metres wide; a cell holds one star system or nothing, worked out from the cell's
// coordinates, so nothing is stored and the same place is always the same. The origin is the spot on the home planet
// you rise from, y up there; the home system is hand-made, the rest is generated.
//
// Near a planet the camera belongs to it (`bound`) and is kept as a point on that planet's flat map plus a height
// (F[CX], F[CY], F[CZ], see bend in shaders.js); "up" is away from the planet. Close to the ground it moves along the
// map; higher up it moves in straight lines through space and the map point is worked back out. More than four of the
// planet's radii out the camera is free (bound = -1): its place is PU, in space, and "up" is the y axis of space. On
// every hand-over, to a planet or to free space, it stays where it is, keeps looking and moving the way it did, and
// only the horizon turns to the new "up", over a second or so.
const SYS = 5e7, NLIST = 24;
// a body: 16 numbers. B_T: 1 star, 2 planet, 3 moon, 4 supernova shell. B_PAL: palette (planet) or colour (star).
// B_RING: ring (planet) or beams (star). B_PAR: what it circles (-1 nothing: fixed, -2 the system's centre, else a body)
// B_ICE: share of the globe frozen from the poles (1: all of it). VOLC[i]: volcanism of body i (0-1)
const B_X = 0, B_Y = 1, B_Z = 2, B_R = 3, B_T = 4, B_SEED = 5, B_PAL = 6, B_RING = 7, B_AMP = 8, B_SEA = 9, B_PAR = 10, B_OR = 11, B_PH = 12, B_SP = 13, B_IN = 14, B_ICE = 15;
// ISLE[i]: body i has a realm of floating islands, crystals, mist and a belt over the sea where its map begins
const RS = new Float64Array(6), CV = new Float64Array(16 * 4), CPO = new Float64Array(3), BODY = new Float64Array(16 * 16), VOLC = new Float64Array(16), ISLE = new Uint8Array(16), STARS = new Float64Array(27 * 6), TS = new Float64Array(6);
const SPC = new Float64Array(3), CAMU = new Float64Array(3), DIRU = new Float64Array(3), UPU = new Float64Array(3), VU = new Float64Array(3), PU = new Float64Array(3), MR = new Float64Array(9);
let nBody = 0, bound = 1, npm = 0, sysX = 0, sysY = 0, sysZ = 0, sysT = 0, scx = 0, scy = 0, scz = 0;
const HSUN = [-435218, 350980, -421176]; // the home sun: 700 km off, where the light at home has always come from
const hash3 = (x, y, z, k) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683) + Math.imul(k, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) * 2.3283064e-10;
};
// ---------------------------------------------------------------- galaxies and the web (Goals IX and X)
// The same rule one and two levels up. Star cells are grouped into web cells GW star cells wide; a web cell holds one
// galaxy or none, by a field over all of space whose ridges are filaments and whose knots are clusters (so galaxies
// string along filaments round great voids). A galaxy has a centre, a size, a kind (1 spiral, 2 elliptical,
// 3 irregular), a tilt and its arms. A star cell holds a star with odds set by how dense its galaxy is there: thick in
// the arms and the bulge, thin between the arms, none between the galaxies. Nothing is stored. galD in the sky shader
// is the same formula, so the band of light overhead is the galaxy the stars come from.
// Home: web cell (0, 0, 0), a four-armed spiral 3200 star cells across in radius, with home on an arm two thirds out.
const GW = 1.2e5, HGC = [-1650, 0, 1180];
let GLK = 2.5e-4, NBK = 3, WEBK = 1; // how bright the galaxies are in the sky
const vn3 = (x, y, z, k) => {
  const ix = floor(x), iy = floor(y), iz = floor(z), fx = x - ix, fy = y - iy, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const h = (a, b, c) => hash3(ix + a, iy + b, iz + c, k);
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u), mix(h(0, 1, 0), h(1, 1, 0), u), v), mix(mix(h(0, 0, 1), h(1, 0, 1), u), mix(h(0, 1, 1), h(1, 1, 1), u), v), w);
};
// the great web at web cell (a, b, c): threads and walls 65 web cells apart (some 40 million light-years) round great
// voids; 0 in a void, 1 on a thread
const webB = (a, b, c) => {
  const r1 = 1 - abs(2 * vn3(a / 65, b / 65, c / 65, 13) - 1), r2 = 1 - abs(2 * vn3(a / 65 + 5.1, b / 65 - 2.7, c / 65, 14) - 1);
  return Math.pow(r1 * r2, 5);
};
// the web's field at web cell (a, b, c): 0 in the voids, up to 1 in the knots, the small threads thickest where the
// great ones run
const webF = (a, b, c) => {
  const r1 = 1 - abs(2 * vn3(a / 4.5, b / 4.5, c / 4.5, 11) - 1), r2 = 1 - abs(2 * vn3(a / 4.5 + 7.3, b / 4.5, c / 4.5, 12) - 1);
  return min(1, Math.pow(r1 * r2, 2.2) * (0.15 + 1.4 * sqrt(webB(a, b, c))));
};
// the galaxy of web cell (a, b, c) into G (16 numbers): centre (star cells), radius, kind (0: none), normal of its disc,
// arms, twist, phase of the arms, tint (0 gold, 1 blue, 2 rose), brightness, field, shape (0 plain, 1 barred, 2 ring,
// 3 lenticular, 4 dwarf, 5 merging; drawn by galD here and in the sky shader alike)
function galaxyOf(a, b, c, G) {
  if (!a && !b && !c) {
    G[0] = HGC[0]; G[1] = HGC[1]; G[2] = HGC[2]; G[3] = 3200; G[4] = 1; G[5] = 0; G[6] = 1; G[7] = 0; G[8] = 4; G[9] = 2.3; G[10] = HPH; G[11] = 1; G[12] = 1; G[13] = 1; G[14] = 1;
    return G;
  }
  const f = webF(a, b, c), h = (k) => hash3(a, b, c, 40 + k);
  G[13] = f; G[4] = 0;
  if (h(0) > 0.04 + 0.92 * f) return G;
  const ty = f > 0.55 && h(1) < 0.55 ? 2 : h(1) < 0.15 ? 3 : 1;
  G[0] = (a + (h(2) - 0.5) * 0.5) * GW; G[1] = (b + (h(3) - 0.5) * 0.5) * GW; G[2] = (c + (h(4) - 0.5) * 0.5) * GW;
  G[3] = ty === 2 ? 3000 + 6000 * h(5) : ty === 3 ? 900 + 1500 * h(5) : 1800 + 4500 * h(5); G[4] = ty;
  // a tilt anywhere on the sphere
  const zz = 2 * h(6) - 1, ph = h(7) * TAU, s = sqrt(1 - zz * zz); G[5] = s * cos(ph); G[6] = zz; G[7] = s * sin(ph);
  G[8] = 2 + ((h(8) * 3) | 0); G[9] = 1.5 + 1.6 * h(9); G[10] = h(10) * TAU; G[11] = ty === 2 ? 0 : ty === 3 ? 1 : (h(11) * 2.2) | 0; G[12] = 0.6 + 0.8 * h(12);
  // its shape, from keys of its own so nothing above changes: a spiral may be barred (two arms from the ends of a bar
  // of old stars), a ring (a blue ring of young stars round a faint disc), lenticular (a smooth gold disc, no arms or
  // dust) or, most often where galaxies crowd, caught up with another (a second heart, two long tails flung out); an
  // elliptical or an irregular may be a dwarf (a third the size, fainter)
  let sh = 0;
  if (ty === 1) { if (h(14) < 0.03 + 0.15 * f) sh = 5; else { const s = h(13); sh = s < 0.3 ? 1 : s < 0.38 ? 2 : s < 0.52 ? 3 : 0; } }
  else if (h(13) < (ty === 2 ? 0.3 : 0.45)) sh = 4;
  // (some large ellipticals, all in clusters, are heavy enough to bend the light of a galaxy far behind them into arcs)
  else if (ty === 2 && h(15) < 0.4) sh = 6;
  G[14] = sh;
  if (sh === 1 || sh === 5) G[8] = 2;
  if (sh === 5) G[9] = 3.2;
  if (sh === 3) G[11] = 0;
  if (sh === 4) { G[3] *= 0.3; G[12] *= 5; } // (light is summed along the ray, so a third the depth is made up for, and a little more)
  return G;
}
// the frame of a galaxy's disc: t1, n, t2 (from its normal)
function galFrame(G, F9) {
  const nx = G[5], ny = G[6], nz = G[7], ax = abs(ny) < 0.9 ? 0 : 1, ay = abs(ny) < 0.9 ? 1 : 0;
  // t1 = normalize(cross(a, n)), t2 = cross(n, t1)
  let x = ay * nz, y = -ax * nz, z = ax * ny - ay * nx; const l = hypot(x, y, z); x /= l; y /= l; z /= l;
  F9[0] = x; F9[1] = y; F9[2] = z; F9[3] = nx; F9[4] = ny; F9[5] = nz; F9[6] = ny * z - nz * y; F9[7] = nz * x - nx * z; F9[8] = nx * y - ny * x;
  return F9;
}
// density of galaxy G at a point given in its own frame (x, z across the disc, y up from it), in star cells
function galD(x, y, z, G, sh = G[14]) {
  const R = G[3], ty = G[4], r = hypot(x, z);
  if (ty === 2) return 1.8 * Math.exp(-sqrt(r * r + y * y * 2.6) / (0.17 * R));
  const t = clamp((1.3 * R - r) / (0.45 * R), 0, 1); let disc = Math.exp(-r / (0.3 * R)) * Math.exp(-abs(y) / (0.02 * R + 0.012 * r)) * t * t * (3 - 2 * t);
  const ak = 0.5 + 0.5 * cos(G[8] * (atan2(z, x) - G[9] * Math.log(1 + r / (0.05 * R))) - G[10]);
  let arm = ty === 1 ? ak * ak * ak : 0.5 + 0.5 * sin(x * 7 / R + G[10]) * sin(z * 5 / R + 2 * G[10]), d = 0;
  if (sh === 3) arm = 1;
  if (sh === 1) disc *= 0.3 + 0.7 * sstep(0.2 * R, 0.4 * R, r);
  // (a ring: the disc faint, its light gathered into a ring six tenths out)
  if (sh === 2) { arm = 0.4; disc *= 0.4; const u = (r - 0.62 * R) / (0.06 * R); d += 1.5 * Math.exp(-u * u) * Math.exp(-abs(y) / (0.015 * R)); }
  d += disc * (0.15 + 0.85 * arm) * 1.6 + (ty === 1 ? 2.5 : 0.8) * Math.exp(-(r * r + y * y * 2) / (0.01 * R * R));
  // (a bar: an ellipsoid of old stars whose ends meet the arms, nothing at all outside it, so home, out on an arm of a
  // barred spiral, has the stars it always had)
  if (sh === 1) {
    const a = G[10] / G[8] + G[9] * 1.946, u = (x * cos(a) + z * sin(a)) / (0.33 * R), v = (z * cos(a) - x * sin(a)) / (0.07 * R), w = y / (0.04 * R), b = 1 - u * u - v * v - w * w;
    if (b > 0) d += 4 * b * b;
  }
  // (merging: the arms drawn out into two long tails, and the heart of the other galaxy off to one side)
  if (sh === 5) {
    const k = ak * ak * ak * ak * ak * ak * ak * ak, cx = x - 0.55 * R, cy = y - 0.05 * R, cz = z - 0.3 * R, c2 = (cx * cx + cy * cy + cz * cz) / (R * R);
    d += 1.2 * k * Math.exp(-r / (0.9 * R)) * sstep(0.5 * R, 0.9 * R, r) * (1 - sstep(1.6 * R, 2.3 * R, r)) * Math.exp(-abs(y) / (0.03 * R));
    d += 4 * Math.exp(-c2 / 0.006) + 0.8 * Math.exp(-c2 / 0.04) * Math.exp(-abs(cy) / (0.03 * R));
  }
  return d;
}
// the home galaxy's arms are turned so that home is on one; DHOME: its density there (star odds 0.65, as before)
const HPH = (() => { const x = -HGC[2], z = -HGC[0], r = hypot(x, z); return 4 * (atan2(z, x) - 2.3 * Math.log(1 + r / 160)); })();
const GT = new Float64Array(16), GF9 = new Float64Array(9), GSC = new Float64Array(16);
let gKa = NaN, gKb = 0, gKc = 0;
// the galaxy a star cell belongs to (cached for the last web cell asked about)
function galOfCell(ix, iy, iz) {
  const a = round(ix / GW), b = round(iy / GW), c = round(iz / GW);
  if (a !== gKa || b !== gKb || c !== gKc) { galaxyOf(a, b, c, GT); galFrame(GT, GF9); gKa = a; gKb = b; gKc = c; }
  return GT;
}
// density of the galaxy at star cell (ix, iy, iz), and in GSC[0..2] where that is in the galaxy's own frame
function densAt(x, y, z) {
  const G = galOfCell(round(x), round(y), round(z));
  if (!G[4]) { GSC[0] = GSC[1] = GSC[2] = 1e9; return 0; }
  const dx = x - G[0], dy = y - G[1], dz = z - G[2];
  if (dx * dx + dy * dy + dz * dz > 4 * G[3] * G[3]) { GSC[0] = GSC[1] = GSC[2] = 1e9; return 0; }
  const lx = GF9[0] * dx + GF9[1] * dy + GF9[2] * dz, ly = GF9[3] * dx + GF9[4] * dy + GF9[5] * dz, lz = GF9[6] * dx + GF9[7] * dy + GF9[8] * dz;
  GSC[0] = lx; GSC[1] = ly; GSC[2] = lz;
  return galD(lx, ly, lz, G);
}
const DHOME = (() => { galaxyOf(0, 0, 0, GT); galFrame(GT, GF9); gKa = 0; gKb = 0; gKc = 0; return densAt(0, 0, 0); })();
// where in its galaxy a star cell is, in words
function regionOf(x, y, z) {
  const d = densAt(x, y, z), G = GT;
  if (!G[4] || d < 1e-4) return 'between the galaxies';
  const r = hypot(GSC[0], GSC[2]) / G[3];
  if (G[4] === 2) return r < 0.2 ? 'the heart of ' + aGal(G[4], G[14]) : aGal(G[4], G[14]);
  if (r < 0.12) return 'the core';
  if (G[14] === 1 && abs(GSC[1]) < 0.04 * G[3]) { const a = G[10] / G[8] + G[9] * 1.946, u = (GSC[0] * cos(a) + GSC[2] * sin(a)) / (0.33 * G[3]), v = (GSC[2] * cos(a) - GSC[0] * sin(a)) / (0.07 * G[3]); if (u * u + v * v < 1) return 'the bar'; }
  if (G[14] === 5 && r > 1) return 'a tidal tail';
  if (G[14] === 2 && abs(r - 0.62) < 0.1) return 'the ring';
  if (r > 0.95) return 'the rim';
  if (G[4] === 3) return aGal(G[4], G[14]);
  if (G[14] === 2 || G[14] === 3) return 'the disc';
  const arm = Math.pow(0.5 + 0.5 * cos(G[8] * (atan2(GSC[2], GSC[0]) - G[9] * Math.log(1 + r * G[3] / (0.05 * G[3]))) - G[10]), 3);
  return arm > 0.45 ? 'a spiral arm' : 'between the arms';
}
const galName = (a, b, c) => !a && !b && !c ? 'the home galaxy' : nameOf(a, b, c, 3) + ' galaxy';
const GKIND = ['', 'spiral', 'elliptical', 'irregular'];
// what kind of galaxy, with its shape: 'barred spiral', 'dwarf elliptical'; aGal: with 'a' or 'an' and 'galaxy'
const galKind = (ty, sh) => ty === 1 ? ['spiral', 'barred spiral', 'ring', 'lenticular', 'spiral', 'merging spiral'][sh] : (sh === 4 ? 'dwarf ' : '') + GKIND[ty];
const aGal = (ty, sh) => { const k = galKind(ty, sh); return (/^[aeiou]/.test(k) ? 'an ' : 'a ') + k + ' galaxy'; };
// GL: up to 16 galaxies drawn in the sky, the camera's own (or nearest) first: per galaxy its centre (star cells,
// double), radius, kind, normal, arms, twist, phase, tint, brightness, and its web cell; GLS: the shape of each
const GL = new Float64Array(16 * 16), GLS = new Uint8Array(16), GG = new Float64Array(16); let nGL = 0, glA = NaN, glB = 0, glC = 0, glIn = 1;
function galList() {
  const cx = CAMU[0] / SYS, cy = CAMU[1] / SYS, cz = CAMU[2] / SYS, a0 = round(cx / GW), b0 = round(cy / GW), c0 = round(cz / GW);
  glIn = min(2, densAt(cx, cy, cz) / DHOME);
  if (a0 === glA && b0 === glB && c0 === glC) return;
  glA = a0; glB = b0; glC = c0; nGL = 0;
  const cand = [];
  for (let c = -3; c <= 3; c++) for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) {
    galaxyOf(a0 + a, b0 + b, c0 + c, GG); if (!GG[4]) continue;
    const d = hypot(GG[0] - cx, GG[1] - cy, GG[2] - cz);
    cand.push([a || b || c ? GG[3] / max(d, 1) : 1e9, a0 + a, b0 + b, c0 + c]);
  }
  cand.sort((p, q) => q[0] - p[0]);
  for (const [, a, b, c] of cand.slice(0, 16)) { galaxyOf(a, b, c, GG); for (let k = 0; k < 13; k++) GL[nGL * 16 + k] = GG[k]; GL[nGL * 16 + 13] = a; GL[nGL * 16 + 14] = b; GL[nGL * 16 + 15] = c; GLS[nGL] = GG[14]; nGL++; }
}
// ---------------------------------------------------------------- happenings
// Things that happen, by the clock and by where the camera is, so they are the same for everyone at the same time and
// place; nothing is stored. Only the brightest one now is drawn (HP: where from the camera in star cells, kind; how
// bright, how far through, seed). Kinds:
// 1 a supernova: in each block of 40 star cells, now and then the light of a star's death arrives. The star is always
//   one that is now a pulsar in its remnant (light takes years to come; fly there and the shell is what you find).
//   It flares in seconds, is brighter than all the galaxy for a minute, and fades over five, yellowing and reddening.
// 2 a gamma-ray burst: a flash from a galaxy far off, gone in seconds, an afterglow a little longer.
// 3 a star torn apart by the black hole at the heart of the camera's galaxy: a flare there that fades over two minutes.
const HP = new Float32Array(8), HPS = new Float64Array(6), HPX = { slot: NaN, bx: NaN, by: 0, bz: 0, cell: null, key: '', name: '', tk: 0, ta: 0, tb: 0, tc: 0, said: '' };
const HPB = 40;
function happen() {
  const T = F[TIME], cx = CAMU[0] / SYS, cy = CAMU[1] / SYS, cz = CAMU[2] / SYS;
  let best = 0, bk = '', bn = '', bt = [0, 0, 0, 0], said = '';
  HP.fill(0);
  // the supernova of this block, this slot of eight minutes
  const sl = floor(T / 480), bx = floor(cx / HPB), by = floor(cy / HPB), bz = floor(cz / HPB);
  if (sl !== HPX.slot || bx !== HPX.bx || by !== HPX.by || bz !== HPX.bz) {
    HPX.slot = sl; HPX.bx = bx; HPX.by = by; HPX.bz = bz; HPX.cell = null;
    if (hash3(bx + sl * 7, by, bz, 301) < 0.6) for (let k = 0; k < 120; k++) {
      const x = bx * HPB + floor(hash3(sl, k, bx, 302 + by) * HPB), y = by * HPB + floor(hash3(sl, k, by, 303 + bz) * HPB), z = bz * HPB + floor(hash3(sl, k, bz, 304 + bx) * HPB);
      starOf(x, y, z, HPS, 0); if (HPS[3] && HPS[5] === 4) { HPX.cell = [x, y, z, HPS[0] / SYS, HPS[1] / SYS, HPS[2] / SYS]; break; }
    }
  }
  if (HPX.cell) {
    const [x, y, z, px, py, pz] = HPX.cell, t = T - (sl * 480 + 30 + 120 * hash3(sl, bx, by, 305 + bz)), d = hypot(px - cx, py - cy, pz - cz);
    if (t > 0 && t < 400 && d > 2) {
      const env = min(1, t / 6) * Math.exp(-max(0, t - 60) / 90), I = clamp(1500 / (d * d), 0.8, 8) * env;
      if (I > best) { best = I; HP[0] = px - cx; HP[1] = py - cy; HP[2] = pz - cz; HP[3] = 1; HP[4] = I; HP[5] = t / 400; HP[6] = hash3(x, y, z, 306) * 3; bk = 'sn' + x + ',' + y + ',' + z + ',' + sl; bn = 'A supernova in ' + nameOf(x, y, z, 9); bt = [2, x, y, z];
        said = `✦ A supernova: light from the death of ${nameOf(x, y, z, 9)}, ${howFar(d * SYS)} off, is arriving now; its remnant is there today`; }
    }
  }
  // a gamma-ray burst, from somewhere far, in some slots of four minutes
  const gs = floor(T / 240);
  if (hash3(gs, 0, 0, 311) < 0.4) {
    const t = T - (gs * 240 + 200 * hash3(gs, 1, 0, 312));
    if (t > 0 && t < 30) {
      const I = 12 * Math.exp(-t / 1.5) + 1.5 * Math.exp(-t / 9), zz = 2 * hash3(gs, 2, 0, 313) - 1, ph = hash3(gs, 3, 0, 314) * TAU, s = sqrt(1 - zz * zz);
      if (I > best) { best = I; HP[0] = s * cos(ph) * 1e6; HP[1] = zz * 1e6; HP[2] = s * sin(ph) * 1e6; HP[3] = 2; HP[4] = I; HP[5] = t / 30; HP[6] = ph; bk = 'grb' + gs; bn = ''; bt = [0, 0, 0, 0];
        said = '✦ A gamma-ray burst: for a moment a star collapsing in a galaxy billions of light-years off outshone everything'; }
    }
  }
  // a star torn apart by the black hole at the heart of the camera's galaxy
  const ts = floor(T / 600);
  if (nGL && glIn > 0.01 && hash3(ts, 5, GL[13] + GL[14] * 7 + GL[15] * 13, 321) < 0.35) {
    const t = T - (ts * 600 + 400 * hash3(ts, 6, 0, 322)), d = hypot(GL[0] - cx, GL[1] - cy, GL[2] - cz);
    if (t > 0 && t < 200 && d > 2) {
      const I = min(1, t / 4) * Math.exp(-max(0, t - 15) / 40) * clamp(1e6 / (d * d), 1, 8);
      if (I > best) { best = I; HP[0] = GL[0] - cx; HP[1] = GL[1] - cy; HP[2] = GL[2] - cz; HP[3] = 3; HP[4] = I; HP[5] = t / 200; HP[6] = ts % 7; bk = 'tde' + ts; bn = 'A star torn apart by the black hole at the heart of ' + galName(GL[13], GL[14], GL[15]); bt = [6, GL[13], GL[14], GL[15]];
        said = `✦ A star strayed too near the black hole at the heart of ${galName(GL[13], GL[14], GL[15])} and is being torn apart: its flare fades over two minutes`; }
    }
  }
  if (best < 0.05) HP.fill(0);
  HPX.key = best < 0.05 ? '' : bk; HPX.name = best < 0.05 ? '' : bn; HPX.tk = bt[0]; HPX.ta = bt[1]; HPX.tb = bt[2]; HPX.tc = bt[3];
  if (HPX.key && HPX.key !== HPX.said && typeof toast === 'function') { HPX.said = HPX.key; toast(said); }
}
// ---------------------------------------------------------------- nebulae (Goal IX)
// Space is cut into nebula cells NBC star cells wide (240 light-years); one may hold a cloud of gas, with odds set by
// how dense its galaxy is there (most in the arms, none between galaxies). Kinds: 0 gas glowing round the young stars
// born in it (a nursery: its cells hold more stars, most of them blue), 1 dust lit blue by a star, 2 the shell a dying
// star blew off (small), 3 a dark cloud that hides what is behind it, 4 an open cluster of young blue stars born
// together, 5 a globular cluster: an old ball of thousands of gold stars, 6 a supernova's remnant, 8 a Bok globule: a
// small dark knot of dust (in cells that hold nothing else). Kinds 2, 7 and 9 also come round real stars (starNeb).
// Nothing is stored.
const NBC = 48, NBKIND = ['emission nebula', 'reflection nebula', 'planetary nebula', 'dark nebula', 'open cluster', 'globular cluster', 'supernova remnant', 'Wolf-Rayet nebula', 'Bok globule', 'bubble nebula'];
// the nebula of cell (i, j, k) into N: centre (star cells), radius, kind (-1: none), seed, hue, brightness
function nebOf(i, j, k, N) {
  N[4] = -1;
  if (!i && !j && !k) return N;
  const h = (q) => hash3(i, j, k, 70 + q);
  const x = (i + 0.25 + 0.5 * h(1)) * NBC, y = (j + 0.25 + 0.5 * h(2)) * NBC, z = (k + 0.25 + 0.5 * h(3)) * NBC;
  if (h(0) >= 0.6 || h(0) >= min(0.6, 0.45 * Math.pow(densAt(x, y, z) / DHOME, 1.4))) {
    // (a cell with nothing else may hold a Bok globule, a third of a light-year to four across, where the galaxy is dense)
    if (h(10) < min(0.1, 0.05 * densAt(x, y, z) / DHOME)) { N[0] = x; N[1] = y; N[2] = z; N[3] = 0.15 + 0.35 * h(11); N[4] = 8; N[5] = h(12) * 97; N[6] = h(13); N[7] = 1; }
    return N;
  }
  const u = h(5), kind = u < 0.33 ? 0 : u < 0.48 ? 1 : u < 0.62 ? 2 : u < 0.74 ? 3 : u < 0.83 ? 6 : u < 0.93 ? 4 : 5;
  N[0] = x; N[1] = y; N[2] = z; N[3] = kind === 2 ? 0.5 + 1.1 * h(6) : kind === 4 ? 1.6 + 2 * h(6) : kind === 5 ? 4 + 5 * h(6) : kind === 6 ? 2.5 + 3 * h(6) : 5 + 9 * h(6); N[4] = kind; N[5] = h(7) * 97; N[6] = h(8); N[7] = 0.7 + 0.6 * h(9);
  return N;
}
const nebName = (i, j, k, kind) => nameOf(i, j, k, 51) + ' ' + NBKIND[kind];
// The nebula round the star of cell (ix, iy, iz) into N, as nebOf (kind -1: none): a planetary nebula round one in twelve
// white dwarfs (the shell the star blew off as it died, a ring or two lobes), a Wolf-Rayet nebula round most Wolf-Rayet
// stars (clumps and threads of the outer layers its wind has thrown off), a bubble round half the blue supergiants (a
// thin round shell its wind blew in the gas about it). Its seed is over 100, so the shader knows the star is drawn
// already. Named after the star.
function starNeb(ix, iy, iz, N) {
  N[4] = -1; starOf(ix, iy, iz, SNB, 0); if (!SNB[3] || (!ix && !iy && !iz)) return N;
  const ty = SNB[5], col = SNB[4], h = (q) => hash3(ix, iy, iz, 95 + q);
  let kind = -1, R = 0;
  if (ty === 3 && h(0) < 0.08) { kind = 2; R = 0.35 + 0.5 * h(1); }
  else if (ty === 0 && col === 7 && h(0) < 0.7) { kind = 7; R = 1.4 + 1.6 * h(1); }
  else if (ty === 0 && col === 1 && hash3(ix, iy, iz, 12) >= 0.9 && h(0) < 0.5) { kind = 9; R = 0.9 + 1.1 * h(1); }
  if (kind < 0) return N;
  N[0] = SNB[0] / SYS; N[1] = SNB[1] / SYS; N[2] = SNB[2] / SYS; N[3] = R; N[4] = kind; N[5] = 100 + h(2) * 97; N[6] = h(3); N[7] = 0.8 + 0.4 * h(4);
  return N;
}
const SNB = new Float64Array(6), starNebName = (ix, iy, iz, kind) => (ix || iy || iz ? nameOf(ix, iy, iz, 9) : 'the home sun') + ' ' + NBKIND[kind];
// the kind of nebula star cell (ix, iy, iz) lies in (-1: none), cached for the last nebula cell asked about
const NBT = new Float64Array(8); let nbA = NaN, nbB = 0, nbC = 0;
function nebAt(ix, iy, iz) {
  const i = floor(ix / NBC), j = floor(iy / NBC), k = floor(iz / NBC);
  if (i !== nbA || j !== nbB || k !== nbC) { nebOf(i, j, k, NBT); nbA = i; nbB = j; nbC = k; }
  return NBT[4] >= 0 && hypot(ix - NBT[0], iy - NBT[1], iz - NBT[2]) < NBT[3] ? NBT[4] : -1;
}
// NBL: the four nebulae that look largest from the camera (8 numbers each, as nebOf), their cells in NBI (for one
// round a star, NBF 1, the star's cell); the stars' own are looked for three star cells each way
const NBL = new Float64Array(32), NBI = new Int32Array(12), NBF = new Uint8Array(4), NBS = new Float64Array(8), NBQ = [];
let nNB = 0, nlA = NaN, nlB = 0, nlC = 0, nlX = NaN, nlY = 0, nlZ = 0;
function nebList() {
  const cx = CAMU[0] / SYS, cy = CAMU[1] / SYS, cz = CAMU[2] / SYS, i0 = floor(cx / NBC), j0 = floor(cy / NBC), k0 = floor(cz / NBC), sx = round(cx), sy = round(cy), sz = round(cz);
  if (i0 === nlA && j0 === nlB && k0 === nlC && sx === nlX && sy === nlY && sz === nlZ) return;
  nlA = i0; nlB = j0; nlC = k0; nlX = sx; nlY = sy; nlZ = sz; nNB = 0; NBQ.length = 0;
  for (let k = -2; k <= 2; k++) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    nebOf(i0 + i, j0 + j, k0 + k, NBS); if (NBS[4] < 0) continue;
    NBQ.push([NBS[3] / max(hypot(NBS[0] - cx, NBS[1] - cy, NBS[2] - cz), 1), i0 + i, j0 + j, k0 + k, 0]);
  }
  for (let k = -3; k <= 3; k++) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
    starNeb(sx + i, sy + j, sz + k, NBS); if (NBS[4] < 0) continue;
    NBQ.push([NBS[3] / max(hypot(NBS[0] - cx, NBS[1] - cy, NBS[2] - cz), 0.05), sx + i, sy + j, sz + k, 1]);
  }
  NBQ.sort((p, q) => q[0] - p[0]);
  for (let n = 0; n < NBQ.length && n < 4; n++) { const [, a, b, c, f] = NBQ[n]; if (f) starNeb(a, b, c, NBS); else nebOf(a, b, c, NBS); NBL.set(NBS, nNB * 8); NBI[nNB * 3] = a; NBI[nNB * 3 + 1] = b; NBI[nNB * 3 + 2] = c; NBF[nNB] = f; nNB++; }
}
// the name of the n-th nebula of the list
const nebLName = (n) => (NBF[n] ? starNebName : nebName)(NBI[n * 3], NBI[n * 3 + 1], NBI[n * 3 + 2], NBL[n * 8 + 4]);
// the nebula the camera is inside (-1: none)
function nebIn() {
  const cx = CAMU[0] / SYS, cy = CAMU[1] / SYS, cz = CAMU[2] / SYS;
  for (let i = 0; i < nNB; i++) { const q = i * 8; if (hypot(cx - NBL[q], cy - NBL[q + 1], cz - NBL[q + 2]) < NBL[q + 3] * 0.8) return i; }
  return -1;
}
// the star of cell (ix, iy, iz) into A[o..o+5]: x, y, z, radius (0: the cell is empty), colour, kind
// kinds: 0 sun, 1 twin suns, 2 red giant, 3 white dwarf, 4 supernova remnant. The four cells next to home are fixed.
// The kind says how the system is built; within it the star has a class, which shows in its colour and size
// (colours: 0 yellow, 1 blue, 2 red giant, 3 white dwarf, 4 orange, 5 brown dwarf, 6 white, 7 violet, 8 carbon red,
// 9 red dwarf) and is named by starKind below. Most single suns are small and red or orange, as most stars are; the
// blue ones are giants, a few of them supergiants or Wolf-Rayet stars throwing their gas off.
function starOf(ix, iy, iz, A, o) {
  if (!ix && !iy && !iz) { A[o] = HSUN[0]; A[o + 1] = HSUN[1]; A[o + 2] = HSUN[2]; A[o + 3] = 12000; A[o + 4] = 0; A[o + 5] = 0; return; }
  let ty;
  if (ix === 1 && !iy && !iz) ty = 1; else if (!ix && !iy && iz === -1) ty = 4; else if (ix === -1 && !iy && !iz) ty = 2; else if (!ix && iy === 1 && !iz) ty = 3;
  let blue = 0.5;
  if (ty === undefined) {
    // the odds of a star follow its galaxy: 0.65 at home as always, more in the arms and the bulge, none between galaxies
    // (inside glowing gas: a nursery, twice as many stars and most of them young and blue)
    const nk = nebAt(ix, iy, iz), d = densAt(ix, iy, iz), p = min(0.97, 0.65 * d / DHOME * (nk === 0 ? 2 : 1)), u = hash3(ix, iy, iz, 1);
    if (u < 1 - p) { A[o + 3] = 0; return; }
    let v = 0.35 + 0.65 * (u - (1 - p)) / p;
    // old cores and ellipticals: more red giants and white dwarfs; young arms: more blue suns
    const rr = hypot(GSC[0], GSC[2]) / GT[3];
    if (GT[4] === 2 || rr < 0.15) v = 0.35 + 0.65 * sqrt((v - 0.35) / 0.65); else if (GT[4] === 1 && d > DHOME) blue = 0.3;
    if (nk === 0) blue = 0.08;
    ty = v < 0.62 ? 0 : v < 0.76 ? 1 : v < 0.88 ? 2 : v < 0.95 ? 3 : 4;
  }
  A[o] = (ix + (hash3(ix, iy, iz, 2) - 0.5) * 0.5) * SYS; A[o + 1] = (iy + (hash3(ix, iy, iz, 3) - 0.5) * 0.5) * SYS; A[o + 2] = (iz + (hash3(ix, iy, iz, 4) - 0.5) * 0.5) * SYS;
  const u6 = hash3(ix, iy, iz, 6), u = hash3(ix, iy, iz, 12); let col, rk = 1;
  if (ty === 2) { col = u < 0.13 ? 8 : 2; if (u > 0.86) rk = 1.9; }
  else if (ty > 2) col = ty === 4 && u < 0.22 ? 7 : 3;
  else if (ty === 1) col = u6 < blue ? 0 : 1;
  else if (u6 < blue) { col = u < 0.34 ? 9 : u < 0.56 ? 4 : u < 0.9 ? 0 : u < 0.95 ? 5 : 6; rk = col === 9 ? 0.45 : col === 4 ? 0.72 : col === 5 ? 0.2 : col === 6 ? 1.25 : 1; }
  else { col = u < 0.5 ? 6 : u < 0.97 ? 1 : 7; rk = col === 6 ? 1.3 : col === 7 ? 1.7 : u < 0.9 ? 2.2 : 4.2; }
  A[o + 3] = (ty === 2 ? 110000 : ty > 2 ? 2500 : 15000) * (0.8 + 0.4 * hash3(ix, iy, iz, 5)) * rk;
  A[o + 4] = col; A[o + 5] = ty;
}
// The class of the star of cell (ix, iy, iz), of kind ty and colour col (as starOf gives them), in words.
// Some stars change as they are watched (starVar): 1 a variable, swelling and fading in a slow beat (a Cepheid among
// the yellow and white suns, a Mira among the red giants), 2 a flare star, a red dwarf given to great eruptions.
function starVar(ix, iy, iz, ty, col) {
  if (!ix && !iy && !iz) return 0;
  const v = hash3(ix, iy, iz, 13);
  return ty === 0 && (col === 0 || col === 6) && v < 0.12 ? 1 : ty === 2 && col === 2 && v < 0.2 ? 1 : ty === 0 && col === 9 && v < 0.3 ? 2 : 0;
}
const SKN = ['yellow dwarf', 'blue giant', 'red giant', 'white dwarf', 'orange dwarf', 'brown dwarf', 'white star', 'Wolf-Rayet star', 'carbon star', 'red dwarf'];
function starKind(ix, iy, iz, ty, col) {
  if (ty === 1) return 'twin suns'; if (ty === 3) return 'white dwarf'; if (ty === 4) return col === 7 ? 'magnetar' : 'pulsar';
  const v = starVar(ix, iy, iz, ty, col), u = hash3(ix, iy, iz, 12);
  if (ty === 2) return col === 8 ? 'carbon star' : v ? 'Mira variable' : u > 0.86 ? 'red supergiant' : 'red giant';
  return v === 1 ? 'Cepheid variable' : v === 2 ? 'flare star' : col === 1 && u >= 0.9 ? 'blue supergiant' : SKN[col];
}
// the class of the camera's system's star
const sysKind = () => starKind(sysX, sysY, sysZ, sysT, BODY[6]);
// The class of a world, from what it is made of and how big it is: palette, radius, how much sea, how volcanic, the
// kind of its star, and whether it is that star's innermost world. The innermost world of a red giant is what is left
// of a larger one whose air the swollen star has stripped off; the worlds of a pulsar are cinders of iron.
function worldKind(pal, R, sea, volc, st, first) {
  const a = pal === 4 ? (st === 4 ? 'iron' : st === 2 && first ? 'chthonian' : sea > 0.5 ? 'magma ocean' : 'lava')
    : pal === 3 ? (sea > 0.6 ? 'buried ocean' : 'ice') : pal === 1 ? (sea > 0.6 ? 'ocean' : 'water')
    : pal === 2 ? (volc > 0.6 ? 'sulfur' : 'desert') : pal === 5 ? (volc > 0.6 ? 'volcanic violet' : 'violet') : volc > 0.6 ? 'volcanic' : '';
  const b = R < 4500 ? 'dwarf planet' : R > 19000 ? 'mega-Earth' : R > 13000 ? 'super-Earth' : 'world';
  return (a ? a + ' ' : '') + b;
}
// The class of a giant planet (body kind 11), from its look, its size and how far out it circles. Looks: 0 tan and brown
// with a great red storm, 1 pale gold, 2 calm cyan, 3 deep blue with a dark storm, 4 scorched by its star, 5 pearl
// (helium, round a white dwarf), 6 puffed up by its star's heat.
const GNCOL = ['#d9b48a', '#ecd9a0', '#8fd6d8', '#4f74e0', '#e0562e', '#e6e6f0', '#e8b8cc'];
function giantKind(pal, R, orr) {
  return pal === 4 ? (R > 28000 ? 'hot Jupiter' : 'hot Neptune') : pal === 6 ? (R > 58000 ? 'super-puff' : 'puffy planet') : pal === 5 ? 'helium planet'
    : pal > 1 ? (R < 20000 ? 'sub-Neptune' : 'ice giant') : orr < 1.5e6 ? 'warm Jupiter' : orr > 6e6 ? 'cold Jupiter' : 'gas giant';
}
const bodyKind = (i) => BODY[i * 16 + 4] === 11 ? giantKind(BODY[i * 16 + 6], BODY[i * 16 + 3], BODY[i * 16 + 11]) : worldKind(BODY[i * 16 + 6], BODY[i * 16 + 3], BODY[i * 16 + 9], VOLC[i], sysT, i === 1);
function addBody(x, y, z, R, type, seed, pal, ring, amp, sea, par, orr, ph, sp, inc, ice = 0, volc = 0) {
  const o = nBody * 16; BODY[o + 15] = ice; VOLC[nBody] = volc;
  // home and the water world have one; of the others, four in ten that are neither scorched nor frozen all over
  ISLE[nBody] = type === 2 && pal !== 4 && ice < 0.995 && (seed === 0 || seed === 7 || lhash(seed, 3, 1 << 30, 77) < 0.4) ? 1 : 0;
  BODY[o] = x; BODY[o + 1] = y; BODY[o + 2] = z; BODY[o + 3] = R; BODY[o + 4] = type; BODY[o + 5] = seed; BODY[o + 6] = pal; BODY[o + 7] = ring;
  BODY[o + 8] = amp; BODY[o + 9] = sea; BODY[o + 10] = par; BODY[o + 11] = orr; BODY[o + 12] = ph; BODY[o + 13] = sp; BODY[o + 14] = inc;
  return nBody++;
}
// Comets: one to three on long tilted orbits round the system's centre, whose ice boils into a head of gas and two
// tails when they swing in near the star. A comet's orbit: semi-major axis (o+11), eccentricity (o+8), the turn of its
// nearest point (o+9), tilt (o+14), mean anomaly at 0 (o+12) and how fast it grows (o+13).
function addComets(ix, iy, iz) {
  const h = (k) => hash3(ix, iy, iz, k), nc = 1 + (h(150) * 2.99 | 0), rs = BODY[3];
  for (let c = 0; c < nc && nBody < 16; c++) {
    // one in six grazes its star: it passes two radii from it, and has broken into a string of pieces (ring: 1)
    const gz = h(175 + c) < 0.17, a0 = 5e5 + 1.5e6 * h(151 + c);
    const e = gz ? 1 - rs * 2.2 / a0 : 0.55 + 0.27 * h(154 + c), a = gz ? a0 : max(a0, rs * 6 / (1 - e));
    addBody(0, 0, 0, 500 + 1000 * h(157 + c), 6, 300 + c, 0, gz ? 1 : 0, e, h(160 + c) * TAU, -2, a, h(163 + c) * TAU, TAU / (1500 + 2500 * h(166 + c)) * (h(169 + c) < 0.5 ? -1 : 1), (h(172 + c) - 0.5) * 1.6);
  }
}
// where on its orbit comet o is at eccentric anomaly E (into CPO, from the system's centre)
function cometPos(o, E) {
  if (BODY[o + 6]) {
    // an interstellar visitor: a straight path (E from 0 to 2 pi runs it end to end), passing q from the star
    const sl = (E / PI - 1) * BODY[o + 11], q = BODY[o + 8], w = BODY[o + 9], ci = cos(BODY[o + 14]);
    CPO[0] = -sin(w) * q + cos(w) * ci * sl; CPO[1] = sin(BODY[o + 14]) * sl; CPO[2] = cos(w) * q + sin(w) * ci * sl; return;
  }
  const a = BODY[o + 11], e = BODY[o + 8], w = BODY[o + 9], i = BODY[o + 14];
  const x = a * (cos(E) - e), y = a * sqrt(1 - e * e) * sin(E), u = x * cos(w) - y * sin(w), v = x * sin(w) + y * cos(w);
  CPO[0] = u; CPO[1] = v * sin(i); CPO[2] = v * cos(i);
}
// Giant planets (kind 11): worlds of gas with no ground to land on, banded with cloud, with storms, often rings and
// several moons. Most circle beyond the last world, where it is cold enough for them to gather: gas giants, ice giants
// and the small sub-Neptunes; round a white dwarf, a planet of helium. A few have wandered in close to their star and
// are scorched or puffed up by it. They are added after everything else, so no other body's number changes; which of
// its system's giants one is, is kept in amp (o+8): its name follows from that.
// o1, oN: the orbits of the first and last world; par: what they circle (as the worlds do)
function addGiants(ix, iy, iz, o1, oN, par) {
  const h = (k) => hash3(ix, iy, iz, k), col = TS[4], rs = TS[3];
  if (sysT === 4 || col === 5 || h(250) >= (sysT === 0 ? 0.55 : sysT === 1 ? 0.4 : sysT === 2 ? 0.45 : 0.3) * (col === 9 ? 0.6 : 1)) return;
  let gi = 0;
  const put = (R, pal, ring, orr, nm) => {
    if (nBody >= 16) return;
    const k = addBody(0, 0, 0, R, 11, 800 + gi * 17 + (h(260 + gi) * 90 | 0), pal, ring, gi, 0, par, orr, h(263 + gi) * TAU, (h(266 + gi) < 0.5 ? -240 : 240) / orr, (h(269 + gi) - 0.5) * 0.24);
    // (its moons: the innermost of a gas giant often volcanic, kneaded by it; the others of any kind)
    for (let m = 0; m < nm && nBody < 16; m++) {
      const q = gi * 4 + m, mk = h(280 + q);
      addBody(0, 0, 0, R * (0.022 + 0.04 * h(292 + q)), 3, 40 + q * 3 + (h(304 + q) * 50 | 0), !m && pal < 2 && mk < 0.5 ? 2 : mk < 0.4 ? 0 : mk < 0.75 ? 1 : mk < 0.85 ? 2 : 3, 0, 0, 0, k,
        R * ((ring ? 2.9 : 2.3) + 1.1 * m + 0.5 * h(316 + q)), h(328 + q) * TAU, (h(340 + q) < 0.85 ? 0.05 : -0.05) / (1.5 + m), (h(352 + q) - 0.5) * 0.3);
    }
    gi++;
  };
  // close in, round a plain sun that is not too large
  // (not where something was built round the star: its orbit would run through it)
  let built = false; for (let i = 0; i < nBody; i++) if (BODY[i * 16 + 4] === 8 && BODY[i * 16 + 6] < 2) built = true;
  if (sysT === 0 && rs < 25000 && !built && h(251) < 0.22) {
    const u = h(253), R = u < 0.5 ? 30000 + 14000 * h(256) : u < 0.7 ? 20000 + 6000 * h(256) : 50000 + 14000 * h(256);
    put(R, u < 0.7 ? 4 : 6, 0, min(rs * 2.5 + R + 3e4 + 3e4 * h(252), o1 * 0.72), 0);
  }
  let orr = oN;
  for (let j = 0, n = 1 + (h(254) < 0.35 ? 1 : 0); j < n; j++) {
    orr *= 1.5 + 0.7 * h(255 + j); if (orr > 1.3e7) break;
    const u = h(258 + j), v = h(272 + j), w = h(274 + j);
    if (sysT === 3) put(26000 + 14000 * v, 5, w < 0.3 ? 1 : 0, orr, 1 + (h(276 + j) * 1.99 | 0));
    else if (u < 0.5) put(30000 + 20000 * v, h(278 + j) < 0.6 ? 0 : 1, w < 0.45 ? 1 : 0, orr, 2 + (h(276 + j) * 2.99 | 0));
    else if (u < 0.85) put(21000 + 9000 * v, h(278 + j) < 0.5 ? 2 : 3, w < 0.3 ? 1 : 0, orr, 1 + (h(276 + j) * 1.99 | 0));
    else put(15000 + 4500 * v, h(278 + j) < 0.5 ? 2 : 3, w < 0.15 ? 1 : 0, orr, h(276 + j) * 1.99 | 0);
  }
}
const giantName = (i) => nameOf(sysX, sysY, sysZ, 60 + BODY[i * 16 + 8]);
// Belts of small bodies round the star, in the plane its worlds circle in (y up, through the system's centre). They
// are kept apart from the bodies: no number, nothing to land on or bump into. The sky draws each as a ring of dust lit
// by the star and, from within, a field of rocks (kind 12 in its list). Up to two a system, eight numbers each in BELT:
// inner and outer radius, half thickness, kind, seed, density. Kinds: 0 silicate, 1 carbonaceous, 2 metallic
// asteroids, between the worlds and the giants; 3 icy, a Kuiper belt far out; 4 a disc of dust round a young star.
const BELT = new Float64Array(24), BELTK = ['silicate asteroid belt', 'carbonaceous asteroid belt', 'metallic asteroid belt', 'Kuiper belt', 'debris disc', 'trojan swarm'];
const BELTW = ['stony rocks, grey and tan', 'dark rocks, sooty with carbon', 'iron and nickel, bright where the star catches them', 'ice and frozen rock, the stuff comets are made of', 'dust ground fine by collisions, glowing in the light of the young star', 'dark reddish rocks gathered on its orbit, sixty degrees ahead of it and behind'];
let nBelt = 0;
function addBelt(r0, r1, k, seed, dens, gi = -1) {
  if (nBelt >= 3 || (k !== 5 && r1 < r0 * 1.2)) return;
  const o = nBelt++ * 8; BELT[o] = r0; BELT[o + 1] = r1; BELT[o + 2] = r1 * (k === 4 ? 0.035 : k === 3 ? 0.09 : k === 5 ? 0.05 : 0.06); BELT[o + 3] = k; BELT[o + 4] = seed; BELT[o + 5] = dens; BELT[o + 6] = gi;
}
// Trojans: two swarms of rocks sharing a giant's orbit, 60 degrees ahead of it and behind, where its pull and the
// star's hold them (kind 5; they keep pace with it: the sky is told where it is and how its orbit tilts)
function addTrojans(k, seed) { const r = BODY[k * 16 + 11]; addBelt(r * 0.93, r * 1.07, 5, seed, 1.1, k); }
// After everything else (so no body's number changes): an asteroid belt in half the systems, past the last world and
// short of the first giant beyond it; then, far out, a Kuiper belt, or round a young blue or white star a debris disc.
function addBelts(ix, iy, iz) {
  const h = (k) => hash3(ix, iy, iz, k); let oW = 0, oG = 1e30, oM = 0;
  for (let i = 0, o = 0; i < nBody; i++, o += 16) {
    const ty = BODY[o + 4], r = BODY[o + 11]; if ((ty !== 2 && ty !== 11) || BODY[o + 10] >= 1 || !r) continue;
    if (ty === 2) oW = max(oW, r); oM = max(oM, r);
  }
  for (let i = 0, o = 0; i < nBody; i++, o += 16) if (BODY[o + 4] === 11 && BODY[o + 10] < 1 && BODY[o + 11] > oW) oG = min(oG, BODY[o + 11]);
  if (!oW) return;
  if (h(400) < 0.55) {
    const u = h(401), k = sysT === 4 ? 2 : u < 0.45 ? 0 : u < 0.85 ? 1 : 2;
    addBelt(oW * (1.2 + 0.1 * h(402)), oG < 1e30 ? min(oG * 0.72, oW * 2.2) : oW * (1.7 + 0.3 * h(403)), k, 900 + (h(404) * 90 | 0), 0.6 + 0.8 * h(405));
  }
  if (oG < 1e30 && h(410) < 0.6) for (let i = 0, o = 0; i < nBody; i++, o += 16) if (BODY[o + 4] === 11 && BODY[o + 11] === oG) { addTrojans(i, 980 + (h(411) * 15 | 0)); break; }
  const young = sysT === 0 && (TS[4] === 1 || TS[4] === 6);
  if (young ? h(406) < 0.6 : h(406) < 0.4) {
    const r0 = min(oM * (young ? 1.6 : 2.2) * (1 + 0.2 * h(407)), 1.1e7);
    addBelt(r0, min(r0 * (young ? 2.4 : 1.8), 1.8e7), young ? 4 : 3, 950 + (h(408) * 40 | 0), 0.6 + 0.8 * h(409));
  }
}
// A dwarf planet in some Kuiper belts: a small round world of ice on a tilted orbit within it, that can be landed on.
// par: what the worlds circle (0 the star; -2 the middle of twin suns)
function addDwarfs(ix, iy, iz, par) {
  const h = (k) => hash3(ix, iy, iz, k);
  for (let b = 0; b < nBelt; b++) {
    const o = b * 8; if (BELT[o + 3] !== 3 || h(420) >= 0.5 || nBody >= 16) continue;
    const orr = BELT[o] + (BELT[o + 1] - BELT[o]) * (0.3 + 0.4 * h(421)), sea = 0.1 + 0.6 * h(422);
    addBody(0, 0, 0, 1500 + 2000 * h(423), 2, 130 + (h(424) * 60 | 0), 3, 0, 0.6 + 0.4 * h(425), sea, par, orr, h(426) * TAU, (h(427) < 0.5 ? -40 : 40) / orr * 6, 0.18 + 0.2 * h(428), 1, h(429) < 0.3 ? 0.2 : 0);
  }
}
// An interstellar visitor in one system in five: thrown out of some other system, it crosses this one once on a
// straight path, fast, and does not come back (a new one comes the next time round). Most are comets that wake as they
// pass the star; some are bare rock. Kind 6 like the comets, told apart by the palette: 1 a comet, 2 a rock. Its path:
// half length (o+11), speed (o+13), where along it at 0 (o+12); which way and how near the star are worked out per pass.
const VPASS = new Float64Array(16);
function addVisitor(ix, iy, iz) {
  const h = (k) => hash3(ix, iy, iz, k); if (h(430) >= 0.2 || nBody >= 16) return;
  addBody(0, 0, 0, 400 + 900 * h(431), 6, 440 + (h(432) * 60 | 0), h(433) < 0.65 ? 1 : 2, 0, 0, 0, -2, 1.4e7, h(434) * 2.8e7, 8000, 0);
}
// Black holes (kind 13), after everything else (so no body's number changes). R is the horizon's radius; the disc of
// gas falling in reaches out to fifteen of those. Its axis, the way its jets point, is kept in amp, sea and ice (o+8,
// o+9, o+15) as the ruins keep theirs; how bright its disc is, in the volcanism. Palette: 0 a wanderer, alone far out
// between the stars, its disc faint, fed only by the thin gas it passes through; 1 one feeding on its star (an X-ray
// binary), circling it close and pulling a stream of gas off it; 2 one of a pair circling each other. Ring 1: jets.
function addHoles(ix, iy, iz) {
  const h = (k) => hash3(ix, iy, iz, k);
  // feeding on the star: round the big hot blue suns, where a star once heavy enough has already died
  const pf = sysT === 0 ? (TS[4] === 1 ? 0.25 : TS[4] === 7 ? 0.3 : TS[4] === 6 ? 0.05 : 0) : 0;
  if (pf && h(480) < pf && nBody < 16) {
    const rs = 450 + 450 * h(481), ax = (h(482) - 0.5) * 0.3, az = (h(483) - 0.5) * 0.3, l = hypot(ax, 1, az);
    addBody(0, 0, 0, rs, 13, 600 + (h(484) * 90 | 0), 1, h(485) < 0.5 ? 1 : 0, ax / l, 1 / l, 0, BODY[3] * 2.6 + rs * 16, h(486) * TAU, h(487) < 0.5 ? -0.005 : 0.005, 0.04, az / l, 1.3);
  }
  // a wanderer, far out (where this star stays clearly the nearest, as for a rogue world; four tries); some are pairs
  if (h(490) < 0.06 && nBody < 16) for (let tr = 0; tr < 4; tr++) {
    const u = h(491 + tr * 7) * 2 - 1, a = h(492 + tr * 7) * TAU, s = sqrt(1 - u * u), d = (0.22 + 0.12 * h(493 + tr * 7)) * SYS;
    const x = scx + s * cos(a) * d, y = scy + u * d, z = scz + s * sin(a) * d; let ok = true;
    for (let k = 0; k < 27 && ok; k++) {
      if (k === 13) continue;
      starOf(ix + k % 3 - 1, iy + (k / 3 | 0) % 3 - 1, iz + (k / 9 | 0) - 1, RS, 0);
      if (RS[3] && 0.75 * hypot(x - RS[0], y - RS[1], z - RS[2]) < d) ok = false;
    }
    if (!ok) continue;
    const rs = 600 + 800 * h(520), pair = h(521) < 0.3 && nBody < 15, uu = h(522) * 2 - 1, aa = h(523) * TAU, sq = sqrt(1 - uu * uu);
    if (pair) {
      const ax = (h(524) - 0.5) * 0.2, az = (h(525) - 0.5) * 0.2, l = hypot(ax, 1, az);
      const k = addBody(x, y, z, rs, 13, 690 + (h(526) * 60 | 0), 2, 0, ax / l, 1 / l, -1, 0, 0, 0, 0, az / l, 0.55);
      addBody(0, 0, 0, rs * (0.55 + 0.35 * h(527)), 13, 750 + (h(528) * 60 | 0), 2, 0, ax / l, 1 / l, k, rs * 34, h(529) * TAU, h(530) < 0.5 ? -0.03 : 0.03, 0.02, az / l, 0.55);
    } else addBody(x, y, z, rs, 13, 690 + (h(526) * 60 | 0), 0, h(531) < 0.15 ? 1 : 0, sq * cos(aa), uu, -1, 0, 0, 0, 0, sq * sin(aa), 0.3);
    break;
  }
}
const HOLEK = ['wandering black hole', 'X-ray binary', 'binary black hole'];
const holeKind = (i) => { const o = i * 16; return BODY[o + 6] === 1 && BODY[o + 7] ? 'microquasar' : HOLEK[BODY[o + 6]]; };
// (one feeding on its star is named after it, as the first X-ray source found there; a pair, A and B)
const holeName = (i) => { const o = i * 16, pal = BODY[o + 6], p = BODY[o + 10]; return pal === 1 ? nameOf(sysX, sysY, sysZ, 9) + ' X-1' : nameOf(sysX, sysY, sysZ, 160 + (pal === 2 && p >= 0 ? p : i)) + (pal === 2 ? (p >= 0 ? ' B' : ' A') : ''); };
// the other of a pair
const holeMate = (i) => { const p = BODY[i * 16 + 10]; if (p >= 0) return p; for (let j = 0; j < nBody; j++) if (BODY[j * 16 + 4] === 13 && BODY[j * 16 + 10] === i) return j; return -1; };
const visitorName = (i) => 'Visitor ' + nameOf(sysX + VPASS[i], sysY, sysZ, 140 + i);
const beltName = (b) => BELT[b * 8 + 3] === 5 ? 'the Trojans of ' + giantName(BELT[b * 8 + 6]) : nameOf(sysX, sysY, sysZ, 90 + b);
// the belt the camera is in (-1: none): within its ring and its thickness
function beltIn() {
  here(); const dx = CAMU[0] - scx, dy = CAMU[1] - scy, dz = CAMU[2] - scz, r = hypot(dx, dz);
  for (let b = 0; b < nBelt; b++) {
    const o = b * 8; if (r < BELT[o] || r > BELT[o + 1]) continue;
    if (BELT[o + 3] === 5) {
      const g = BELT[o + 6] * 16, a = Math.atan2(dz, dx), a0 = Math.atan2(BODY[g + 2] - scz, BODY[g] - scx), oy = BODY[g + 14] * sin(a) * r;
      const d = abs(((a - a0) % TAU + TAU * 1.5) % TAU - PI); if (abs(d - PI / 3) < 0.45 && abs(dy - oy) < BELT[o + 2] * 1.5) return b;
    } else if (abs(dy) < BELT[o + 2] * 1.5) return b;
  }
  return -1;
}
// The giants of the system in cell (ix, iy, iz), for the far map, without making that system the camera's: the system
// is filled, read, and the camera's own put back.
function giantsOf(ix, iy, iz) {
  const sv = [nBody, sysX, sysY, sysZ, sysT, scx, scy, scz, nBelt], bl = BELT.slice(), b = BODY.slice(), v = VOLC.slice(), il = ISLE.slice(), ts = TS.slice(), wm = WMT.slice(), L = [];
  fillSystem(ix, iy, iz);
  for (let i = 0, o = 0; i < nBody; i++, o += 16) if (BODY[o + 4] === 11) {
    let moon = 0; for (let j = 0; j < nBody; j++) if (BODY[j * 16 + 4] === 3 && BODY[j * 16 + 10] === i) moon++;
    L.push({ n: giantName(i), k: i, kd: bodyKind(i), pal: BODY[o + 6], c: GNCOL[BODY[o + 6]], g: 1, R: BODY[o + 3], ring: BODY[o + 7], orr: BODY[o + 11], inc: BODY[o + 14], ph: BODY[o + 12], moon });
  }
  [nBody, sysX, sysY, sysZ, sysT, scx, scy, scz, nBelt] = sv; BELT.set(bl); BODY.set(b); VOLC.set(v); ISLE.set(il); TS.set(ts); WMT.set(wm);
  return L;
}
// Wormholes: some systems have a mouth, and its twin is in another system on the same line of cells (so each end finds
// the other from where it is, and nothing is stored): a few dozen cells off, or, on some lines, across the galaxy.
// Returns the twin's cell along x, or null; its star is left in WMT. The home system's line always has one.
const WMT = new Float32Array(6);
function wormOf(ix, iy, iz) {
  const far = hash3(0, iy, iz, 230) < 0.15, K = round((hash3(0, iy, iz, 231) * 2 - 1) * (far ? 3000 : 40)), tx = K - ix;
  if (tx === ix || (hash3(min(ix, tx), iy, iz, 232) > 0.14 && (iy || iz || (ix && tx)))) return null;
  starOf(tx, iy, iz, WMT, 0); return WMT[3] ? tx : null;
}
// (kind 10; its twin's cell is kept in amp, o+8, the colour of the twin's star in the palette)
function addWorm(ix, iy, iz) {
  const tx = wormOf(ix, iy, iz); if (tx === null || nBody >= 16) return;
  const h = (k) => hash3(ix, iy, iz, k), a = h(233) * TAU, d = 3.4e6 + 1.5e6 * h(234);
  addBody(scx + cos(a) * d, scy + (h(235) - 0.5) * d * 0.6, scz + sin(a) * d, 5000 + 4000 * h(236), 10, 600 + (h(237) * 90 | 0), WMT[4], 0, tx, 0, -1, 0, 0, 0, 0);
}
const wormName = (i) => { const tx = BODY[i * 16 + 8]; return 'Wormhole to ' + (!tx && !sysY && !sysZ ? 'the home system' : nameOf(tx, sysY, sysZ, 9)); };
// Through a wormhole (body i): the camera comes out of the twin mouth in the other system, moving as it moved
function warp(i, t) {
  const o = i * 16, tx = BODY[o + 8], was = bound; hold();
  let dx = VU[0], dy = VU[1], dz = VU[2], l = hypot(dx, dy, dz);
  if (l < 1) { dx = BODY[o] - CAMU[0]; dy = BODY[o + 1] - CAMU[1]; dz = BODY[o + 2] - CAMU[2]; l = hypot(dx, dy, dz) || 1; }
  const vx = DIRU[0], vy = DIRU[1], vz = DIRU[2];
  fillSystem(tx, sysY, sysZ); moveBodies(t);
  for (let j = 0, q = 0; j < nBody; j++, q += 16) if (BODY[q + 4] === 10) {
    const R = BODY[q + 3] * 1.3; CAMU[0] = BODY[q] + dx / l * R; CAMU[1] = BODY[q + 1] + dy / l * R; CAMU[2] = BODY[q + 2] + dz / l * R;
  }
  DIRU[0] = vx; DIRU[1] = vy; DIRU[2] = vz; attach(-1, was >= 0); here(); apBlur = 0.85;
  toast('✦ Through the wormhole, to ' + (!sysX && !sysY && !sysZ ? 'the home system' : 'the system of ' + nameOf(sysX, sysY, sysZ, 9)));
}
// the bodies of the system in cell (ix, iy, iz) into BODY; body 0 is always its (first) star
function fillSystem(ix, iy, iz) {
  nBody = 0; nBelt = 0; sysX = ix; sysY = iy; sysZ = iz; starOf(ix, iy, iz, TS, 0);
  scx = TS[0]; scy = TS[1]; scz = TS[2]; sysT = TS[5];
  if (!ix && !iy && !iz) {
    addBody(scx, scy, scz, 12000, 1, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0);                    // the sun
    addBody(0, -8000, 0, 8000, 2, 0, 0, 0, 1, 0.40, -1, 0, 0, 0, 0, 0.1, 0.3);          // home
    addBody(16000, 26000, -14000, 2600, 2, 7, 1, 1, 0.5, 0.58, -1, 0, 0, 0, 0, 0.16, 0.2); // the water world, close by
    addBody(0, 0, 0, 320, 3, 1, 0, 0, 0, 0, 2, 9500, 0, 0.02, 0.25);                    // its two moons
    addBody(0, 0, 0, 170, 3, 2, 1, 0, 0, 0, 2, 7600, 2, -0.035, 0.1);
    addBody(0, 0, 0, 5000, 2, 21, 4, 0, 0.8, 0.46, 0, 3.4e5, 1.0, 0.0006, 0.05, 0, 1);         // a scorched world near the sun: lava seas
    addBody(0, 0, 0, 14000, 2, 33, 2, 0, 1.2, 0.22, 0, 1.6e6, 4.0, 0.0002, 0.08, 0.22, 0.15);  // a desert world, frozen at the poles
    addBody(0, 0, 0, 22000, 2, 45, 3, 1, 1.0, 0.42, 0, 2.8e6, 2.2, 0.0001, -0.06, 1, 0.1);     // a ringed ice world, frozen all over
    addWorm(0, 0, 0);
    addBody(0, 0, 0, 900, 9, 77, 0, 0, 0.6, 0.5, 6, 14000 * 2.4, 1, 0.012, 0.3, 0.62);         // a derelict ship round the desert world
    addComets(0, 0, 0);
    // a gas giant far out, with a great red storm and three moons, the innermost volcanic
    if (nBody < 16) {
      const k = addBody(0, 0, 0, 42000, 11, 811, 0, 0, 0, 0, 0, 6.4e6, 5.2, 240 / 6.4e6, 0.04);
      if (nBody < 16) addBody(0, 0, 0, 1500, 3, 41, 2, 0, 0, 0, k, 42000 * 2.5, 0.5, 0.034, 0.05);
      if (nBody < 16) addBody(0, 0, 0, 2300, 3, 44, 1, 0, 0, 0, k, 42000 * 3.7, 2.6, 0.02, -0.08);
      if (nBody < 16) addBody(0, 0, 0, 1900, 3, 47, 0, 0, 0, 0, k, 42000 * 5, 4.4, 0.014, 0.12);
    }
    // a belt of dark rocks between the ice world and the giant, and an icy one far beyond them all
    addBelt(3.5e6, 5e6, 1, 901, 1); addBelt(1.2e7, 1.75e7, 3, 951, 0.9);
    for (let i = 0; i < nBody; i++) if (BODY[i * 16 + 4] === 11) addTrojans(i, 981);
    return;
  }
  const h = (k) => hash3(ix, iy, iz, k), rs = TS[3]; let par = 0;
  // twin suns; in some, the smaller is a hot white dwarf pulling a stream of gas off its partner into a disc (ring 3)
  if (sysT === 1) {
    const feed = h(9) < 0.45;
    addBody(0, 0, 0, rs * (feed ? 1.25 : 1), 1, 1, 0, 0, 0, 0, -2, rs * 3.2, 0, 0.05, 0.2);
    addBody(0, 0, 0, rs * (feed ? 0.3 : 0.62), 1, 2, feed ? 3 : 1, feed ? 3 : 0, 0, 0, -2, rs * 5, PI, 0.05, 0.2); par = -2;
  }
  // a white dwarf sweeps two beams round (ring 1); at the heart of a supernova's remnant a pulsar, far faster (ring 2)
  // (and what a single star does as it is watched: 4 a variable, 5 a flare star)
  else addBody(scx, scy, scz, rs, 1, 1, TS[4], sysT === 3 ? 1 : sysT === 4 ? 2 : [0, 4, 5][starVar(ix, iy, iz, sysT, TS[4])], 0, 0, -1, 0, 0, 0, 0);
  if (sysT === 4) addBody(scx, scy, scz, 4e5, 4, h(7) * 50, 0, 0, 0, 0, -1, 0, 0, 0, 0);
  let orr = sysT === 2 ? 5e5 : sysT === 4 ? 5.5e5 : sysT === 1 ? 2.2e5 : 1.6e5, o1 = 0;
  for (let p = 0, np = 2 + (h(8) * 3.99 | 0); p < np && nBody < 14; p++) {
    orr *= 1.5 + h(10 + p); if (!p) o1 = orr;
    const R = 3000 + 21000 * h(20 + p) * h(30 + p), ring = h(50 + p) < 0.28 ? 1 : 0;
    // water: an ocean world (almost all sea), a dry one, or between; ice from the poles, all over on an ice world;
    // a scorched world has lava for seas and is all volcanoes
    const pal = sysT === 4 || (sysT === 2 && !p) ? 4 : 1 + (h(60 + p) * 4.99 | 0), wt = h(80 + p), vu = h(140 + p);
    const sea = wt < 0.18 ? 0.66 + 0.06 * h(81 + p) : wt < 0.34 ? 0.08 + 0.1 * h(81 + p) : 0.28 + 0.3 * h(81 + p);
    const ice = pal === 3 ? 1 : pal === 4 ? 0 : h(82 + p) < 0.12 ? 1 : 0.04 + 0.3 * h(83 + p) * h(84 + p);
    const k = addBody(0, 0, 0, R, 2, 100 + p * 13 + (h(40 + p) * 9 | 0), pal, ring,
      (0.5 + h(70 + p)) * min(1.1, 0.2 + R / 9000), sea, par, orr, h(90 + p) * TAU, (h(95 + p) < 0.5 ? -40 : 40) / sqrt(orr) / sqrt(orr) * 6, (h(100 + p) - 0.5) * 0.3,
      ice, pal === 4 ? 1 : vu < 0.45 ? 0.15 + 0.7 * h(141 + p) : 0);
    // (its moon: volcanic round a scorched world, ice round an ice world, else any of the four kinds)
    const mk = h(136 + p);
    if (h(110 + p) < 0.5) addBody(0, 0, 0, R * (0.06 + 0.08 * h(120 + p)), 3, p + 3 + (h(137 + p) * 60 | 0), pal === 4 ? 2 : pal === 3 ? 1 : mk < 0.45 ? 0 : mk < 0.65 ? 1 : mk < 0.8 ? 2 : 3, !ring && h(135 + p) < 0.22 ? 1 : 0, 0, 0, k, R * (ring ? 5 : 3.2), h(130 + p) * TAU, 0.03, 0.2);
  }
  addWorm(ix, iy, iz);
  // a derelict ship (kind 9), in about one system in eight: adrift in orbit round one of the planets, slowly tumbling
  // (its long axis is kept as the ruins keep theirs)
  if (h(240) < 0.13 && nBody < 16) {
    let k = -1; for (let i = 0, c = h(241) * 5 | 0; i < nBody; i++) if (BODY[i * 16 + 4] === 2) { k = i; if (c-- <= 0) break; }
    if (k >= 0) { const u = h(242) * 2 - 1, a = h(243) * TAU, s = sqrt(1 - u * u), R = BODY[k * 16 + 3]; addBody(0, 0, 0, 500 + 900 * h(244), 9, 700 + (h(245) * 90 | 0), 0, 0, s * cos(a), u, k, R * (2.1 + h(246)), h(247) * TAU, 0.012, 0.3, s * sin(a)); }
  }
  addComets(ix, iy, iz);
  // Ruins, rare: what someone built here and left. Round a plain sun, a ringworld broken into arcs (0) or a shell begun
  // round the star and never finished (1); anywhere, a row of nine beacons far out, pulsing one after another (2).
  // Their axis is kept in amp, sea and ice (o+8, o+9, o+15); the kind in the palette (o+6).
  {
    const u = h(191) * 2 - 1, a = h(192) * TAU, s = sqrt(1 - u * u), ax = s * cos(a), az = s * sin(a);
    if (sysT === 0 && h(190) < 0.08 && nBody < 16) {
      const sh = h(193) < 0.5 ? 1 : 0;
      addBody(scx, scy, scz, sh ? 5e4 + 3e4 * h(194) : 9e4 + 4e4 * h(194), 8, 500 + (h(195) * 90 | 0), sh, 0, ax, u, -1, 0, 0, 0, 0, az);
    } else if (h(196) < 0.05 && nBody < 16) {
      const d = 3e6 + 2e6 * h(197), b = h(198) * TAU;
      addBody(scx + cos(b) * d, scy + (h(199) - 0.5) * d * 0.5, scz + sin(b) * d, 9e4, 8, 500 + (h(195) * 90 | 0), 2, 0, ax, u, -1, 0, 0, 0, 0, az);
    }
  }
  // a rogue world: thrown out of some system long ago, it drifts far out between the stars, dark but for its own warmth
  // (where this star stays clearly the nearest, so that coming near it makes this system the camera's; four tries)
  if (h(180) < 0.35 && nBody < 16) for (let tr = 0; tr < 4; tr++) {
    const u = h(181 + tr * 7) * 2 - 1, a = h(182 + tr * 7) * TAU, s = sqrt(1 - u * u), d = (0.22 + 0.12 * h(183 + tr * 7)) * SYS;
    const x = scx + s * cos(a) * d, y = scy + u * d, z = scz + s * sin(a) * d; let ok = true;
    for (let k = 0; k < 27 && ok; k++) {
      if (k === 13) continue;
      starOf(ix + k % 3 - 1, iy + (k / 3 | 0) % 3 - 1, iz + (k / 9 | 0) - 1, RS, 0);
      if (RS[3] && 0.75 * hypot(x - RS[0], y - RS[1], z - RS[2]) < d) ok = false;
    }
    if (ok) { addBody(x, y, z, 4000 + 12000 * h(184), 7, 400 + (h(185) * 50 | 0), 3, 0, 1, 0.3, -1, 0, 0, 0, 0); break; }
  }
  addGiants(ix, iy, iz, o1, orr, par);
  addBelts(ix, iy, iz); addDwarfs(ix, iy, iz, par); addVisitor(ix, iy, iz); addHoles(ix, iy, iz);
}
// where every body of the current system is at time t
function moveBodies(t) {
  for (let i = 0, o = 0; i < nBody; i++, o += 16) {
    const par = BODY[o + 10]; if (par === -1) continue;
    if (BODY[o + 4] === 6 && BODY[o + 6]) {
      // a visitor crosses in about an hour; each pass is another one, from another way (so its path is worked out anew)
      const L = BODY[o + 11], u = BODY[o + 12] + BODY[o + 13] * t, n = floor(u / (2 * L)), E = (u / (2 * L) - n) * TAU;
      BODY[o + 9] = BODY[o + 5] * 0.37 + n * 2.39996; BODY[o + 14] = (hash3(sysX + n, sysY, sysZ, 470) - 0.5) * 1.4; BODY[o + 8] = BODY[o + 3] * 40 + 2e5 + 1.2e6 * hash3(sysX, sysY + n, sysZ, 471);
      cometPos(o, E); const px = CPO[0], py = CPO[1], pz = CPO[2]; cometPos(o, E + 1e-3);
      const vx = CPO[0] - px, vy = CPO[1] - py, vz = CPO[2] - pz, vl = hypot(vx, vy, vz) || 1, r = hypot(px, py, pz);
      BODY[o] = scx + px; BODY[o + 1] = scy + py; BODY[o + 2] = scz + pz; VPASS[i] = n;
      CV[i * 4] = vx / vl; CV[i * 4 + 1] = vy / vl; CV[i * 4 + 2] = vz / vl; CV[i * 4 + 3] = BODY[o + 6] === 1 ? clamp((1.8e6 - r) / 1.3e6, 0, 1) : 0;
      continue;
    }
    if (BODY[o + 4] === 6) {
      // Kepler's equation, a few rounds; then which way it moves and how awake it is (the nearer the star, the more)
      const M = BODY[o + 12] + BODY[o + 13] * t, e = BODY[o + 8]; let E = M;
      for (let k = 0; k < (e > 0.9 ? 30 : 6); k++) E -= (E - e * sin(E) - M) / (1 - e * cos(E));
      cometPos(o, E); const px = CPO[0], py = CPO[1], pz = CPO[2]; cometPos(o, E + 1e-3 * Math.sign(BODY[o + 13]));
      const vx = CPO[0] - px, vy = CPO[1] - py, vz = CPO[2] - pz, vl = hypot(vx, vy, vz) || 1, r = hypot(px, py, pz);
      BODY[o] = scx + px; BODY[o + 1] = scy + py; BODY[o + 2] = scz + pz;
      CV[i * 4] = vx / vl; CV[i * 4 + 1] = vy / vl; CV[i * 4 + 2] = vz / vl; CV[i * 4 + 3] = clamp((1.5e6 - r) / 1.1e6, 0, 1);
      continue;
    }
    const a = BODY[o + 12] + BODY[o + 13] * t, r = BODY[o + 11], q = par * 16;
    BODY[o] = (par < 0 ? scx : BODY[q]) + cos(a) * r; BODY[o + 1] = (par < 0 ? scy : BODY[q + 1]) + BODY[o + 14] * sin(a) * r; BODY[o + 2] = (par < 0 ? scz : BODY[q + 2]) + sin(a) * r;
  }
}
// ---------------------------------------------------------------- the camera's planet
const RB = () => bound < 0 ? 1 : BODY[bound * 16 + 3];
// MR = the rotation from the frame of the map point (x, z) on a planet of radius R (y up there) to space, by rows
function mrows(x, z, R) {
  const th = x / R, ph = z / R, ct = cos(th), st = sin(th), c = cos(ph), s = sin(ph);
  MR[0] = ct; MR[1] = st * c; MR[2] = -st * s; MR[3] = -st; MR[4] = ct * c; MR[5] = -ct * s; MR[6] = 0; MR[7] = s; MR[8] = c;
}
// SPC = the map point and height of a place given from the planet's centre
function toFlat(X, Y, Z, R) { const r = sqrt(X * X + Y * Y + Z * Z); SPC[0] = atan2(X, Y) * R; SPC[1] = r - R; SPC[2] = Math.asin(Z / r) * R; }
// CAMU = where the camera is in space (after mrows for its place)
function camU(y) {
  const o = bound * 16, r = BODY[o + 3] + y;
  CAMU[0] = BODY[o] + MR[1] * r; CAMU[1] = BODY[o + 1] + MR[4] * r; CAMU[2] = BODY[o + 2] + MR[7] * r;
}
// MR and CAMU for wherever the camera is
function here() {
  if (bound < 0) { MR.fill(0); MR[0] = MR[4] = MR[8] = 1; CAMU[0] = PU[0]; CAMU[1] = PU[1]; CAMU[2] = PU[2]; }
  else { mrows(F[CX], F[CZ], RB()); camU(F[CY]); }
}
// the direction the camera's frame calls (x, y, z), in space: into DIRU
const toU = (x, y, z) => { DIRU[0] = MR[0] * x + MR[1] * y + MR[2] * z; DIRU[1] = MR[3] * x + MR[4] * y + MR[5] * z; DIRU[2] = MR[6] * x + MR[7] * y + MR[8] * z; };
// before a hand-over: which way the camera looks (DIRU), moves (VU) and calls up (UPU), in space
function hold() {
  toU(F[VX], F[VY], F[VZ]); VU[0] = DIRU[0]; VU[1] = DIRU[1]; VU[2] = DIRU[2];
  const cp = cos(F[PIT]); toU(cp * sin(F[YAW]), sin(F[PIT]), -cp * cos(F[YAW])); UPU[0] = MR[1]; UPU[1] = MR[4]; UPU[2] = MR[7];
}
// puts the camera at CAMU on planet j (-1: in free space), looking along DIRU; UPU was "up" before: the view starts
// rolled to it
function attach(j, roll) {
  bound = j;
  if (j < 0) { PU[0] = CAMU[0]; PU[1] = CAMU[1]; PU[2] = CAMU[2]; F[CX] = 0; F[CZ] = 0; F[CY] = 1e6; MR.fill(0); MR[0] = MR[4] = MR[8] = 1; }
  else {
    const o = j * 16, R = BODY[o + 3];
    toFlat(CAMU[0] - BODY[o], CAMU[1] - BODY[o + 1], CAMU[2] - BODY[o + 2], R);
    F[CX] = SPC[0]; F[CY] = SPC[1]; F[CZ] = SPC[2]; mrows(SPC[0], SPC[2], R);
  }
  const lx = MR[0] * DIRU[0] + MR[3] * DIRU[1] + MR[6] * DIRU[2], ly = MR[1] * DIRU[0] + MR[4] * DIRU[1] + MR[7] * DIRU[2], lz = MR[2] * DIRU[0] + MR[5] * DIRU[1] + MR[8] * DIRU[2];
  F[YAW] = atan2(lx, -lz); F[PIT] = clamp(Math.asin(clamp(ly, -1, 1)), -1.55, 1.55); F[ROLL] = 0;
  if (roll) {
    // it keeps moving the way it moved
    F[VX] = MR[0] * VU[0] + MR[3] * VU[1] + MR[6] * VU[2]; F[VY] = MR[1] * VU[0] + MR[4] * VU[1] + MR[7] * VU[2]; F[VZ] = MR[2] * VU[0] + MR[5] * VU[1] + MR[8] * VU[2];
    // the angle about the view from the new "up" to the old one
    const nx = MR[1], ny = MR[4], nz = MR[7], cx = ny * UPU[2] - nz * UPU[1], cy = nz * UPU[0] - nx * UPU[2], cz = nx * UPU[1] - ny * UPU[0];
    const dn = nx * DIRU[0] + ny * DIRU[1] + nz * DIRU[2], du = UPU[0] * DIRU[0] + UPU[1] * DIRU[1] + UPU[2] * DIRU[2];
    F[ROLL] = -atan2(cx * DIRU[0] + cy * DIRU[1] + cz * DIRU[2], nx * UPU[0] + ny * UPU[1] + nz * UPU[2] - dn * du);
  }
}
// the planet the camera is nearest to, counted in that planet's own radii
function nearestPlanet() {
  let best = -1, bm = 1e30;
  for (let i = 0, o = 0; i < nBody; i++, o += 16) if (BODY[o + 4] === 2) {
    const m = (hypot(CAMU[0] - BODY[o], CAMU[1] - BODY[o + 1], CAMU[2] - BODY[o + 2]) - BODY[o + 3]) / BODY[o + 3];
    if (m < bm) { bm = m; best = i; }
  }
  npm = bm; return best;
}
// the camera goes to the nearest planet if that is within 3.5 of its radii, else to free space
const settle = (roll) => { const np = nearestPlanet(); attach(npm < 3.5 ? np : -1, roll); };
// Once a frame, before the camera moves: the bodies' places, the stars around, and whether the camera changes system
// or planet. Returns the distance to the nearest surface (for the speed).
function universe(t) {
  moveBodies(t); here();
  const ix = round(CAMU[0] / SYS), iy = round(CAMU[1] / SYS), iz = round(CAMU[2] / SYS);
  let ns = -1, nd = 1e30;
  for (let k = 0; k < 27; k++) {
    const o = k * 6; starOf(ix + k % 3 - 1, iy + (k / 3 | 0) % 3 - 1, iz + (k / 9 | 0) - 1, STARS, o);
    if (STARS[o + 3]) { const d = hypot(CAMU[0] - STARS[o], CAMU[1] - STARS[o + 1], CAMU[2] - STARS[o + 2]); if (d < nd) { nd = d; ns = k; } }
  }
  let nb = 1e9;
  if (ns >= 0) {
    const jx = ix + ns % 3 - 1, jy = iy + (ns / 3 | 0) % 3 - 1, jz = iz + (ns / 9 | 0) - 1;
    // a nearer star: its system becomes the current one
    if ((jx !== sysX || jy !== sysY || jz !== sysZ) && nd < 0.8 * hypot(CAMU[0] - scx, CAMU[1] - scy, CAMU[2] - scz)) {
      hold(); const was = bound; fillSystem(jx, jy, jz); moveBodies(t); attach(-1, was >= 0); here();
    }
  }
  // within three of a planet's radii the camera is that planet's; a planet nearer (in its own radii) than the camera's
  // takes it over; more than four radii out it is free
  const np = nearestPlanet(), mb = bound < 0 ? 1e30 : F[CY] / RB();
  if (np >= 0 && np !== bound && npm < (bound < 0 ? 3 : 0.8 * mb)) { hold(); attach(np, 1); here(); }
  else if (bound >= 0 && mb > 4) { hold(); attach(-1, 1); here(); }
  for (let i = 0, o = 0; i < nBody; i++, o += 16) if (BODY[o + 4] === 10 && hypot(CAMU[0] - BODY[o], CAMU[1] - BODY[o + 1], CAMU[2] - BODY[o + 2]) < 0.92 * BODY[o + 3]) { warp(i, t); break; }
  if (bound >= 0 && F[CY] > 0) nb = F[CY];
  for (let i = 0, o = 0; i < nBody; i++, o += 16) if (i !== bound && (BODY[o + 4] < 4 || BODY[o + 4] > 6)) {
    const d = abs(hypot(CAMU[0] - BODY[o], CAMU[1] - BODY[o + 1], CAMU[2] - BODY[o + 2]) - BODY[o + 3]); if (d < nb) nb = d;
  }
  // Between systems the speed grows with the distance to the nearest star; between galaxies with the distance to the
  // nearest galaxy, so crossing the web takes minutes
  let cap = 6e6;
  if (bound < 0) {
    let ns2 = 1e30;
    for (let s = 0; s < 27; s++) if (STARS[s * 6 + 3]) ns2 = min(ns2, hypot(CAMU[0] - STARS[s * 6], CAMU[1] - STARS[s * 6 + 1], CAMU[2] - STARS[s * 6 + 2]) - STARS[s * 6 + 3]);
    if (ns2 < 1e30) cap = max(cap, 0.4 * ns2);
    else {
      // (no star near: by the nearest galaxy, so the flight slows as one comes to it and it can be entered; never
      // slower than between two stars)
      let gd = nGL ? 1e30 : GW * SYS;
      for (let i = 0; i < nGL; i++) { const q = i * 16; gd = min(gd, (hypot(CAMU[0] / SYS - GL[q], CAMU[1] / SYS - GL[q + 1], CAMU[2] / SYS - GL[q + 2]) - 1.3 * GL[q + 3]) * SYS * 0.5); }
      cap = max(cap, 0.4 * SYS, gd);
    }
    if (ns2 >= 1e30 && nb > 6e6) nb = 1e30;
  }
  return nb < 1 ? 1 : nb > cap ? cap : nb;
}
// High above the ground: moves the camera by the velocity (vx, vy, vz in its own frame) in a straight line through
// space, keeps it looking the same way, and keeps it out of suns, moons and other planets. Leaves the new map point
// in SPC and the velocity, turned into the new frame, in DIRU.
function spaceMove(vx, vy, vz, yaw, pitch, dt) {
  const o = bound * 16, R = BODY[o + 3];
  mrows(F[CX], F[CZ], R); camU(F[CY]);
  toU(vx, vy, vz); let px = CAMU[0] + DIRU[0] * dt, py = CAMU[1] + DIRU[1] * dt, pz = CAMU[2] + DIRU[2] * dt;
  const ux = DIRU[0], uy = DIRU[1], uz = DIRU[2];
  for (let i = 0, q = 0; i < nBody; i++, q += 16) if (i !== bound && (BODY[q + 4] < 4 || BODY[q + 4] === 11 || BODY[q + 4] === 13)) {
    const dx = px - BODY[q], dy = py - BODY[q + 1], dz = pz - BODY[q + 2], rr = BODY[q + 3] * (BODY[q + 4] === 13 ? 3 : 1) + 4, d = sqrt(dx * dx + dy * dy + dz * dz);
    if (d < rr) { const s = rr / (d > 1e-3 ? d : 1e-3); px = BODY[q] + dx * s; py = BODY[q + 1] + dy * s; pz = BODY[q + 2] + dz * s; }
  }
  const cp = cos(pitch); toU(cp * sin(yaw), sin(pitch), -cp * cos(yaw));
  const fx = DIRU[0], fy = DIRU[1], fz = DIRU[2];
  toFlat(px - BODY[o], py - BODY[o + 1], pz - BODY[o + 2], R); mrows(SPC[0], SPC[2], R);
  const lx = MR[0] * fx + MR[3] * fy + MR[6] * fz, ly = MR[1] * fx + MR[4] * fy + MR[7] * fz, lz = MR[2] * fx + MR[5] * fy + MR[8] * fz;
  F[YAW] = atan2(lx, -lz); F[PIT] = clamp(Math.asin(clamp(ly, -1, 1)), -1.55, 1.55);
  DIRU[0] = MR[0] * ux + MR[3] * uy + MR[6] * uz; DIRU[1] = MR[1] * ux + MR[4] * uy + MR[7] * uz; DIRU[2] = MR[2] * ux + MR[5] * uy + MR[8] * uz;
}
// in free space: moves the camera by the velocity (in space), keeping it out of suns, moons and planets
function freeMove(vx, vy, vz, dt) {
  let px = PU[0] + vx * dt, py = PU[1] + vy * dt, pz = PU[2] + vz * dt;
  for (let i = 0, q = 0; i < nBody; i++, q += 16) if (BODY[q + 4] < 4 || BODY[q + 4] === 11 || BODY[q + 4] === 13) {
    const dx = px - BODY[q], dy = py - BODY[q + 1], dz = pz - BODY[q + 2], rr = BODY[q + 3] * (BODY[q + 4] === 13 ? 3 : 1) + 4, d = sqrt(dx * dx + dy * dy + dz * dz);
    if (d < rr) { const k = rr / (d > 1e-3 ? d : 1e-3); px = BODY[q] + dx * k; py = BODY[q + 1] + dy * k; pz = BODY[q + 2] + dz * k; }
  }
  PU[0] = px; PU[1] = py; PU[2] = pz;
}
// puts the camera at a place in space of the home system, looking at another (viewpoints)
function placeU(x, y, z, tx, ty, tz) {
  if (sysX || sysY || sysZ) fillSystem(0, 0, 0);
  moveBodies(F[TIME]); CAMU[0] = x; CAMU[1] = y; CAMU[2] = z;
  const l = hypot(tx - x, ty - y, tz - z); DIRU[0] = (tx - x) / l; DIRU[1] = (ty - y) / l; DIRU[2] = (tz - z) / l;
  settle(0);
}
// the height of the ground under a map point of the camera's planet (see landP in shaders.js)
const landH = (x, z) => { const o = bound * 16; return landP(x, z, BODY[o + 3], BODY[o + 5], BODY[o + 8], BODY[o + 9], VOLC[bound]); };
// where the camera cannot go lower than the ground: under ice or over lava it is the surface (0), elsewhere the bed
const floorAt = (x, z) => {
  const o = bound * 16, gh = landH(x, z);
  return gh < 0 && (BODY[o + 6] === 4 || frozenAt(z, BODY[o + 3], BODY[o + 15])) ? 0 : gh;
};
// Rain where the camera is: patches of weather a few km wide drifting over planets that have open water, under the
// clouds (none above 1.5 km); snow where it is frozen
function rainAt() {
  if (bound < 0 || F[CY] < 0 || F[CY] > 1500) return 0;
  const o = bound * 16; if (BODY[o + 6] === 4) return 0;
  return sstep(0.62, 0.72, wetF(F[CX], F[CZ], BODY[o + 3], BODY[o + 5])) * sstep(1500, 900, F[CY]) * weather(o);
}
// how much weather a planet has: none on a scorched one, more the more water it has
const weather = (o) => BODY[o + 6] === 4 ? 0 : min(1, 0.45 + BODY[o + 9] * 0.9);
// ---------------------------------------------------------------- what the shaders are told (floats 60.. of the uniforms)
// under water each world has its own light: tint of the water and of the sun, and how far the plants' colours are turned
const WTINT = [1, 1, 1, 0, 0.72, 1.05, 1.22, 0.7, 1.25, 1.0, 0.7, -0.6, 0.8, 0.95, 1.35, 1.3, 1.5, 0.62, 0.4, 2.3, 1.1, 0.72, 1.35, 3.1];
function spaceUniforms(m) {
  const o = bound * 16, pal = bound < 0 ? 0 : BODY[o + 6];
  here();
  m[60] = MR[0]; m[61] = MR[1]; m[62] = MR[2]; m[64] = MR[3]; m[65] = MR[4]; m[66] = MR[5]; m[68] = MR[6]; m[69] = MR[7]; m[70] = MR[8];
  if (bound < 0) { m[72] = 0; m[73] = 1; m[74] = 0; m[76] = 0; m[77] = 0; m[78] = 1; m[79] = 0; m[83] = 0.4; m[88] = m[89] = m[90] = m[91] = 0; }
  else {
    // the light on the camera's planet comes from the system's first star
    let lx = BODY[0] - BODY[o], ly = BODY[1] - BODY[o + 1], lz = BODY[2] - BODY[o + 2]; const ll = hypot(lx, ly, lz); lx /= ll; ly /= ll; lz /= ll;
    m[72] = MR[0] * lx + MR[3] * ly + MR[6] * lz; m[73] = MR[1] * lx + MR[4] * ly + MR[7] * lz; m[74] = MR[2] * lx + MR[5] * ly + MR[8] * lz;
    m[76] = BODY[o + 3]; m[77] = BODY[o + 5]; m[78] = BODY[o + 8]; m[79] = pal;
    m[80] = lx; m[81] = ly; m[82] = lz; m[83] = BODY[o + 9];
    m[88] = BODY[o + 15]; m[89] = VOLC[bound]; m[90] = rainAt(); m[91] = frozenAt(F[CZ], BODY[o + 3], BODY[o + 15]) ? 1 : pal === 2 ? 2 : pal === 4 ? 3 : 0;
  }
  for (let i = 0; i < 32; i++) m[480 + i] = GY[i];
  m[84] = WTINT[pal * 4]; m[85] = WTINT[pal * 4 + 1]; m[86] = WTINT[pal * 4 + 2]; m[87] = WTINT[pal * 4 + 3];
  // the list: the other bodies of this system (the camera's own planet only as its ring, if it has one), then the
  // nearest stars of the systems around
  let n = 0;
  for (let i = 0, q = 0; i < nBody && n < NLIST; i++, q += 16) {
    if (i === bound && !BODY[q + 7]) continue;
    const k = 96 + n * 16; n++;
    m[k] = BODY[q] - CAMU[0]; m[k + 1] = BODY[q + 1] - CAMU[1]; m[k + 2] = BODY[q + 2] - CAMU[2]; m[k + 3] = BODY[q + 3];
    m[k + 4] = i === bound ? 5 : BODY[q + 4]; m[k + 5] = BODY[q + 5]; m[k + 6] = BODY[q + 6]; m[k + 7] = BODY[q + 7];
    m[k + 8] = BODY[q + 8]; m[k + 9] = BODY[q + 9]; m[k + 10] = BODY[q + 15]; m[k + 11] = VOLC[i];
    if (BODY[q + 4] === 6) for (let j = 0; j < 4; j++) m[k + 8 + j] = CV[i * 4 + j];
    let ax = BODY[0] - BODY[q], ay = BODY[1] - BODY[q + 1], az = BODY[2] - BODY[q + 2]; const al = hypot(ax, ay, az) || 1;
    m[k + 12] = ax / al; m[k + 13] = ay / al; m[k + 14] = az / al;
  }
  // its belts (kind 12): round the system's centre; inner radius as a share of the outer, half thickness, density
  for (let b = 0; b < nBelt && n < NLIST; b++) {
    const q = b * 8, k = 96 + n * 16; n++;
    m[k] = scx - CAMU[0]; m[k + 1] = scy - CAMU[1]; m[k + 2] = scz - CAMU[2]; m[k + 3] = BELT[q + 1];
    m[k + 4] = 12; m[k + 5] = BELT[q + 4]; m[k + 6] = BELT[q + 3]; m[k + 7] = BELT[q] / BELT[q + 1];
    m[k + 8] = BELT[q + 2]; m[k + 9] = BELT[q + 5]; m[k + 10] = 0; m[k + 11] = 0; m[k + 12] = m[k + 13] = m[k + 14] = 0;
    if (BELT[q + 3] === 5) { const g = BELT[q + 6] * 16; m[k + 10] = Math.atan2(BODY[g + 2] - scz, BODY[g] - scx); m[k + 11] = 10 + BODY[g + 14]; }
  }
  for (let s = 0; s < 27 && n < NLIST; s++) {
    const q = s * 6; if (!STARS[q + 3] || hypot(STARS[q] - scx, STARS[q + 1] - scy, STARS[q + 2] - scz) < 1) continue;
    const k = 96 + n * 16; n++;
    m[k] = STARS[q] - CAMU[0]; m[k + 1] = STARS[q + 1] - CAMU[1]; m[k + 2] = STARS[q + 2] - CAMU[2]; m[k + 3] = STARS[q + 3];
    m[k + 4] = 1; m[k + 5] = 0; m[k + 6] = STARS[q + 4]; m[k + 7] = 0;
  }
  galList(); nebList(); happen(); for (let k = 0; k < 8; k++) m[1100 + k] = HP[k]; m[868] = nGL; m[869] = glIn; m[870] = GLK; m[871] = nNB;
  // the camera in web cells, for the web drawn in the sky
  m[1096] = CAMU[0] / SYS / GW; m[1097] = CAMU[1] / SYS / GW; m[1098] = CAMU[2] / SYS / GW; m[1099] = WEBK;
  for (let i = 0; i < nNB; i++) {
    const q = i * 8, k = 1064 + i * 8;
    m[k] = NBL[q] - CAMU[0] / SYS; m[k + 1] = NBL[q + 1] - CAMU[1] / SYS; m[k + 2] = NBL[q + 2] - CAMU[2] / SYS; m[k + 3] = NBL[q + 3];
    m[k + 4] = NBL[q + 4]; m[k + 5] = NBL[q + 5]; m[k + 6] = NBL[q + 6]; m[k + 7] = NBL[q + 7] * NBK;
  }
  for (let i = 0; i < nGL; i++) {
    const q = i * 16, k = 872 + i * 12;
    m[k] = GL[q] - CAMU[0] / SYS; m[k + 1] = GL[q + 1] - CAMU[1] / SYS; m[k + 2] = GL[q + 2] - CAMU[2] / SYS; m[k + 3] = GL[q + 3];
    m[k + 4] = GL[q + 5]; m[k + 5] = GL[q + 6]; m[k + 6] = GL[q + 7]; m[k + 7] = GL[q + 4] + 4 * GL[q + 11] + 16 * GLS[i];
    m[k + 8] = GL[q + 8]; m[k + 9] = GL[q + 9]; m[k + 10] = GL[q + 10]; m[k + 11] = GL[q + 12];
  }
  m[92] = n; m[93] = bound >= 0 ? ISLE[bound] : 0; m[94] = bound >= 0 ? weather(o) : 0;
  // what grows on the camera's planet
  if (bound >= 0) { share(bound); for (let i = 0; i < 256; i++) m[512 + i] = FLORA[i]; for (let i = 0; i < 100; i++) m[768 + i] = BEASTS[i]; m[95] = nFlora + 32 * nBeast; } else m[95] = 0;
}
// ---------------------------------------------------------------- what is around the camera on the ground
// Twice a second: the geysers and volcanoes nearest the camera (into GY, for the plumes), and fish in the lake it is
// under (into LFISH, the same format as the home sea's schools). Neither is stored: both come from cells on the map.
const GY = new Float32Array(32).fill(-1), LFISH = new Float32Array(6 * 80 * 8), LRAY = new Float32Array(8 * 8), CAND = [];
let nGY = 0, nLF = 0, nLR = 0, lfKey = '';
function scanGround() {
  GY.fill(-1); nGY = 0; CAND.length = 0;
  let key = '';
  if (bound >= 0 && F[CY] < 30000) {
    const o = bound * 16, R = BODY[o + 3], sd = BODY[o + 5], per = TAU * R, v = VOLC[bound], liquid = BODY[o + 6] !== 4;
    const nc = max(floor(per / 2400 + 0.5), 1), cs = per / nc, vx = floor(F[CX] / cs), vz = floor(F[CZ] / cs);
    if (v > 0) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const ix = vx + dx, iz = vz + dz;
      if (lhash(ix, iz, nc, sd + 50) > v * 0.12) continue;
      const x = (ix + 0.3 + 0.4 * lhash(ix, iz, nc, sd + 51)) * cs, z = (iz + 0.3 + 0.4 * lhash(ix, iz, nc, sd + 52)) * cs;
      CAND.push([hypot(x - F[CX], z - F[CZ]), x, landH(x, z), z, 1 + 0.01 + 0.98 * lhash(ix, iz, nc, sd + 54)]);
    }
    const ng = max(floor(per / 700 + 0.5), 1), gs = per / ng, gx = floor(F[CX] / gs), gz = floor(F[CZ] / gs);
    if (liquid && F[CY] < 6000) for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      const ix = gx + dx, iz = gz + dz;
      if (lhash(ix, iz, ng, sd + 60) > 0.05 + v * 0.1) continue;
      const x = (ix + 0.2 + 0.6 * lhash(ix, iz, ng, sd + 61)) * gs, z = (iz + 0.2 + 0.6 * lhash(ix, iz, ng, sd + 62)) * gs, y = landH(x, z);
      // on low, level ground only: not on a slope, not under a cliff
      if (y < 0.5 || y > 30 || frozenAt(z, R, BODY[o + 15]) || hypot(x, z) < 400) continue;
      if (abs(landH(x + 14, z) - y) > 2.5 || abs(landH(x - 14, z) - y) > 2.5 || abs(landH(x, z + 14) - y) > 2.5 || abs(landH(x, z - 14) - y) > 2.5 || landH(x + 60, z + 35) > y + 25) continue;
      CAND.push([hypot(x - F[CX], z - F[CZ]), x, y, z, 0.01 + 0.98 * lhash(ix, iz, ng, sd + 63)]);
    }
    CAND.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < CAND.length && nGY < 8; i++) if (CAND[i][0] < 9000) { const c = CAND[i]; GY[nGY * 4] = c[1]; GY[nGY * 4 + 1] = c[2]; GY[nGY * 4 + 2] = c[3]; GY[nGY * 4 + 3] = c[4]; nGY++; }
    // The planet's water animals, in cells about 140 m wide. Fish: a school over water deeper than 8 m where the cell
    // says so (lantern-fish in shoals of 80, ribbon eels fewer, bigger and slower). Drift rays glide over water deeper
    // than 12 m, and where it is deeper than 45 m a leviathan may circle: a ray many times the size.
    nLR = 0;
    if (F[CY] < 0 && hypot(F[CX], F[CZ]) > 200 && liquid && !frozenAt(F[CZ], R, BODY[o + 15])) {
      const nf = max(floor(per / 140 + 0.5), 1), fs = per / nf, fx = floor(F[CX] / fs), fz = floor(F[CZ] / fs);
      const W = share(bound).L.water, shoal = W.includes('lantern-fish shoal'), eel = W.includes('ribbon eel'), ray = W.includes('drift ray'), lev = W.includes('deep leviathan');
      let n = 0;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const ix = fx + dx, iz = fz + dz, x = (ix + 0.5) * fs, z = (iz + 0.5) * fs, hr = lhash(ix, iz, nf, sd + 75);
        if (nLR < 8 && (ray && hr < 0.4 || lev && hr > 0.8)) {
          const gh = landH(x, z), big = lev && hr > 0.8;
          if (gh < (big ? -45 : -12)) {
            const q = nLR++ * 8, dir = lhash(ix, iz, nf, sd + 76) < 0.5 ? -1 : 1;
            LRAY[q] = x; LRAY[q + 1] = max(gh * 0.5, gh + (big ? 18 : 5)); LRAY[q + 2] = z; LRAY[q + 3] = big ? 55 : 12 + 25 * hr;
            LRAY[q + 4] = hr * 40; LRAY[q + 5] = dir * (big ? 0.025 : 0.08); LRAY[q + 6] = big ? 16 : 3 + 3 * hr; LRAY[q + 7] = hr * 7 % 1;
            key += 'r' + ix + ',' + iz + ';';
          }
        }
      }
      for (let dz = -2; dz <= 2 && n < 6; dz++) for (let dx = -2; dx <= 2 && n < 6; dx++) {
        const ix = fx + dx, iz = fz + dz, hk = lhash(ix, iz, nf, sd + 70);
        if (hk > 0.55) continue;
        const eels = eel && (!shoal || hk < 0.2);
        if (!shoal && !eels) continue;
        const x = (ix + 0.5) * fs, z = (iz + 0.5) * fs, gh = landH(x, z);
        if (gh > -8) continue;
        const r = 6 + 10 * lhash(ix, iz, nf, sd + 71), dir = lhash(ix, iz, nf, sd + 72) < 0.5 ? -1 : 1, ph = lhash(ix, iz, nf, sd + 73);
        key += ix + ',' + iz + ';';
        for (let j = 0; j < 80; j++) { const q = (n * 80 + j) * 8; LFISH[q] = x; LFISH[q + 1] = max(gh * 0.5, gh + 4); LFISH[q + 2] = z; LFISH[q + 3] = r; LFISH[q + 4] = lhash(ix * 80 + j, iz, 1 << 30, sd + 74); LFISH[q + 5] = dir * (eels ? 0.9 : 1.9) / r; LFISH[q + 6] = eels ? (j < 14 ? 0.8 : 0) : 0.3; LFISH[q + 7] = ph; }
        n++;
      }
      nLF = n * 80;
    } else nLF = 0;
  }
  // the fish only need sending to the graphics card when the schools change
  const changed = key !== lfKey; lfKey = key; return changed;
}
// ---------------------------------------------------------------- the label: what is ahead, and how far
const SYL = ['ka', 'lo', 'mi', 'ra', 've', 'tu', 'sha', 'no', 'el', 'ar', 'is', 'on', 'ya', 'ze', 'ur', 'ae'];
const nameOf = (a, b, c, k) => { let s = ''; for (let i = 0, n = 2 + (hash3(a, b, c, k) * 2 | 0); i < n; i++) s += SYL[hash3(a, b, c, k + 7 + i) * 16 | 0]; return s[0].toUpperCase() + s.slice(1); };
const MOONK = ['cratered moon', 'ice moon', 'volcanic moon', 'rust moon'], moonName = (i) => nameOf(sysX, sysY, sysZ, 40 + i) + ', ' + MOONK[BODY[i * 16 + 6]];
const KIND = ['sun', 'twin suns', 'red giant', 'white dwarf', 'pulsar'], WORLD = ['world', 'water world', 'desert world', 'ice world', 'scorched world', 'violet world'];
const howFar = (d) => d < 1e3 ? (d | 0) + ' m' : d < 1e6 ? (d / 1e3).toFixed(1) + ' km' : d < 1e7 ? (d / 1e6).toFixed(1) + ' thousand km'
  : d < 1e10 ? (d / 1e7).toFixed(1) + ' light-years' : d < 1e13 ? ((d / 1e7) | 0).toLocaleString('en') + ' light-years' : d < 1e16 ? (d / 1e13).toFixed(2) + ' million light-years' : (d / 1e16).toFixed(2) + ' billion light-years';
// 4 times a second, not in the frame loop: names the body nearest the middle of the view
const HT = new Float64Array(4), BT = new Float64Array(4), TGT = new Float64Array(4);
// the rogue world the camera is near ('' if none)
function rogueNear() {
  for (let i = 0, o = 0; i < nBody; i++, o += 16) if (BODY[o + 4] === 7 && hypot(CAMU[0] - BODY[o], CAMU[1] - BODY[o + 1], CAMU[2] - BODY[o + 2]) < 25 * BODY[o + 3]) return nameOf(sysX, sysY, sysZ, 20 + i);
  return '';
}
const RUIN = ['The broken ring of ', 'The unfinished shell round ', 'The beacons of '];
const ruinName = (i) => RUIN[BODY[i * 16 + 6]] + nameOf(sysX, sysY, sysZ, 9);
// the ruins the camera is near ('' if none)
function ruinNear() {
  for (let i = 0, o = 0; i < nBody; i++, o += 16) if (BODY[o + 4] === 8 && hypot(CAMU[0] - BODY[o], CAMU[1] - BODY[o + 1], CAMU[2] - BODY[o + 2]) < 3 * BODY[o + 3]) return ruinName(i);
  return '';
}
const wreckName = (i) => 'The wreck of the ' + nameOf(sysX, sysY, sysZ, 60 + i);
// the wreck or wormhole the camera is near ('' if none)
function wonderNear() {
  for (let i = 0, o = 0; i < nBody; i++, o += 16) if (BODY[o + 4] > 8 && hypot(CAMU[0] - BODY[o], CAMU[1] - BODY[o + 1], CAMU[2] - BODY[o + 2]) < (BODY[o + 4] === 9 ? 6 : 12) * BODY[o + 3])
    return BODY[o + 4] === 9 ? wreckName(i).replace(/^T/, 't') + ', a ship adrift: whoever flew it is long gone' : 'A wormhole: fly into it to come out by ' + wormName(i).slice(12);
  return '';
}
const cometName = (i) => BODY[i * 16 + 6] ? visitorName(i) : (BODY[i * 16 + 7] ? 'Sungrazer ' : 'Comet ') + nameOf(sysX, sysY, sysZ, 20 + i);
// the comet whose gas tail the camera is in ('' if none)
function cometIn() {
  for (let i = 0, o = 0; i < nBody; i++, o += 16) {
    const act = CV[i * 4 + 3]; if (BODY[o + 4] !== 6 || act < 0.03) continue;
    let ax = BODY[o] - BODY[0], ay = BODY[o + 1] - BODY[1], az = BODY[o + 2] - BODY[2]; const al = hypot(ax, ay, az); ax /= al; ay /= al; az /= al;
    const vx = CAMU[0] - BODY[o], vy = CAMU[1] - BODY[o + 1], vz = CAMU[2] - BODY[o + 2], s = vx * ax + vy * ay + vz * az;
    if (s > 0 && s < 7e5 * act && hypot(vx - ax * s, vy - ay * s, vz - az * s) < 4000 + 0.06 * s) return cometName(i);
  }
  return '';
}
let HN = '', BN = '', tgtName = '';
function label() {
  if (F[CY] < 300) { TGT[0] = 0; return ''; }
  here(); const cp = cos(F[PIT]); toU(cp * sin(F[YAW]), sin(F[PIT]), -cp * cos(F[YAW]));
  // What the middle of the view rests on is named: the nearest body the line of sight meets. If it meets none, the body
  // nearest to it in the sky, unless something stands in front of that one.
  let hitT = 1e30, hitTxt = '', best = 0.992, txt = '', bx = 0, by = 0, bz = 0, bd = 0; HT[0] = BT[0] = 0;
  const see = (x, y, z, R, s, own, tk, ta, tb, tc) => {
    const dx = x - CAMU[0], dy = y - CAMU[1], dz = z - CAMU[2], d = hypot(dx, dy, dz), b = dx * DIRU[0] + dy * DIRU[1] + dz * DIRU[2], m2 = d * d - b * b;
    if (d <= R) return;
    if (b > 0 && m2 < R * R) { const t = b - sqrt(R * R - m2); if (t < hitT) { hitT = t; hitTxt = own ? '' : s + ' · ' + howFar(t); HT[0] = own ? 0 : tk; HT[1] = ta; HT[2] = tb; HT[3] = tc; HN = s; } }
    else if (b / d > best) { best = b / d; txt = s + ' · ' + howFar(d - R); bx = dx / d; by = dy / d; bz = dz / d; bd = d; BT[0] = tk; BT[1] = ta; BT[2] = tb; BT[3] = tc; BN = s; }
  };
  for (let i = 0, o = 0; i < nBody; i++, o += 16) {
    const t = BODY[o + 4], home = !sysX && !sysY && !sysZ;
    if (t === 4) continue;
    see(BODY[o], BODY[o + 1], BODY[o + 2], t === 6 ? BODY[o + 3] * 30 : t === 13 ? BODY[o + 3] * 15 : BODY[o + 3], t === 13 ? holeName(i) + ', ' + holeKind(i) : t === 1 ? (home ? 'The sun' : nameOf(sysX, sysY, sysZ, 9) + ', ' + sysKind()) : t === 3 ? moonName(i) : t === 6 ? cometName(i) : t === 7 ? nameOf(sysX, sysY, sysZ, 20 + i) + ', rogue world' : t === 8 ? ruinName(i) : t === 9 ? wreckName(i) : t === 10 ? wormName(i)
      : t === 11 ? giantName(i) + ', ' + bodyKind(i) : home && i === 1 ? 'Home' : nameOf(sysX, sysY, sysZ, 20 + i) + ', ' + bodyKind(i), i === bound && F[CY] < 0.3 * BODY[o + 3], 1, i, 0, 0);
  }
  const ix = round(CAMU[0] / SYS), iy = round(CAMU[1] / SYS), iz = round(CAMU[2] / SYS);
  for (let k = 0; k < 27; k++) {
    const o = k * 6, jx = ix + k % 3 - 1, jy = iy + (k / 3 | 0) % 3 - 1, jz = iz + (k / 9 | 0) - 1;
    if (STARS[o + 3] && (jx !== sysX || jy !== sysY || jz !== sysZ)) see(STARS[o], STARS[o + 1], STARS[o + 2], STARS[o + 3], jx || jy || jz ? nameOf(jx, jy, jz, 9) + ', ' + starKind(jx, jy, jz, STARS[o + 5], STARS[o + 4]) : 'The home sun', false, 2, jx, jy, jz);
  }
  // what is happening in the sky, when it is the star's (a supernova) or a galaxy's heart (a star torn apart)
  if (HPX.name && HPX.tk) { const r = hypot(HP[0], HP[1], HP[2]) * SYS; see(CAMU[0] + HP[0] * SYS, CAMU[1] + HP[1] * SYS, CAMU[2] + HP[2] * SYS, r * 0.01, HPX.name, false, HPX.tk, HPX.ta, HPX.tb, HPX.tc); }
  TGT[0] = 0;
  for (let i = 0; i < nGL; i++) {
    const q = i * 16, a = GL[q + 13], b = GL[q + 14], c = GL[q + 15], gd = hypot(CAMU[0] / SYS - GL[q], CAMU[1] / SYS - GL[q + 1], CAMU[2] / SYS - GL[q + 2]);
    // the black hole at its heart, when near enough to make out
    if (gd < 3 * GL[q + 3]) see(GL[q] * SYS, GL[q + 1] * SYS, GL[q + 2] * SYS, max(0.004 * GL[q + 3] * SYS, gd * SYS * 0.004), 'The black hole at the heart of ' + galName(a, b, c), false, 6, a, b, c);
    if (gd < 1.3 * GL[q + 3]) continue;
    see(GL[q] * SYS, GL[q + 1] * SYS, GL[q + 2] * SYS, GL[q + 3] * SYS * 0.5, galName(a, b, c).replace(/^t/, 'T') + ', ' + galKind(GL[q + 4], GLS[i]) + (GLS[i] === 6 ? ', bending the light of a galaxy far behind it' : ''), false, 4, a, b, c);
  }
  for (let i = 0; i < nNB; i++) {
    const q = i * 8, a = NBI[i * 3], b = NBI[i * 3 + 1], c = NBI[i * 3 + 2];
    see(NBL[q] * SYS, NBL[q + 1] * SYS, NBL[q + 2] * SYS, NBL[q + 3] * SYS * 0.6, nebLName(i).replace(/^t/, 'T'), false, NBF[i] ? 7 : 5, a, b, c);
  }
  if (hitT < 1e30) { TGT.set(HT); tgtName = HN; return hitTxt; }
  // is the way to it clear?
  if (txt) for (let i = 0, o = 0; i < nBody; i++, o += 16) if (BODY[o + 4] < 4) {
    const dx = BODY[o] - CAMU[0], dy = BODY[o + 1] - CAMU[1], dz = BODY[o + 2] - CAMU[2], b = dx * bx + dy * by + dz * bz, R = BODY[o + 3];
    if (b > 0 && b < bd - R * 1.01 && dx * dx + dy * dy + dz * dz - b * b < R * R) return '';
  }
  TGT.set(BT); tgtName = BN;
  return txt;
}
