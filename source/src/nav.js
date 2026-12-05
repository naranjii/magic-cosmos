// ============================================================================
// getting about: what the middle of the view rests on, fast travel, the orbits drawn over the view, the far map
// ============================================================================
//   left button   four times faster              right button   close-up (the view narrows)
//   T             travel to what the middle of the view rests on: a place on the ground, a planet, a moon, a star
//   O             the orbits of the system drawn over the view, where they really are
//   N             the far map: from the system out to the cosmic web; pick a star there and travel to it
//   L             the logbook: every place travelled to, marked or where something was discovered, to go back to
//   K             marks the place the camera is at in the logbook
//   F             scans what the middle of the view rests on (a kind not yet known is known at once, if near enough)
//   X             full stop          G   down to the ground below          C   close-up held on or let go
//   P             hides everything written over the view          wheel   flies slower or faster (1/64 to 64 times)
//   Z or Ctrl     held: creeps, a sixteenth of the speed, to come to rest at something
// Runs after main.js (its top level runs once main.js has set everything up and before the first frame).
var mB = 0, mZ = 0, THR = 1, zLock = 0;
const AP = new Float64Array(4), APS = new Float64Array(6), APS2 = new Float64Array(16), PJ = new Float64Array(3), PH = new Float64Array(4);
let apS = 0, apB = -1, apSys = '', apName = '', apD = 0, apD0 = 0, apBlur = 0, shk = false, ovOn = false, ovA = 0, ovW = 1, ovH = 1, drew = false;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sysKey = () => sysX + ',' + sysY + ',' + sysZ;
const bodyName = (k) => { const o = k * 16, ty = BODY[o + 4], home = !sysX && !sysY && !sysZ; return ty === 1 ? (home ? 'The sun' : nameOf(sysX, sysY, sysZ, 9)) : ty === 3 ? moonName(k) : ty === 6 ? cometName(k) : ty === 7 ? nameOf(sysX, sysY, sysZ, 20 + k) + ', rogue world' : ty === 8 ? ruinName(k) : ty === 9 ? wreckName(k) : ty === 10 ? wormName(k) : home && k === 1 ? 'Home' : nameOf(sysX, sysY, sysZ, 20 + k); };

// ---------------------------------------------------------------- input
canvas.addEventListener('mousedown', (e) => {
  if (document.pointerLockElement !== canvas || menu) return;
  if (mapOn) { if (e.button === 0) mapGo(); return; }
  if (e.button === 0) mB = 1; else if (e.button === 2) mZ = 1;
});
addEventListener('mouseup', (e) => { if (e.button === 0) mB = 0; else if (e.button === 2) mZ = zLock; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => {
  if (mapOn) mapZ = clamp(mapZ * Math.exp(e.deltaY * 0.0015), 0.02, 6e7);
  else if (!menu) { THR = clamp(THR * Math.exp(-e.deltaY * 0.0012), 1 / 64, 64); toast('Speed × ' + (THR < 1 ? THR.toFixed(2) : THR.toFixed(1)) + (THR > 1.02 || THR < 0.98 ? ' · Z or Ctrl creeps' : '')); }
}, { passive: true });
$('v').addEventListener('click', (e) => {
  const t = e.target.closest('[data-t]'), v = e.target.closest('[data-v]'), b = e.target.closest('[data-b]');
  if (t) svTab = +t.dataset.t; if (v) svV = +v.dataset.v; if (b) { svB = +b.dataset.b; svV++; }
});
let mapIn = 0, mapOut = 0, mapL = 0, mapR = 0, mapF = 0;
// the map's middle, from the camera, in star cells: where it is (0-2, eased) and where it is going (3-5)
const MPV = new Float64Array(6);
// keys for this file; true when the key is taken
function navKey(e, v) {
  const c = e.code;
  if (mapOn) {
    if (c === 'KeyW') { mapIn = v; return true; } if (c === 'KeyS') { mapOut = v; return true; }
    if (c === 'KeyA') { mapL = v; return true; } if (c === 'KeyD') { mapR = v; return true; }
    if (c === 'ShiftLeft' || c === 'ShiftRight') { mapF = v; return true; }
    // E: the map turns about what is picked from now on (so what lies round it can be lined up); Q: about you again
    if (c === 'KeyE') { if (v && sel >= 0) { const A = selM === 4 ? MNB : selM === 0 ? MS : selM === 1 ? GP : selM === 2 ? WG : GWP, q = sel * (selM === 4 || selM === 2 ? 6 : selM === 0 ? 5 : 4); MPV[3] = A[q]; MPV[4] = A[q + 1]; MPV[5] = A[q + 2]; } return true; }
    if (c === 'KeyQ') { if (v) MPV[3] = MPV[4] = MPV[5] = 0; return true; }
    if (v && (c === 'Enter' || c === 'Space')) { mapGo(); return true; }
    if (v && c === 'KeyN') { closeMap(); return true; }
    return false;
  }
  if (v && AP[0] && /^Key[WASDQE]$/.test(c)) AP[0] = 0; // steering takes over again
  if (!v || e.repeat) return false;
  if (c === 'KeyL') { lbOn = !lbOn; lbSel = 0; logShow(); return true; }
  if (c === 'KeyK') { logMark('m', 'Mark ' + (LOG.reduce((a, e) => max(a, e.c === 'm' ? parseInt(e.n.slice(5)) : 0), 0) + 1)); toast('◆ Marked in the logbook: ' + LOG[0].n); return true; }
  if (lbOn && (c === 'ArrowUp' || c === 'ArrowDown')) { lbSel = clamp(lbSel + (c === 'ArrowUp' ? -1 : 1), 0, max(logList().length - 1, 0)); logShow(); return true; }
  if (lbOn && (c === 'ArrowLeft' || c === 'ArrowRight')) { lbF = (lbF + (c === 'ArrowLeft' ? 3 : 1)) % 4; lbSel = 0; logShow(); return true; }
  if (lbOn && (c === 'Enter' || c === 'KeyT')) { const l = logList(); if (l.length) logGo(l[lbSel]); lbOn = false; logShow(); return true; }
  if (c === 'KeyT') { travel(); return true; }
  if (c === 'KeyF') { scanAt(); return true; }
  if (c === 'KeyX') { AP[0] = 0; F[VX] = F[VY] = F[VZ] = 0; toast('Full stop'); return true; }
  if (c === 'KeyG') {
    if (bound < 0) toast('No ground below: come nearer to a planet');
    else if (F[CY] < 60) toast('Already down');
    else { AP[0] = 3; AP[1] = F[CX]; AP[2] = F[CZ]; apName = 'the ground below'; apB = bound; apS = 0; apD0 = 0; }
    return true;
  }
  if (c === 'KeyP') { body.classList.toggle('ph'); return true; }
  if (c === 'KeyC' && !surv) { zLock ^= 1; mZ = zLock; return true; }
  if (c === 'KeyO') { ovOn = !ovOn; return true; }
  if (c === 'KeyN') { openMap(); return true; }
  if (surv && c === 'Tab') { e.preventDefault(); svTab = (svTab + (e.shiftKey ? 4 : 1)) % 5; return true; }
  if (surv && svTab === 4 && !lbOn && /^Arrow/.test(c)) { if (c === 'ArrowLeft') svV--; else if (c === 'ArrowRight') svV++; else svB += c === 'ArrowUp' ? -1 : 1; return true; }
  if (surv && c === 'KeyV') { svDet ^= 1; return true; }
  if (surv && c === 'KeyC') { svFold ^= 1; return true; }
  return false;
}

// ---------------------------------------------------------------- fast travel
function travel() {
  if (AP[0]) { AP[0] = 0; return; }
  here();
  if (PH[0] && PH[3] > 40 && bound >= 0) { AP[0] = 3; AP[1] = PH[1]; AP[2] = PH[2]; apName = phName; apB = bound; }
  else if (TGT[0]) { AP.set(TGT); apName = tgtName; apSys = sysKey(); }
  else return;
  apS = 0; apD0 = 0;
}
// the shake of fast travel can be switched off in the menu (kept in the browser)
let shakeOn = (() => { try { return localStorage.cosmosShake !== '0'; } catch { return true; } })();
{
  const b = $('sk').querySelectorAll('button'), set = (v) => { shakeOn = v; keep('cosmosShake', v ? 1 : 0); b[0].className = v ? 'on' : ''; b[1].className = v ? '' : 'on'; };
  b[0].onclick = () => set(true); b[1].onclick = () => set(false); set(shakeOn);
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
      const o = AP[1] * 16; X = BODY[o]; Y = BODY[o + 1]; Z = BODY[o + 2]; R = BODY[o + 3]; stop = BODY[o + 4] === 1 ? R * 25 : BODY[o + 4] === 6 ? R * 60 : BODY[o + 4] > 8 ? R * 4 : R * 1.35; if (BODY[o + 4] === 6) arr = stop * 0.3;
    } else if (k === 2) {
      starOf(AP[1], AP[2], AP[3], APS, 0); X = APS[0]; Y = APS[1]; Z = APS[2]; R = APS[3];
      if (!R) { AP[0] = 0; return false; }
      stop = max(R * 40, 2e6);
    } else if (k === 5) {
      // a nebula: stop where all of it is in view
      nebOf(AP[1], AP[2], AP[3], APS2); if (APS2[4] < 0) { AP[0] = 0; return false; }
      X = APS2[0] * SYS; Y = APS2[1] * SYS; Z = APS2[2] * SYS; stop = 1.7 * APS2[3] * SYS;
    } else if (k === 6) {
      // the black hole at a galaxy's heart: stop where its disc of hot gas fills the view
      galaxyOf(AP[1], AP[2], AP[3], APS2); if (!APS2[4]) { AP[0] = 0; return false; }
      X = APS2[0] * SYS; Y = APS2[1] * SYS; Z = APS2[2] * SYS; stop = 0.004 * APS2[3] * SYS / 2.6 * 34;
    } else {
      // a galaxy: stop where all of it fills the view
      galaxyOf(AP[1], AP[2], AP[3], APS2); if (!APS2[4]) { AP[0] = 0; return false; }
      X = APS2[0] * SYS; Y = APS2[1] * SYS; Z = APS2[2] * SYS; stop = 2.2 * APS2[3] * SYS;
    }
    arr = max(arr, stop * 0.01);
    here(); const vx = X - CAMU[0], vy = Y - CAMU[1], vz = Z - CAMU[2];
    d = hypot(vx, vy, vz) - stop;
    lx = MR[0] * vx + MR[3] * vy + MR[6] * vz; ly = MR[1] * vx + MR[4] * vy + MR[7] * vz; lz = MR[2] * vx + MR[5] * vy + MR[8] * vz;
  }
  apD = d; if (!apD0 || d > apD0) apD0 = max(d, 1);
  const l = hypot(lx, ly, lz) || 1; lx /= l; ly /= l; lz /= l;
  if (d < arr) { const nx = logArrive(k); AP[0] = 0; const s = k === 3 || k === 1 ? apS * 0.05 : 0; F[VX] = lx * s; F[VY] = ly * s; F[VZ] = lz * s; if (nx) logGo(nx); return false; }
  // (out in free space, on the way to a star or a galaxy, nothing holds it back but the distance left)
  const vt = bound < 0 && k > 1 ? d * 1.8 : min(d * 1.8, max(F[NEARB], 30) * 9);
  apS = vt > apS ? apS + (vt - apS) * (1 - Math.exp(-dt * 1.5)) : vt;
  F[VX] = lx * apS; F[VY] = ly * apS; F[VZ] = lz * apS;
  // it turns to look where it goes
  const kk = 1 - Math.exp(-dt * 2.5); let dy = atan2(lx, -lz) - F[YAW]; dy -= TAU * round(dy / TAU);
  F[YAW] += dy * kk; F[PIT] += (clamp(Math.asin(clamp(ly, -1, 1)), -1.5, 1.5) - F[PIT]) * kk;
  return true;
}

// ---------------------------------------------------------------- the logbook (L)
// Every place travelled to is written down, newest first, and kept in the browser: its name, how far from home it is,
// and what travel needs to go back (a place on a planet or a body of a system is gone back to by way of its star).
// Up and down pick one, Enter or T travels there, L closes. K marks where the camera is; a discovery is written down
// with where it was made. Left and right show all of it, or only the places, the marks or the discoveries.
const LOG = (() => { try { return JSON.parse(localStorage.cosmosLog || '[]'); } catch { return []; } })();
let lbOn = false, lbSel = 0, lbNext = null, lbF = 0;
const LBF = ['All', 'Places', 'Marks', 'Discoveries'], LBC = [0, undefined, 'm', 'd'];
const logList = () => lbF ? LOG.filter((e) => e.c === LBC[lbF]) : LOG;
// writes e down (at the top; an older entry of the same name goes), with the time
function logPut(e) {
  const i = LOG.findIndex((x) => x.n === e.n); if (i >= 0) LOG.splice(i, 1);
  e.t = Date.now(); LOG.unshift(e); if (LOG.length > 120) LOG.length = 120;
  try { localStorage.cosmosLog = JSON.stringify(LOG); } catch { }
  if (lbOn) logShow();
}
// writes down where the camera is, as a mark (c: 'm') or a discovery ('d'): low over a planet the spot on its ground,
// else the body of this system nearest to it
function logMark(c, name) {
  here(); let b = bound, k;
  if (bound >= 0 && F[CY] < 0.3 * RB()) k = [3, F[CX], F[CZ], 0];
  else {
    let bd = 1e30;
    for (let i = 0, o = 0; i < nBody; i++, o += 16) if (BODY[o + 4] !== 4) { const d = hypot(CAMU[0] - BODY[o], CAMU[1] - BODY[o + 1], CAMU[2] - BODY[o + 2]) - BODY[o + 3]; if (d < bd) { bd = d; b = i; } }
    k = [1, b, 0, 0];
  }
  logPut({ n: name + (k[0] === 3 ? ' on ' : ' near ') + bodyName(b), c, k, s: sysKey(), b, d: hypot(CAMU[0], CAMU[1], CAMU[2]) });
}
// on arriving with travel of kind k: writes it down; the second leg of a way back, if this was the first
function logArrive(k) {
  if (lbNext && k === 2) { const e = lbNext; lbNext = null; return e; }
  lbNext = null; here();
  const n = k === 3 && !apName.includes(' on ') ? apName.replace(/^t/, 'T') + ' on ' + bodyName(bound) : apName;
  logPut({ n, k: Array.from(AP), s: sysKey(), b: k === 3 ? bound : AP[1], d: hypot(CAMU[0], CAMU[1], CAMU[2]) });
  return null;
}
function logGo(e) {
  AP.set(e.k); apName = e.n; apSys = e.s; apB = e.b; apS = 0; apD0 = 0;
  if ((e.k[0] === 1 || e.k[0] === 3) && sysKey() !== e.s) { const c = e.s.split(',').map(Number); AP[0] = 2; AP[1] = c[0]; AP[2] = c[1]; AP[3] = c[2]; lbNext = e; }
  else if (e.k[0] === 3 && bound !== e.b) { AP[0] = 1; AP[1] = e.b; lbNext = null; }
}
function logShow() {
  const el = $('lb');
  if (!lbOn) { el.textContent = ''; return; }
  const l = logList(), ago = (t) => { const m = (Date.now() - t) / 6e4; return m < 1 ? 'just now' : m < 60 ? (m | 0) + ' min ago' : m < 1440 ? (m / 60 | 0) + ' h ago' : (m / 1440 | 0) + ' d ago'; };
  el.innerHTML = '<b>Logbook</b><small>↑ ↓ pick · Enter travels · K marks · L closes</small><nav>' + LBF.map((f, i) => `<i${i === lbF ? ' class=on' : ''}>${f}</i>`).join('') + '</nav>' + (l.length
    ? '<ol>' + l.map((e, i) => `<li${i === lbSel ? ' class=on' : ''}>${e.c === 'm' ? '◆ ' : e.c === 'd' ? '✦ ' : ''}${e.n}<small>${e.s === '0,0,0' ? 'in the home system' : howFar(e.d) + ' from home'}${e.t ? ' · ' + ago(e.t) : ''}</small></li>`).join('') + '</ol>'
    : '<p>Nothing here yet. Travel somewhere with T, mark a place with K, or hold the view on something unknown.</p>');
  el.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
}

// ---------------------------------------------------------------- what the middle of the view rests on
// Twice a second the near plant field and the animals (baked on the GPU, see W_BAKE) are read back; a ray from the
// camera is then tested against the ground and against an upright cylinder round each plant, rock and house and a
// ball round each animal.
const rbF = device.createBuffer({ size: 262144, usage: BU.MAP_READ | BU.COPY_DST }), rbB = device.createBuffer({ size: 131072, usage: BU.MAP_READ | BU.COPY_DST });
const PF = new Float32Array(65536), PB = new Float32Array(32768), PK = new Float64Array(5);
let pkBusy = false, pkT = 0, phName = '', pkN = '', pkC = -1, pkD = 0, pkDo = 0, pkX = 0, pkZ = 0;
// how far off a thing on the ground can be told for what it is: further with the close-up
const scanR = () => mZ ? 900 : 350;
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
const CLSI = ['🌳', '🌿', '🍄', '💎', '🏠', '🏠', '🐾', '☺', '🏚', '☗', '⚔', '♜'], CLSN = ['tree', 'bush', 'fungus', 'mineral', 'building', 'building', 'animal', 'being', 'ruin', 'grave', 'battle stone', 'monument'], DOING = ['', ' · grazing', ' · hunting', ' · fleeing', ' · eating'];
function pickAt() {
  PH[0] = 0; pkC = -1;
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
      const s = kind | 0, f = s * 16, fg = (PF[q + 2] / 8) | 0, sc = (PF[q + 2] - 8 * fg) * (1 - sst(0.8, 1, hypot(i - 63.5, j - 63.5) / 64)), rad = fg > 1 ? (fg > 2 ? 1.3 : 0.7) : max(FLORA[f + 3] * 0.8, FLORA[f + 2]) * sc + 0.3;
      const ex = ox + dx * tc - px, ez = oz + dz * tc - pz, d2 = ex * ex + ez * ez; if (d2 > rad * rad) continue;
      const w = sqrt(rad * rad - d2) / hl, y1 = ry(tc - w), y2 = ry(tc + w), base = PF[q] - 0.3;
      if (max(y1, y2) < base || min(y1, y2) > base + (fg > 1 ? (fg > 3 ? 9.6 : fg > 2 ? 6.5 : 1.6) : FLORA[f + 1] * sc * (fg ? 0.7 : 1)) + 0.3) continue;
      const te = max(tc - w, 0); if (te < best) { best = te; bn = fg > 3 ? 'monument' : fg > 2 ? 'battle stone' : fg > 1 ? 'grave' : fg ? 'ruined ' + FLNAME[s] : FLNAME[s]; bc = fg ? 7 + fg : FLCLS[s] > 3 ? 4 : FLCLS[s]; pkX = cx; pkZ = cz; }
    }
  }
  if (PK[4] && PK[2] === bound) {
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
      const q = (j * 128 + i * 2) * 4, kind = PB[q + 1]; if (kind < 0) continue;
      const s = kind | 0, f = s * 16, sc = PB[q + 2], r = max(BEASTS[f] * sc * 0.6, 0.5);
      const ex = PB[q + 4] - ox, ez = PB[q + 5] - oz, hd = ex * ex + ez * ez, ey = PB[q] + (BEASTS[f + 2] + BEASTS[f + 1]) * sc - hd * iR - oy;
      const tc = ex * dx + ey * dy + ez * dz, d2 = hd + ey * ey - tc * tc;
      if (tc > 0 && tc < best && d2 < r * r) { best = tc - sqrt(r * r - d2); bn = BNAME[s]; bc = 6; doing = PB[q + 3] | 0; if (s === 5 && SHARE.folk.length) { bc = 7; pkX = (floor(PK[0] / 40) - 16 + (i >> 1)) * 4 + (i & 1) + 2 * (j & 1); pkZ = floor(PK[1] / 40) - 16 + (j >> 1); } }
    }
  }
  if (best >= 1e9) return '';
  PH[0] = 1; PH[1] = ox + dx * best; PH[2] = oz + dz * best; PH[3] = best;
  if (bc < 0) { phName = water ? 'the water' : 'this place'; return (water ? '🌊 water' : '⛰ ground · ' + (max(landH(PH[1], PH[2]), 0) | 0) + ' m above the sea') + ' · ' + howFar(best); }
  phName = bn; lookN = best < scanR() ? bn : ''; pkN = bn; pkC = bc; pkD = best; pkDo = doing;
  if (bc > 7) { lookN = ''; return CLSI[bc] + ' ' + (bc === 9 && relic() && RL.p ? 'grave of ' + RL.p.n : bc === 11 && relic() && RL.m ? 'monument to ' + RL.m.nm : bn) + ' · ' + howFar(best); }
  if (bc === 7) { lookN = ''; return houseBeing() ? `☺ ${HB.p.n} of ${HB.T.name}, ${SAGA.now - HB.p.b < 14 ? 'a child' : HB.p.tr} · ${howFar(best)}` : `☺ one of the ${bn} · ${howFar(best)}`; }
  return CLSI[bc] + ' ' + (SEEN.has(bn) ? bn + (bc === 6 ? DOING[doing] : '') : 'unknown ' + CLSN[bc] + (best < scanR() ? ' · hold the view on it, or F' : mZ ? ' · come closer' : ' · come closer, or look closer (right button)')) + ' · ' + howFar(best);
}
// F: what the view rests on is scanned at once
function scanAt() {
  if (pkC > 7) toast(pkC === 9 && relic() && RL.p ? `Here lies ${RL.p.n} of ${RL.T.name}` : pkC === 11 && relic() && RL.m ? `Raised for ${RL.m.nm}, “${RL.m.g}”` : pkN[0].toUpperCase() + pkN.slice(1));
  else if (pkC === 7) toast(houseBeing() ? `${HB.p.n}: ${mood(HB.T, HB.p)}` : 'A being');
  else if (pkC >= 0 && pkN) {
    if (pkD > scanR()) toast('Too far to scan: come closer, or look closer (right button)');
    else if (discover(pkN)) { toast(`✦ New discovery: ${pkN} · ${SEEN.size} of ${ALLN} known`); logMark('d', pkN[0].toUpperCase() + pkN.slice(1)); }
    else toast('Scanned: ' + pkN);
  } else if (TGT[0]) toast('Scanned: ' + tgtName);
  else toast('Nothing in the middle of the view to scan');
  cardT = 12;
}
// The card over the name at the foot of the view: what the middle of the view rests on and its measures. It shows
// for a while after a scan (F), and whenever the view is held on something.
let cardT = 0, cardS = '', cardN = 0;
const STK = ['5 800 K, yellow', '22 000 K, blue', '3 400 K, red', '12 000 K, white'];
function card() {
  if ((cardN = (cardN + 1) % 10)) return; // (six times a second is enough)
  const rows = []; let title = '', sub = '';
  const row = (k, v) => rows.push(`<dt>${k}</dt><dd>${v}</dd>`);
  if (pkC >= 0 && PH[0] && !AP[0]) {
    const n = pkN, known = SEEN.has(n), l = LOOK[n], b = BEAST[n];
    title = known ? n : 'Unknown ' + CLSN[pkC]; sub = CLSN[pkC] + ' · ' + howFar(pkD);
    if (pkC > 7) {
      // what was: a ruin, a grave, a battle stone
      title = n[0].toUpperCase() + n.slice(1);
      if (relic()) {
        const T = RL.T, p = RL.p, w = RL.w, now = SAGA.now, dead = T.P.filter((x) => x.d).length;
        if (pkC === 8) { sub = `of ${T.name} · ${howFar(pkD)}`; row('Built by', 'the ' + T.C.f.name); row('Stood', `${T.ruin.y - T.founded} years`); row('Empty', `${now - T.ruin.y} years: left ${T.ruin.s}`); row('Its people', `${T.left} walked away, ${dead} lie in its graves`); row('Its story', 'I, then the Chronicle tab'); }
        else if (pkC === 9 && p) { title = p.n; sub = `a grave at ${T.name} · ${howFar(pkD)}`; row('Was', `${p.d - p.b < 14 ? 'a child' : an(p.tr)} of clan ${p.clan}`); row('Lived', `${p.d - p.b} years`); row('Died', `${now - p.d} years ago, ${diedOf(T.C, p)}`); if (p.ch.length) row('Left', `${p.ch.length} ${p.ch.length > 1 ? 'children' : 'child'}`); }
        else if (pkC === 11) {
          const m = RL.m; sub = `at ${T.name} · ${howFar(pkD)}`; row('Raised by', 'the ' + T.C.f.name);
          if (m && RL.own) { const q = T.P[m.by]; title = 'Monument to ' + m.nm; row('Remembers', `${m.nm} (“${m.g}”): ${m.s}`); row('Made here', `${now - m.y} years ago, by ${q.n}, ${an(q.tr)} of clan ${q.clan}`); row('Its maker', q.d ? `died ${now - q.d} years ago, ${diedOf(T.C, q)}` : T.ruin ? 'walked away with the others' : `lives here still, ${now - q.b} years old`); }
          else if (m) { title = 'Monument to ' + m.nm; row('Remembers', `${m.nm} (“${m.g}”): ${m.item}`); row('Made', `${now - m.y} years ago at ${m.town}, by ${m.by}`); row('The work', m.fate); }
          else row('Remembers', 'something no one now can name');
        }
        else {
          if (pkC === 9) title = 'A stone for one who fell';
          sub = `near ${T.name} · ${howFar(pkD)}`;
          if (w) { row('Marks', `the fighting at ${w.at}, ${now - w.y} years ago`); row('What happened', truth(w)); const f = T.P.filter((x) => x.why === w).length; if (f) row('Of ' + T.name, `${f} fell`); }
          else row('Marks', 'a fight no chronicle remembers');
        }
      }
    } else if (pkC === 7) { title = 'One of the ' + n; if (houseBeing()) { const p = HB.p, a = SAGA.now - p.b; title = p.n; sub = `of clan ${p.clan} · ${HB.T.name} · ${howFar(pkD)}`; row('Is', `${a < 14 ? 'a child' : an(p.tr)}, ${a} years`); row('Now', HB.now); row('Feels', mood(HB.T, p)); if (p.sp >= 0) row('Wed to', HB.T.P[p.sp].n); row('Life', 'I, then the Chronicle tab'); } }
    else if (!known) row('Scan', pkD < scanR() ? 'press F' : 'out of range');
    else if (b) {
      const k = BNAME.indexOf(n), p = k >= 0 ? POP[k] : 1;
      row('Eats', ['plants', 'other animals', 'anything'][DIET[n] || 0]); row('Size', b[0] + ' m long'); row('Herd', 'up to ' + b[15]); row('Speed', b[16] + ' m/s');
      row('Numbers', p > 1.15 ? 'many now' : p < 0.85 ? 'few now' : 'steady'); if (pkDo) row('Now', DOING[pkDo].slice(3));
    } else if (l) {
      row('Height', l[1] + ' m'); row('Grows', l[11] + '–' + l[12] + ' m up'); if (l[7]) row('Light', 'glows'); if (l[14]) row('Cold', 'frost-hardy');
    } else if (pkC === 4 && SHARE.folk) {
      const f = SHARE.folk.find((x) => n.includes(x.name.replace(/s$/, ''))) || SHARE.folk[0];
      if (f) { row('Built by', 'the ' + f.name); row('Their way', f.what); row('Their towns', TOWNW[f.name]); }
      if (houseBeing()) { const p = HB.p, a = SAGA.now - p.b; row('Town', HB.T.name); row('Home of', `${p.n} of clan ${p.clan}, ${a < 14 ? 'a child' : p.tr}, ${a}`); row('Now', HB.now); row('Feels', mood(HB.T, p)); row('Life', 'I, then the Chronicle tab'); }
    }
    if (known && bound >= 0 && (b || l)) { const cs = saga(bound).cult; if (cs.length) row('Called', cs.map((C) => { const c = called(C, n); return `“${c.w}”${c.g ? ' (' + c.g + ')' : ''} by the ${C.f.name}`; }).join('<br>')); }
    if (known && (b || l)) row('Yields', yieldOf(n));
  } else if (TGT[0] === 1 && !AP[0]) {
    const i = TGT[1], o = i * 16, ty = BODY[o + 4], R = BODY[o + 3], pal = BODY[o + 6];
    title = tgtName.split(', ')[0]; here(); sub = howFar(max(hypot(CAMU[0] - BODY[o], CAMU[1] - BODY[o + 1], CAMU[2] - BODY[o + 2]) - R, 0));
    if (ty === 1) {
      let np = 0; for (let j = 0; j < nBody; j++) if (BODY[j * 16 + 4] === 2) np++;
      row('Kind', BODY[o + 7] === 2 ? 'pulsar' : BODY[o + 7] === 3 ? 'white dwarf, feeding on its twin' : KIND[sysT] === 'twin suns' ? 'one of twin suns' : KIND[sysT]); row('Radius', howFar(R)); row('Surface', STK[pal]); row('Worlds', np || 'none');
    } else if (ty === 2) {
      let nm = 0; for (let j = 0; j < nBody; j++) if (BODY[j * 16 + 4] === 3 && BODY[j * 16 + 10] === i) nm++;
      const sea = BODY[o + 9], ice = BODY[o + 15], v = VOLC[i];
      row('Kind', WORLD[pal]); row('Radius', howFar(R)); row(pal === 4 ? 'Lava' : 'Water', sea > 0.6 ? 'an ocean, few islands' : sea > 0.26 ? 'seas and lakes' : 'a few lakes');
      row('Ice', ice > 0.995 ? 'frozen all over' : ice > 0.12 ? 'wide polar caps' : 'small polar caps'); row('Volcanoes', v > 0.6 ? 'many' : v > 0 ? 'some' : 'none');
      row('Moons', nm || 'none'); if (BODY[o + 7]) row('Rings', 'yes'); if (ISLE[i]) row('Sky', 'islands adrift over its sea');
      if (pal !== 4 && (BODY[o + 5] * 0.618) % 1 < 0.45) row('Field', 'strong: auroras at the poles');
    } else if (ty === 3) { row('Kind', MOONK[pal]); row('Radius', howFar(R)); row('Circles', bodyName(BODY[o + 10])); if (BODY[o + 7]) row('Rings', 'yes'); }
    else if (ty === 6) { row('Kind', BODY[o + 7] ? 'comet, broken up by its star' : 'comet'); row('Orbit', (TAU / abs(BODY[o + 13]) / 60).toFixed(0) + ' min, stretched ' + (BODY[o + 8] * 100 | 0) + '%'); row('Tails', CV[i * 4 + 3] > 0.05 ? 'out: near its star' : 'asleep: far from its star'); }
    else if (ty === 7) { row('Kind', 'rogue world: no sun'); row('Radius', howFar(R)); }
    else if (ty === 8) { row('Kind', ['ringworld, broken', 'shell round a star, unfinished', 'row of beacons'][pal]); row('Size', howFar(R * 2)); row('Built by', 'unknown, long gone'); }
    else if (ty === 9) { row('Kind', 'derelict ship'); row('Length', howFar(R * 2)); row('Crew', 'none'); }
    else if (ty === 10) { row('Kind', 'wormhole'); row('Leads to', wormName(i).slice(12)); row('Mouth', howFar(R * 2) + ' wide'); }
  } else if (TGT[0] > 1 && !AP[0]) { title = tgtName.split(', ')[0]; sub = tgtName.split(', ')[1] || ''; }
  const s = title ? `<b>${title}</b><small>${sub}</small><dl>${rows.join('')}</dl>` : '';
  if (s !== cardS) { cardS = s; $('hc').innerHTML = s; }
}
// a kind is discovered by looking at one from within reach for a second; water life by swimming in its water
let lookN = '', lookC = 0, swimT = 0, toastT = 0;
const toast = (s) => { $('y').textContent = s; $('y').className = 'on'; toastT = 4; };
function sayAhead() {
  lookN = '';
  const p = AP[0] ? '' : pickAt();
  if (lookN && lookN === sayAhead.n) { if (++lookC === 4 && discover(lookN)) { toast(`✦ New discovery: ${lookN} · ${SEEN.size} of ${ALLN} known`); logMark('d', lookN[0].toUpperCase() + lookN.slice(1)); } } else lookC = 0;
  sayAhead.n = lookN;
  if (F[CY] < -1 && bound >= 0 && (swimT += 0.25) > 5 && SHARE.L) {
    const w = SHARE.L.water.filter((n) => !SEEN.has(n));
    if (w.length && discover(w[0])) toast(`✦ New discovery: ${w[0]} · ${SEEN.size} of ${ALLN} known`);
    swimT = 0;
  }
  // flying into a nebula
  here(); const ni = nebIn(), nk = ni < 0 ? '' : NBI[ni * 3] + ',' + NBI[ni * 3 + 1] + ',' + NBI[ni * 3 + 2];
  if (nk !== sayAhead.nb) { sayAhead.nb = nk; if (nk) toast(`✦ Inside the ${nebName(NBI[ni * 3], NBI[ni * 3 + 1], NBI[ni * 3 + 2], NBL[ni * 8 + 4])}`); }
  // among the galaxies of a cluster, out where the web's field is highest
  const wx = CAMU[0] / SYS / GW, wy = CAMU[1] / SYS / GW, wz = CAMU[2] / SYS / GW, ck = glIn < 0.5 && webF(round(wx), round(wy), round(wz)) > 0.6 ? nameOf(round(wx), round(wy), round(wz), 61) : '';
  const rg = rogueNear();
  if (rg !== sayAhead.rg) { sayAhead.rg = rg; if (rg) toast(`✦ ${rg}, a rogue world: no sun has lit it for billions of years`); }
  const rn = ruinNear();
  if (rn !== sayAhead.rn) { sayAhead.rn = rn; if (rn) toast(`✦ Ruins: ${rn.replace(/^T/, 't')}, built by someone long gone`); }
  const wn = wonderNear();
  if (wn !== sayAhead.wn) { sayAhead.wn = wn; if (wn) toast('✦ ' + wn); }
  const cm = cometIn();
  if (cm !== sayAhead.cm) { sayAhead.cm = cm; if (cm) toast(`✦ In the tail of ${cm}, gas blown from its ice by the star's wind`); }
  if (ck !== sayAhead.cl) { sayAhead.cl = ck; if (ck) toast(`✦ Among the galaxies of the ${ck} cluster, in its hot gas`); }
  card();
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
    if (ty === 6) {
      X2.strokeStyle = X2.shadowColor = '#9fd8ff'; X2.globalAlpha = a * 0.5; X2.beginPath(); let pen = false;
      for (let j = 0; j <= 160; j++) { cometPos(o, j / 160 * TAU); if (proj(scx + CPO[0], scy + CPO[1], scz + CPO[2])) { if (pen) X2.lineTo(PJ[0], PJ[1]); else X2.moveTo(PJ[0], PJ[1]); pen = true; } else pen = false; }
      X2.stroke(); continue;
    }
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
// One unit is the width of a star's cell (SYS). It opens on the camera's system and draws back: the real stars around,
// the galaxy they belong to (points drawn by its own density, see galD), then the web of galaxies around, ten web cells
// each way (see galaxyOf). What is picked depends on the scale: a star, a place in the galaxy (travel goes to the star
// nearest it), or a galaxy.
let mapOn = false, mapK = 0, mapZ = 25, lD = 0, mD = 1, myaw = 0, mpit = 0.5, sel = -1, selM = 0, selTxt = '', mapWhere = '';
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
// the camera's galaxy (or the nearest) as points spread by its density, from the camera (star cells); colour 0 core,
// 1 arms, 2 young knots, 3 the rest of the disc
const GN = 9000, GP = new Float32Array(GN * 4), MG = new Float64Array(16), MF9 = new Float64Array(9);
let nGP = 0, mgName = '';
function buildGal() {
  nGP = 0; if (!nGL) return;
  for (let k = 0; k < 16; k++) MG[k] = GL[k];
  galFrame(MG, MF9); mgName = galName(MG[13], MG[14], MG[15]);
  const R = MG[3], ox = MG[0] - CAMU[0] / SYS, oy = MG[1] - CAMU[1] / SYS, oz = MG[2] - CAMU[2] / SYS, ell = MG[4] === 2;
  for (let j = 0; j < 90000 && nGP < GN; j++) {
    const x = (lhash(j, 1, 1 << 30, 601) - 0.5) * 2.8 * R, z = (lhash(j, 2, 1 << 30, 602) - 0.5) * 2.8 * R, y = (lhash(j, 3, 1 << 30, 603) - 0.5) * (ell ? 1.6 : 0.16) * R;
    const D = galD(x, y, z, MG); if (lhash(j, 4, 1 << 30, 604) * 1.4 > D) continue;
    const q = nGP * 4, r = hypot(x, z) / R;
    GP[q] = ox + MF9[0] * x + MF9[3] * y + MF9[6] * z; GP[q + 1] = oy + MF9[1] * x + MF9[4] * y + MF9[7] * z; GP[q + 2] = oz + MF9[2] * x + MF9[5] * y + MF9[8] * z;
    const arm = MG[4] === 1 ? Math.pow(0.5 + 0.5 * cos(MG[8] * (atan2(z, x) - MG[9] * Math.log(1 + r * 20)) - MG[10]), 3) : 0;
    GP[q + 3] = r < 0.1 || ell ? 0 : arm > 0.7 && lhash(j, 5, 1 << 30, 605) < 0.15 ? 2 : arm > 0.35 ? 1 : 3; nGP++;
  }
}
// the great web: points spread by its field (webB) through a ball 400 web cells wide round the camera, some 240 million
// light-years; built a slice a frame while the map is open so that opening it never stalls. Colour by field: faint
// violet walls, pink threads, gold knots
const GWN = 22000, GWP = new Float32Array(GWN * 4), GWR = 200;
let nGW = 0, gwJ = 0, gwA = 0, gwB = 0, gwC = 0, gwKey = '';
function buildGreat(budget) {
  const cx = CAMU[0] / SYS, cy = CAMU[1] / SYS, cz = CAMU[2] / SYS, a0 = round(cx / GW), b0 = round(cy / GW), c0 = round(cz / GW), key = a0 + ',' + b0 + ',' + c0;
  if (key !== gwKey) { gwKey = key; nGW = 0; gwJ = 0; gwA = a0; gwB = b0; gwC = c0; }
  for (let n = 0; n < budget && gwJ < 360000 && nGW < GWN; n++, gwJ++) {
    const a = (lhash(gwJ, 1, 1 << 30, 611) - 0.5) * 2 * GWR, b = (lhash(gwJ, 2, 1 << 30, 612) - 0.5) * 2 * GWR, c = (lhash(gwJ, 3, 1 << 30, 613) - 0.5) * 2 * GWR;
    if (a * a + b * b + c * c > GWR * GWR) continue;
    const f = webB(gwA + a, gwB + b, gwC + c); if (lhash(gwJ, 4, 1 << 30, 614) > f * 1.4) continue;
    const q = nGW * 4; GWP[q] = (gwA + a) * GW - cx; GWP[q + 1] = (gwB + b) * GW - cy; GWP[q + 2] = (gwC + c) * GW - cz; GWP[q + 3] = f; nGW++;
  }
}
// the nebulae within twelve nebula cells (some 3,000 light-years each way)
const MNR = 12, MNB = new Float32Array(600 * 6), MNC = new Int32Array(600 * 3), NCOL = ['#ff6f9a', '#86a9ff', '#6ff0d8', '#8a6a50', '#cfe0ff', '#ffd38a', '#7fe6ff'];
let nMN = 0;
function buildNeb() {
  nMN = 0; const cx = CAMU[0] / SYS, cy = CAMU[1] / SYS, cz = CAMU[2] / SYS, i0 = floor(cx / NBC), j0 = floor(cy / NBC), k0 = floor(cz / NBC);
  for (let k = -MNR; k <= MNR; k++) for (let j = -MNR; j <= MNR; j++) for (let i = -MNR; i <= MNR && nMN < 600; i++) {
    if (i * i + j * j + k * k > MNR * MNR) continue;
    nebOf(i0 + i, j0 + j, k0 + k, NBS); if (NBS[4] < 0) continue;
    const q = nMN * 6; MNB[q] = NBS[0] - cx; MNB[q + 1] = NBS[1] - cy; MNB[q + 2] = NBS[2] - cz; MNB[q + 3] = NBS[3]; MNB[q + 4] = NBS[4]; MNB[q + 5] = NBS[6];
    MNC[nMN * 3] = i0 + i; MNC[nMN * 3 + 1] = j0 + j; MNC[nMN * 3 + 2] = k0 + k; nMN++;
  }
}
// the galaxies around: every galaxy within ten web cells, and the threads between near neighbours
const WR = 10, WG = new Float32Array(21 * 21 * 21 * 6), WC = new Int32Array(21 * 21 * 21 * 3), WL = new Int32Array(21 * 21 * 21 * 4);
let nWG = 0, nWL = 0;
function buildWeb() {
  const cx = CAMU[0] / SYS, cy = CAMU[1] / SYS, cz = CAMU[2] / SYS, a0 = round(cx / GW), b0 = round(cy / GW), c0 = round(cz / GW);
  nWG = 0; nWL = 0;
  for (let c = -WR; c <= WR; c++) for (let b = -WR; b <= WR; b++) for (let a = -WR; a <= WR; a++) {
    galaxyOf(a0 + a, b0 + b, c0 + c, GG); if (!GG[4]) continue;
    const q = nWG * 6; WG[q] = GG[0] - cx; WG[q + 1] = GG[1] - cy; WG[q + 2] = GG[2] - cz; WG[q + 3] = GG[3]; WG[q + 4] = GG[4]; WG[q + 5] = GG[11];
    WC[nWG * 3] = a0 + a; WC[nWG * 3 + 1] = b0 + b; WC[nWG * 3 + 2] = c0 + c; nWG++;
  }
  // threads: each galaxy to its two nearest within 1.9 web cells
  for (let i = 0; i < nWG; i++) {
    let b1 = -1, d1 = 1.9 * GW, b2 = -1, d2 = 1.9 * GW;
    for (let j = 0; j < nWG; j++) {
      if (j === i) continue;
      const d = hypot(WG[i * 6] - WG[j * 6], WG[i * 6 + 1] - WG[j * 6 + 1], WG[i * 6 + 2] - WG[j * 6 + 2]);
      if (d < d1) { d2 = d1; b2 = b1; d1 = d; b1 = j; } else if (d < d2) { d2 = d; b2 = j; }
    }
    if (b1 > i) { WL[nWL * 2] = i; WL[nWL * 2 + 1] = b1; nWL++; }
    if (b2 > i) { WL[nWL * 2] = i; WL[nWL * 2 + 1] = b2; nWL++; }
  }
}
let mc = 1, ms = 0, mcp2 = 1, msp = 0;
function mproj(x, y, z) {
  x -= MPV[0]; y -= MPV[1]; z -= MPV[2];
  const x1 = mc * x - ms * z, z1 = ms * x + mc * z, y1 = mcp2 * y - msp * z1, z2 = msp * y + mcp2 * z1, dep = mD + z2;
  if (dep < mD * 0.04) return false;
  const f = ovH * 0.9 / dep; PJ[0] = ovW * 0.5 + x1 * f; PJ[1] = ovH * 0.5 - y1 * f; PJ[2] = dep;
  return true;
}
const LEVELS = ['SYSTEM', 'STARS AROUND', 'GALAXY', 'GALAXIES AROUND', 'COSMIC WEB'], GCOL = ['#ffd9a0', '#b4ceff', '#ff8fcf', '#8f9ccf'], WCOL = ['#ffd9a0', '#a9c8ff', '#ffb0d8'];
function drawMap(a) {
  const dpr = devicePixelRatio || 1, W2 = ovW, H2 = ovH;
  X2.shadowBlur = 0; X2.globalAlpha = a * 0.92; X2.fillStyle = '#04020c'; X2.fillRect(0, 0, W2, H2);
  mc = cos(myaw); ms = sin(myaw); mcp2 = cos(mpit); msp = sin(mpit);
  const aSys = a * (1 - sst(0.06, 0.8, mD)), aSt = a * (1 - sst(60, 380, mD)), aGal = a * (0.3 + 0.7 * sst(30, 400, mD)) * (1 - sst(1.5e5, 9e5, mD)), aWeb = a * (0.3 + 0.7 * sst(4e4, 4e5, mD)) * (1 - sst(4e6, 2.4e7, mD)), aGW = a * (0.14 + 0.86 * sst(1.2e6, 9e6, mD));
  // (what is further than the scale being read stays in the picture, fainter, as the sky behind it: the galaxy behind
  // the stars, the galaxies behind the galaxy, the great web behind them)
  const mode = mD < 450 ? 0 : mD < 6e4 ? 1 : mD < 4e6 ? 2 : 3;
  // the pick is whatever lies nearest the ring in the middle, from as far as 120 px: a thin line ties the two
  let bs = -1, bd = 120 * dpr, bm = mode;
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
  // the web: threads, then each galaxy as a glow its size
  if (aWeb > 0.01) {
    X2.globalAlpha = aWeb * 0.16; X2.strokeStyle = '#b9a2ff'; X2.lineWidth = dpr; X2.beginPath();
    for (let l = 0; l < nWL; l++) {
      const i = WL[l * 2] * 6, j = WL[l * 2 + 1] * 6;
      if (!mproj(WG[i], WG[i + 1], WG[i + 2])) continue; const x0 = PJ[0], y0 = PJ[1];
      if (!mproj(WG[j], WG[j + 1], WG[j + 2])) continue; X2.moveTo(x0, y0); X2.lineTo(PJ[0], PJ[1]);
    }
    X2.stroke();
    for (let i = 0; i < nWG; i++) {
      const q = i * 6; if (!mproj(WG[q], WG[q + 1], WG[q + 2])) continue;
      const s = max(1.2 * dpr, WG[q + 3] * ovH * 0.9 / PJ[2] * 0.6); if (s > ovH * 0.45) continue; // (the one the eye is inside of)
      X2.globalAlpha = aWeb * min(1, 0.35 + 3e5 / PJ[2]) * (1 - sst(0.2, 0.45, s / ovH)); X2.fillStyle = WCOL[WG[q + 5] | 0];
      if (s < 3 * dpr) X2.fillRect(PJ[0] - s / 2, PJ[1] - s / 2, s, s); else { X2.beginPath(); X2.ellipse(PJ[0], PJ[1], s, s * (WG[q + 4] === 2 ? 0.75 : 0.4), myaw + i, 0, TAU); X2.fill(); }
      if (mode === 2) { const dd = hypot(PJ[0] - W2 / 2, PJ[1] - H2 / 2); if (dd < bd) { bd = dd; bs = i; bm = 2; } }
    }
  }
  // the great web: walls, threads and knots
  if (aGW > 0.01) {
    const ps = 1.4 * dpr; X2.globalCompositeOperation = 'lighter';
    for (let j = 0; j < nGW; j++) {
      const q = j * 4; if (!mproj(GWP[q], GWP[q + 1], GWP[q + 2])) continue;
      const f = GWP[q + 3]; X2.globalAlpha = aGW * min(1, 0.1 + 0.7 * f) * clamp(1.6 - 0.6 * PJ[2] / mD, 0.25, 1); X2.fillStyle = f > 0.75 ? '#ffd9a0' : f > 0.45 ? '#ff9fd6' : '#9c86ff';
      X2.fillRect(PJ[0], PJ[1], ps, ps);
      if (mode === 3 && f > 0.3) { const dd = hypot(PJ[0] - W2 / 2, PJ[1] - H2 / 2); if (dd < bd) { bd = dd; bs = j; bm = 3; } }
    }
    X2.globalCompositeOperation = 'source-over';
  }
  // the galaxy
  if (aGal > 0.01) for (let j = 0; j < nGP; j++) {
    const q = j * 4; if (!mproj(GP[q], GP[q + 1], GP[q + 2])) continue;
    const c = GP[q + 3]; X2.globalAlpha = aGal * (c === 3 ? 0.35 : c === 2 ? 0.95 : 0.7); X2.fillStyle = GCOL[c]; X2.fillRect(PJ[0], PJ[1], (c === 2 ? 2 : 1.3) * dpr, (c === 2 ? 2 : 1.3) * dpr);
    if (mode === 1) { const dd = hypot(PJ[0] - W2 / 2, PJ[1] - H2 / 2); if (dd < bd) { bd = dd; bs = j; bm = 1; } }
  }
  // the nebulae around: soft discs their size, nearer than the stars when the pick is close
  const aNb = a * sst(3, 25, mD) * (1 - sst(5000, 4e4, mD));
  if (aNb > 0.01) {
    X2.globalCompositeOperation = 'lighter';
    for (let j = 0; j < nMN; j++) {
      const q = j * 6; if (!mproj(MNB[q], MNB[q + 1], MNB[q + 2])) continue;
      const s = max(2.2 * dpr, MNB[q + 3] * ovH * 0.9 / PJ[2]); X2.globalAlpha = aNb * (MNB[q + 4] === 3 ? 0.35 : 0.5); X2.fillStyle = NCOL[MNB[q + 4]];
      X2.beginPath(); X2.arc(PJ[0], PJ[1], s, 0, TAU); X2.fill();
      if (mode < 2 && aNb > 0.3) { const dd = hypot(PJ[0] - W2 / 2, PJ[1] - H2 / 2) - min(s, 30 * dpr); if (dd < bd) { bd = max(dd, 0); bs = j; bm = 4; } }
    }
    X2.globalCompositeOperation = 'source-over';
  }
  // the stars around
  if (aSt > 0.01) for (let j = 0; j < nMS; j++) {
    const q = j * 5; if (!mproj(MS[q], MS[q + 1], MS[q + 2])) continue;
    const s = max(1.2, min(5, 9 / PJ[2])) * dpr; X2.globalAlpha = aSt * min(1, 14 / PJ[2] + 0.35); X2.fillStyle = SCOL[MS[q + 3] | 0] || '#fff';
    X2.fillRect(PJ[0] - s / 2, PJ[1] - s / 2, s, s);
    if (mode === 0) { const dd = hypot(PJ[0] - W2 / 2, PJ[1] - H2 / 2); if (dd < bd && aSt > 0.4) { bd = dd; bs = j; bm = 0; } }
  }
  // what is picked, in words (worked out again only when it changes)
  if (bs !== sel || bm !== selM) {
    sel = bs; selM = bm; selTxt = '';
    if (sel >= 0 && selM === 0) { const c = sel * 3, x = MC[c], y = MC[c + 1], z = MC[c + 2], here0 = x === sysX && y === sysY && z === sysZ; selTxt = (x || y || z ? nameOf(x, y, z, 9) : 'The home sun') + ', ' + KIND[MS[sel * 5 + 4]] + (here0 ? ' · this system' : ' · ' + howFar(hypot(MS[sel * 5], MS[sel * 5 + 1], MS[sel * 5 + 2]) * SYS) + ' · click to travel'); }
    if (sel >= 0 && selM === 1) { const q = sel * 4; selTxt = regionOf(round(CAMU[0] / SYS + GP[q]), round(CAMU[1] / SYS + GP[q + 1]), round(CAMU[2] / SYS + GP[q + 2])) + ' of ' + mgName + ' · ' + howFar(hypot(GP[q], GP[q + 1], GP[q + 2]) * SYS) + ' · click to travel'; }
    if (sel >= 0 && selM === 2) { const q = sel * 6, c = sel * 3; selTxt = galName(WC[c], WC[c + 1], WC[c + 2]).replace(/^t/, 'T') + ', ' + GKIND[WG[q + 4]] + ' · ' + howFar(hypot(WG[q], WG[q + 1], WG[q + 2]) * SYS) + ' · click to travel'; }
    if (sel >= 0 && selM === 4) { const q = sel * 6, c = sel * 3; selTxt = nebName(MNC[c], MNC[c + 1], MNC[c + 2], MNB[q + 4]).replace(/^./, (x) => x.toUpperCase()) + ' · ' + howFar(hypot(MNB[q], MNB[q + 1], MNB[q + 2]) * SYS) + ' · click to travel'; }
    if (sel >= 0 && selM === 3) { const q = sel * 4, f = GWP[q + 3]; selTxt = (f > 0.75 ? 'A supercluster' : 'A thread of galaxies') + ' · ' + howFar(hypot(GWP[q], GWP[q + 1], GWP[q + 2]) * SYS) + ' · click to travel'; }
  }
  // you are here; what is picked; the scale; where you are; the keys
  X2.globalAlpha = a; X2.strokeStyle = '#ffe6a8'; X2.lineWidth = 1.5 * dpr;
  X2.beginPath(); X2.arc(W2 / 2, H2 / 2, 7 * dpr, 0, TAU); X2.stroke();
  X2.font = `${12 * dpr}px ui-monospace,Consolas,monospace`; X2.textAlign = 'center'; X2.fillStyle = '#f6efff';
  if (sel >= 0) {
    const ok = selM === 4 ? mproj(MNB[sel * 6], MNB[sel * 6 + 1], MNB[sel * 6 + 2]) : selM === 0 ? mproj(MS[sel * 5], MS[sel * 5 + 1], MS[sel * 5 + 2]) : selM === 1 ? mproj(GP[sel * 4], GP[sel * 4 + 1], GP[sel * 4 + 2]) : selM === 2 ? mproj(WG[sel * 6], WG[sel * 6 + 1], WG[sel * 6 + 2]) : mproj(GWP[sel * 4], GWP[sel * 4 + 1], GWP[sel * 4 + 2]);
    if (ok) {
      const s = 10 * dpr, ex = PJ[0] - W2 / 2, ey = PJ[1] - H2 / 2, el = hypot(ex, ey); X2.strokeStyle = '#ffe6a8'; X2.strokeRect(PJ[0] - s, PJ[1] - s, 2 * s, 2 * s); X2.fillText(selTxt, PJ[0], PJ[1] - s - 6 * dpr);
      if (el > 22 * dpr) { X2.globalAlpha = a * 0.3; X2.beginPath(); X2.moveTo(W2 / 2 + ex / el * 8 * dpr, H2 / 2 + ey / el * 8 * dpr); X2.lineTo(PJ[0] - ex / el * s, PJ[1] - ey / el * s); X2.stroke(); X2.globalAlpha = a; }
    }
  }
  // where you are, when the map has been centred on something else
  if (hypot(MPV[0], MPV[1], MPV[2]) > 0.02 * mD && mproj(0, 0, 0)) {
    { const s = 5 * dpr; X2.strokeStyle = '#9fe8ff'; X2.fillStyle = '#9fe8ff'; X2.beginPath(); X2.moveTo(PJ[0], PJ[1] - s); X2.lineTo(PJ[0] + s, PJ[1]); X2.lineTo(PJ[0], PJ[1] + s); X2.lineTo(PJ[0] - s, PJ[1]); X2.closePath(); X2.stroke(); X2.fillText('you', PJ[0], PJ[1] + s + 14 * dpr); X2.fillStyle = '#f6efff'; }
  }
  const lv = mD < 1.5 ? 0 : mD < 450 ? 1 : mD < 1.5e5 ? 2 : mD < 4e6 ? 3 : 4;
  for (let k = 0; k < 5; k++) { X2.globalAlpha = a * (k === lv ? 1 : 0.35); X2.fillText(LEVELS[k], W2 / 2 + (k - 2) * 150 * dpr, 34 * dpr); }
  // a scale bar: a round number of light-years about 120 px long at the depth of the middle of the map
  const u = 120 * dpr * mD / (ovH * 0.9) * SYS / 1e7, p10 = Math.pow(10, floor(Math.log10(u))), nice = u / p10 < 2 ? p10 : u / p10 < 5 ? 2 * p10 : 5 * p10, bw = nice / u * 120 * dpr;
  X2.globalAlpha = a * 0.7; X2.strokeStyle = '#f6efff'; X2.lineWidth = dpr; X2.beginPath(); X2.moveTo(24 * dpr, H2 - 52 * dpr); X2.lineTo(24 * dpr + bw, H2 - 52 * dpr); X2.moveTo(24 * dpr, H2 - 56 * dpr); X2.lineTo(24 * dpr, H2 - 48 * dpr); X2.moveTo(24 * dpr + bw, H2 - 56 * dpr); X2.lineTo(24 * dpr + bw, H2 - 48 * dpr); X2.stroke();
  X2.textAlign = 'start'; X2.fillText(nice < 1 ? (nice * 63241 | 0).toLocaleString('en') + ' times the sun\'s distance' : howFar(nice * 1e7), 24 * dpr, H2 - 62 * dpr); X2.textAlign = 'center';
  X2.globalAlpha = a * 0.75; X2.fillText(mapWhere, W2 / 2, 56 * dpr);
  X2.globalAlpha = a * 0.7; X2.fillText('mouse turns (Shift: finely) · wheel or W S zoom · N closes', W2 / 2, H2 - 40 * dpr);
  X2.fillText('E turns the map about what is picked, Q about you · click or Enter travels there', W2 / 2, H2 - 22 * dpr);
  X2.textAlign = 'start';
}
function openMap() {
  if (mapOn) return;
  here(); galList(); nebList(); buildStars(); buildGal(); buildWeb(); buildNeb();
  const G = nGL ? GL : null;
  const wB = webB(round(mcx / GW), round(mcy / GW), round(mcz / GW)), onW = wB < 0.02 ? 'at the edge of a great void' : wB < 0.3 ? 'on a wall of galaxies' : wB < 0.75 ? 'on a thread of the cosmic web' : 'in a supercluster';
  mapWhere = (glIn > 0.01 && G ? `you are in ${regionOf(mcx, mcy, mcz)} of ${galName(G[13], G[14], G[15])}, ${GKIND[G[4]] === 'elliptical' ? 'an' : 'a'} ${GKIND[G[4]]} galaxy` : 'you are between the galaxies') + ', ' + onW;
  mapOn = true; release(); if (mapK < 0.05) { lD = Math.log(0.05); myaw = F[YAW]; mpit = 0.45; MPV.fill(0); } mapZ = 30; sel = -1;
}
function closeMap() { mapOn = false; mapIn = mapOut = mapL = mapR = mapF = 0; }
function mapGo() {
  if (sel < 0) return;
  if (selM === 4) { const c = sel * 3; AP[0] = 5; AP[1] = MNC[c]; AP[2] = MNC[c + 1]; AP[3] = MNC[c + 2]; }
  else if (selM === 0) { const c = sel * 3; AP[0] = 2; AP[1] = MC[c]; AP[2] = MC[c + 1]; AP[3] = MC[c + 2]; }
  else if (selM === 1) {
    // the star nearest the picked place
    const q = sel * 4, x0 = round(CAMU[0] / SYS + GP[q]), y0 = round(CAMU[1] / SYS + GP[q + 1]), z0 = round(CAMU[2] / SYS + GP[q + 2]);
    let found = false;
    for (let r = 0; r < 6 && !found; r++) for (let z = -r; z <= r && !found; z++) for (let y = -r; y <= r && !found; y++) for (let x = -r; x <= r && !found; x++) {
      if (max(abs(x), abs(y), abs(z)) !== r) continue;
      starOf(x0 + x, y0 + y, z0 + z, STB, 0); if (STB[3]) { AP[0] = 2; AP[1] = x0 + x; AP[2] = y0 + y; AP[3] = z0 + z; found = true; }
    }
    if (!found) return;
  } else if (selM === 2) { const c = sel * 3; AP[0] = 4; AP[1] = WC[c]; AP[2] = WC[c + 1]; AP[3] = WC[c + 2]; }
  else {
    // the galaxy nearest the picked place on the great web
    const q = sel * 4, a0 = round((CAMU[0] / SYS + GWP[q]) / GW), b0 = round((CAMU[1] / SYS + GWP[q + 1]) / GW), c0 = round((CAMU[2] / SYS + GWP[q + 2]) / GW);
    let found = false;
    for (let r = 0; r < 5 && !found; r++) for (let z = -r; z <= r && !found; z++) for (let y = -r; y <= r && !found; y++) for (let x = -r; x <= r && !found; x++) {
      if (max(abs(x), abs(y), abs(z)) !== r) continue;
      galaxyOf(a0 + x, b0 + y, c0 + z, GG); if (GG[4]) { AP[0] = 4; AP[1] = a0 + x; AP[2] = b0 + y; AP[3] = c0 + z; found = true; selTxt = galName(a0 + x, b0 + y, c0 + z).replace(/^t/, 'T'); }
    }
    if (!found) return;
  }
  apName = selTxt.split(' · ')[0]; apS = 0;
  closeMap();
}

// ---------------------------------------------------------------- once a frame
function navPre(dt) {
  if (document.pointerLockElement !== canvas) mB = mZ = 0;
  if ((toastT -= dt) < 0 && toastT > -1) $('y').className = '';
  { const s = yearTick(dt); if (s) { toast(s); toastT = 11; } }
  // the map opens and closes smoothly, drawing back from the view and closing in on it again
  mapK += ((mapOn ? 1 : 0) - mapK) * (1 - Math.exp(-dt * 3.5)); if (!mapOn && mapK < 0.003) mapK = 0;
  if (mapOn || mapK > 0) {
    if (mapOn) buildGreat(mD > 2e5 ? 6000 : 1500);
    // The view can be brought right over the top and under the bottom, so anything can be lined up with the middle;
    // the last stretch before each pole turns stiffer, as a stop that gives. Shift turns finely.
    const fine = mapF ? 0.22 : 1, lim = 1.5608, stiff = abs(mpit) > 1.3 && mdy * mpit > 0 ? 0.3 + 0.7 * (lim - abs(mpit)) / (lim - 1.3) : 1;
    myaw += (mdx * 0.004 + (mapR - mapL) * dt * 1.2) * fine; mpit = clamp(mpit + mdy * 0.004 * fine * stiff, -lim, lim); mdx = mdy = 0;
    const kv = 1 - Math.exp(-dt * 5); for (let j = 0; j < 3; j++) MPV[j] += (MPV[j + 3] - MPV[j]) * kv;
    mapZ = clamp(mapZ * Math.exp((mapOut - mapIn) * dt * 2.8), 0.02, 6e7);
    lD += ((mapOn ? Math.log(mapZ) : Math.log(0.04)) - lD) * (1 - Math.exp(-dt * 2.6)); mD = Math.exp(lD);
  }
  // Fast travel streaks the view and widens it a little, the more the further the journey: a hop over the ground
  // hardly at all, the crossing to another galaxy fully. It comes on with the speed and eases off on arrival. With it
  // the view shakes, a few pixels at most (the canvas itself is nudged; off in the menu). The close-up narrows the view.
  const kk = 1 - Math.exp(-dt * 5), far = pow(clamp((Math.log10(apD0 + 1) - 2.3) / 11, 0.03, 1), 0.8);
  apBlur += ((AP[0] ? 0.92 * far * clamp((Math.log10(apS + 1) - 1.5) / 2.5, 0, 1) * (apD0 > 0 ? clamp(apD / apD0 * 8, 0, 1) : 0) : 0) - apBlur) * kk;
  if (!(apBlur >= 0)) apBlur = 0; // (never let a bad number through: it would reach the view itself)
  const sh = shakeOn && !mapOn ? apBlur * apBlur * 9 : 0;
  if (sh > 0.05) { const t = performance.now() / 1000; canvas.style.translate = ((sin(t * 31) + sin(t * 47.3)) * sh * 0.5).toFixed(2) + 'px ' + ((sin(t * 37.7) + sin(t * 53.1)) * sh * 0.5).toFixed(2) + 'px'; canvas.style.scale = (1.004 + sh * 0.004).toFixed(4); shk = true; }
  else if (shk) { canvas.style.translate = canvas.style.scale = ''; shk = false; }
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
