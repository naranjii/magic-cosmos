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
const B_X = 0, B_Y = 1, B_Z = 2, B_R = 3, B_T = 4, B_SEED = 5, B_PAL = 6, B_RING = 7, B_AMP = 8, B_SEA = 9, B_PAR = 10, B_OR = 11, B_PH = 12, B_SP = 13, B_IN = 14;
const BODY = new Float64Array(16 * 16), STARS = new Float64Array(27 * 6), TS = new Float64Array(6);
const SPC = new Float64Array(3), CAMU = new Float64Array(3), DIRU = new Float64Array(3), UPU = new Float64Array(3), VU = new Float64Array(3), PU = new Float64Array(3), MR = new Float64Array(9);
let nBody = 0, bound = 1, npm = 0, sysX = 0, sysY = 0, sysZ = 0, sysT = 0, scx = 0, scy = 0, scz = 0;
const HSUN = [-435218, 350980, -421176]; // the home sun: 700 km off, where the light at home has always come from
const hash3 = (x, y, z, k) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683) + Math.imul(k, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) * 2.3283064e-10;
};
// the star of cell (ix, iy, iz) into A[o..o+5]: x, y, z, radius (0: the cell is empty), colour, kind
// kinds: 0 sun, 1 twin suns, 2 red giant, 3 white dwarf, 4 supernova remnant. The four cells next to home are fixed.
function starOf(ix, iy, iz, A, o) {
  if (!ix && !iy && !iz) { A[o] = HSUN[0]; A[o + 1] = HSUN[1]; A[o + 2] = HSUN[2]; A[o + 3] = 12000; A[o + 4] = 0; A[o + 5] = 0; return; }
  let ty;
  if (ix === 1 && !iy && !iz) ty = 1; else if (!ix && !iy && iz === -1) ty = 4; else if (ix === -1 && !iy && !iz) ty = 2; else if (!ix && iy === 1 && !iz) ty = 3;
  else { const u = hash3(ix, iy, iz, 1); if (u < 0.35) { A[o + 3] = 0; return; } ty = u < 0.62 ? 0 : u < 0.76 ? 1 : u < 0.88 ? 2 : u < 0.95 ? 3 : 4; }
  A[o] = (ix + (hash3(ix, iy, iz, 2) - 0.5) * 0.5) * SYS; A[o + 1] = (iy + (hash3(ix, iy, iz, 3) - 0.5) * 0.5) * SYS; A[o + 2] = (iz + (hash3(ix, iy, iz, 4) - 0.5) * 0.5) * SYS;
  A[o + 3] = (ty === 2 ? 110000 : ty > 2 ? 2500 : 15000) * (0.8 + 0.4 * hash3(ix, iy, iz, 5));
  A[o + 4] = ty === 2 ? 2 : ty > 2 ? 3 : hash3(ix, iy, iz, 6) < 0.5 ? 0 : 1; A[o + 5] = ty;
}
function addBody(x, y, z, R, type, seed, pal, ring, amp, sea, par, orr, ph, sp, inc) {
  const o = nBody * 16;
  BODY[o] = x; BODY[o + 1] = y; BODY[o + 2] = z; BODY[o + 3] = R; BODY[o + 4] = type; BODY[o + 5] = seed; BODY[o + 6] = pal; BODY[o + 7] = ring;
  BODY[o + 8] = amp; BODY[o + 9] = sea; BODY[o + 10] = par; BODY[o + 11] = orr; BODY[o + 12] = ph; BODY[o + 13] = sp; BODY[o + 14] = inc;
  return nBody++;
}
// the bodies of the system in cell (ix, iy, iz) into BODY; body 0 is always its (first) star
function fillSystem(ix, iy, iz) {
  nBody = 0; sysX = ix; sysY = iy; sysZ = iz; starOf(ix, iy, iz, TS, 0);
  scx = TS[0]; scy = TS[1]; scz = TS[2]; sysT = TS[5];
  if (!ix && !iy && !iz) {
    addBody(scx, scy, scz, 12000, 1, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0);                    // the sun
    addBody(0, -8000, 0, 8000, 2, 0, 0, 0, 1, 0.40, -1, 0, 0, 0, 0);                    // home
    addBody(16000, 26000, -14000, 2600, 2, 7, 1, 1, 0.5, 0.58, -1, 0, 0, 0, 0);         // the water world, close by
    addBody(0, 0, 0, 320, 3, 1, 0, 0, 0, 0, 2, 9500, 0, 0.02, 0.25);                    // its two moons
    addBody(0, 0, 0, 170, 3, 2, 0, 0, 0, 0, 2, 7600, 2, -0.035, 0.1);
    addBody(0, 0, 0, 5000, 2, 21, 4, 0, 0.8, 0.46, 0, 3.4e5, 1.0, 0.0006, 0.05);        // a scorched world near the sun
    addBody(0, 0, 0, 14000, 2, 33, 2, 0, 1.2, 0.30, 0, 1.6e6, 4.0, 0.0002, 0.08);       // a desert world
    addBody(0, 0, 0, 22000, 2, 45, 3, 1, 1.0, 0.42, 0, 2.8e6, 2.2, 0.0001, -0.06);      // a ringed ice world
    return;
  }
  const h = (k) => hash3(ix, iy, iz, k), rs = TS[3]; let par = 0;
  if (sysT === 1) { addBody(0, 0, 0, rs, 1, 1, 0, 0, 0, 0, -2, rs * 3.2, 0, 0.05, 0.2); addBody(0, 0, 0, rs * 0.62, 1, 2, 1, 0, 0, 0, -2, rs * 5, PI, 0.05, 0.2); par = -2; }
  else addBody(scx, scy, scz, rs, 1, 1, TS[4], sysT === 3 ? 1 : 0, 0, 0, -1, 0, 0, 0, 0);
  if (sysT === 4) addBody(scx, scy, scz, 4e5, 4, h(7) * 50, 0, 0, 0, 0, -1, 0, 0, 0, 0);
  let orr = sysT === 2 ? 5e5 : sysT === 4 ? 5.5e5 : sysT === 1 ? 2.2e5 : 1.6e5;
  for (let p = 0, np = 2 + (h(8) * 3.99 | 0); p < np && nBody < 14; p++) {
    orr *= 1.5 + h(10 + p);
    const R = 3000 + 21000 * h(20 + p) * h(30 + p), ring = h(50 + p) < 0.28 ? 1 : 0;
    const k = addBody(0, 0, 0, R, 2, 100 + p * 13 + (h(40 + p) * 9 | 0), sysT === 4 || (sysT === 2 && !p) ? 4 : 1 + (h(60 + p) * 4.99 | 0), ring,
      (0.5 + h(70 + p)) * min(1.1, 0.2 + R / 9000), 0.28 + 0.34 * h(80 + p), par, orr, h(90 + p) * TAU, (h(95 + p) < 0.5 ? -40 : 40) / sqrt(orr) / sqrt(orr) * 6, (h(100 + p) - 0.5) * 0.3);
    if (h(110 + p) < 0.5) addBody(0, 0, 0, R * (0.06 + 0.08 * h(120 + p)), 3, p + 3, 0, 0, 0, 0, k, R * (ring ? 5 : 3.2), h(130 + p) * TAU, 0.03, 0.2);
  }
}
// where every body of the current system is at time t
function moveBodies(t) {
  for (let i = 0, o = 0; i < nBody; i++, o += 16) {
    const par = BODY[o + 10]; if (par === -1) continue;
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
  if (bound >= 0 && F[CY] > 0) nb = F[CY];
  for (let i = 0, o = 0; i < nBody; i++, o += 16) if (i !== bound && BODY[o + 4] < 4) {
    const d = hypot(CAMU[0] - BODY[o], CAMU[1] - BODY[o + 1], CAMU[2] - BODY[o + 2]) - BODY[o + 3]; if (d < nb) nb = d;
  }
  // (in the emptiness between systems the speed stops growing: 8000 km a second)
  return nb < 1 ? 1 : nb > 6e6 ? 6e6 : nb;
}
// High above the ground: moves the camera by the velocity (vx, vy, vz in its own frame) in a straight line through
// space, keeps it looking the same way, and keeps it out of suns, moons and other planets. Leaves the new map point
// in SPC and the velocity, turned into the new frame, in DIRU.
function spaceMove(vx, vy, vz, yaw, pitch, dt) {
  const o = bound * 16, R = BODY[o + 3];
  mrows(F[CX], F[CZ], R); camU(F[CY]);
  toU(vx, vy, vz); let px = CAMU[0] + DIRU[0] * dt, py = CAMU[1] + DIRU[1] * dt, pz = CAMU[2] + DIRU[2] * dt;
  const ux = DIRU[0], uy = DIRU[1], uz = DIRU[2];
  for (let i = 0, q = 0; i < nBody; i++, q += 16) if (i !== bound && BODY[q + 4] < 4) {
    const dx = px - BODY[q], dy = py - BODY[q + 1], dz = pz - BODY[q + 2], rr = BODY[q + 3] + 4, d = sqrt(dx * dx + dy * dy + dz * dz);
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
  for (let i = 0, q = 0; i < nBody; i++, q += 16) if (BODY[q + 4] < 4) {
    const dx = px - BODY[q], dy = py - BODY[q + 1], dz = pz - BODY[q + 2], rr = BODY[q + 3] + 4, d = sqrt(dx * dx + dy * dy + dz * dz);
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
const landH = (x, z) => { const o = bound * 16; return landP(x, z, BODY[o + 3], BODY[o + 5], BODY[o + 8], BODY[o + 9]); };
// ---------------------------------------------------------------- what the shaders are told (floats 60.. of the uniforms)
// under water each world has its own light: tint of the water and of the sun, and how far the plants' colours are turned
const WTINT = [1, 1, 1, 0, 0.72, 1.05, 1.22, 0.7, 1.25, 1.0, 0.7, -0.6, 0.8, 0.95, 1.35, 1.3, 1.5, 0.62, 0.4, 2.3, 1.1, 0.72, 1.35, 3.1];
function spaceUniforms(m) {
  const o = bound * 16, pal = bound < 0 ? 0 : BODY[o + 6];
  here();
  m[60] = MR[0]; m[61] = MR[1]; m[62] = MR[2]; m[64] = MR[3]; m[65] = MR[4]; m[66] = MR[5]; m[68] = MR[6]; m[69] = MR[7]; m[70] = MR[8];
  if (bound < 0) { m[72] = 0; m[73] = 1; m[74] = 0; m[76] = 0; m[77] = 0; m[78] = 1; m[79] = 0; m[83] = 0.4; }
  else {
    // the light on the camera's planet comes from the system's first star
    let lx = BODY[0] - BODY[o], ly = BODY[1] - BODY[o + 1], lz = BODY[2] - BODY[o + 2]; const ll = hypot(lx, ly, lz); lx /= ll; ly /= ll; lz /= ll;
    m[72] = MR[0] * lx + MR[3] * ly + MR[6] * lz; m[73] = MR[1] * lx + MR[4] * ly + MR[7] * lz; m[74] = MR[2] * lx + MR[5] * ly + MR[8] * lz;
    m[76] = BODY[o + 3]; m[77] = BODY[o + 5]; m[78] = BODY[o + 8]; m[79] = pal;
    m[80] = lx; m[81] = ly; m[82] = lz; m[83] = BODY[o + 9];
  }
  m[84] = WTINT[pal * 4]; m[85] = WTINT[pal * 4 + 1]; m[86] = WTINT[pal * 4 + 2]; m[87] = WTINT[pal * 4 + 3];
  // the list: the other bodies of this system (the camera's own planet only as its ring, if it has one), then the
  // nearest stars of the systems around
  let n = 0;
  for (let i = 0, q = 0; i < nBody && n < NLIST; i++, q += 16) {
    if (i === bound && !BODY[q + 7]) continue;
    const k = 92 + n * 16; n++;
    m[k] = BODY[q] - CAMU[0]; m[k + 1] = BODY[q + 1] - CAMU[1]; m[k + 2] = BODY[q + 2] - CAMU[2]; m[k + 3] = BODY[q + 3];
    m[k + 4] = i === bound ? 5 : BODY[q + 4]; m[k + 5] = BODY[q + 5]; m[k + 6] = BODY[q + 6]; m[k + 7] = BODY[q + 7];
    m[k + 8] = BODY[q + 8]; m[k + 9] = BODY[q + 9];
    let ax = BODY[0] - BODY[q], ay = BODY[1] - BODY[q + 1], az = BODY[2] - BODY[q + 2]; const al = hypot(ax, ay, az) || 1;
    m[k + 12] = ax / al; m[k + 13] = ay / al; m[k + 14] = az / al;
  }
  for (let s = 0; s < 27 && n < NLIST; s++) {
    const q = s * 6; if (!STARS[q + 3] || hypot(STARS[q] - scx, STARS[q + 1] - scy, STARS[q + 2] - scz) < 1) continue;
    const k = 92 + n * 16; n++;
    m[k] = STARS[q] - CAMU[0]; m[k + 1] = STARS[q + 1] - CAMU[1]; m[k + 2] = STARS[q + 2] - CAMU[2]; m[k + 3] = STARS[q + 3];
    m[k + 4] = 1; m[k + 5] = 0; m[k + 6] = STARS[q + 4]; m[k + 7] = 0;
  }
  m[88] = n; m[89] = !sysX && !sysY && !sysZ && bound === 1 ? 1 : 0;
}
// ---------------------------------------------------------------- the label: what is ahead, and how far
const SYL = ['ka', 'lo', 'mi', 'ra', 've', 'tu', 'sha', 'no', 'el', 'ar', 'is', 'on', 'ya', 'ze', 'ur', 'ae'];
const nameOf = (a, b, c, k) => { let s = ''; for (let i = 0, n = 2 + (hash3(a, b, c, k) * 2 | 0); i < n; i++) s += SYL[hash3(a, b, c, k + 7 + i) * 16 | 0]; return s[0].toUpperCase() + s.slice(1); };
const KIND = ['sun', 'twin suns', 'red giant', 'white dwarf', 'supernova'], WORLD = ['world', 'water world', 'desert world', 'ice world', 'scorched world', 'violet world'];
const howFar = (d) => d < 1e3 ? (d | 0) + ' m' : d < 1e6 ? (d / 1e3).toFixed(1) + ' km' : (d / 1e6).toFixed(1) + ' thousand km';
// 4 times a second, not in the frame loop: names the body nearest the middle of the view
function label() {
  if (F[CY] < 300) return '';
  here(); const cp = cos(F[PIT]); toU(cp * sin(F[YAW]), sin(F[PIT]), -cp * cos(F[YAW]));
  let best = 0.992, txt = '';
  const see = (x, y, z, R, s) => { const dx = x - CAMU[0], dy = y - CAMU[1], dz = z - CAMU[2], d = hypot(dx, dy, dz), c = (dx * DIRU[0] + dy * DIRU[1] + dz * DIRU[2]) / d; if (c > best && d > R) { best = c; txt = s + ' · ' + howFar(d - R); } };
  for (let i = 0, o = 0; i < nBody; i++, o += 16) {
    const t = BODY[o + 4], home = !sysX && !sysY && !sysZ;
    if (t === 4) continue;
    see(BODY[o], BODY[o + 1], BODY[o + 2], BODY[o + 3], t === 1 ? (home ? 'The sun' : nameOf(sysX, sysY, sysZ, 9) + ', ' + KIND[sysT]) : t === 3 ? 'Moon'
      : home && i === 1 ? 'Home' : nameOf(sysX, sysY, sysZ, 20 + i) + ', ' + WORLD[BODY[o + 6]]);
  }
  const ix = round(CAMU[0] / SYS), iy = round(CAMU[1] / SYS), iz = round(CAMU[2] / SYS);
  for (let k = 0; k < 27; k++) {
    const o = k * 6, jx = ix + k % 3 - 1, jy = iy + (k / 3 | 0) % 3 - 1, jz = iz + (k / 9 | 0) - 1;
    if (STARS[o + 3] && (jx !== sysX || jy !== sysY || jz !== sysZ)) see(STARS[o], STARS[o + 1], STARS[o + 2], STARS[o + 3], jx || jy || jz ? nameOf(jx, jy, jz, 9) + ', ' + KIND[STARS[o + 5]] : 'The home sun');
  }
  return txt;
}
