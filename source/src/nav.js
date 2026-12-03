// ============================================================================
// getting about: what the middle of the view rests on, fast travel, the orbits drawn over the view, the far map
// ============================================================================
//   left button   four times faster              right button   close-up (the view narrows)
//   T             travel to what the middle of the view rests on: a place on the ground, a planet, a moon, a star
//   O             the orbits of the system drawn over the view, where they really are
//   N             the far map: from the system out to the cosmic web; pick a star there and travel to it
// Runs after main.js (its top level runs once main.js has set everything up and before the first frame).
var mB = 0, mZ = 0;
const AP = new Float64Array(4), APS = new Float64Array(6), PJ = new Float64Array(3), PH = new Float64Array(4);
let apS = 0, apB = -1, apSys = '', apName = '', apD = 0, apBlur = 0, ovOn = false, ovA = 0, ovW = 1, ovH = 1, drew = false;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sysKey = () => sysX + ',' + sysY + ',' + sysZ;
const bodyName = (k) => { const o = k * 16, ty = BODY[o + 4], home = !sysX && !sysY && !sysZ; return ty === 1 ? (home ? 'The sun' : nameOf(sysX, sysY, sysZ, 9)) : ty === 3 ? 'moon' : home && k === 1 ? 'Home' : nameOf(sysX, sysY, sysZ, 20 + k); };

// ---------------------------------------------------------------- input
canvas.addEventListener('mousedown', (e) => {
  if (document.pointerLockElement !== canvas || menu) return;
  if (mapOn) { if (e.button === 0) mapGo(); return; }
  if (e.button === 0) mB = 1; else if (e.button === 2) mZ = 1;
});
addEventListener('mouseup', (e) => { if (e.button === 0) mB = 0; else if (e.button === 2) mZ = 0; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => { if (mapOn) mapZ = clamp(mapZ * Math.exp(e.deltaY * 0.0015), 0.02, 9e6); }, { passive: true });
$('v').addEventListener('click', (e) => { const t = e.target.closest('[data-t]'); if (t) svTab = +t.dataset.t; });
let mapIn = 0, mapOut = 0, mapL = 0, mapR = 0;
// keys for this file; true when the key is taken
function navKey(e, v) {
  const c = e.code;
  if (mapOn) {
    if (c === 'KeyW') { mapIn = v; return true; } if (c === 'KeyS') { mapOut = v; return true; }
    if (c === 'KeyA') { mapL = v; return true; } if (c === 'KeyD') { mapR = v; return true; }
    if (c === 'KeyQ' || c === 'KeyE' || c === 'ShiftLeft' || c === 'ShiftRight') return true;
    if (v && (c === 'Enter' || c === 'Space')) { mapGo(); return true; }
    if (v && c === 'KeyN') { closeMap(); return true; }
    return false;
  }
  if (v && AP[0] && /^Key[WASDQE]$/.test(c)) AP[0] = 0; // steering takes over again
  if (!v || e.repeat) return false;
  if (c === 'KeyT') { travel(); return true; }
  if (c === 'KeyO') { ovOn = !ovOn; return true; }
  if (c === 'KeyN') { openMap(); return true; }
  if (surv && c === 'Tab') { e.preventDefault(); svTab = (svTab + (e.shiftKey ? 3 : 1)) % 4; return true; }
  if (surv && c === 'KeyV') { svDet ^= 1; return true; }
  if (surv && c === 'KeyC') { svFold ^= 1; return true; }
  return false;
}

// ---------------------------------------------------------------- fast travel
function travel() {
  if (AP[0]) { AP[0] = 0; return; }
  here();
  if (PH[0] && PH[3] > 40) { AP[0] = 3; AP[1] = PH[1]; AP[2] = PH[2]; apName = phName; apB = bound; }
  else if (TGT[0]) { AP.set(TGT); apName = tgtName; apSys = sysKey(); }
  else return;
  apS = 0;
}
// Once a frame while travelling: steers the camera (velocity in its own frame, and which way it looks). The speed
// eases up from rest, is held to a few times the distance of the nearest surface (so it climbs out of the air
// before it races), and eases down as the goal comes near. false: not travelling.
function pilot(dt) {
  const k = AP[0]; if (!k) return false;
  let lx, ly, lz, d, arr = 1;
  if (k === 3) {
    if (bound !== apB) { AP[0] = 0; return false; }
    lx = AP[1] - F[CX]; lz = AP[2] - F[CZ]; ly = max(landH(AP[1], AP[2]), 0) + 30 - F[CY];
    d = hypot(lx, ly, lz) - 25;
  } else {
    let X, Y, Z, R, stop;
    if (k === 1) {
      if (sysKey() !== apSys) { AP[0] = 0; return false; }
      const o = AP[1] * 16; X = BODY[o]; Y = BODY[o + 1]; Z = BODY[o + 2]; R = BODY[o + 3]; stop = BODY[o + 4] === 1 ? R * 25 : R * 1.35;
    } else {
      starOf(AP[1], AP[2], AP[3], APS, 0); X = APS[0]; Y = APS[1]; Z = APS[2]; R = APS[3];
      if (!R) { AP[0] = 0; return false; }
      stop = max(R * 40, 2e6);
    }
    arr = stop * 0.01;
    here(); const vx = X - CAMU[0], vy = Y - CAMU[1], vz = Z - CAMU[2];
    d = hypot(vx, vy, vz) - stop;
    lx = MR[0] * vx + MR[3] * vy + MR[6] * vz; ly = MR[1] * vx + MR[4] * vy + MR[7] * vz; lz = MR[2] * vx + MR[5] * vy + MR[8] * vz;
  }
  apD = d;
  const l = hypot(lx, ly, lz) || 1; lx /= l; ly /= l; lz /= l;
  if (d < arr) { AP[0] = 0; F[VX] = lx * apS * 0.05; F[VY] = ly * apS * 0.05; F[VZ] = lz * apS * 0.05; return false; }
  const vt = min(d * 1.8, max(F[NEARB], 30) * 9);
  apS = vt > apS ? apS + (vt - apS) * (1 - Math.exp(-dt * 1.5)) : vt;
  F[VX] = lx * apS; F[VY] = ly * apS; F[VZ] = lz * apS;
  // it turns to look where it goes
  const kk = 1 - Math.exp(-dt * 2.5); let dy = atan2(lx, -lz) - F[YAW]; dy -= TAU * round(dy / TAU);
  F[YAW] += dy * kk; F[PIT] += (clamp(Math.asin(clamp(ly, -1, 1)), -1.5, 1.5) - F[PIT]) * kk;
  return true;
}

// ---------------------------------------------------------------- what the middle of the view rests on
// Twice a second the near plant field and the animals (baked on the GPU, see W_BAKE) are read back; a ray from the
// camera is then tested against the ground and against an upright cylinder round each plant, rock and house and a
// ball round each animal.
const rbF = device.createBuffer({ size: 262144, usage: BU.MAP_READ | BU.COPY_DST }), rbB = device.createBuffer({ size: 131072, usage: BU.MAP_READ | BU.COPY_DST });
const PF = new Float32Array(65536), PB = new Float32Array(32768), PK = new Float64Array(5);
let pkBusy = false, pkT = 0, phName = '';
function grab(dt) {
  if ((pkT += dt) < 0.5 || pkBusy || bound < 0 || F[CY] > 1500 || F[CY] < 0.3 || !(UB[95] > 0)) return;
  pkT = 0; pkBusy = true;
  const e = device.createCommandEncoder();
  e.copyTextureToBuffer({ texture: tFl[0] }, { buffer: rbF, bytesPerRow: 2048 }, [128, 128]);
  e.copyTextureToBuffer({ texture: tBe }, { buffer: rbB, bytesPerRow: 2048 }, [128, 64]);
  Q.submit([e.finish()]);
  const x = F[CX], z = F[CZ], b = bound, fl = (UB[95] & 31) > 0, be = UB[95] >= 32 && F[CY] < 1500;
  Promise.all([rbF.mapAsync(GPUMapMode.READ), rbB.mapAsync(GPUMapMode.READ)]).then(() => {
    PF.set(new Float32Array(rbF.getMappedRange())); PB.set(new Float32Array(rbB.getMappedRange())); rbF.unmap(); rbB.unmap();
    PK[0] = x; PK[1] = z; PK[2] = b; PK[3] = fl ? 1 : 0; PK[4] = be ? 1 : 0; pkBusy = false;
  }, () => { pkBusy = false; });
}
const CLSI = ['🌳', '🌿', '🍄', '💎', '🏠', '🏠', '🐾'], CLSN = ['tree', 'bush', 'fungus', 'mineral', 'building', 'building', 'animal'], DOING = ['', ' · grazing', ' · hunting', ' · fleeing', ' · eating'];
function pickAt() {
  PH[0] = 0;
  if (bound < 0 || F[CY] > 1500 || F[CY] < 0.3) return '';
  const R = RB(), ox = F[CX], oy = F[CY], oz = F[CZ], dx = F[FX], dy = F[FY], dz = F[FZ], hl = hypot(dx, dz) || 1e-6, iR = 0.5 / R;
  // (the ground bends away from the camera: lift the ray as much)
  const ry = (t) => oy + t * dy + t * t * hl * hl * iR;
  let tg = 1e9, t = 1, prev = 0, water = false;
  for (let i = 0; i < 400 && t < 2000; i++) {
    if (ry(t) < max(landH(ox + dx * t, oz + dz * t), 0)) {
      let a = prev, b = t;
      for (let j = 0; j < 8; j++) { const m = (a + b) / 2; if (ry(m) < max(landH(ox + dx * m, oz + dz * m), 0)) b = m; else a = m; }
      tg = b; water = landH(ox + dx * b, oz + dz * b) < 0; break;
    }
    prev = t; t += 1 + t * 0.015;
  }
  let best = tg, bn = '', bc = -1, doing = 0;
  if (PK[3] && PK[2] === bound) {
    const sd = BODY[bound * 16 + 5] + 110, b0x = floor(PK[0] / 5.5) - 64, b0z = floor(PK[1] / 5.5) - 64;
    for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
      const q = (j * 128 + i) * 4, kind = PF[q + 1]; if (kind < 0) continue;
      const cx = b0x + i, cz = b0z + j, px = (cx + 0.15 + 0.7 * lhash(cx, cz, 1048576, sd)) * 5.5, pz = (cz + 0.15 + 0.7 * lhash(cx, cz, 1048576, sd + 1)) * 5.5;
      const tc = ((px - ox) * dx + (pz - oz) * dz) / (hl * hl); if (tc < 0 || tc > best) continue;
      const s = kind | 0, f = s * 16, sc = PF[q + 2] * (1 - sst(0.8, 1, hypot(i - 63.5, j - 63.5) / 64)), rad = max(FLORA[f + 3] * 0.8, FLORA[f + 2]) * sc + 0.3;
      const ex = ox + dx * tc - px, ez = oz + dz * tc - pz, d2 = ex * ex + ez * ez; if (d2 > rad * rad) continue;
      const w = sqrt(rad * rad - d2) / hl, y1 = ry(tc - w), y2 = ry(tc + w), base = PF[q] - 0.3;
      if (max(y1, y2) < base || min(y1, y2) > base + FLORA[f + 1] * sc + 0.3) continue;
      const te = max(tc - w, 0); if (te < best) { best = te; bn = FLNAME[s]; bc = FLCLS[s] > 3 ? 4 : FLCLS[s]; }
    }
  }
  if (PK[4] && PK[2] === bound) {
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
      const q = (j * 128 + i * 2) * 4, kind = PB[q + 1]; if (kind < 0) continue;
      const s = kind | 0, f = s * 16, sc = PB[q + 2], r = max(BEASTS[f] * sc * 0.6, 0.5);
      const ex = PB[q + 4] - ox, ez = PB[q + 5] - oz, hd = ex * ex + ez * ez, ey = PB[q] + (BEASTS[f + 2] + BEASTS[f + 1]) * sc - hd * iR - oy;
      const tc = ex * dx + ey * dy + ez * dz, d2 = hd + ey * ey - tc * tc;
      if (tc > 0 && tc < best && d2 < r * r) { best = tc - sqrt(r * r - d2); bn = BNAME[s]; bc = 6; doing = PB[q + 3] | 0; }
    }
  }
  if (best >= 1e9) return '';
  PH[0] = 1; PH[1] = ox + dx * best; PH[2] = oz + dz * best; PH[3] = best;
  if (bc < 0) { phName = water ? 'the water' : 'this place'; return (water ? '🌊 water' : '⛰ ground · ' + (max(landH(PH[1], PH[2]), 0) | 0) + ' m above the sea') + ' · ' + howFar(best); }
  phName = bn; lookN = best < 150 ? bn : '';
  return CLSI[bc] + ' ' + (SEEN.has(bn) ? bn + (bc === 6 ? DOING[doing] : '') : 'unknown ' + CLSN[bc] + (best < 150 ? ' · hold the view on it' : ' · come closer')) + ' · ' + howFar(best);
}
// a kind is discovered by looking at one from within 150 m for a second; water life by swimming in its water
let lookN = '', lookC = 0, swimT = 0, toastT = 0;
const toast = (s) => { $('y').textContent = s; $('y').className = 'on'; toastT = 4; };
function sayAhead() {
  lookN = '';
  const p = AP[0] ? '' : pickAt();
  if (lookN && lookN === sayAhead.n) { if (++lookC === 4 && discover(lookN)) toast(`✦ New discovery: ${lookN} · ${SEEN.size} of ${ALLN} known`); } else lookC = 0;
  sayAhead.n = lookN;
  if (F[CY] < -1 && bound >= 0 && (swimT += 0.25) > 5 && SHARE.L) {
    const w = SHARE.L.water.filter((n) => !SEEN.has(n));
    if (w.length && discover(w[0])) toast(`✦ New discovery: ${w[0]} · ${SEEN.size} of ${ALLN} known`);
    swimT = 0;
  }
  if (mapK > 0.1) return '';
  if (AP[0]) return '→ ' + apName + ' · ' + howFar(max(apD, 0)) + '   (T stops)';
  return p || label();
}

// ---------------------------------------------------------------- the orbits over the view
const ov = $('ov'), X2 = ov.getContext('2d'), OVL = [];
// a point of space onto the screen (into PJ); false when behind the camera
function proj(x, y, z) {
  const vx = x - CAMU[0], vy = y - CAMU[1], vz = z - CAMU[2];
  const lx = MR[0] * vx + MR[3] * vy + MR[6] * vz, ly = MR[1] * vx + MR[4] * vy + MR[7] * vz, lz = MR[2] * vx + MR[5] * vy + MR[8] * vz;
  const d = lx * UB[44] + ly * UB[45] + lz * UB[46];
  if (d <= 1e-3 * hypot(lx, ly, lz)) return false;
  PJ[0] = (0.5 + 0.5 * (lx * UB[36] + ly * UB[37] + lz * UB[38]) / (d * UB[39])) * ovW;
  PJ[1] = (0.5 - 0.5 * (lx * UB[40] + ly * UB[41] + lz * UB[42]) / (d * UB[43])) * ovH; PJ[2] = d;
  return true;
}
function ring(cx, cy, cz, r, inc, n) {
  X2.beginPath(); let pen = false;
  for (let j = 0; j <= n; j++) {
    const a = j / n * TAU;
    if (proj(cx + cos(a) * r, cy + inc * sin(a) * r, cz + sin(a) * r)) { if (pen) X2.lineTo(PJ[0], PJ[1]); else X2.moveTo(PJ[0], PJ[1]); pen = true; } else pen = false;
  }
  X2.stroke();
}
function drawOrbits(a) {
  here(); const dpr = devicePixelRatio || 1;
  X2.lineWidth = 1.2 * dpr; X2.shadowBlur = 6 * dpr; X2.font = `${11 * dpr}px ui-monospace,Consolas,monospace`;
  for (let k = 0, o = 0; k < nBody; k++, o += 16) {
    const ty = BODY[o + 4], par = BODY[o + 10];
    if (ty === 4) { X2.strokeStyle = X2.shadowColor = '#e05aa0'; X2.globalAlpha = a * 0.45; X2.setLineDash([4 * dpr, 6 * dpr]); ring(scx, scy, scz, BODY[o + 3], 0, 128); X2.setLineDash([]); continue; }
    if (par === -1) continue;
    const q = par * 16, col = ty === 2 ? PCOL[BODY[o + 6]] : ty === 1 ? SCOL[BODY[o + 6]] : '#c9c6dc';
    X2.strokeStyle = X2.shadowColor = col; X2.globalAlpha = a * (ty === 3 ? 0.4 : 0.75) * (k === bound ? 0.5 : 1);
    ring(par < 0 ? scx : BODY[q], par < 0 ? scy : BODY[q + 1], par < 0 ? scz : BODY[q + 2], BODY[o + 11], BODY[o + 14], ty === 3 ? 72 : 200);
  }
  // each body: a ring round it, its name and how far it is; the one T would travel to in gold
  X2.shadowBlur = 0;
  for (let k = 0, o = 0; k < nBody; k++, o += 16) {
    const ty = BODY[o + 4]; if (ty === 4 || (k === bound && F[CY] < BODY[o + 3])) continue;
    if (!proj(BODY[o], BODY[o + 1], BODY[o + 2])) continue;
    const r = max(BODY[o + 3] / PJ[2] * ovH * 0.5 / UB[43], 0) + 5 * dpr, sel = TGT[0] === 1 && TGT[1] === k;
    X2.globalAlpha = a * (sel ? 1 : 0.8); X2.strokeStyle = X2.fillStyle = sel ? '#ffe6a8' : ty === 2 ? PCOL[BODY[o + 6]] : '#e8e2f6';
    X2.beginPath(); X2.arc(PJ[0], PJ[1], r, 0, TAU); X2.stroke();
    if (OVL[k] && (ty !== 3 || sel || r > 9 * dpr)) X2.fillText(OVL[k], PJ[0] + r + 4 * dpr, PJ[1] + 4 * dpr);
  }
}
setInterval(() => {
  if (!ovOn) return; here();
  for (let k = 0, o = 0; k < nBody; k++, o += 16) OVL[k] = bodyName(k) + ' · ' + howFar(max(0, hypot(BODY[o] - CAMU[0], BODY[o + 1] - CAMU[1], BODY[o + 2] - CAMU[2]) - BODY[o + 3]));
}, 250);

// ---------------------------------------------------------------- the far map
// One unit is the width of a star's cell (SYS). It opens on the camera's system and draws back: the real stars
// around (any of them can be travelled to), then the galaxy they belong to, then the web of galaxies. Its galaxy
// and web are drawn from fixed hashes for now (Goals IX and X make them places).
let mapOn = false, mapK = 0, mapZ = 25, lD = 0, mD = 1, myaw = 0, mpit = 0.5, mcs = 1, msn = 0, mcp = 1, mspn = 0, sel = -1, selTxt = '';
const MN = 9, MS = new Float32Array(19 * 19 * 19 * 5), MC = new Int32Array(19 * 19 * 19 * 3), STB = new Float64Array(6), MCAM = new Float64Array(3);
let nMS = 0, mcx = 0, mcy = 0, mcz = 0;
function buildStars() {
  here(); mcx = round(CAMU[0] / SYS); mcy = round(CAMU[1] / SYS); mcz = round(CAMU[2] / SYS); nMS = 0;
  MCAM[0] = CAMU[0] / SYS - mcx; MCAM[1] = CAMU[1] / SYS - mcy; MCAM[2] = CAMU[2] / SYS - mcz;
  for (let z = -MN; z <= MN; z++) for (let y = -MN; y <= MN; y++) for (let x = -MN; x <= MN; x++) {
    starOf(mcx + x, mcy + y, mcz + z, STB, 0); if (!STB[3]) continue;
    const q = nMS * 5; MS[q] = STB[0] / SYS - mcx - MCAM[0]; MS[q + 1] = STB[1] / SYS - mcy - MCAM[1]; MS[q + 2] = STB[2] / SYS - mcz - MCAM[2]; MS[q + 3] = STB[4]; MS[q + 4] = STB[5];
    MC[nMS * 3] = mcx + x; MC[nMS * 3 + 1] = mcy + y; MC[nMS * 3 + 2] = mcz + z; nMS++;
  }
}
// the galaxy: four arms and a core, the camera's stars some way out on one arm
const GN = 6000, GP = new Float32Array(GN * 4);
for (let j = 0; j < GN; j++) {
  const h1 = lhash(j, 1, 1 << 30, 501), h2 = lhash(j, 2, 1 << 30, 502), h3 = lhash(j, 3, 1 << 30, 503), core = j < 1200;
  const r = core ? 900 * h1 * h1 : 3200 * Math.pow(h1, 0.7), th = core ? h2 * TAU : (j & 3) * PI / 2 + Math.log(1 + r / 160) * 2.3 + (h2 - 0.5) * 0.55;
  GP[j * 4] = cos(th) * r - 1650; GP[j * 4 + 1] = (h3 - 0.5) * (core ? 300 : 70) * (1 - r / 4200); GP[j * 4 + 2] = sin(th) * r + 1180; GP[j * 4 + 3] = core ? 0 : h3 < 0.12 ? 2 : 1;
}
// the web: clusters of galaxies on a jittered lattice, strung together along the shortest links
const WNODE = 140, WN = new Float32Array(WNODE * 3), WL = [], WP = new Float32Array(9000 * 3); let nWP = 0;
for (let j = 0; j < WNODE; j++) for (let c = 0; c < 3; c++) WN[j * 3 + c] = j ? (lhash(j, c, 1 << 30, 520) - 0.5) * 5e6 : 0;
for (let j = 0; j < WNODE; j++) {
  const d = []; for (let k = 0; k < WNODE; k++) if (k !== j) d.push([hypot(WN[j * 3] - WN[k * 3], WN[j * 3 + 1] - WN[k * 3 + 1], WN[j * 3 + 2] - WN[k * 3 + 2]), k]);
  d.sort((a, b) => a[0] - b[0]);
  for (let m = 0; m < 3; m++) if (d[m][1] > j || m === 0) WL.push(j, d[m][1]);
}
for (let j = 0; j < WNODE; j++) for (let s = 0; s < 16; s++, nWP++) for (let c = 0; c < 3; c++) WP[nWP * 3 + c] = WN[j * 3 + c] + (lhash(j, s * 3 + c, 1 << 30, 532) - 0.5) * 1.6e5 * lhash(j, s, 1 << 30, 533);
for (let l = 0; l < WL.length && nWP < 8900; l += 2) for (let s = 0; s < 22; s++) {
  const a = WL[l] * 3, b = WL[l + 1] * 3, f = lhash(l, s, 1 << 30, 530), sp = 7e4 * (0.3 + Math.sin(f * PI));
  for (let c = 0; c < 3; c++) WP[nWP * 3 + c] = WN[a + c] + (WN[b + c] - WN[a + c]) * f + (lhash(l, s * 3 + c, 1 << 30, 531) - 0.5) * sp;
  nWP++;
}
let mc = 1, ms = 0, mcp2 = 1, msp = 0;
function mproj(x, y, z) {
  const x1 = mc * x - ms * z, z1 = ms * x + mc * z, y1 = mcp2 * y - msp * z1, z2 = msp * y + mcp2 * z1, dep = mD + z2;
  if (dep < mD * 0.04) return false;
  const f = ovH * 0.9 / dep; PJ[0] = ovW * 0.5 + x1 * f; PJ[1] = ovH * 0.5 - y1 * f; PJ[2] = dep;
  return true;
}
const LEVELS = ['SYSTEM', 'STARS AROUND', 'GALAXY', 'COSMIC WEB'], GCOL = ['#ffe2a8', '#a9c8ff', '#ff9ad5'];
function drawMap(a) {
  const dpr = devicePixelRatio || 1, W2 = ovW, H2 = ovH;
  X2.shadowBlur = 0; X2.globalAlpha = a * 0.9; X2.fillStyle = '#05030f'; X2.fillRect(0, 0, W2, H2);
  mc = cos(myaw); ms = sin(myaw); mcp2 = cos(mpit); msp = sin(mpit);
  const aSys = a * (1 - sst(0.06, 0.8, mD)), aSt = a * (1 - sst(60, 380, mD)), aGal = a * sst(30, 500, mD) * (1 - sst(2e5, 1.4e6, mD)), aWeb = a * sst(5e4, 5e5, mD);
  // the system: its orbits, at the map's scale
  if (aSys > 0.01) {
    X2.lineWidth = dpr; X2.globalAlpha = aSys * 0.7;
    for (let k = 0, o = 0; k < nBody; k++, o += 16) {
      if (BODY[o + 10] !== 0 && BODY[o + 10] !== -2) continue;
      const r = BODY[o + 11] / SYS, ix = scx / SYS - mcx - MCAM[0], iy = scy / SYS - mcy - MCAM[1], iz = scz / SYS - mcz - MCAM[2];
      X2.strokeStyle = PCOL[BODY[o + 6]]; X2.beginPath(); let pen = false;
      for (let j = 0; j <= 96; j++) { const t = j / 96 * TAU; if (mproj(ix + cos(t) * r, iy + BODY[o + 14] * sin(t) * r, iz + sin(t) * r)) { if (pen) X2.lineTo(PJ[0], PJ[1]); else X2.moveTo(PJ[0], PJ[1]); pen = true; } else pen = false; }
      X2.stroke();
    }
  }
  // the stars around; the one nearest the middle of the map is picked
  let bs = -1, bd = 40 * dpr;
  if (aSt > 0.01) for (let j = 0; j < nMS; j++) {
    const q = j * 5; if (!mproj(MS[q], MS[q + 1], MS[q + 2])) continue;
    const s = max(1.2, min(5, 9 / PJ[2])) * dpr; X2.globalAlpha = aSt * min(1, 14 / PJ[2] + 0.35); X2.fillStyle = SCOL[MS[q + 3] | 0] || '#fff';
    X2.fillRect(PJ[0] - s / 2, PJ[1] - s / 2, s, s);
    const dd = hypot(PJ[0] - W2 / 2, PJ[1] - H2 / 2); if (dd < bd && aSt > 0.4) { bd = dd; bs = j; }
  }
  if (bs !== sel) { sel = bs; if (sel >= 0) { const c = sel * 3, x = MC[c], y = MC[c + 1], z = MC[c + 2], here0 = x === sysX && y === sysY && z === sysZ; selTxt = (x || y || z ? nameOf(x, y, z, 9) : 'The home sun') + ', ' + KIND[MS[sel * 5 + 4]] + (here0 ? ' · this system' : ' · ' + howFar(hypot(MS[sel * 5], MS[sel * 5 + 1], MS[sel * 5 + 2]) * SYS) + ' · click to travel'); } }
  // the galaxy, then the web
  if (aGal > 0.01) for (let j = 0; j < GN; j++) {
    if (!mproj(GP[j * 4], GP[j * 4 + 1], GP[j * 4 + 2])) continue;
    X2.globalAlpha = aGal * (GP[j * 4 + 3] ? 0.55 : 0.8); X2.fillStyle = GCOL[GP[j * 4 + 3]]; X2.fillRect(PJ[0], PJ[1], 1.4 * dpr, 1.4 * dpr);
  }
  if (aWeb > 0.01) {
    X2.globalAlpha = aWeb * 0.12; X2.strokeStyle = '#b9a2ff'; X2.lineWidth = dpr; X2.beginPath();
    for (let l = 0; l < WL.length; l += 2) { if (!mproj(WN[WL[l] * 3], WN[WL[l] * 3 + 1], WN[WL[l] * 3 + 2])) continue; const x0 = PJ[0], y0 = PJ[1]; if (!mproj(WN[WL[l + 1] * 3], WN[WL[l + 1] * 3 + 1], WN[WL[l + 1] * 3 + 2])) continue; X2.moveTo(x0, y0); X2.lineTo(PJ[0], PJ[1]); }
    X2.stroke(); X2.fillStyle = '#d8ccff';
    for (let j = 0; j < nWP; j++) { if (!mproj(WP[j * 3], WP[j * 3 + 1], WP[j * 3 + 2])) continue; X2.globalAlpha = aWeb * 0.6; X2.fillRect(PJ[0], PJ[1], 1.3 * dpr, 1.3 * dpr); }
  }
  // you are here; what is picked; the scale; the keys
  X2.globalAlpha = a; X2.strokeStyle = '#ffe6a8'; X2.lineWidth = 1.5 * dpr;
  X2.beginPath(); X2.arc(W2 / 2, H2 / 2, 7 * dpr, 0, TAU); X2.stroke();
  X2.font = `${12 * dpr}px ui-monospace,Consolas,monospace`; X2.textAlign = 'center'; X2.fillStyle = '#f6efff';
  if (sel >= 0 && aSt > 0.4 && mproj(MS[sel * 5], MS[sel * 5 + 1], MS[sel * 5 + 2])) {
    const s = 10 * dpr; X2.strokeStyle = '#ffe6a8'; X2.strokeRect(PJ[0] - s, PJ[1] - s, 2 * s, 2 * s); X2.fillText(selTxt, PJ[0], PJ[1] - s - 6 * dpr);
  }
  const lv = mD < 1.5 ? 0 : mD < 600 ? 1 : mD < 3e5 ? 2 : 3;
  for (let k = 0; k < 4; k++) { X2.globalAlpha = a * (k === lv ? 1 : 0.35); X2.fillText(LEVELS[k], W2 / 2 + (k - 1.5) * 150 * dpr, 34 * dpr); }
  X2.globalAlpha = a * 0.7; X2.fillText('mouse turns · wheel or W S zoom · click or Enter travels to the picked star · N closes', W2 / 2, H2 - 24 * dpr);
  X2.textAlign = 'start';
}
function openMap() { if (mapOn) return; buildStars(); mapOn = true; release(); if (mapK < 0.05) { lD = Math.log(0.05); myaw = F[YAW]; mpit = 0.45; } mapZ = 30; sel = -1; }
function closeMap() { mapOn = false; mapIn = mapOut = mapL = mapR = 0; }
function mapGo() {
  if (sel < 0) return;
  const c = sel * 3; AP[0] = 2; AP[1] = MC[c]; AP[2] = MC[c + 1]; AP[3] = MC[c + 2]; apName = selTxt.split(' · ')[0]; apS = 0;
  closeMap();
}

// ---------------------------------------------------------------- once a frame
function navPre(dt) {
  if (document.pointerLockElement !== canvas) mB = mZ = 0;
  if ((toastT -= dt) < 0 && toastT > -1) $('y').className = '';
  // the map opens and closes smoothly, drawing back from the view and closing in on it again
  mapK += ((mapOn ? 1 : 0) - mapK) * (1 - Math.exp(-dt * 3.5)); if (!mapOn && mapK < 0.003) mapK = 0;
  if (mapOn || mapK > 0) {
    myaw += mdx * 0.004 + (mapR - mapL) * dt * 1.2; mpit = clamp(mpit + mdy * 0.004, -1.45, 1.45); mdx = mdy = 0;
    mapZ = clamp(mapZ * Math.exp((mapOut - mapIn) * dt * 2.2), 0.02, 9e6);
    lD += ((mapOn ? Math.log(mapZ) : Math.log(0.04)) - lD) * (1 - Math.exp(-dt * 2.6)); mD = Math.exp(lD);
  }
  // fast travel streaks the view and widens it a little; the close-up narrows it
  const kk = 1 - Math.exp(-dt * 5);
  apBlur += ((AP[0] ? clamp((Math.log10(apS + 1) - 2.2) / 4, 0, 0.85) : 0) - apBlur) * kk;
  UB[63] = max(apBlur, mapK * 0.25 + Math.sin(PI * mapK) * 0.3);
  TANH += ((mZ ? 0.15 : 0.6 + 0.22 * apBlur) - TANH) * (1 - Math.exp(-dt * 7));
}
function navPost(dt) {
  grab(dt);
  ovA += ((ovOn ? 1 : 0) - ovA) * (1 - Math.exp(-dt * 6)); if (!ovOn && ovA < 0.01) ovA = 0;
  if (!ovA && !mapK) { if (drew) { X2.clearRect(0, 0, ovW, ovH); drew = false; } return; }
  const w = (innerWidth * (devicePixelRatio || 1)) | 0, h = (innerHeight * (devicePixelRatio || 1)) | 0;
  if (ov.width !== w || ov.height !== h) { ov.width = w; ov.height = h; }
  ovW = w; ovH = h; X2.clearRect(0, 0, w, h); drew = true;
  if (ovA * (1 - mapK) > 0.01) drawOrbits(ovA * (1 - mapK));
  if (mapK > 0.01) drawMap(mapK);
  X2.globalAlpha = 1;
}
var NAV = 1;
