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
  window.fly = (t) => { if (sysX || sysY || sysZ) fillSystem(0, 0, 0); bound = 1; F[ROLL] = 0; F[FLT] = t; flyAt(); }; window.cam = lookAt; window.camS = placeU; window.go = (ix, iy, iz, k, f) => { fillSystem(ix, iy, iz); moveBodies(F[TIME]); const o = k * 16, d = BODY[o + 3] * f; CAMU[0] = BODY[o] + d * 0.62; CAMU[1] = BODY[o + 1] + d * 0.35; CAMU[2] = BODY[o + 2] + d * 0.7; DIRU[0] = -0.62; DIRU[1] = -0.35; DIRU[2] = -0.7; settle(0); return [bound, nBody, sysT]; }; window.step = (n, ms = 50) => { const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; let t = F[LAST]; for (let i = 0; i < n; i++) { t += ms; frame(t); } window.requestAnimationFrame = raf; F[LAST] = performance.now(); return [bound, sysX, sysY, sysZ, F[CX] | 0, F[CY] | 0, F[CZ] | 0, +F[YAW].toFixed(2), +F[PIT].toFixed(2), +F[ROLL].toFixed(2), F[NEARB] | 0].join(','); }; window.aim = (ix, iy, iz) => { here(); starOf(ix, iy, iz, TS, 0); const dx = TS[0] - CAMU[0], dy = TS[1] - CAMU[1], dz = TS[2] - CAMU[2], l = hypot(dx, dy, dz); DIRU[0] = dx / l; DIRU[1] = dy / l; DIRU[2] = dz / l; attach(bound, 0); return l; }; window.lab = label; window.sp = () => [bound, sysX, sysY, sysZ, nBody, F[NEARB]]; window.shot = () => { menu = false; body.className = 'g'; }; window.F = F;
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
