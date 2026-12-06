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
// Hover (J, kept in the browser): W A S D move level whichever way the view is tilted, and only Q E go down and up.
// On the far map it also turns the map about its middle, as a thing held in the hand, instead of the eye looking about.
var hov = (() => { try { return localStorage.cosmosHover === '1' ? 1 : 0; } catch { return 0; } })();
const AP = new Float64Array(4), APS = new Float64Array(6), APS2 = new Float64Array(16), PJ = new Float64Array(3), PH = new Float64Array(4);
let apS = 0, apB = -1, apSys = '', apName = '', apD = 0, apD0 = 0, apBlur = 0, shk = false, ovOn = false, ovA = 0, ovW = 1, ovH = 1, drew = false;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sysKey = () => sysX + ',' + sysY + ',' + sysZ;
const bodyName = (k) => { const o = k * 16, ty = BODY[o + 4], home = !sysX && !sysY && !sysZ; return ty === 1 ? (home ? 'The sun' : nameOf(sysX, sysY, sysZ, 9)) : ty === 3 ? moonName(k) : ty === 6 ? cometName(k) : ty === 7 ? nameOf(sysX, sysY, sysZ, 20 + k) + ', rogue world' : ty === 8 ? ruinName(k) : ty === 9 ? wreckName(k) : ty === 10 ? wormName(k) : ty === 11 ? giantName(k) : ty === 13 ? holeName(k) : home && k === 1 ? 'Home' : nameOf(sysX, sysY, sysZ, 20 + k); };

// ---------------------------------------------------------------- input
canvas.addEventListener('mousedown', (e) => {
  if (document.pointerLockElement !== canvas || menu) return;
  if (mapOn) { if (e.button === 0) mapGo(); return; }
  if (e.button === 0) mB = 1; else if (e.button === 2) mZ = 1;
});
addEventListener('mouseup', (e) => { if (e.button === 0) mB = 0; else if (e.button === 2) mZ = zLock; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => {
  if (mapOn) mapZ = clamp(mapZ * Math.exp(e.deltaY * 0.0015), 0.004, 6e7);
  else if (!menu) { THR = clamp(THR * Math.exp(-e.deltaY * 0.0012), 1 / 64, 64); toast('Speed × ' + (THR < 1 ? THR.toFixed(2) : THR.toFixed(1)) + (THR > 1.02 || THR < 0.98 ? ' · Z or Ctrl creeps' : '')); }
}, { passive: true });
$('v').addEventListener('click', (e) => {
  const t = e.target.closest('[data-t]'), v = e.target.closest('[data-v]'), b = e.target.closest('[data-b]');
  if (t) svTab = +t.dataset.t; if (v) svV = +v.dataset.v; if (b) { svB = +b.dataset.b; svV++; }
});
let mapW = 0, mapS = 0, mapA = 0, mapDk = 0, mapUp = 0, mapDn = 0, mapF = 0;
// the map's middle, in star cells from the origin of space: where it is (0-2, eased) and where it is going (3-5);
// MCM: where the camera is, in the same measure
const MPV = new Float64Array(6), MCM = new Float64Array(3);
// keys for this file; true when the key is taken
function navKey(e, v) {
  const c = e.code;
  if (c === 'KeyJ') { if (v && !e.repeat) { hov ^= 1; keep('cosmosHover', hov); toast(hov ? 'Hover: W A S D move level, Q E down and up' + (mapOn ? ' · the mouse turns the map about its middle' : '') : 'Free flight: W goes where you look'); } return true; }
  if (mapOn) {
    // the map's middle is moved about like the camera is flown: W A S D across, Q E down and up, Shift faster
    if (c === 'KeyW') { mapW = v; return true; } if (c === 'KeyS') { mapS = v; return true; }
    if (c === 'KeyA') { mapA = v; return true; } if (c === 'KeyD') { mapDk = v; return true; }
    if (c === 'KeyQ') { mapDn = v; return true; } if (c === 'KeyE') { mapUp = v; return true; }
    if (c === 'ShiftLeft' || c === 'ShiftRight') { mapF = v; return true; }
    // C: the middle goes to what is picked; R: back to where you are
    if (c === 'KeyC') { if (v && sel >= 0) { mapPick(selM, sel); for (let j = 0; j < 3; j++) MPV[3 + j] = PO[j] + PA[j]; } return true; }
    if (c === 'KeyR') { if (v) for (let j = 0; j < 3; j++) MPV[3 + j] = MCM[j]; return true; }
    if (v && (c === 'Enter' || c === 'Space')) { mapGo(); return true; }
    if (v && c === 'KeyN') { closeMap(); return true; }
    return false;
  }
  if (v && AP[0] && /^Key[WASDQE]$/.test(c)) { AP[0] = 0; apLand = 0; } // steering takes over again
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
  apLand = 0;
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
      const o = AP[1] * 16; X = BODY[o]; Y = BODY[o + 1]; Z = BODY[o + 2]; R = BODY[o + 3]; stop = BODY[o + 4] === 1 ? R * 25 : BODY[o + 4] === 6 ? R * 60 : BODY[o + 4] === 13 ? R * 60 : BODY[o + 4] > 8 ? R * 4 : R * 1.35; if (BODY[o + 4] === 6) arr = stop * 0.3;
    } else if (k === 2) {
      starOf(AP[1], AP[2], AP[3], APS, 0); X = APS[0]; Y = APS[1]; Z = APS[2]; R = APS[3];
      if (!R) { AP[0] = 0; return false; }
      stop = max(R * 40, 2e6);
    } else if (k === 5) {
      // a nebula: stop where all of it is in view
      nebOf(AP[1], AP[2], AP[3], APS2); if (APS2[4] < 0) { AP[0] = 0; return false; }
      X = APS2[0] * SYS; Y = APS2[1] * SYS; Z = APS2[2] * SYS; stop = 1.7 * APS2[3] * SYS;
    } else if (k === 7) {
      // a nebula round a star: the same
      starNeb(AP[1], AP[2], AP[3], APS2); if (APS2[4] < 0) { AP[0] = 0; return false; }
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
  if (d < arr) { const nx = logArrive(k); AP[0] = 0; const s = k === 3 || k === 1 ? apS * 0.05 : 0; F[VX] = lx * s; F[VY] = ly * s; F[VZ] = lz * s; if (nx) { const l = apLand; logGo(nx); apLand = l; }
    // (sent from the map to a world: on from here down to its ground)
    else if (apLand && k === 1) { apLand = 0; const ty = bound >= 0 ? BODY[bound * 16 + 4] : 0; if (ty === 2 || ty === 3) { AP[0] = 3; AP[1] = F[CX]; AP[2] = F[CZ]; apName = 'the ground of ' + apName; apB = bound; apS = 0; apD0 = 0; } }
    return false; }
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
  apLand = 0;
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
let pkBusy = false, pkT = 0, phName = '', pkN = '', pkC = -1, pkD = 0, pkDo = 0, pkX = 0, pkZ = 0, pkQ = -1, pkGen = 0;
// the animal or being the middle of the view rests on, by kind and place (a readback slot means another one after the next read)
const PKB = new Float64Array(3);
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
    PK[0] = x; PK[1] = z; PK[2] = b; PK[3] = fl ? 1 : 0; PK[4] = be ? 1 : 0; pkBusy = false; pkGen++;
  }, () => { pkBusy = false; });
}
const CLSI = ['🌳', '🌿', '🍄', '💎', '🏠', '🏠', '🐾', '☺', '🏚', '☗', '⚔', '♜'], CLSN = ['tree', 'bush', 'fungus', 'mineral', 'building', 'building', 'animal', 'being', 'ruin', 'grave', 'battle stone', 'monument'], DOING = ['', ' · grazing', ' · hunting', ' · fleeing', ' · eating'];
function pickAt() {
  PH[0] = 0; pkC = -1; pkQ = -1;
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
      if (tc > 0 && tc < best && d2 < r * r) { best = tc - sqrt(r * r - d2); bn = BNAME[s]; bc = 6; doing = PB[q + 3] | 0; pkQ = s; flAt(q, PKB); if (s === 5 && SHARE.folk.length) { bc = 7; pkX = (floor(PK[0] / 40) - 16 + (i >> 1)) * 4 + (i & 1) + 2 * (j & 1); pkZ = floor(PK[1] / 40) - 16 + (j >> 1); } }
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
  // an animal or a being: the view stays on it as it moves, until the mouse moves
  if ((pkC === 6 || pkC === 7) && pkQ >= 0 && pkD <= scanR()) follow0();
}
// ---------------------------------------------------------------- following what was scanned
// The animals are read back twice a second (grab); between reads the one followed is carried on along the way it
// was last seen going, and the view eases towards it. At each read it is found again: the nearest of its kind to
// where it was. Any turn of the mouse (or a finger) lets go.
let flK = -1, flB = -1, flG = 0, flT = 0, flN = '';
const FWP = new Float64Array(3), FWV = new Float64Array(3), FWA = new Float64Array(3);
// where the beast in readback slot q is: its middle, as pickAt aims at it (flat-map x, height, z)
function flAt(q, A) { const f = (PB[q + 1] | 0) * 16, sc = PB[q + 2]; A[0] = PB[q + 4]; A[1] = PB[q] + (BEASTS[f + 2] + BEASTS[f + 1]) * sc; A[2] = PB[q + 5]; }
function follow0() {
  flK = pkQ; flB = bound; flG = pkGen; flT = 0; flN = pkC === 7 && houseBeing() ? HB.p.n : 'the ' + pkN;
  FWP.set(PKB); FWA.set(PKB); FWV.fill(0);
}
const unfollow = (say) => { if (flK >= 0 && say) toast(say); flK = -1; };
// the yaw and pitch that look at the one followed, or null when there is none
const FWY = new Float64Array(2), FWQ = new Float64Array(3);
function follow(dt) {
  if (flK < 0) return null;
  if (bound !== flB || bound < 0 || F[CY] > 1500 || F[CY] < 0.3 || AP[0]) { unfollow(); return null; }
  flT += dt;
  if (flG !== pkGen) {
    // a new read: find it again
    flG = pkGen; let bd = 900, bq = -1;
    if (PK[4] && PK[2] === bound) for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
      const q = (j * 128 + i * 2) * 4; if ((PB[q + 1] | 0) !== flK || PB[q + 1] < 0) continue;
      const ex = PB[q + 4] - FWP[0] - FWV[0] * flT, ez = PB[q + 5] - FWP[2] - FWV[2] * flT, d = ex * ex + ez * ez; if (d < bd) { bd = d; bq = q; }
    }
    if (bq < 0) { unfollow('Lost sight of ' + flN); return null; }
    flAt(bq, FWQ);
    if (flT > 0.05) for (let k = 0; k < 3; k++) { const v = (FWQ[k] - FWP[k]) / flT; FWV[k] = abs(v) > 40 ? 0 : v; }
    FWP.set(FWQ); flT = 0;
  }
  // carried on along its way (no further than a read and a half), then eased towards
  const ah = min(flT, 0.75), e = 1 - Math.exp(-dt * 8);
  for (let k = 0; k < 3; k++) FWA[k] += (FWP[k] + FWV[k] * ah - FWA[k]) * e;
  // (from where the camera will be once this frame has moved it, so that flying round it does not leave the view behind)
  const ex = FWA[0] - F[CX] - F[VX] * dt, ez = FWA[2] - F[CZ] - F[VZ] * dt, hd = ex * ex + ez * ez, ey = FWA[1] - hd * 0.5 / RB() - F[CY] - F[VY] * dt;
  if (hd < 0.25) return null;
  FWY[0] = atan2(ex, -ez); FWY[1] = atan2(ey, sqrt(hd)); return FWY;
}
// The card over the name at the foot of the view: what the middle of the view rests on and its measures. It shows
// for a while after a scan (F), and whenever the view is held on something.
let cardT = 0, cardS = '', cardN = 0;
const STK = ['5 800 K, yellow', '22 000 K, blue', '3 400 K, red', '12 000 K, white', '4 600 K, orange', '1 800 K, dull red, banded with cloud', '8 500 K, white', '90 000 K, violet, boiling off', '2 800 K, deep red, sooty', '3 200 K, red'];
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
      let np = 0, ng = 0; for (let j = 0; j < nBody; j++) if (BODY[j * 16 + 4] === 2) np++; else if (BODY[j * 16 + 4] === 11) ng++;
      row('Kind', BODY[o + 7] === 2 ? sysKind() : BODY[o + 7] === 3 ? 'white dwarf, feeding on its twin' : sysT === 1 ? 'one of twin suns' : sysKind()); row('Radius', howFar(R)); row('Surface', STK[pal]); if (starNeb(sysX, sysY, sysZ, NBS)[4] >= 0) row('Nebula', NBKIND[NBS[4]] + ' round it, ' + howFar(2 * NBS[3] * SYS) + ' across'); if (BODY[o + 7] === 4) row('Light', 'swells and fades, every ' + (TAU / 0.25).toFixed(0) + ' s'); if (BODY[o + 7] === 5) row('Flares', 'great and often'); if (pal === 7 && sysT === 0) row('Wind', 'throwing its gas off'); if (pal === 7 && sysT === 4) row('Field', 'the strongest there is'); row('Worlds', np || 'none'); if (ng) row('Giants', ng);
      if (nBelt) row('Belts', Array.from({ length: nBelt }, (_, b) => `${beltName(b)}, ${an(BELTK[BELT[b * 8 + 3]])}`).join('<br>'));
    } else if (ty === 2) {
      let nm = 0; for (let j = 0; j < nBody; j++) if (BODY[j * 16 + 4] === 3 && BODY[j * 16 + 10] === i) nm++;
      const sea = BODY[o + 9], ice = BODY[o + 15], v = VOLC[i];
      row('Kind', bodyKind(i)); row('Radius', howFar(R)); row(pal === 4 ? 'Lava' : 'Water', sea > 0.6 ? 'an ocean, few islands' : sea > 0.26 ? 'seas and lakes' : 'a few lakes');
      row('Ice', ice > 0.995 ? 'frozen all over' : ice > 0.12 ? 'wide polar caps' : 'small polar caps'); row('Volcanoes', v > 0.6 ? 'many' : v > 0 ? 'some' : 'none');
      row('Moons', nm || 'none'); if (BODY[o + 7]) row('Rings', 'yes'); if (ISLE[i]) row('Sky', 'islands adrift over its sea');
      if (pal !== 4 && (BODY[o + 5] * 0.618) % 1 < 0.45) row('Field', 'strong: auroras at the poles');
    } else if (ty === 3) { row('Kind', MOONK[pal]); row('Radius', howFar(R)); row('Circles', bodyName(BODY[o + 10])); if (BODY[o + 7]) row('Rings', 'yes'); }
    else if (ty === 6 && pal) { row('Kind', pal === 1 ? 'interstellar comet' : 'interstellar object: bare rock'); row('From', 'another star, long ago'); row('Path', 'open: fast and straight, it will not come back'); row('Speed', howFar(BODY[o + 13]) + ' a second'); if (pal === 1) row('Tails', CV[i * 4 + 3] > 0.05 ? 'out: near the star' : 'asleep: far from the star'); }
    else if (ty === 6) { row('Kind', BODY[o + 7] ? 'comet, broken up by its star' : 'comet'); row('Orbit', (TAU / abs(BODY[o + 13]) / 60).toFixed(0) + ' min, stretched ' + (BODY[o + 8] * 100 | 0) + '%'); row('Tails', CV[i * 4 + 3] > 0.05 ? 'out: near its star' : 'asleep: far from its star'); }
    else if (ty === 7) { row('Kind', 'rogue world: no sun'); row('Radius', howFar(R)); }
    else if (ty === 8) { row('Kind', ['ringworld, broken', 'shell round a star, unfinished', 'row of beacons'][pal]); row('Size', howFar(R * 2)); row('Built by', 'unknown, long gone'); }
    else if (ty === 9) { row('Kind', 'derelict ship'); row('Length', howFar(R * 2)); row('Crew', 'none'); }
    else if (ty === 11) {
      let nm = 0; for (let j = 0; j < nBody; j++) if (BODY[j * 16 + 4] === 3 && BODY[j * 16 + 10] === i) nm++;
      row('Kind', bodyKind(i)); row('Radius', howFar(R)); row('Made of', pal === 5 ? 'helium' : pal === 2 || pal === 3 ? 'water, ammonia and methane, under hydrogen' : 'hydrogen and helium');
      row('Ground', 'none: cloud all the way down'); row('Storms', ['one great red storm, and lightning', 'pale and few', 'hardly any', 'a dark storm, white streaks, lightning', 'its clouds glow with heat', 'hardly any', 'hidden under haze'][pal]);
      if (pal === 4 || pal === 6) row('Year', (TAU / abs(BODY[o + 13]) / 60).toFixed(0) + ' min: it all but touches its star');
      row('Moons', nm || 'none'); if (BODY[o + 7]) row('Rings', 'yes');
    }
    else if (ty === 13) {
      row('Kind', holeKind(i)); row('Horizon', howFar(R * 2) + ' across'); row('Mass', 'about ' + max(3, round(R / 90)) + ' suns');
      row('Disc', pal === 0 ? 'faint: fed only by the thin gas it drifts through' : 'hot gas spiralling in, ' + howFar(R * 30) + ' across');
      if (pal === 1) row('Feeds on', 'its star: a stream of gas pulled off it');
      if (pal === 2) { const j = holeMate(i), sp = j >= 0 ? abs(BODY[(BODY[o + 10] >= 0 ? i : j) * 16 + 13]) : 0; if (j >= 0) row('Partner', holeName(j) + (sp ? ', round each other every ' + (TAU / sp).toFixed(0) + ' s' : '')); row('Fate', 'to spiral in and merge, one day'); }
      if (pal === 0) row('Alone', 'no star: what is left of one that died');
      row('Jets', BODY[o + 7] ? 'two, out along its axis, near the speed of light' : 'none');
      row('Nearest', 'three horizons: nothing nearer comes back');
    }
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
  if (nk !== sayAhead.nb) { sayAhead.nb = nk; if (nk) toast(`✦ Inside ${NBF[ni] ? '' : 'the '}${nebLName(ni)}${NBL[ni * 8 + 4] === 8 ? ': cold dust so thick no starlight gets through' : ''}`); }
  // among the galaxies of a cluster, out where the web's field is highest
  const wx = CAMU[0] / SYS / GW, wy = CAMU[1] / SYS / GW, wz = CAMU[2] / SYS / GW, ck = glIn < 0.5 && webF(round(wx), round(wy), round(wz)) > 0.6 ? nameOf(round(wx), round(wy), round(wz), 61) : '';
  const rg = rogueNear();
  if (rg !== sayAhead.rg) { sayAhead.rg = rg; if (rg) toast(`✦ ${rg}, a rogue world: no sun has lit it for billions of years`); }
  const rn = ruinNear();
  if (rn !== sayAhead.rn) { sayAhead.rn = rn; if (rn) toast(`✦ Ruins: ${rn.replace(/^T/, 't')}, built by someone long gone`); }
  const wn = wonderNear();
  if (wn !== sayAhead.wn) { sayAhead.wn = wn; if (wn) toast('✦ ' + wn); }
  const bi = beltIn(), bk = bi >= 0 ? beltName(bi) : '';
  if (bk !== sayAhead.bk) { sayAhead.bk = bk; if (bk) toast(`✦ In ${bk}, ${an(BELTK[BELT[bi * 8 + 3]])}: ${BELTW[BELT[bi * 8 + 3]]}`); }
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
    const q = par * 16, col = ty === 2 ? PCOL[BODY[o + 6]] : ty === 11 ? GNCOL[BODY[o + 6]] : ty === 1 ? SCOL[BODY[o + 6]] : '#c9c6dc';
    X2.strokeStyle = X2.shadowColor = col; X2.globalAlpha = a * (ty === 3 ? 0.4 : 0.75) * (k === bound ? 0.5 : 1);
    ring(par < 0 ? scx : BODY[q], par < 0 ? scy : BODY[q + 1], par < 0 ? scz : BODY[q + 2], BODY[o + 11], BODY[o + 14], ty === 3 ? 72 : 200);
  }
  // each body: a ring round it, its name and how far it is; the one T would travel to in gold
  X2.shadowBlur = 0;
  for (let k = 0, o = 0; k < nBody; k++, o += 16) {
    const ty = BODY[o + 4]; if (ty === 4 || (k === bound && F[CY] < BODY[o + 3])) continue;
    if (!proj(BODY[o], BODY[o + 1], BODY[o + 2])) continue;
    const r = max(BODY[o + 3] / PJ[2] * ovH * 0.5 / UB[43], 0) + 5 * dpr, sel = TGT[0] === 1 && TGT[1] === k;
    X2.globalAlpha = a * (sel ? 1 : 0.8); X2.strokeStyle = X2.fillStyle = sel ? '#ffe6a8' : ty === 2 ? PCOL[BODY[o + 6]] : ty === 11 ? GNCOL[BODY[o + 6]] : '#e8e2f6';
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
let mapOn = false, mapK = 0, mapZ = 25, lD = 0, mD = 1, myaw = 0, mpit = 0.5, sel = -1, selM = 0, selTxt = '', mapWhere = '', mapYou = '', MOX = 0, MOY = 0, MOZ = 0;
// Everything on the map is worked out round the map's middle, not round the camera, and again as the middle moves
// on: so the map can be taken anywhere, and what is there is always what one would find by flying there (the same
// rules make both). Each list keeps its places from an origin of its own (whole cells, kept as doubles), so that they
// stay exact however far from home; mo() sets the origin of what is drawn next.
const MN = 9, MS = new Float32Array(19 * 19 * 19 * 5), MC = new Int32Array(19 * 19 * 19 * 3), STB = new Float64Array(6), PA = new Float64Array(3), PO = new Float64Array(3);
let nMS = 0, mcx = 0, mcy = 0, mcz = 0;
const mo = (x, y, z) => { MOX = x - MPV[0]; MOY = y - MPV[1]; MOZ = z - MPV[2]; };
function buildStars(cx, cy, cz) {
  mcx = round(cx); mcy = round(cy); mcz = round(cz); nMS = 0;
  for (let z = -MN; z <= MN; z++) for (let y = -MN; y <= MN; y++) for (let x = -MN; x <= MN; x++) {
    starOf(mcx + x, mcy + y, mcz + z, STB, 0); if (!STB[3]) continue;
    const q = nMS * 5; MS[q] = STB[0] / SYS - mcx; MS[q + 1] = STB[1] / SYS - mcy; MS[q + 2] = STB[2] / SYS - mcz; MS[q + 3] = STB[4]; MS[q + 4] = STB[5];
    MC[nMS * 3] = mcx + x; MC[nMS * 3 + 1] = mcy + y; MC[nMS * 3 + 2] = mcz + z; nMS++;
  }
}
// the galaxy the map's middle is in (or the one that looks largest from there) as points spread by its density, from
// its centre (star cells); colour 0 core, 1 arms, 2 young knots, 3 the rest of the disc. true: it is another one now
const GN = 9000, GP = new Float32Array(GN * 4), MG = new Float64Array(16), MF9 = new Float64Array(9);
let nGP = 0, mgName = '', mgKey = '?', mgx = 0, mgy = 0, mgz = 0;
function buildGal(cx, cy, cz) {
  mgx = cx; mgy = cy; mgz = cz;
  const a0 = round(cx / GW), b0 = round(cy / GW), c0 = round(cz / GW); let best = 0, ba = 0, bb = 0, bc = 0;
  for (let c = -2; c <= 2; c++) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
    galaxyOf(a0 + a, b0 + b, c0 + c, GG); if (!GG[4]) continue;
    const sc = GG[3] / max(hypot(GG[0] - cx, GG[1] - cy, GG[2] - cz), 1); if (sc > best) { best = sc; ba = a0 + a; bb = b0 + b; bc = c0 + c; }
  }
  const key = best ? ba + ',' + bb + ',' + bc : '';
  if (key === mgKey) return false;
  mgKey = key; nGP = 0; if (!best) return true;
  galaxyOf(ba, bb, bc, GG); for (let k = 0; k < 13; k++) MG[k] = GG[k]; MG[13] = ba; MG[14] = bb; MG[15] = bc; const sh = GG[14];
  galFrame(MG, MF9); mgName = galName(ba, bb, bc);
  const R = MG[3], ell = MG[4] === 2, W = sh === 5 ? 4.8 : 2.8;
  for (let j = 0; j < 90000 && nGP < GN; j++) {
    const x = (lhash(j, 1, 1 << 30, 601) - 0.5) * W * R, z = (lhash(j, 2, 1 << 30, 602) - 0.5) * W * R, y = (lhash(j, 3, 1 << 30, 603) - 0.5) * (ell ? 1.6 : 0.16) * R;
    const D = galD(x, y, z, MG, sh); if (lhash(j, 4, 1 << 30, 604) * 1.4 > D) continue;
    const q = nGP * 4, r = hypot(x, z) / R;
    GP[q] = MF9[0] * x + MF9[3] * y + MF9[6] * z; GP[q + 1] = MF9[1] * x + MF9[4] * y + MF9[7] * z; GP[q + 2] = MF9[2] * x + MF9[5] * y + MF9[8] * z;
    const arm = MG[4] === 1 && sh !== 3 ? Math.pow(0.5 + 0.5 * cos(MG[8] * (atan2(z, x) - MG[9] * Math.log(1 + r * 20)) - MG[10]), 3) : 0;
    GP[q + 3] = r < 0.1 || ell ? 0 : arm > 0.7 && lhash(j, 5, 1 << 30, 605) < 0.15 ? 2 : arm > 0.35 ? 1 : 3; nGP++;
  }
  return true;
}
// the great web: points spread by its field (webB) through a ball 400 web cells wide round the map's middle, some 240
// million light-years; built a slice a frame while the map is open so that opening it never stalls, and begun again
// when the middle has gone a quarter of the way to its edge. Colour by field: faint violet walls, pink threads, gold
// knots. From web cell (gwA, gwB, gwC).
const GWN = 22000, GWR = 200; let GWP = new Float32Array(GWN * 4), GWQ = new Float32Array(GWN * 4);
let nGW = 0, gwJ = 0, gwA = 0, gwB = 0, gwC = 0, gwOn = 0, gwBusy = 0, nGQ = 0, gqA = 0, gqB = 0, gqC = 0;
function buildGreat(budget, cx, cy, cz) {
  const a0 = round(cx / GW), b0 = round(cy / GW), c0 = round(cz / GW);
  // (the first ball of a map is shown as it grows; every later one is built out of sight round where the middle is
  // going and takes the place of the old one whole, so the web never empties and fills again before the eye)
  if (!gwOn) { gwOn = 1; gwBusy = 1; nGW = 0; nGQ = 0; gwJ = 0; gwA = gqA = a0; gwB = gqB = b0; gwC = gqC = c0; }
  else if (!gwBusy && max(abs(a0 - gwA), abs(b0 - gwB), abs(c0 - gwC)) > 30) { gwBusy = 2; nGQ = 0; gwJ = 0; gqA = a0; gqB = b0; gqC = c0; }
  if (!gwBusy) return;
  const B = gwBusy === 1 ? GWP : GWQ;
  for (let n = 0; n < budget && gwJ < 360000 && nGQ < GWN; n++, gwJ++) {
    const a = (lhash(gwJ, 1, 1 << 30, 611) - 0.5) * 2 * GWR, b = (lhash(gwJ, 2, 1 << 30, 612) - 0.5) * 2 * GWR, c = (lhash(gwJ, 3, 1 << 30, 613) - 0.5) * 2 * GWR;
    if (a * a + b * b + c * c > GWR * GWR) continue;
    const f = webB(gqA + a, gqB + b, gqC + c); if (lhash(gwJ, 4, 1 << 30, 614) > f * 1.4) continue;
    const q = nGQ * 4; B[q] = a * GW; B[q + 1] = b * GW; B[q + 2] = c * GW; B[q + 3] = f; nGQ++;
  }
  if (gwBusy === 1) nGW = nGQ;
  if (gwJ >= 360000 || nGQ >= GWN) {
    if (gwBusy === 2) { const t = GWP; GWP = GWQ; GWQ = t; nGW = nGQ; gwA = gqA; gwB = gqB; gwC = gqC; if (selM === 3) sel = -2; }
    gwBusy = 0;
  }
}
// the nebulae within twelve nebula cells (some 3,000 light-years each way), from nebula cell (ni, nj, nk)
const MNR = 12, MNB = new Float32Array(600 * 6), MNC = new Int32Array(600 * 3), NCOL = ['#ff6f9a', '#86a9ff', '#6ff0d8', '#8a6a50', '#cfe0ff', '#ffd38a', '#7fe6ff', '#ff7fb0', '#5a4436', '#8fd8ff'];
let nMN = 0, ni = 0, nj = 0, nk = 0;
function buildNeb(cx, cy, cz) {
  nMN = 0; ni = floor(cx / NBC); nj = floor(cy / NBC); nk = floor(cz / NBC);
  for (let k = -MNR; k <= MNR; k++) for (let j = -MNR; j <= MNR; j++) for (let i = -MNR; i <= MNR && nMN < 600; i++) {
    if (i * i + j * j + k * k > MNR * MNR) continue;
    nebOf(ni + i, nj + j, nk + k, NBS); if (NBS[4] < 0) continue;
    const q = nMN * 6; MNB[q] = NBS[0] - ni * NBC; MNB[q + 1] = NBS[1] - nj * NBC; MNB[q + 2] = NBS[2] - nk * NBC; MNB[q + 3] = NBS[3]; MNB[q + 4] = NBS[4]; MNB[q + 5] = NBS[6];
    MNC[nMN * 3] = ni + i; MNC[nMN * 3 + 1] = nj + j; MNC[nMN * 3 + 2] = nk + k; nMN++;
  }
}
// the galaxies around: every galaxy within ten web cells of web cell (wa, wb, wc), and the threads between near
// neighbours
const WR = 10, WG = new Float32Array(21 * 21 * 21 * 6), WGS = new Uint8Array(21 * 21 * 21), WC = new Int32Array(21 * 21 * 21 * 3), WL = new Int32Array(21 * 21 * 21 * 4), WI = new Int32Array(21 * 21 * 21);
let nWG = 0, nWL = 0, wa = 0, wb = 0, wc = 0;
function buildWeb(cx, cy, cz) {
  wa = round(cx / GW); wb = round(cy / GW); wc = round(cz / GW);
  nWG = 0; nWL = 0; WI.fill(-1);
  for (let c = -WR; c <= WR; c++) for (let b = -WR; b <= WR; b++) for (let a = -WR; a <= WR; a++) {
    galaxyOf(wa + a, wb + b, wc + c, GG); if (!GG[4]) continue;
    const q = nWG * 6; WG[q] = GG[0] - wa * GW; WG[q + 1] = GG[1] - wb * GW; WG[q + 2] = GG[2] - wc * GW; WG[q + 3] = GG[3]; WG[q + 4] = GG[4]; WG[q + 5] = GG[11]; WGS[nWG] = GG[14];
    WC[nWG * 3] = wa + a; WC[nWG * 3 + 1] = wb + b; WC[nWG * 3 + 2] = wc + c; WI[a + WR + 21 * (b + WR + 21 * (c + WR))] = nWG; nWG++;
  }
  // threads: each galaxy to its two nearest within 1.9 web cells (they are looked for in the cells next to its own)
  for (let i = 0; i < nWG; i++) {
    let b1 = -1, d1 = 1.9 * GW, b2 = -1, d2 = 1.9 * GW; const a0 = WC[i * 3] - wa + WR, b0 = WC[i * 3 + 1] - wb + WR, c0 = WC[i * 3 + 2] - wc + WR;
    for (let c = max(c0 - 2, 0); c <= min(c0 + 2, 20); c++) for (let b = max(b0 - 2, 0); b <= min(b0 + 2, 20); b++) for (let a = max(a0 - 2, 0); a <= min(a0 + 2, 20); a++) {
      const j = WI[a + 21 * (b + 21 * c)]; if (j < 0 || j === i) continue;
      const d = hypot(WG[i * 6] - WG[j * 6], WG[i * 6 + 1] - WG[j * 6 + 1], WG[i * 6 + 2] - WG[j * 6 + 2]);
      if (d < d1) { d2 = d1; b2 = b1; d1 = d; b1 = j; } else if (d < d2) { d2 = d; b2 = j; }
    }
    if (b1 > i) { WL[nWL * 2] = i; WL[nWL * 2 + 1] = b1; nWL++; }
    if (b2 > i) { WL[nWL * 2] = i; WL[nWL * 2 + 1] = b2; nWL++; }
  }
}
// every place in the logbook, where it is in space (star cells): shown on the map at every scale, and can be picked
const MKP = new Float64Array(120 * 3), MKE = []; let nMK = 0;
function buildMarks() {
  nMK = 0; MKE.length = 0; const seen = {};
  for (const e of LOG) {
    let x, y, z, cell = null; const k = e.k;
    if (k[0] === 4 || k[0] === 6) { galaxyOf(k[1], k[2], k[3], GG); if (!GG[4]) continue; x = GG[0]; y = GG[1]; z = GG[2]; }
    else if (k[0] === 5) { nebOf(k[1], k[2], k[3], NBS); if (NBS[4] < 0) continue; x = NBS[0]; y = NBS[1]; z = NBS[2]; }
    else { const c = (k[0] === 2 || k[0] === 7 ? k[1] + ',' + k[2] + ',' + k[3] : e.s).split(',').map(Number); cell = c; starOf(c[0], c[1], c[2], STB, 0); if (STB[3]) { x = STB[0] / SYS; y = STB[1] / SYS; z = STB[2] / SYS; } else { x = c[0]; y = c[1]; z = c[2]; } }
    if (!(x === x)) continue;
    // (several in one system: one sign, the newest named and the rest counted)
    const key = x + ',' + y + ',' + z; if (key in seen) { MKE[seen[key]].more++; continue; }
    seen[key] = nMK; MKP[nMK * 3] = x; MKP[nMK * 3 + 1] = y; MKP[nMK * 3 + 2] = z; MKE.push({ e, more: 0, cell }); nMK++;
  }
}
// The worlds of the system in star cell (ix, iy, iz), for the map: name, palette, radius, ring, orbit, tilt, where on
// the orbit, moons. By the same rules as fillSystem (space.js), which cannot be asked without making that system the
// camera's: a change there to how many planets there are, their orbits or the order of the bodies belongs here too.
function sysOf(ix, iy, iz) {
  const L = [];
  if (!ix && !iy && !iz) {
    const d = (x, y, z) => hypot(x - HSUN[0], y - HSUN[1], z - HSUN[2]), w = (k, pal, R, ring, orr, inc, ph, moon, sea, volc) => L.push({ n: k === 1 ? 'Home' : nameOf(0, 0, 0, 20 + k), k, kd: worldKind(pal, R, sea, volc, 0, false), pal, R, ring, orr, inc, ph, moon });
    w(5, 4, 5000, 0, 3.4e5, 0.05, 1, 0, 0.46, 1); w(6, 2, 14000, 0, 1.6e6, 0.08, 4, 0, 0.22, 0.15); w(7, 3, 22000, 1, 2.8e6, -0.06, 2.2, 0, 0.42, 0.1);
    w(1, 0, 8000, 0, d(0, -8000, 0), 0, 0.6, 0, 0.4, 0.3); w(2, 1, 2600, 1, d(16000, 26000, -14000), 0.02, 0.75, 2, 0.58, 0.2);
    return L.concat(giantsOf(0, 0, 0)).sort((a, b) => a.orr - b.orr);
  }
  starOf(ix, iy, iz, STB, 0); if (!STB[3]) return L;
  const h = (k) => hash3(ix, iy, iz, k), ty = STB[5]; let k = ty === 1 || ty === 4 ? 2 : 1, orr = ty === 2 ? 5e5 : ty === 4 ? 5.5e5 : ty === 1 ? 2.2e5 : 1.6e5;
  for (let p = 0, np = 2 + (h(8) * 3.99 | 0); p < np && k < 14; p++) {
    orr *= 1.5 + h(10 + p);
    const moon = h(110 + p) < 0.5 ? 1 : 0;
    const pal = ty === 4 || (ty === 2 && !p) ? 4 : 1 + (h(60 + p) * 4.99 | 0), R = 3000 + 21000 * h(20 + p) * h(30 + p), wt = h(80 + p);
    const sea = wt < 0.18 ? 0.66 + 0.06 * h(81 + p) : wt < 0.34 ? 0.08 + 0.1 * h(81 + p) : 0.28 + 0.3 * h(81 + p), volc = pal === 4 ? 1 : h(140 + p) < 0.45 ? 0.15 + 0.7 * h(141 + p) : 0;
    L.push({ n: nameOf(ix, iy, iz, 20 + k), k, kd: worldKind(pal, R, sea, volc, ty, ty === 2 && !p), pal, R, ring: h(50 + p) < 0.28 ? 1 : 0, orr, inc: (h(100 + p) - 0.5) * 0.3, ph: h(90 + p) * TAU, moon });
    k += 1 + moon;
  }
  return L.concat(giantsOf(ix, iy, iz)).sort((a, b) => a.orr - b.orr);
}
let nsKey = '', nsSys = null, nsN = '', nbR = 0, nbX = 0, nbY = 0, apLand = 0; const NSP = new Float64Array(3);
// what is picked (of kind m, number s): PO the origin its list counts from, PA where it is from there
function mapPick(m, s) {
  if (m === 0) { PO[0] = mcx; PO[1] = mcy; PO[2] = mcz; PA[0] = MS[s * 5]; PA[1] = MS[s * 5 + 1]; PA[2] = MS[s * 5 + 2]; }
  else if (m === 1) { PO[0] = MG[0]; PO[1] = MG[1]; PO[2] = MG[2]; PA[0] = GP[s * 4]; PA[1] = GP[s * 4 + 1]; PA[2] = GP[s * 4 + 2]; }
  else if (m === 2) { PO[0] = wa * GW; PO[1] = wb * GW; PO[2] = wc * GW; PA[0] = WG[s * 6]; PA[1] = WG[s * 6 + 1]; PA[2] = WG[s * 6 + 2]; }
  else if (m === 3) { PO[0] = gwA * GW; PO[1] = gwB * GW; PO[2] = gwC * GW; PA[0] = GWP[s * 4]; PA[1] = GWP[s * 4 + 1]; PA[2] = GWP[s * 4 + 2]; }
  else if (m === 4) { PO[0] = ni * NBC; PO[1] = nj * NBC; PO[2] = nk * NBC; PA[0] = MNB[s * 6]; PA[1] = MNB[s * 6 + 1]; PA[2] = MNB[s * 6 + 2]; }
  else if (m === 6) { const w = nsSys[s], r = w.orr / SYS; PO[0] = NSP[0]; PO[1] = NSP[1]; PO[2] = NSP[2]; PA[0] = cos(w.ph) * r; PA[1] = w.inc * sin(w.ph) * r; PA[2] = sin(w.ph) * r; }
  else { PO[0] = PO[1] = PO[2] = 0; PA[0] = MKP[s * 3]; PA[1] = MKP[s * 3 + 1]; PA[2] = MKP[s * 3 + 2]; }
}
// how far from the camera what mapPick found is, in words
const pickFar = () => howFar(hypot(PO[0] + PA[0] - MCM[0], PO[1] + PA[1] - MCM[1], PO[2] + PA[2] - MCM[2]) * SYS);
// Once a frame while the map is open: what has been left behind by the map's middle is worked out again round where
// it is now (only what is in the picture at this scale, and one list a frame, so moving never stalls)
let mwT = 0;
function mapFeed(dt) {
  const x = MPV[0], y = MPV[1], z = MPV[2];
  buildGreat(mD > 2e6 ? 14000 : mD > 2e5 ? 6000 : 1500, MPV[3], MPV[4], MPV[5]);
  // (each list is kept close round the middle: worked out again after one cell's move, and drawn fading out toward
  // its rim, so that what is known moves along with the middle as a soft ball of light and nothing springs up or drops
  // out at an edge)
  if (mD < 380 && max(abs(x - mcx), abs(y - mcy), abs(z - mcz)) > 1) { buildStars(x, y, z); if (selM === 0) sel = -2; }
  else if (mD > 3 && mD < 4e4 && max(abs(x / NBC - ni - 0.5), abs(y / NBC - nj - 0.5), abs(z / NBC - nk - 0.5)) > 1.5) { buildNeb(x, y, z); if (selM === 4) sel = -2; }
  else if (mD < 9e5 && hypot(x - mgx, y - mgy, z - mgz) > 1500) { if (buildGal(x, y, z) && selM === 1) sel = -2; }
  else if (mD < 2.4e7 && max(abs(x / GW - wa), abs(y / GW - wb), abs(z / GW - wc)) > 1) { buildWeb(x, y, z); if (selM === 2) sel = -2; }
  // where the map's middle is, in words
  if ((mwT -= dt) < 0) {
    mwT = 0.4;
    if (hypot(x - MCM[0], y - MCM[1], z - MCM[2]) < 0.02 * mD + 0.3) mapWhere = mapYou;
    else mapWhere = 'the map is ' + (mgKey && nGP && hypot(x - MG[0], y - MG[1], z - MG[2]) < 1.2 * MG[3] && !/between/.test(regionOf(round(x), round(y), round(z))) ? `over ${regionOf(round(x), round(y), round(z))} of ${mgName}` : 'between the galaxies') + ' · ' + howFar(hypot(x - MCM[0], y - MCM[1], z - MCM[2]) * SYS) + ' from you';
  }
}
let mc = 1, ms = 0, mcp2 = 1, msp = 0;
function mproj(x, y, z) {
  x += MOX; y += MOY; z += MOZ;
  const x1 = ms * z - mc * x, z1 = ms * x + mc * z, y1 = mcp2 * y - msp * z1, z2 = msp * y + mcp2 * z1, dep = mD + z2;
  if (dep < mD * 0.04) return false;
  const f = ovH * 0.9 / dep; PJ[0] = ovW * 0.5 + x1 * f; PJ[1] = ovH * 0.5 - y1 * f; PJ[2] = dep;
  return true;
}
const LEVELS = ['WORLDS', 'SYSTEM', 'STARS AROUND', 'GALAXY', 'GALAXIES AROUND', 'COSMIC WEB'], GCOL = ['#ffd9a0', '#b4ceff', '#ff8fcf', '#8f9ccf'], WCOL = ['#ffd9a0', '#a9c8ff', '#ffb0d8'];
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
  // The system the map's middle sits in (the star nearest it, within reach of the ring), once the map has drawn near
  // it: the orbits of its worlds, each world a dot in its colour where it is on its orbit, and their names and kinds.
  // A system is far too small to see at the scale of the stars, so it is shown enlarged in a bubble (the outermost
  // orbit some 80 px out, the names beside) until the map is close enough to show it as it is, each name by its world.
  // Only this one, never what is merely looked at: to read another system, take the map to its star.
  const aB = a * (1 - sst(5, 12, mD)); nbR = 0; let nsJ = -1; // (nsJ: the star whose system is shown as it is: then only it and its worlds are picked, not what lies far behind)
  if (aB > 0.01) {
    let bj = -1, bq = 0.6 * 0.6;
    for (let j = 0; j < nMS; j++) { const q = j * 5, x = mcx + MS[q] - MPV[0], y = mcy + MS[q + 1] - MPV[1], z = mcz + MS[q + 2] - MPV[2], d = x * x + y * y + z * z; if (d < bq) { bq = d; bj = j; } }
    mo(mcx, mcy, mcz);
    if (bj >= 0 && mproj(MS[bj * 5], MS[bj * 5 + 1], MS[bj * 5 + 2])) {
      const cx = MC[bj * 3], cy = MC[bj * 3 + 1], cz = MC[bj * 3 + 2], key = cx + ',' + cy + ',' + cz;
      NSP[0] = mcx + MS[bj * 5]; NSP[1] = mcy + MS[bj * 5 + 1]; NSP[2] = mcz + MS[bj * 5 + 2];
      if (key !== nsKey) { if (selM === 6) sel = -2; nsKey = key; nsSys = sysOf(cx, cy, cz); nsN = (cx || cy || cz ? nameOf(cx, cy, cz, 9) : 'The home sun') + ', ' + starKind(cx, cy, cz, MS[bj * 5 + 4], MS[bj * 5 + 3]); }
      const px = PJ[0], py = PJ[1], out = nsSys.length ? nsSys[nsSys.length - 1].orr / SYS : 1e-3, real = ovH * 0.9 / PJ[2], big = 80 * dpr / out, bub = real < big, k = max(real, big), ro = out * k;
      const T = nsSys.map((w) => w.n + ' · ' + w.kd + (w.ring ? ' · ringed' : '') + (w.moon ? w.moon > 1 ? ' · ' + w.moon + ' moons' : ' · a moon' : ''));
      X2.font = `${11 * dpr}px ui-monospace,Consolas,monospace`; X2.lineWidth = dpr;
      if (bub) { nbR = ro + 8 * dpr; nbX = px; nbY = py; } else if (aB > 0.5) nsJ = bj;
      if (bub) { X2.globalAlpha = aB * 0.72; X2.fillStyle = '#04020c'; X2.beginPath(); X2.arc(px, py, ro + 8 * dpr, 0, TAU); X2.fill(); X2.globalAlpha = aB * 0.25; X2.strokeStyle = '#ffe6a8'; X2.stroke(); }
      // (the label of what is picked sits just above the middle: the names keep clear of it)
      const LB = [W2 / 2 - 340 * dpr, H2 / 2 - 16 * dpr, 680 * dpr];
      for (let n = 0; n < nsSys.length; n++) {
        const w = nsSys[n], r = w.orr / SYS * k; X2.globalAlpha = aB * 0.75; X2.strokeStyle = X2.fillStyle = w.c || PCOL[w.pal]; X2.beginPath(); let wx = 0, wy = 0;
        for (let j = 0; j <= 96; j++) {
          const t = w.ph + j / 96 * TAU, x = cos(t), z = sin(t), z1 = ms * x + mc * z, sx = px + (ms * z - mc * x) * r, sy = py - (mcp2 * w.inc * z - msp * z1) * r;
          if (j) X2.lineTo(sx, sy); else { X2.moveTo(sx, sy); wx = sx; wy = sy; }
        }
        X2.stroke(); X2.globalAlpha = aB; const rr = clamp(1.6 + w.R / 4500, 2.4, 6.5) * dpr; X2.beginPath(); X2.arc(wx, wy, w.g ? rr * 1.5 : rr, 0, TAU); X2.fill();
        if (w.ring) { X2.beginPath(); X2.ellipse(wx, wy, rr * 2, rr * 0.7, -0.4, 0, TAU); X2.stroke(); }
        // (as it is, a world can be picked: travel goes to it and down to its ground)
        if (!bub) { const dd = hypot(wx - W2 / 2, wy - H2 / 2); if (dd * 0.6 < bd && aB > 0.5) { bd = dd * 0.6; bs = n; bm = 6; } }
        if (!bub) {
          // (as it is: each name by its world, where it does not run over another)
          const tw = X2.measureText(T[n]).width, lx = wx + rr + 6 * dpr, ly = wy + 4 * dpr; X2.textAlign = 'start';
          let free = wx > 0 && wx < W2 && ly > 70 * dpr && ly < H2 - 70 * dpr; for (let q = 0; q < LB.length && free; q += 3) if (abs(LB[q + 1] - ly) < 13 * dpr && lx < LB[q] + LB[q + 2] && LB[q] < lx + tw) free = false;
          if (free) { LB.push(lx, ly, tw); X2.fillStyle = '#f6efff'; X2.globalAlpha = aB * 0.9; X2.fillText(T[n], lx, ly); }
        }
      }
      X2.globalAlpha = aB; X2.fillStyle = SCOL[MS[bj * 5 + 3] | 0] || '#fff'; X2.beginPath(); X2.arc(px, py, 3.5 * dpr, 0, TAU); X2.fill();
      if (bub) {
        // (in the bubble: the star's name over it, the worlds listed beside, on the side that has room)
        T.unshift(nsN); const tw = T.reduce((m, t) => max(m, X2.measureText(t).width), 0) + 22 * dpr, lh = 15 * dpr;
        const rx = ro + 16 * dpr, bx = px + rx + tw < W2 - 8 * dpr ? px + rx : max(px - rx - tw, 8 * dpr), by = clamp(py - T.length * lh / 2, 92 * dpr, H2 - 84 * dpr - T.length * lh);
        X2.globalAlpha = aB * 0.75; X2.fillStyle = '#04020c'; X2.fillRect(bx - 6 * dpr, by - 4 * dpr, tw + 6 * dpr, T.length * lh + 6 * dpr); X2.textAlign = 'start';
        for (let j = 0; j < T.length; j++) {
          X2.globalAlpha = aB; if (j) { X2.fillStyle = nsSys[j - 1].c || PCOL[nsSys[j - 1].pal]; X2.beginPath(); X2.arc(bx + 3 * dpr, by + j * lh + 6 * dpr, 3 * dpr, 0, TAU); X2.fill(); }
          X2.fillStyle = j ? '#f6efff' : '#ffe6a8'; X2.globalAlpha = aB * 0.9; X2.fillText(T[j], bx + (j ? 12 : 0) * dpr, by + j * lh + 10 * dpr);
        }
      } else if (hypot(px - W2 / 2, py - H2 / 2) > 60 * dpr) { X2.textAlign = 'center'; X2.fillStyle = '#ffe6a8'; X2.globalAlpha = aB; X2.fillText(nsN, px, py - 12 * dpr); }
      X2.textAlign = 'start';
    }
  }
  // the web: threads, then each galaxy as a glow its size
  if (aWeb > 0.01) {
    mo(wa * GW, wb * GW, wc * GW);
    X2.globalAlpha = aWeb * 0.16; X2.strokeStyle = '#b9a2ff'; X2.lineWidth = dpr; X2.beginPath();
    for (let l = 0; l < nWL; l++) {
      const i = WL[l * 2] * 6, j = WL[l * 2 + 1] * 6;
      if (hypot(WG[i] + MOX, WG[i + 1] + MOY, WG[i + 2] + MOZ) > 7.5 * GW || !mproj(WG[i], WG[i + 1], WG[i + 2])) continue; const x0 = PJ[0], y0 = PJ[1];
      if (!mproj(WG[j], WG[j + 1], WG[j + 2])) continue; X2.moveTo(x0, y0); X2.lineTo(PJ[0], PJ[1]);
    }
    X2.stroke();
    for (let i = 0; i < nWG; i++) {
      const q = i * 6; if (!mproj(WG[q], WG[q + 1], WG[q + 2])) continue;
      const s = max(1.2 * dpr, WG[q + 3] * ovH * 0.9 / PJ[2] * 0.6); if (s > ovH * 0.45) continue; // (the one the eye is inside of)
      const rim = 1 - sst(6, 9, hypot(WG[q] + MOX, WG[q + 1] + MOY, WG[q + 2] + MOZ) / GW); if (rim < 0.02) continue;
      X2.globalAlpha = aWeb * rim * min(1, 0.35 + 3e5 / PJ[2]) * (1 - sst(0.2, 0.45, s / ovH)); X2.fillStyle = WCOL[WG[q + 5] | 0];
      if (s < 3 * dpr) X2.fillRect(PJ[0] - s / 2, PJ[1] - s / 2, s, s); else { X2.beginPath(); X2.ellipse(PJ[0], PJ[1], s, s * (WG[q + 4] === 2 ? 0.75 : 0.4), myaw + i, 0, TAU); X2.fill(); }
      if (mode === 2 && rim > 0.3) { const dd = hypot(PJ[0] - W2 / 2, PJ[1] - H2 / 2); if (dd < bd) { bd = dd; bs = i; bm = 2; } }
    }
  }
  // the great web: walls, threads and knots
  if (aGW > 0.01) {
    const ps = 1.4 * dpr; X2.globalCompositeOperation = 'lighter'; mo(gwA * GW, gwB * GW, gwC * GW);
    for (let j = 0; j < nGW; j++) {
      const q = j * 4; if (!mproj(GWP[q], GWP[q + 1], GWP[q + 2])) continue;
      const f = GWP[q + 3], rim = 1 - sst(95, 168, hypot(GWP[q] + MOX, GWP[q + 1] + MOY, GWP[q + 2] + MOZ) / GW); if (rim < 0.02) continue;
      X2.globalAlpha = aGW * rim * min(1, 0.1 + 0.7 * f) * clamp(1.6 - 0.6 * PJ[2] / mD, 0.25, 1); X2.fillStyle = f > 0.75 ? '#ffd9a0' : f > 0.45 ? '#ff9fd6' : '#9c86ff';
      X2.fillRect(PJ[0], PJ[1], ps, ps);
      if (mode === 3 && f > 0.3 && rim > 0.3) { const dd = hypot(PJ[0] - W2 / 2, PJ[1] - H2 / 2); if (dd < bd) { bd = dd; bs = j; bm = 3; } }
    }
    X2.globalCompositeOperation = 'source-over';
  }
  // the galaxy
  mo(MG[0], MG[1], MG[2]);
  if (aGal > 0.01) for (let j = 0; j < nGP; j++) {
    const q = j * 4; if (!mproj(GP[q], GP[q + 1], GP[q + 2])) continue;
    const c = GP[q + 3]; X2.globalAlpha = aGal * (c === 3 ? 0.35 : c === 2 ? 0.95 : 0.7); X2.fillStyle = GCOL[c]; X2.fillRect(PJ[0], PJ[1], (c === 2 ? 2 : 1.3) * dpr, (c === 2 ? 2 : 1.3) * dpr);
    if (mode === 1) { const dd = hypot(PJ[0] - W2 / 2, PJ[1] - H2 / 2); if (dd < bd) { bd = dd; bs = j; bm = 1; } }
  }
  // the nebulae around: soft discs their size, nearer than the stars when the pick is close
  const aNb = a * sst(3, 25, mD) * (1 - sst(5000, 4e4, mD));
  if (aNb > 0.01) {
    mo(ni * NBC, nj * NBC, nk * NBC);
    X2.globalCompositeOperation = 'lighter';
    for (let j = 0; j < nMN; j++) {
      const q = j * 6; if (!mproj(MNB[q], MNB[q + 1], MNB[q + 2])) continue;
      // (a faint disc with a rim: many lie one over another, and the stars in and behind them must stay readable)
      const rim = 1 - sst(7, 10, hypot(MNB[q] + MOX, MNB[q + 1] + MOY, MNB[q + 2] + MOZ) / NBC); if (rim < 0.02) continue;
      const s = max(2.2 * dpr, MNB[q + 3] * ovH * 0.9 / PJ[2]), big = sst(5 * dpr, 30 * dpr, s); X2.globalAlpha = aNb * rim * (MNB[q + 4] === 3 || MNB[q + 4] === 8 ? 0.35 : 0.5) * (1 - 0.72 * big); X2.fillStyle = X2.strokeStyle = NCOL[MNB[q + 4]];
      X2.beginPath(); X2.arc(PJ[0], PJ[1], s, 0, TAU); X2.fill(); if (big > 0.05) { X2.globalAlpha = aNb * rim * 0.5 * big; X2.lineWidth = dpr; X2.stroke(); }
      if (mode < 2 && aNb > 0.3 && rim > 0.3 && nsJ < 0) { const dd = hypot(PJ[0] - W2 / 2, PJ[1] - H2 / 2) - min(s, 30 * dpr); if (dd < bd) { bd = max(dd, 0); bs = j; bm = 4; } }
    }
    X2.globalCompositeOperation = 'source-over';
  }
  // the stars around
  mo(mcx, mcy, mcz);
  if (aSt > 0.01) for (let j = 0; j < nMS; j++) {
    const q = j * 5; if (!mproj(MS[q], MS[q + 1], MS[q + 2])) continue;
    // (the real stars are brightest round the middle, and thin out into the galaxy's own light at the rim of what is known)
    const rim = 1 - sst(5, 8, hypot(MS[q] + MOX, MS[q + 1] + MOY, MS[q + 2] + MOZ)); if (rim < 0.02) continue;
    const s = max(1.2, min(5, 9 / PJ[2])) * dpr * (0.75 + 0.25 * rim); X2.globalAlpha = aSt * rim * min(1, 14 / PJ[2] + 0.35); X2.fillStyle = SCOL[MS[q + 3] | 0] || '#fff';
    X2.fillRect(PJ[0] - s / 2, PJ[1] - s / 2, s, s);
    if (mode === 0) { const dd = hypot(PJ[0] - W2 / 2, PJ[1] - H2 / 2); if (dd < bd && aSt > 0.4 && rim > 0.3 && (nsJ < 0 || j === nsJ)) { bd = dd; bs = j; bm = 0; } }
  }
  // the places of the logbook, at every scale: a diamond each, and a name where there is room for it. One near the
  // ring is picked before anything else
  mo(0, 0, 0); X2.font = `${11 * dpr}px ui-monospace,Consolas,monospace`; X2.textAlign = 'center';
  const LB = [];
  for (let j = 0; j < nMK; j++) {
    if (!mproj(MKP[j * 3], MKP[j * 3 + 1], MKP[j * 3 + 2])) continue;
    const px = PJ[0], py = PJ[1], s = 5 * dpr; if (px < -50 || py < -50 || px > W2 + 50 || py > H2 + 50) continue;
    X2.globalAlpha = a; X2.fillStyle = '#06030f'; X2.strokeStyle = '#7dffd0'; X2.lineWidth = 1.5 * dpr;
    X2.beginPath(); X2.moveTo(px, py - s); X2.lineTo(px + s, py); X2.lineTo(px, py + s); X2.lineTo(px - s, py); X2.closePath(); X2.fill(); X2.stroke();
    const dd = hypot(px - W2 / 2, py - H2 / 2); // (with a system shown as it is, only the marks in it: one far behind it is not what the middle is on)
    if (dd < bd + 8 * dpr && (nsJ < 0 || (MKE[j].cell && MKE[j].cell.join(',') === nsKey))) { bd = max(dd - 8 * dpr, 0); bs = j; bm = 5; }
    const t = MKE[j].e.n + (MKE[j].more ? ' +' + MKE[j].more : ''), w = X2.measureText(t).width / 2 + 4 * dpr, ly = py + s + 13 * dpr;
    let free = !(sel === j && selM === 5) && LB.length < 42 && ly > 70 * dpr && ly < H2 - 70 * dpr; for (let q = 0; q < LB.length && free; q += 3) if (abs(LB[q] - px) < LB[q + 2] + w && abs(LB[q + 1] - ly) < 14 * dpr) free = false;
    if (free) { LB.push(px, ly, w); X2.fillStyle = '#7dffd0'; X2.globalAlpha = a * 0.85; X2.fillText(t, px, ly); }
  }
  // what is picked, in words (worked out again only when it changes)
  if (bs !== sel || bm !== selM) {
    sel = bs; selM = bm; selTxt = '';
    if (sel >= 0) {
      mapPick(selM, sel); const far = pickFar();
      if (selM === 0) { const c = sel * 3, x = MC[c], y = MC[c + 1], z = MC[c + 2], here0 = x === sysX && y === sysY && z === sysZ; selTxt = (x || y || z ? nameOf(x, y, z, 9) : 'The home sun') + ', ' + starKind(x, y, z, MS[sel * 5 + 4], MS[sel * 5 + 3]) + (starNeb(x, y, z, NBS)[4] >= 0 ? ', in its ' + NBKIND[NBS[4]] : '') + (here0 ? ' · this system' : ' · ' + far + ' · click to travel'); }
      if (selM === 1) selTxt = regionOf(round(PO[0] + PA[0]), round(PO[1] + PA[1]), round(PO[2] + PA[2])) + ' of ' + mgName + ' · ' + far + ' · click to travel';
      if (selM === 2) { const q = sel * 6, c = sel * 3; selTxt = galName(WC[c], WC[c + 1], WC[c + 2]).replace(/^t/, 'T') + ', ' + galKind(WG[q + 4], WGS[sel]) + ' · ' + far + ' · click to travel'; }
      if (selM === 4) { const q = sel * 6, c = sel * 3; selTxt = nebName(MNC[c], MNC[c + 1], MNC[c + 2], MNB[q + 4]).replace(/^./, (x) => x.toUpperCase()) + ' · ' + far + ' · click to travel'; }
      if (selM === 3) selTxt = (GWP[sel * 4 + 3] > 0.75 ? 'A supercluster' : 'A thread of galaxies') + ' · ' + far + ' · click to travel';
      if (selM === 6) { const w = nsSys[sel]; selTxt = w.n + ', ' + w.kd + ' of ' + nsN.split(',')[0] + ' · ' + far + (w.g ? ' · click to travel there' : ' · click to travel there and land'); }
      if (selM === 5) selTxt = '◆ ' + MKE[sel].e.n + (MKE[sel].more ? ' (and ' + MKE[sel].more + ' more in the logbook)' : '') + ' · ' + far + ' · click to go back there';
    }
  }
  // you are here; what is picked; the scale; where you are; the keys
  X2.globalAlpha = a; X2.strokeStyle = '#ffe6a8'; X2.lineWidth = 1.5 * dpr;
  X2.beginPath(); X2.arc(W2 / 2, H2 / 2, 7 * dpr, 0, TAU); X2.stroke();
  X2.font = `${12 * dpr}px ui-monospace,Consolas,monospace`; X2.textAlign = 'center'; X2.fillStyle = '#f6efff';
  if (sel >= 0) {
    mapPick(selM, sel); mo(PO[0], PO[1], PO[2]); const ok = mproj(PA[0], PA[1], PA[2]);
    if (ok) {
      const s = 10 * dpr, ex = PJ[0] - W2 / 2, ey = PJ[1] - H2 / 2, el = hypot(ex, ey); 
      X2.strokeStyle = '#ffe6a8'; X2.strokeRect(PJ[0] - s, PJ[1] - s, 2 * s, 2 * s);
      { const w = min(X2.measureText(selTxt).width, W2 - 24 * dpr) / 2 + 8 * dpr, lx = clamp(PJ[0], w, W2 - w), lift = nbR && hypot(PJ[0] - nbX, PJ[1] - nbY) < nbR ? nbR - (nbY - PJ[1]) : 0, ly = PJ[1] - s - 6 * dpr - lift < 84 * dpr ? PJ[1] + s + 16 * dpr + (lift ? nbR + nbY - PJ[1] : 0) : PJ[1] - s - 6 * dpr - lift; X2.fillStyle = '#04020c'; X2.globalAlpha = a * 0.75; X2.fillRect(lx - w, ly - 13 * dpr, 2 * w, 18 * dpr); X2.globalAlpha = a; X2.fillStyle = selM === 5 ? '#7dffd0' : '#f6efff'; X2.fillText(selTxt, lx, ly, W2 - 24 * dpr); X2.fillStyle = '#f6efff'; }
      if (el > 22 * dpr) { X2.globalAlpha = a * 0.3; X2.beginPath(); X2.moveTo(W2 / 2 + ex / el * 8 * dpr, H2 / 2 + ey / el * 8 * dpr); X2.lineTo(PJ[0] - ex / el * s, PJ[1] - ey / el * s); X2.stroke(); X2.globalAlpha = a; }
    }
  }
  // where you are, when the map has been centred on something else
  mo(0, 0, 0);
  if (hypot(MPV[0] - MCM[0], MPV[1] - MCM[1], MPV[2] - MCM[2]) > 0.02 * mD && mproj(MCM[0], MCM[1], MCM[2])) {
    { const s = 5 * dpr; X2.strokeStyle = '#9fe8ff'; X2.fillStyle = '#9fe8ff'; X2.beginPath(); X2.moveTo(PJ[0], PJ[1] - s); X2.lineTo(PJ[0] + s, PJ[1]); X2.lineTo(PJ[0], PJ[1] + s); X2.lineTo(PJ[0] - s, PJ[1]); X2.closePath(); X2.stroke(); X2.fillText('you', PJ[0], PJ[1] + s + 14 * dpr); X2.fillStyle = '#f6efff'; }
  }
  const lv = mD < 0.12 ? 0 : mD < 1.5 ? 1 : mD < 450 ? 2 : mD < 1.5e5 ? 3 : mD < 4e6 ? 4 : 5;
  for (let k = 0; k < 6; k++) { X2.globalAlpha = a * (k === lv ? 1 : 0.35); X2.fillText(LEVELS[k], W2 / 2 + (k - 2.5) * min(140 * dpr, W2 / 6.3), 34 * dpr, W2 / 6.6); }
  // a scale bar: a round number of light-years about 120 px long at the depth of the middle of the map
  const u = 120 * dpr * mD / (ovH * 0.9) * SYS / 1e7, p10 = Math.pow(10, floor(Math.log10(u))), nice = u / p10 < 2 ? p10 : u / p10 < 5 ? 2 * p10 : 5 * p10, bw = nice / u * 120 * dpr;
  X2.globalAlpha = a * 0.7; X2.strokeStyle = '#f6efff'; X2.lineWidth = dpr; X2.beginPath(); X2.moveTo(24 * dpr, H2 - 52 * dpr); X2.lineTo(24 * dpr + bw, H2 - 52 * dpr); X2.moveTo(24 * dpr, H2 - 56 * dpr); X2.lineTo(24 * dpr, H2 - 48 * dpr); X2.moveTo(24 * dpr + bw, H2 - 56 * dpr); X2.lineTo(24 * dpr + bw, H2 - 48 * dpr); X2.stroke();
  X2.textAlign = 'start'; X2.fillText(nice < 1 ? (nice * 63241 | 0).toLocaleString('en') + ' times the sun\'s distance' : howFar(nice * 1e7), 24 * dpr, H2 - 62 * dpr); X2.textAlign = 'center';
  X2.globalAlpha = a * 0.75; X2.fillText(mapWhere, W2 / 2, 56 * dpr, W2 - 24 * dpr);
  X2.globalAlpha = a * 0.7; X2.fillText((hov ? 'hover: mouse turns the map · W A S D move level, Q E down and up' : 'mouse looks about · W A S D fly where you look, Q E down and up') + ' (Shift: faster) · wheel zooms · J hover · N closes', W2 / 2, H2 - 40 * dpr, W2 - 24 * dpr);
  X2.fillText('C brings the map to what is picked, R back to you · click or Enter travels there', W2 / 2, H2 - 22 * dpr, W2 - 24 * dpr);
  X2.textAlign = 'start';
}
function openMap() {
  if (mapOn) return;
  here(); galList(); nebList(); for (let j = 0; j < 3; j++) MCM[j] = CAMU[j] / SYS;
  const cx = round(MCM[0]), cy = round(MCM[1]), cz = round(MCM[2]), G = nGL ? GL : null;
  const wB = webB(round(cx / GW), round(cy / GW), round(cz / GW)), onW = wB < 0.02 ? 'at the edge of a great void' : wB < 0.3 ? 'on a wall of galaxies' : wB < 0.75 ? 'on a thread of the cosmic web' : 'in a supercluster';
  mapWhere = mapYou = (glIn > 0.01 && G ? `you are in ${regionOf(cx, cy, cz)} of ${galName(G[13], G[14], G[15])}, ${aGal(G[4], GLS[0])}` : 'you are between the galaxies') + ', ' + onW;
  // (the map opens on where it was left if it had not yet closed all the way, else on the camera, looking the way
  // the camera looks in space and the same way round, so what is ahead in the view is ahead on the map)
  mapOn = true; body.classList.add('mp'); release(); if (mapK < 0.05) { lD = Math.log(0.05); { const cp = cos(F[PIT]); toU(cp * sin(F[YAW]), sin(F[PIT]), -cp * cos(F[YAW])); myaw = atan2(DIRU[0], DIRU[2]); mpit = clamp(Math.asin(clamp(DIRU[1], -1, 1)), -1.55, 1.55); } for (let j = 0; j < 6; j++) MPV[j] = MCM[j % 3]; } mapZ = 30; sel = -1;
  const x = MPV[3], y = MPV[4], z = MPV[5]; buildStars(x, y, z); mgKey = '?'; buildGal(x, y, z); buildWeb(x, y, z); buildNeb(x, y, z); gwOn = 0; buildMarks();
}
// Closing it leaves the camera looking the way the map looked (the direction in space, turned into the camera's own
// frame: on a planet that frame is the ground's)
function closeMap() {
  if (!mapOn) return;
  mapOn = false; body.classList.remove('mp'); mapW = mapS = mapA = mapDk = mapUp = mapDn = mapF = 0;
  here(); const dx = sin(myaw) * cos(mpit), dy = sin(mpit), dz = cos(myaw) * cos(mpit);
  const lx = MR[0] * dx + MR[3] * dy + MR[6] * dz, ly = MR[1] * dx + MR[4] * dy + MR[7] * dz, lz = MR[2] * dx + MR[5] * dy + MR[8] * dz;
  F[YAW] = atan2(lx, -lz); F[PIT] = clamp(Math.asin(clamp(ly, -1, 1)), -1.55, 1.55);
}
function mapGo() {
  if (sel < 0) return;
  mapPick(selM, sel); const gx = PO[0] + PA[0], gy = PO[1] + PA[1], gz = PO[2] + PA[2];
  if (selM === 5) { logGo(MKE[sel].e); closeMap(); return; }
  // a world: to its star first if that is another system (as the logbook goes back to a place), then to the world,
  // then down to its ground
  if (selM === 6) { const w = nsSys[sel]; logGo({ n: w.n, k: [1, w.k, 0, 0], s: nsKey, b: w.k }); apLand = w.g ? 0 : 1; closeMap(); return; }
  if (selM === 4) { const c = sel * 3; AP[0] = 5; AP[1] = MNC[c]; AP[2] = MNC[c + 1]; AP[3] = MNC[c + 2]; }
  else if (selM === 0) { const c = sel * 3; AP[0] = 2; AP[1] = MC[c]; AP[2] = MC[c + 1]; AP[3] = MC[c + 2]; }
  else if (selM === 1) {
    // the star nearest the picked place
    const x0 = round(gx), y0 = round(gy), z0 = round(gz);
    let found = false;
    for (let r = 0; r < 6 && !found; r++) for (let z = -r; z <= r && !found; z++) for (let y = -r; y <= r && !found; y++) for (let x = -r; x <= r && !found; x++) {
      if (max(abs(x), abs(y), abs(z)) !== r) continue;
      starOf(x0 + x, y0 + y, z0 + z, STB, 0); if (STB[3]) { AP[0] = 2; AP[1] = x0 + x; AP[2] = y0 + y; AP[3] = z0 + z; found = true; }
    }
    if (!found) return;
  } else if (selM === 2) { const c = sel * 3; AP[0] = 4; AP[1] = WC[c]; AP[2] = WC[c + 1]; AP[3] = WC[c + 2]; }
  else {
    // the galaxy nearest the picked place on the great web
    const a0 = round(gx / GW), b0 = round(gy / GW), c0 = round(gz / GW);
    let found = false;
    for (let r = 0; r < 5 && !found; r++) for (let z = -r; z <= r && !found; z++) for (let y = -r; y <= r && !found; y++) for (let x = -r; x <= r && !found; x++) {
      if (max(abs(x), abs(y), abs(z)) !== r) continue;
      galaxyOf(a0 + x, b0 + y, c0 + z, GG); if (GG[4]) { AP[0] = 4; AP[1] = a0 + x; AP[2] = b0 + y; AP[3] = c0 + z; found = true; selTxt = galName(a0 + x, b0 + y, c0 + z).replace(/^t/, 'T'); }
    }
    if (!found) return;
  }
  apName = selTxt.split(' · ')[0]; apS = 0; apD0 = 0;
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
    // The map is flown like the camera is: the mouse looks about from where the eye is (the middle of the map, the
    // ring, is what the eye looks at, a way ahead set by the scale), and W A S D fly where it looks, Q E down and up.
    // The last stretch before straight up or down turns stiffer, as a stop that gives.
    const lim = 1.5608, sg = hov ? 1 : -1, stiff = abs(mpit) > 1.3 && sg * mdy * mpit > 0 ? 0.3 + 0.7 * (lim - abs(mpit)) / (lim - 1.3) : 1;
    let dx = sin(myaw) * cos(mpit), dy = sin(mpit), dz = cos(myaw) * cos(mpit);
    if (mapOn && hov) {
      // hover: the map turns about its middle, and the middle moves level across it
      myaw -= mdx * 0.004; mpit = clamp(mpit + mdy * 0.004 * stiff, -lim, lim);
      const sp = mD * (mapF ? 3 : 1) * dt, fw = mapW - mapS, rt = mapDk - mapA;
      MPV[3] += (sin(myaw) * fw - cos(myaw) * rt) * sp; MPV[4] += (mapUp - mapDn) * sp; MPV[5] += (cos(myaw) * fw + sin(myaw) * rt) * sp;
    } else if (mapOn) {
      myaw -= mdx * 0.0028; mpit = clamp(mpit - mdy * 0.0028 * stiff, -lim, lim);
      const ex = sin(myaw) * cos(mpit), ey = sin(mpit), ez = cos(myaw) * cos(mpit);
      // (the eye stays where it is: the middle swings round it)
      for (let j = 0; j < 6; j += 3) { MPV[j] += (ex - dx) * mD; MPV[j + 1] += (ey - dy) * mD; MPV[j + 2] += (ez - dz) * mD; }
      dx = ex; dy = ey; dz = ez;
      // it flies at a speed set by the scale: about the picture's width in a second
      const sp = mD * (mapF ? 3 : 1) * dt, fw = mapW - mapS, rt = mapDk - mapA;
      MPV[3] += (dx * fw - cos(myaw) * rt) * sp; MPV[4] += (dy * fw + mapUp - mapDn) * sp; MPV[5] += (dz * fw + sin(myaw) * rt) * sp;
    }
    mdx = mdy = 0;
    const kv = 1 - Math.exp(-dt * 6); for (let j = 0; j < 3; j++) MPV[j] += (MPV[j + 3] - MPV[j]) * kv;
    if (mapOn) mapFeed(dt);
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
