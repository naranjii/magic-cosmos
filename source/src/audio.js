// ============================================================================
// audio: procedural ambience (no sample files), from the sea bed to space
// ============================================================================
// A fixed Web Audio graph, built on the first click / key / touch and driven by a 10 Hz timer, not the frame loop.
// Layers: rumble, surface wash, water rush / wind (follows camera speed), drone, bubbles, chimes and distant whale
// calls. Above the water the rumble and the bubbles fall away, the rush becomes wind, and in space a high shimmer
// comes in and the chimes ring higher and more often. On the ground: rain (or the wind of a dust storm), the hiss of a
// geyser while it erupts and the rumble of a volcano, each by how near it is. In space: the roar of a star close by,
// the ticking of a pulsar's beams and the hum of a wormhole's mouth.
let AC, OUT, muted = false;
const VOL = 0.78; // master level: about -18.5 LUFS, peaks near -5.5 dBFS
function mkSound(ac) {
  const sr = ac.sampleRate;
  // node of class C with options o, connected to every node / param in `to`; sources start at once
  const N = (C, o, ...to) => { const n = new C(ac, o); for (const d of to) n.connect(d); if (n.start) n.start(); return n; };
  const G = (gain, ...to) => N(GainNode, { gain }, ...to);
  const BQ = (type, frequency, Q, ...to) => N(BiquadFilterNode, { type, frequency, Q }, ...to);
  const lfo = (frequency, depth, to) => N(OscillatorNode, { frequency }, G(depth, to));
  const noise = (secs, f) => { const n = sr * secs | 0, b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr }); f(b.getChannelData(0), n); f(b.getChannelData(1), n); return b; };
  // seamless brown noise loop (the end cross-fades into the start)
  const nb = noise(11, (d, n) => { for (let i = 0, b = 0; i < n + 4096; i++) { b = (b + 0.02 * (rnd() * 2 - 1)) / 1.02; if (i < n) d[i] = b * 3.5; else { const k = (i - n) / 4096; d[i - n] = d[i - n] * k + b * 3.5 * (1 - k); } } });
  // reverb impulse: 5 s of noise that fades out and gets darker
  const ir = noise(5, (d, n) => { for (let i = 0, b = 0; i < n; i++) { const t = i / sr; b += (rnd() * 2 - 1 - b) * (0.04 + 0.5 * exp(-t * 2)); d[i] = b * (1 - exp(-t * 30)) * exp(-t * 1.5) * (1 - i / n); } });

  const lim = N(DynamicsCompressorNode, { threshold: -6, knee: 6, ratio: 20, attack: 0.003, release: 0.3 }, ac.destination);
  const out = OUT = G(0, lim), wet = N(ConvolverNode, { buffer: ir }, out);
  const src = (playbackRate, ...to) => N(AudioBufferSourceNode, { buffer: nb, loop: true, playbackRate }, ...to);
  // rumble
  const deep = G(1, out), rum = G(0.34, deep); src(1, BQ('lowpass', 150, 0.7, rum)); lfo(0.07, 0.11, rum.gain); lfo(0.113, 0.08, rum.gain);
  // surface wash + water rush: the same noise played at another speed, so the loops never line up
  const wash = G(0.25, out), wave = G(1, wash), rush = G(0, out), rushF = BQ('bandpass', 300, 0.9, rush);
  src(0.63, BQ('bandpass', 420, 0.5, wave), rushF); lfo(0.09, 0.3, wave.gain); lfo(0.151, 0.25, wave.gain);
  // drone: stacked fifths on D, each note a pair of slightly detuned sines that slowly beat
  const pad = G(1, out, G(1.5, wet)), high = G(0, out, G(2.5, wet));
  [587.33, 880, 1174.66, 1760].forEach((f, i) => { const g = G(0.007 - i * 0.0012, high); N(OscillatorNode, { frequency: f }, g); N(OscillatorNode, { frequency: f + rr(0.2, 0.7) }, g); });
  [73.42, 110, 164.81, 246.94, 369.99].forEach((f, i) => { const g = G(0.022 - i * 0.003, pad); N(OscillatorNode, { frequency: f }, g); N(OscillatorNode, { frequency: f + rr(0.03, 0.11) }, g); });
  // weather, the ground's fires and the bodies of space: the same noise again, filtered, each with a level of its own
  const rain = G(0, out), dust = G(0, out), dustF = BQ('bandpass', 420, 2.5, dust), gey = G(0, out, G(0.4, wet)), volc = G(0, out), star = G(0, out), hum = G(0, out, G(1, wet));
  src(2.9, BQ('highpass', 2200, 0.5, rain)); src(1.7, dustF); lfo(0.13, 160, dustF.frequency); lfo(0.31, 90, dustF.frequency);
  src(2.1, BQ('bandpass', 1500, 0.7, gey)); src(0.5, BQ('lowpass', 60, 0.7, volc)); src(0.8, BQ('lowpass', 240, 0.5, star)); lfo(0.21, 0.3, star.gain);
  [55, 82.6, 110.4].forEach((f) => N(OscillatorNode, { frequency: f }, G(0.03, hum)));
  // pooled voices: oscillator -> envelope -> pan -> dry + reverb
  const pool = (n, send, type) => Array.from({ length: n }, () => { const p = N(StereoPannerNode, {}, out, G(send, wet)), g = G(0, p); return { p, g, o: N(OscillatorNode, { type }, g) }; });
  const bub = pool(4, 0.12), chime = pool(3, 1.2), whale = pool(2, 2, 'triangle');
  // one note: pitch glides f0 -> f1 over dur, level rises to vol in att then dies away
  const play = (vs, t, f0, f1, dur, vol, att) => {
    const v = vs.shift(), f = v.o.frequency, g = v.g.gain; vs.push(v);
    v.p.pan.setValueAtTime(rr(-0.7, 0.7), t);
    f.setValueAtTime(f0, t); f.exponentialRampToValueAtTime(f1, t + dur);
    g.setValueAtTime(0, t); g.linearRampToValueAtTime(vol, t + att); g.setTargetAtTime(0, t + att, (dur - att) / 5);
  };
  const NOTES = [0, 2, 5, 7, 9, 12, 14, 17, 19]; // D major pentatonic, in semitones above A4
  let lt = ac.currentTime, tB = lt + 1.5, tC = lt + 5, tW = lt + 12, tP = 0, lx = F[CX], ly = F[CY], lz = F[CZ];
  out.gain.setTargetAtTime(VOL, lt, 1);
  return () => {
    const now = ac.currentTime, t = now + 0.05, dt = now - lt;
    if (dt <= 0) return;
    let v = hypot(F[VX], F[VY], F[VZ]); if (!(v < 1e12)) v = 0; // the speed the camera is flown at
    lt = now; lx = F[CX]; ly = F[CY]; lz = F[CZ];
    // air: 0 in the water, 1 from 40 m up; spc: 0 below 300 m, 1 from 700 m; v as a share of the top speed there
    const air = clamp(ly / 40, 0, 1), spc = clamp((ly - 300) / 400, 0, 1); v = min(v / (26 * clamp(1 + ly / 70, 1, 6) * clamp(1 + (ly - 1400) / 380, 1, 10)), 1.5);
    rush.gain.setTargetAtTime(0.5 * pow(min(v, 1), 1.2) * (1 - 0.6 * spc) + 0.1 * air * (1 - spc), t, 0.3); rushF.frequency.setTargetAtTime(220 + v * 364 * (1 + air), t, 0.3);
    const s = ly < 0 ? clamp(1 + ly / 30, 0, 1) : clamp(1 - ly / 70, 0, 1); wash.gain.setTargetAtTime((ly < 0 ? 0.25 : 0) + 0.55 * s * s, t, 0.5);
    deep.gain.setTargetAtTime(1 - 0.85 * air, t, 0.6); high.gain.setTargetAtTime(0.2 * air + 0.8 * spc, t, 1);
    // rain, muffled under water; on a desert world the howl of the dust
    const rn = bound < 0 ? 0 : UB[90] * (ly < 0 ? 0.15 : 1), du = UB[91] === 2;
    rain.gain.setTargetAtTime(du ? 0 : 0.9 * rn, t, 0.8); dust.gain.setTargetAtTime(du ? 1.6 * rn : 0, t, 0.8);
    // the nearest geyser, while it erupts (the same clock as its plume in the shader), and the nearest volcano
    let gk = 0, vk = 0;
    if (bound >= 0) for (let i = 0; i < 8; i++) {
      const w = GY[i * 4 + 3]; if (w < 0) continue;
      const d = hypot(GY[i * 4] - lx, GY[i * 4 + 1] - ly, GY[i * 4 + 2] - lz);
      if (w >= 1) vk = max(vk, pow(clamp(1 - d / 5000, 0, 1), 2));
      else { const sd = (w % 1) * 100, per = 40 + 20 * ((sd * 0.317) % 1), ph = (F[TIME] + sd * 13) % per; gk = max(gk, sstep(0, 1.2, ph) * sstep(9.5, 7, ph) * pow(clamp(1 - d / 400, 0, 1), 2)); }
    }
    gey.gain.setTargetAtTime(1.2 * gk, t, 0.15); volc.gain.setTargetAtTime(1.1 * vk, t, 0.8);
    // in space: a star close by roars, a wormhole hums, a pulsar ticks as its beams come round
    let sk = 0, hk = 0, pk = 0;
    for (let i = 0, o = 0; i < nBody; i++, o += 16) {
      const ty = BODY[o + 4]; if (ty !== 1 && ty !== 10) continue;
      const m = hypot(CAMU[0] - BODY[o], CAMU[1] - BODY[o + 1], CAMU[2] - BODY[o + 2]) / BODY[o + 3];
      if (ty === 10) hk = max(hk, clamp(1 - m / 12, 0, 1));
      else { sk = max(sk, pow(clamp(1 - (m - 1) / 40, 0, 1), 2)); if (BODY[o + 7] === 2) pk = clamp(1 - m / 400, 0, 1); }
    }
    star.gain.setTargetAtTime(0.9 * sk, t, 0.6); hum.gain.setTargetAtTime(hk * hk, t, 0.4);
    if (pk > 0 && t > tP) { play(bub, t, 140, 50, 0.09, 0.12 * pk, 0.002); tP = t + TAU / 14; }
    if (ly > 0) tB = t + 1;
    if (t > tB) { // a burst of 1-6 bubbles: short rising blips, smaller bubbles higher and shorter
      let tt = t;
      for (let n = 1 + rnd() * rnd() * 6 | 0; n--;) { const f = rr(380, 1300); play(bub, tt, f, f * rr(1.4, 2.2), 0.05 + 40 / f, rr(0.03, 0.08), 0.006); tt += rr(0.07, 0.2); }
      tB = tt + rr(0.5, 5);
    }
    if (t > tC) { const f = 440 * pow(2, NOTES[rnd() * 9 | 0] / 12 + (rnd() < spc)); play(chime, t, f, f, 5, rr(0.02, 0.04), 0.03); tC = t + rr(2.5, 9) * (1 - 0.6 * spc); }
    if (t > tW) { // a phrase of 2-3 slow glides
      let tt = t;
      for (let n = 2 + rnd() * 2 | 0; n--;) { const f = rr(170, 380), d = rr(1.6, 3.2); play(whale, tt, f, f * rr(0.6, 1.7), d, 0.08, d * 0.4); tt += d * 0.8; }
      tW = tt + rr(20, 50);
    }
  };
}
// called on every click / key / touch: builds the graph once and resumes it when the browser allows
function sound() {
  if (!AC) { AC = new AudioContext({ latencyHint: 'playback' }); setInterval(mkSound(AC), 100); }
  if (AC.state === 'suspended' && !document.hidden) AC.resume();
}
const mute = () => { muted = !muted; OUT.gain.setTargetAtTime(muted ? 0 : VOL, AC.currentTime, 0.08); };
document.addEventListener('visibilitychange', () => { if (AC) document.hidden ? AC.suspend() : AC.resume(); });
