// ============================================================================
// development tools: only in dev.html (npm run build:dev), never in index.html
// ============================================================================
//   F    fly the camera along the scripted path (FLY in main.js), 90 s from the kelp up to space
//   B    the same flight as a benchmark: the resolution stays fixed, every frame is timed, the result is shown at the end
//   F, B or 0-9 during a flight stop it
{
  const LOGN = 1 << 16, logFrame = new Float32Array(LOGN), logGpu = new Float32Array(LOGN);
  let flying = false, bench = false, last = 0, nFrame = 0, nGpu = 0;
  const stop = () => { flying = bench = false; dynT = 0; };
  const report = () => {
    const st = (a, n) => { const s = Array.from(a.subarray(0, n)).sort((x, y) => x - y); let sum = 0; for (const v of s) sum += v; return { n, avg: sum / n, p99: s[min(n - 1, floor(n * 0.99))], max: s[n - 1] }; };
    const fm = (o) => `avg ${o.avg.toFixed(2)}  p99 ${o.p99.toFixed(2)}  max ${o.max.toFixed(2)} ms`;
    const f = st(logFrame, nFrame);
    info.textContent = `Fly-through ${W}x${H}, ${f.n} frames\nframe  ${fm(f)}\nGPU    ${nGpu ? fm(st(logGpu, nGpu)) : 'timestamp-query unavailable'}`;
  };
  // frame() moves the free camera and then calls render(): step in between and put the camera on the path instead
  const draw = render;
  render = () => {
    if (flying) {
      const dtr = F[LAST] - last; last = F[LAST];
      F[FLT] += min(dtr / 1000, 0.1); flyAt();
      if (bench) { if (nFrame < LOGN) logFrame[nFrame++] = dtr; if (F[GPU] > 0 && nGpu < LOGN) logGpu[nGpu++] = F[GPU]; }
      if (F[FLT] >= FLYT) { if (bench) report(); stop(); }
    }
    draw();
  };
  // for scripted screenshots: cam(x, y, z, lookX, lookY, lookZ) places the camera, shot() hides the menu
  window.fly = (t) => { if (sysX || sysY || sysZ) fillSystem(0, 0, 0); bound = 1; F[ROLL] = 0; F[FLT] = t; flyAt(); }; window.cam = lookAt; window.camS = placeU; window.towns = () => { const o = bound * 16, R = BODY[o + 3], sd = BODY[o + 5], per = TAU * R, nS = max(floor(per / 640 + 0.5), 1), ts = per / nS, out = []; for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) { const ix = floor(F[CX] / ts) + dx, iz = floor(F[CZ] / ts) + dz; if (lhash(ix, iz, nS, sd + 180) >= 0.45) continue; const x = (ix + 0.3 + 0.4 * lhash(ix, iz, nS, sd + 181)) * ts, z = (iz + 0.3 + 0.4 * lhash(ix, iz, nS, sd + 182)) * ts, y = landH(x, z); if (y > 2 && y < 140 && hypot(x, z) > 320) out.push([hypot(x - F[CX], z - F[CZ]) | 0, x | 0, y | 0, z | 0, lhash(ix, iz, nS, sd + 183) < 0.5 ? 0 : 1]); } return out.sort((a, b) => a[0] - b[0]).slice(0, 6); }; window.folk = (name, age) => { share(bound); const keep = FLORA.slice(0, nFlora * 16), n = nFlora; nFlora = 0; putHomes(name, 0, age); FLORA.set(keep.subarray(0, min(n, 14) * 16), 32); nFlora = min(n, 14) + 2; return nFlora; }; window.herd = (...names) => { share(bound); nBeast = 0; BEASTS.fill(0, 0, 96); names.forEach(putBeast); return nBeast; }; window.grow = (...names) => { share(bound); nFlora = 0; FLORA.fill(0); for (const n of names) { const s = LOOK[n][0]; putFlora(n, s < 7 ? 0 : s === 7 ? 1 : s === 8 ? 2 : 3); } return nFlora; }; window.sunny = (ix, iy, iz, k, f, tilt = 0.5) => { fillSystem(ix, iy, iz); moveBodies(F[TIME]); const o = k * 16; let x = BODY[0] - BODY[o], y = BODY[1] - BODY[o + 1] + tilt * hypot(BODY[0] - BODY[o], BODY[2] - BODY[o + 2]), z = BODY[2] - BODY[o + 2]; const l = hypot(x, y, z), d = BODY[o + 3] * f; x /= l; y /= l; z /= l; placeU(BODY[o] + x * d, BODY[o + 1] + y * d, BODY[o + 2] + z * d, BODY[o], BODY[o + 1], BODY[o + 2]); return [bound, nBody, sysT]; }; window.go = (ix, iy, iz, k, f) => { fillSystem(ix, iy, iz); moveBodies(F[TIME]); const o = k * 16, d = BODY[o + 3] * f; CAMU[0] = BODY[o] + d * 0.62; CAMU[1] = BODY[o + 1] + d * 0.35; CAMU[2] = BODY[o + 2] + d * 0.7; DIRU[0] = -0.62; DIRU[1] = -0.35; DIRU[2] = -0.7; settle(0); return [bound, nBody, sysT]; }; window.step = (n, ms = 50) => { const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; let t = F[LAST]; for (let i = 0; i < n; i++) { t += ms; frame(t); } window.requestAnimationFrame = raf; F[LAST] = performance.now(); return [bound, sysX, sysY, sysZ, F[CX] | 0, F[CY] | 0, F[CZ] | 0, +F[YAW].toFixed(2), +F[PIT].toFixed(2), +F[ROLL].toFixed(2), F[NEARB] | 0].join(','); }; window.aim = (ix, iy, iz) => { here(); starOf(ix, iy, iz, TS, 0); const dx = TS[0] - CAMU[0], dy = TS[1] - CAMU[1], dz = TS[2] - CAMU[2], l = hypot(dx, dy, dz); DIRU[0] = dx / l; DIRU[1] = dy / l; DIRU[2] = dz / l; attach(bound, 0); return l; }; window.lab = label; window.wgsl = async () => { const out = []; for (const [k, src] of [['land', W_LAND()], ['weed', W_WEED()], ['bake', W_BAKE], ['flora', W_FLORA()], ['bugs', W_BUGS()], ['spr', W_SPR], ['surf', W_SURF()], ['solid', W_SOLID], ['rays', W_RAYS], ['leaf', W_LEAF], ['anim', W_ANIM], ['post', W_POST]]) { const i = await device.createShaderModule({ code: src }).getCompilationInfo(); for (const m of i.messages) if (m.type === 'error') out.push(k + ' ' + m.lineNum + ': ' + m.message + ' | ' + src.split(String.fromCharCode(10))[m.lineNum - 1].slice(0, 140)); } return out.join(String.fromCharCode(10)) || 'all ok'; }; window.H = (x, z) => landH(x, z); window.rays = () => { scanGround(); if (nLF) Q.writeBuffer(ibLakeFish, 0, LFISH); if (nLR) Q.writeBuffer(ibLakeRay, 0, LRAY); return [nLR, nLF, Array.from(LRAY.subarray(0, nLR * 8)).map((v) => +v.toFixed(1))]; }; window.scan = () => { scanGround(); return [nGY, nLF, Array.from(GY).map((v) => v | 0).join(',')]; }; window.surveyOf = (i) => panel(i); window.navS = () => JSON.stringify({ t: $('t').textContent, pk: Array.from(PK), ph: Array.from(PH), nBeast, nFlora, pop: Array.from(POP.slice(0, nBeast)), names: BNAME.slice(0, nBeast), fl: FLNAME.slice(0, nFlora), ap: Array.from(AP), apS, tgt: Array.from(TGT), mapK, mD, nMS, sel, seen: SEEN.size, tanh: TANH }); window.aimB = (d = 18) => { for (let q = 0; q < 32768; q += 8) if (PB[q + 1] >= 0 && PB[q] > 0.5) { const x = PB[q + 4], z = PB[q + 5], y = PB[q]; lookAt(x - d, y + 4, z - d * 0.6, x, y + 1, z); return [x, y, z, BNAME[PB[q + 1] | 0], PB[q + 3]]; } return null; }; window.galS = () => { here(); galList(); return JSON.stringify({ nGL, glIn, DHOME, cam: Array.from(CAMU).map((v) => v / SYS), first: Array.from(GL.slice(0, 16)), region: regionOf(round(CAMU[0] / SYS), round(CAMU[1] / SYS), round(CAMU[2] / SYS)) }); }; window.galK = (k) => { GLK = k; }; window.wb = (a, b, c) => [webB(a, b, c), webF(a, b, c)]; window.gw = () => [nGW, gwJ]; window.look = (x, y, z) => { const l = hypot(x, y, z); DIRU[0] = x / l; DIRU[1] = y / l; DIRU[2] = z / l; attach(bound, 0); }; window.goGal = (a, b, c, f = 2.2) => { galaxyOf(a, b, c, GG); const R = GG[3] * SYS * f; CAMU[0] = GG[0] * SYS + R * 0.5; CAMU[1] = GG[1] * SYS + R * 0.6; CAMU[2] = GG[2] * SYS + R * 0.62; const l = hypot(GG[0] * SYS - CAMU[0], GG[1] * SYS - CAMU[1], GG[2] * SYS - CAMU[2]); DIRU[0] = (GG[0] * SYS - CAMU[0]) / l; DIRU[1] = (GG[1] * SYS - CAMU[1]) / l; DIRU[2] = (GG[2] * SYS - CAMU[2]) / l; attach(-1, 0); return [GG[3], GG[4]]; }; window.press = (code, up) => dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code }));
  // finds the nearest place where the ground is between lo and hi, from r0 m out, in a spiral
  window.find = (lo, hi, r0 = 400) => { for (let r = r0; r < 30000; r += 97) for (let a = 0; a < TAU; a += 120 / r) { const x = F[CX] + cos(a) * r, z = F[CZ] + sin(a) * r, y = landH(x, z); if (y > lo && y < hi) return [x | 0, y | 0, z | 0]; } return null; }; window.sp = () => [bound, sysX, sysY, sysZ, nBody, F[NEARB]]; window.shot = () => { menu = false; body.className = 'g'; }; window.F = F;
  addEventListener('keydown', (e) => {
    if (menu || e.repeat) return;
    if (e.code === 'KeyF' || e.code === 'KeyB') {
      if (flying) stop();
      else {
        flying = true; bench = e.code === 'KeyB'; F[FLT] = 0; if (sysX || sysY || sysZ) fillSystem(0, 0, 0); bound = 1; F[ROLL] = 0; // the flight is at home last = F[LAST]; nFrame = nGpu = 0;
        // a benchmark hides the stats line and holds the resolution: dynT at -Infinity keeps frame() from tuning it
        if (bench) { hud = false; info.textContent = ''; dynT = -Infinity; }
      }
    } else if (/Digit\d/.test(e.code)) stop();
  });
}
