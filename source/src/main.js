// ============================================================================
// renderer, camera and input
// ============================================================================
const $ = (id) => document.getElementById(id);
const canvas = $('c'), info = $('i'), body = document.body;
// a phone held upright gets the page turned on its side (see template.html)
const rot = matchMedia('(orientation:portrait) and (pointer:coarse)');
// loading bar: each stage glides it to `to` (the share done) over ~`ms` on the compositor, so it moves while this
// thread is busy
let loaded = 0, dead; // dead: the graphics device was lost
const glide = (to, ms) => { const a = $('b').animate({ transform: [`scaleX(${loaded})`, `scaleX(${to})`] }, { duration: ms, fill: 'forwards', easing: 'cubic-bezier(.3,.5,.5,1)' }); loaded = to; return a; };
const say = (m, to, ms) => {
  if (!dead) $('s').textContent = m;
  const a = glide(to, ms);
  // go on once the animation runs: one not started before the thread gets busy stays stuck (timer: hidden tabs)
  return new Promise((r) => { a.ready.then(() => setTimeout(r)); setTimeout(r, document.hidden ? 0 : 1e3); });
};
const fail = (m) => { throw new Error(m, { cause: 1 }); }; // cause marks a message that is shown as it is
if (!navigator.gpu) fail('This scene needs WebGPU. Try a current Chrome or Edge.');
const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
if (!adapter) fail('No WebGPU adapter found.');
$('w').hidden = !!navigator.userAgentData; // only Chromium-based browsers have it
const hasTS = adapter.features.has('timestamp-query');
const device = await adapter.requestDevice({ requiredFeatures: hasTS ? ['timestamp-query'] : [] });
device.addEventListener('uncapturederror', (e) => console.error('GPU: ' + e.error.message));
// out of memory or a GPU timeout: reload a level lower, or on Low say what happened
device.lost.then((l) => {
  if (l.reason === 'destroyed') return; // the page is closing
  if (LV < 2) { keep('cosmos', LV + 1); location.reload(); }
  dead = body.className = 'l e'; $('s').textContent = 'The graphics device was lost. Reload the page to try again.';
});
const ctx = canvas.getContext('webgpu'), FMT = navigator.gpu.getPreferredCanvasFormat();
const Q = device.queue, HDR = 'rgba16float', DEPTH = 'depth32float';
const TU = GPUTextureUsage, BU = GPUBufferUsage, SS = GPUShaderStage;

const MLEN = new WeakMap(), PT = []; window.PT = PT;
const mod = (code) => { const m = device.createShaderModule({ code }); MLEN.set(m, code.length); return m; };
// Pipelines are compiled by the browser off this thread and several at once, so the page (and the browser's other
// tabs) stay alive while it works: each is asked for at once and handed out as a holder (h.p: the pipeline, once it
// is there); pipes() waits for all asked for so far, moving the loading bar as they come in. A pass takes a holder
// where it takes a pipeline.
const PIPES = []; let pipeN = 0, pipeK = 0, pipeT = 0;
const holdP = (pr) => {
  const h = { p: null, getBindGroupLayout: (i) => h.p.getBindGroupLayout(i) }; pipeN++;
  PIPES.push(pr.then((p) => { h.p = p; pipeK++; if (pipeT && !dead) { $('s').textContent = `Compiling shaders… ${pipeK} of ${pipeN}`; glide(0.05 + 0.2 * pipeK / pipeN, 400); } }));
  return h;
};
// Four pipelines take most of the compiling (the land, the sky and space behind everything, and the two that work out
// what grows and lives on the ground), and none of them is seen from under water, where one starts. They are asked
// for only once the others are there (LATER: while set, rPipe keeps the asking for then), and are compiled while the
// world is built and while one swims: until they are there (LATE) nothing above the water is drawn, and the surface
// holds the swimmer.
let LATER = 0, LATE = 0, lateN = 0; const LQ = [];
// (a few at a time, by how many cores there are: more would take the machine from the frames being drawn meanwhile)
const lateGo = () => { let k = 0; const nx = () => k < LQ.length ? LQ[k++]().then(nx) : 0, w = SEQON ? 1 : max(1, min(3, (navigator.hardwareConcurrency >> 1) - 1)); return Promise.all(Array.from({ length: w }, nx)); };
const lateRun = () => lateGo().catch((e) => { console.error(e); dead = body.className = 'l e'; $('s').textContent = 'Failed to start: ' + e.message; });
const lateSay = () => { if (NAV) toast('The sky and the land are still being made: a moment more'); };
let SEQ = Promise.resolve(); const SEQON = /seq/.test(location.search);
const rPipe = (d) => { let t = performance.now();
  if (LATER) { const h = { p: null, getBindGroupLayout: (i) => h.p.getBindGroupLayout(i) }, need = LATER === 1; lateN += need; LQ.push(() => (t = performance.now(), device.createRenderPipelineAsync(d)).then((p) => { h.p = p; if (need && !--lateN) LATE = 1; PT.push([(performance.now() - t) | 0, -1, MLEN.get(d.vertex.module), d.vertex.entryPoint, d.fragment.entryPoint, 'late']); })); return h; } const pr = SEQON ? (SEQ = SEQ.then(() => { t = performance.now(); return device.createRenderPipelineAsync(d); })) : device.createRenderPipelineAsync(d); pr.then(() => PT.push([(performance.now() - t) | 0, t | 0, MLEN.get(d.vertex.module), d.vertex.entryPoint, d.fragment ? d.fragment.entryPoint : '-', JSON.stringify(d.vertex.constants || '')])); return holdP(pr); }, cPipe = (d) => holdP(device.createComputePipelineAsync(d));
const pipes = async () => { pipeT = 1; while (PIPES.length) await Promise.all(PIPES.splice(0)); pipeT = 0; };
for (const C of [GPURenderPassEncoder, GPUComputePassEncoder]) { const f = C.prototype.setPipeline; C.prototype.setPipeline = function (h) { f.call(this, h.p || h); }; }
const buf = (data, usage) => { const b = device.createBuffer({ size: (data.byteLength + 3) & ~3, usage: usage | BU.COPY_DST }); Q.writeBuffer(b, 0, data.buffer || data, data.byteOffset || 0, data.byteLength); return b; };
const tex = (w, h, format, usage, o = {}) => device.createTexture({ size: [w, h, o.d || 1], format, usage, mipLevelCount: o.mips || 1, sampleCount: o.samples || 1, dimension: o.d ? '3d' : '2d' });

// ---------------------------------------------------------------- static resources
const sRep = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: LV > 1 ? 1 : 8 });
const sClamp = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
const sCmp = device.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });
const tShadow = tex(SHADOW, SHADOW, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
const tDummy = tex(1, 1, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
const tWater = tex(WATER, WATER, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { mips: 5 });
const tDetail = tex(1024, 1024, 'rgba8unorm', TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { mips: 11 });
const tVol = tex(NX / 2, NY / 2, 'rg8unorm', TU.TEXTURE_BINDING | TU.COPY_DST, { d: NZ / 2 });
const tMap = tex(512, 512, 'rgba8unorm', TU.TEXTURE_BINDING | TU.COPY_DST);
// tileable 3D noise for the mist: three octaves of value noise on a wrapping lattice
const tNoise = tex(64, 64, 'r8unorm', TU.TEXTURE_BINDING | TU.COPY_DST, { d: 64 });
{
  const d = new Uint8Array(64 ** 3), lat = (x, y, z, p) => ihash(x % p, y % p, z % p + p * 31), sm = (t) => t * t * (3 - 2 * t);
  for (let z = 0, i = 0; z < 64; z++) for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++, i++) {
    let s = 0;
    for (let p = 4, a = 0.57; p <= 16; p *= 2, a *= 0.5) {
      const fx = x * p / 64, fy = y * p / 64, fz = z * p / 64, ix = fx | 0, iy = fy | 0, iz = fz | 0, u = sm(fx - ix), v = sm(fy - iy), w = sm(fz - iz);
      s += a * mix(mix(mix(lat(ix, iy, iz, p), lat(ix + 1, iy, iz, p), u), mix(lat(ix, iy + 1, iz, p), lat(ix + 1, iy + 1, iz, p), u), v),
        mix(mix(lat(ix, iy, iz + 1, p), lat(ix + 1, iy, iz + 1, p), u), mix(lat(ix, iy + 1, iz + 1, p), lat(ix + 1, iy + 1, iz + 1, p), u), v), w);
    }
    d[i] = s * 255;
  }
  Q.writeTexture({ texture: tNoise }, d, { bytesPerRow: 64, rowsPerImage: 64 }, [64, 64, 64]);
}
const NEB = LV > 1 ? 384 : 1024, tNeb = device.createTexture({ size: [NEB, NEB, 6], format: HDR, usage: TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING });

const UB = new Float32Array(1100), UBS = new Float32Array(1100);
const ubo = device.createBuffer({ size: 4400, usage: BU.UNIFORM | BU.COPY_DST }), uboS = device.createBuffer({ size: 4400, usage: BU.UNIFORM | BU.COPY_DST });
const WT = new Float32Array(4), uboW = device.createBuffer({ size: 16, usage: BU.UNIFORM | BU.COPY_DST });

const VF = SS.VERTEX | SS.FRAGMENT;
const bgl0 = device.createBindGroupLayout({ entries: [
  { binding: 0, visibility: VF, buffer: {} },
  { binding: 1, visibility: VF, sampler: {} }, { binding: 2, visibility: VF, sampler: {} }, { binding: 3, visibility: VF, sampler: { type: 'comparison' } },
  { binding: 4, visibility: VF, texture: { sampleType: 'depth' } },
  { binding: 5, visibility: VF, texture: {} }, { binding: 6, visibility: VF, texture: {} },
  { binding: 7, visibility: VF, texture: { viewDimension: '3d' } }, { binding: 8, visibility: VF, texture: {} },
  { binding: 9, visibility: VF, texture: { viewDimension: 'cube' } }, { binding: 10, visibility: VF, texture: { viewDimension: '3d' } }] });
const mkBG0 = (u, sh) => device.createBindGroup({ layout: bgl0, entries: [
  { binding: 0, resource: { buffer: u } }, { binding: 1, resource: sRep }, { binding: 2, resource: sClamp }, { binding: 3, resource: sCmp },
  { binding: 4, resource: sh.createView() }, { binding: 5, resource: tWater.createView() }, { binding: 6, resource: tDetail.createView() },
  { binding: 7, resource: tVol.createView() }, { binding: 8, resource: tMap.createView() }, { binding: 9, resource: tNeb.createView({ dimension: 'cube' }) }, { binding: 10, resource: tNoise.createView() }] });
const bg0 = mkBG0(ubo, tShadow), bg0s = mkBG0(uboS, tDummy);
const pl0 = device.createPipelineLayout({ bindGroupLayouts: [bgl0] });

const bglBlit = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: SS.FRAGMENT, texture: {} }, { binding: 1, visibility: SS.FRAGMENT, sampler: {} }] });
const plBlit = device.createPipelineLayout({ bindGroupLayouts: [bglBlit] });
const mBlit = mod(W_BLIT);
const blitPipe = (entry, format, add) => rPipe({ layout: plBlit, vertex: { module: mBlit, entryPoint: 'vs' },
  fragment: { module: mBlit, entryPoint: entry, targets: [{ format, blend: add ? { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } } : undefined }] } });
const pMip8 = blitPipe('fsMip', 'rgba8unorm'), pMip16 = blitPipe('fsMip', HDR), pDown0 = blitPipe('fsDown0', HDR), pDown = blitPipe('fsDown', HDR), pUp = blitPipe('fsUp', HDR, true);
const blitBG = (view) => device.createBindGroup({ layout: bglBlit, entries: [{ binding: 0, resource: view }, { binding: 1, resource: sClamp }] });
const colorAtt = (view, clear) => ({ view, loadOp: clear ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 0] });

// vertex layouts
const A = (shaderLocation, offset, format) => ({ shaderLocation, offset, format });
const vbSolid = { arrayStride: 16, attributes: [A(0, 0, 'float32x3'), A(1, 12, 'snorm8x4')] };
const ibSolid = { arrayStride: 48, stepMode: 'instance', attributes: [A(2, 0, 'float32x4'), A(3, 16, 'float32x4'), A(4, 32, 'float32x4')] };
const ibLeaf = { arrayStride: 36, stepMode: 'instance', attributes: [A(0, 0, 'float32x4'), A(1, 16, 'float32x4'), A(2, 32, 'unorm8x4')] };
const ibAnim = { arrayStride: 32, stepMode: 'instance', attributes: [A(2, 0, 'float32x4'), A(3, 16, 'float32x4')] };
const ibBub = { arrayStride: 32, stepMode: 'instance', attributes: [A(0, 0, 'float32x4'), A(1, 16, 'float32x4')] };
const ibSnow = { arrayStride: 16, stepMode: 'instance', attributes: [A(0, 0, 'float32x4')] };

const scenePipe = (m, vsE, fsE, buffers, o = {}) => rPipe({ layout: pl0,
  vertex: { module: m, entryPoint: vsE, buffers, constants: o.constants },
  fragment: { module: m, entryPoint: fsE, targets: [{ format: HDR, blend: o.blend }], constants: o.fc },
  primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list', cullMode: o.cull || 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: !o.blend, depthCompare: 'greater' }, multisample: { count: AA } });
const shadowPipe = (m, vsE, buffers, o = {}) => rPipe({ layout: pl0,
  vertex: { module: m, entryPoint: vsE, buffers, constants: o.constants },
  primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list', cullMode: o.cull || 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 1.5 } });

await say('Compiling shaders…', 0.05, 300);
const mSolid = mod(W_SOLID), mLeaf = mod(W_LEAF), mAnim = mod(W_ANIM), mSurf = mod(W_SURF()), mSpr = mod(W_SPR), mLand = mod(W_LAND());
LATER = 1; const pLand = scenePipe(mLand, 'vs', 'fs', []); LATER = 0;
// index buffer of the land grids (65 x 65 vertices): the whole grid, then four rings whose hole (32 x 32 cells) is
// shifted by 0 or 1 cell in x and in z, to sit exactly over the finer grid inside wherever that one has snapped to
const LANDN = 64 * 64 * 6, LANDR = (64 * 64 - 32 * 32) * 6, ibLand = (() => {
  const a = new Uint32Array(LANDN + 4 * LANDR); let n = 0;
  for (let v = -1; v < 4; v++) for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
    if (v >= 0 && i >= 16 + (v & 1) && i < 48 + (v & 1) && j >= 16 + (v >> 1) && j < 48 + (v >> 1)) continue;
    const k = i + 65 * j; a[n++] = k; a[n++] = k + 65; a[n++] = k + 1; a[n++] = k + 1; a[n++] = k + 65; a[n++] = k + 66;
  }
  return buf(a, BU.INDEX);
})();
const pTerrain = scenePipe(mSolid, 'vs', 'fs', [vbSolid, ibSolid], { cull: 'back' });
const pSolid = scenePipe(mSolid, 'vs', 'fs', [vbSolid, ibSolid]);
const pLeaf = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 9 } });
const pLeaf5 = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 5 } });
const pLeafS = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 3, FAR: 70 } });
const pLeafF = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 3 } });
const pFish = scenePipe(mAnim, 'vsFish', 'fsFish', [vbSolid, ibAnim]);
const pManta = scenePipe(mAnim, 'vsManta', 'fsManta', [vbSolid, ibAnim]);
const pSurfU = scenePipe(mSurf, 'vs', 'fs', [], { strip: true, fc: { UP: 0 } }), pBackU = scenePipe(mSurf, 'vsB', 'fsB', [], { strip: true, fc: { UP: 0 } });
LATER = 1; const pSurf = scenePipe(mSurf, 'vs', 'fs', [], { strip: true }), pBack = scenePipe(mSurf, 'vsB', 'fsB', [], { strip: true }); LATER = 0;
const pBub = scenePipe(mSpr, 'vsBub', 'fsBub', [ibBub], { strip: true, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } });
const ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
const pSnow = scenePipe(mSpr, 'vsSnow', 'fsSnow', [ibSnow], { strip: true, blend: ADD });
const pAur = scenePipe(mSpr, 'vsAur', 'fsAur', [], { strip: true, blend: ADD });
const pWeed = scenePipe(mod(W_WEED()), 'vs', 'fs', [], { strip: true });
// ground cover and animals. Each is drawn from one small mesh of tubes (6 sides, height 0 to 1) and balls (80 faces)
// that the vertex shader pulls into shape; the 4th byte beside the normal says which part a vertex belongs to.
// Plants: a trunk and four balls. Animals: three balls (body, head, shell or wool), then neck, tail and six legs, and
// four more tubes for what it wears on its head (ears, horns, tusks, a crest or antlers).
const mkKit = (parts, div) => {
  const P = [], I = [];
  const t = (1 + sqrt(5)) / 2, nrm = (v) => { const l = hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
  const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(nrm);
  const F0 = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const mid = new Map(), mp = (a, b) => { const k = a < b ? a * 64 + b : b * 64 + a; if (!mid.has(k)) { mid.set(k, V.length); V.push(nrm([V[a][0] + V[b][0], V[a][1] + V[b][1], V[a][2] + V[b][2]])); } return mid.get(k); };
  const F1 = []; for (const [a, b, c] of F0) { const ab = mp(a, b), bc = mp(b, c), ca = mp(c, a); F1.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
  parts.forEach((kind, l) => {
    const base = P.length / 7, a = l / div;
    if (kind) { for (const v of V) P.push(v[0], v[1], v[2], v[0], v[1], v[2], a); for (const f of F1) I.push(base + f[0], base + f[1], base + f[2]); }
    else {
      for (let r = 0; r < 4; r++) for (let q = 0; q < 6; q++) { const g = q * TAU / 6; P.push(cos(g), r / 3, sin(g), cos(g), 0, sin(g), a); }
      for (let r = 0; r < 3; r++) for (let q = 0; q < 6; q++) { const u = base + r * 6 + q, w = base + r * 6 + (q + 1) % 6; I.push(u, u + 6, w, w, u + 6, w + 6); }
    }
  });
  const n = P.length / 7, ab = new ArrayBuffer(n * 16), f = new Float32Array(ab), b = new Int8Array(ab);
  for (let k = 0; k < n; k++) {
    f[k * 4] = P[k * 7]; f[k * 4 + 1] = P[k * 7 + 1]; f[k * 4 + 2] = P[k * 7 + 2];
    b[k * 16 + 12] = P[k * 7 + 3] * 127; b[k * 16 + 13] = P[k * 7 + 4] * 127; b[k * 16 + 14] = P[k * 7 + 5] * 127; b[k * 16 + 15] = round(P[k * 7 + 6] * 127);
  }
  return { v: new Uint8Array(ab), i: new Uint32Array(I) };
};
const KIT = mkKit([0, 1, 1, 1, 1], 8), KIT2 = mkKit([1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 16);
const vbKit2 = buf(KIT2.v, BU.VERTEX), ibKit2 = buf(KIT2.i, BU.INDEX), NKIT2 = KIT2.i.length;
const vbKit = buf(KIT.v, BU.VERTEX), ibKit = buf(KIT.i, BU.INDEX), NKIT = KIT.i.length;
// what grows in each cell of the two fields (see W_BAKE): height of the ground, kind (-1: nothing), size, turn
const tFl = [0, 1].map(() => tex(128, 128, 'rgba32float', TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING | TU.COPY_SRC));
const bglF = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: SS.VERTEX, texture: { sampleType: 'unfilterable-float' } }] });
const bgFl = tFl.map((t) => device.createBindGroup({ layout: bglF, entries: [{ binding: 0, resource: t.createView() }] }));
const passBake = tFl.map((t) => ({ colorAttachments: [{ view: t.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, -1, 0, 0] }] }));
const mBake = mod(W_BAKE), mFlora = mod(W_FLORA()), plF = device.createPipelineLayout({ bindGroupLayouts: [bgl0, bglF] });
LATER = 2;
const pBake = [5.5, 22].map((CS) => rPipe({ layout: pl0, vertex: { module: mBake, entryPoint: 'vs' },
  fragment: { module: mBake, entryPoint: 'fs', constants: { CS }, targets: [{ format: 'rgba32float' }] } }));
// the animals: what each one is and the ground under it (see fsB)
const tBe = tex(128, 64, 'rgba32float', TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING | TU.COPY_SRC);
const bgBe = device.createBindGroup({ layout: bglF, entries: [{ binding: 0, resource: tBe.createView() }] });
const passBakeB = { colorAttachments: [{ view: tBe.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, -1, 0, 0] }] };
const pBakeB = rPipe({ layout: pl0, vertex: { module: mBake, entryPoint: 'vs' }, fragment: { module: mBake, entryPoint: 'fsB', targets: [{ format: 'rgba32float' }] } });
LATER = 0;
const pBeast = rPipe({ layout: plF, vertex: { module: mFlora, entryPoint: 'vsB', buffers: [vbSolid] },
  fragment: { module: mFlora, entryPoint: 'fs', targets: [{ format: HDR }] }, primitive: { topology: 'triangle-list', cullMode: 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: AA } });
const pBugs = scenePipe(mod(W_BUGS()), 'vs', 'fs', [], { strip: true, blend: { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } } });
const pFlora = [5.5, 22].map((CS) => rPipe({ layout: plF, vertex: { module: mFlora, entryPoint: 'vs', buffers: [vbSolid], constants: { CS } },
  fragment: { module: mFlora, entryPoint: 'fs', targets: [{ format: HDR }] }, primitive: { topology: 'triangle-list', cullMode: 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: AA } }));
const pRain = scenePipe(mSpr, 'vsRain', 'fsRain', [ibSnow], { strip: true, blend: ADD });
const pPlume = scenePipe(mSpr, 'vsPlume', 'fsPlume', [], { strip: true, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } });
// leaves of the sky islands are seen from much further off
const pLeafA = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 9, FAR: 420 } }), pLeafB = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 5, FAR: 420 } });
const pLeafC = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 3, FAR: 420 } }), pLeafG = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 3, FAR: 170 } });
const pGl = scenePipe(mLeaf, 'vsGl', 'fsGl', [ibBub], { strip: true, blend: ADD, constants: { ROWS: 7 } });
const pSolidSh = shadowPipe(mSolid, 'vs', [vbSolid, ibSolid]), pTerrSh = shadowPipe(mSolid, 'vs', [vbSolid, ibSolid], { cull: 'front' });
const pLeafSh = shadowPipe(mLeaf, 'vs', [ibLeaf], { strip: true, constants: { ROWS: 3 } });

const mWater = mod(W_WATER);
const pWater = rPipe({ layout: 'auto', vertex: { module: mWater, entryPoint: 'vs' }, fragment: { module: mWater, entryPoint: 'fs', targets: [{ format: HDR }] } });
const mRays = mod(W_RAYS), mPost = mod(W_POST), mRB = mod(W_RBLUR);
const pRB = rPipe({ layout: 'auto', vertex: { module: mRB, entryPoint: 'vs' }, fragment: { module: mRB, entryPoint: 'fs', targets: [{ format: HDR }] } });
const pRays = rPipe({ layout: 'auto', vertex: { module: mRays, entryPoint: 'vs' }, fragment: { module: mRays, entryPoint: 'fs', targets: [{ format: HDR }] } });
const pPost = rPipe({ layout: 'auto', vertex: { module: mPost, entryPoint: 'vs' }, fragment: { module: mPost, entryPoint: 'fs', targets: [{ format: FMT }] } });
const mDens = mod(W_DENS), pDens = cPipe({ layout: 'auto', compute: { module: mDens, entryPoint: 'main' } });
const mNeb = mod(W_NEB), pNeb = rPipe({ layout: 'auto', vertex: { module: mNeb, entryPoint: 'vs' }, fragment: { module: mNeb, entryPoint: 'fs', targets: [{ format: HDR }] } });
const mDetail = mod(W_DETAIL), pDetail = rPipe({ layout: 'auto', vertex: { module: mDetail, entryPoint: 'vs' }, fragment: { module: mDetail, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] } });
// every pipeline has been asked for by now: wait for them here, with the count on the loading screen
await pipes(); lateRun();
const bgWater = device.createBindGroup({ layout: pWater.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uboW } }] });
const waterViews = [0, 1, 2, 3, 4].map((m) => tWater.createView({ baseMipLevel: m, mipLevelCount: 1 }));
const waterBG = waterViews.map((v) => blitBG(v));
const waterPass = waterViews.map((v) => ({ colorAttachments: [colorAtt(v, true)] }));


// ---------------------------------------------------------------- sun + shadow matrix
const SUN = (() => { const v = [0.27, 1, -0.24], l = hypot(...v); return v.map((c) => c / l); })();
{
  const L = SUN, lr = [L[1], -L[0], 0], ll = hypot(...lr); lr[0] /= ll; lr[1] /= ll;
  const lu = [L[1] * lr[2] - L[2] * lr[1], L[2] * lr[0] - L[0] * lr[2], L[0] * lr[1] - L[1] * lr[0]];
  const R = 225, d0 = -175, d1 = 125, m = UBS;
  m[0] = lr[0] / R; m[4] = lr[1] / R; m[8] = lr[2] / R; m[12] = 0;
  m[1] = lu[0] / R; m[5] = lu[1] / R; m[9] = lu[2] / R; m[13] = 0;
  m[2] = -L[0] / (d1 - d0); m[6] = -L[1] / (d1 - d0); m[10] = -L[2] / (d1 - d0); m[14] = d1 / (d1 - d0);
  m[3] = 0; m[7] = 0; m[11] = 0; m[15] = 1;
  for (let i = 0; i < 16; i++) { UBS[16 + i] = m[i]; UB[16 + i] = m[i]; }
  for (let i = 0; i < 3; i++) { UB[48 + i] = UBS[48 + i] = SUN[i]; }
  UBS[32] = 0; UBS[33] = -20; UBS[34] = 0; UBS[35] = 0; UBS[58] = 1; UBS[76] = 8000; UBS[84] = UBS[85] = UBS[86] = 1;
  Q.writeBuffer(uboS, 0, UBS);
}

// ---------------------------------------------------------------- world generation
await say('Sculpting the seabed…', 0.25, 1200);
// marks a load in progress (quality.js); leaving the page before it ends is not a crash
keep('cosmosLoad', 1);
addEventListener('pagehide', () => keep('cosmosLoad', ''));
let D;
{
  const prims = primBuffer();
  const p = pDens;
  const size = NX * NY * NZ * 4;
  const u = new ArrayBuffer(48), uu = new Uint32Array(u), uf = new Float32Array(u);
  uu[0] = NX; uu[1] = NY; uu[2] = NZ; uf[4] = OX; uf[5] = OY; uf[6] = OZ; uf[7] = VS;
  uu[8] = MESAS.length; uu[9] = ARCHES.length; uu[10] = HOLES.length; uu[11] = CLEARS.length;
  const bu = buf(new Uint8Array(u), BU.UNIFORM), bp = buf(prims, BU.STORAGE);
  const bd = device.createBuffer({ size, usage: BU.STORAGE | BU.COPY_SRC }), br = device.createBuffer({ size, usage: BU.MAP_READ | BU.COPY_DST });
  const bg = device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: bu } }, { binding: 1, resource: { buffer: bd } }, { binding: 2, resource: { buffer: bp } }] });
  const e = device.createCommandEncoder(), c = e.beginComputePass();
  c.setPipeline(p); c.setBindGroup(0, bg); c.dispatchWorkgroups(NX / 4, NY / 4, NZ / 4); c.end();
  e.copyBufferToBuffer(bd, 0, br, 0, size);
  Q.submit([e.finish()]);
  await br.mapAsync(GPUMapMode.READ);
  D = new Float32Array(br.getMappedRange().slice(0));
  br.unmap(); br.destroy(); bd.destroy();
  // rock connected to the seabed: each column's unbroken run up from the bottom is, and the rock above a gap
  // (overhangs, specks) is when it touches rock that is. What never connects is a speck of noise floating in
  // the water (surface nets would make it a small box), so it becomes water
  const S = NX * NY, R = new Uint8Array(D.length), O = [1, -1, NX, -NX, S, -S], b = new Uint8Array(NX), L = [];
  for (let i = 0; i < D.length;) { b.fill(1); for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++, i++) if (D[i] <= 0) b[x] = 0; else if (b[x]) R[i] = 1; else L.push(i); }
  for (let k = 1; k; L.reverse()) { k = 0; for (const i of L) if (!R[i] && O.some((o) => R[i + o])) R[i] = k = 1; }
  for (const i of L) if (!R[i]) D[i] = -D[i];
}
// Distance to the rock for collide(), in 1/127 m (> 0 in rock, clamped to ±1 m), kept only in the 4x4x4-voxel
// bricks near the surface within the camera's reach (~2 MB). CI per brick: 0 all water, 1 all rock, n brick n-2 in CG.
const CO = 52, CN = 102, CI = new Uint16Array(CN * CN * NY / 4);
let CG = new Int8Array(64 * 65534);
{
  let n = 0;
  for (let bz = 0; bz < CN; bz++) for (let by = 1; by < NY / 4 - 1; by++) for (let bx = 0; bx < CN; bx++) {
    if (hypot(bx - CN / 2 + 0.5, bz - CN / 2 + 0.5) > 52) continue; // more than 156 m out: never reached
    let lo = 127, hi = -127;
    for (let z = 0; z < 4; z++) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const i = CO + bx * 4 + x + NX * (by * 4 + y + NY * (CO + bz * 4 + z)), gz = D[i + NX * NY] - D[i - NX * NY];
      const gx = D[i + 1] - D[i - 1], g = D[i + NX] - D[i - NX], l = sqrt(gx * gx + g * g + gz * gz) / 1.5;
      const q = round(clamp(D[i] / max(l, 0.05), -1, 1) * 127);
      CG[n * 64 + x + 4 * y + 16 * z] = q; if (q < lo) lo = q; if (q > hi) hi = q;
    }
    CI[bx + CN * (by + NY / 4 * bz)] = lo === hi && lo * lo === 16129 ? +(lo > 0) : (n++, n + 1);
  }
  CG = CG.slice(0, n * 64);
}
await say('Carving canyons…', 0.32, 400);
const T = buildTerrain(D);

// preset viewpoints in the water (position, look-at), keys 1-6; the world generator dresses the scene around them
const POSES = [
  [10, 1.3, 7, -9, -31, -10],
  [50, 1.3, 34, 58, -23, 8],
  [-26, 2.2, -100, 0, -9, -108],
  [-55, 1.5, -18, -60, -30, 8],
  [10, 1.2, -62, 6, -22, -90],
  [3, 1.6, 62, 1, -28, 100],
];
// viewpoints above the water, keys 7-0 (absolute heights): the first island, among the islands, the belt, from space
// (the last one is given in space, see space.js: a view of the water world)
const SKYPOSES = [[0, 7, -78, 42, 44, -28], [60, 150, 160, -10, 190, -10], [330, 700, 330, 0, 760, 0], [9000, 24000, -8000, 16000, 26000, -14000, 1]];
// 90 s camera path (position + look-at, Catmull-Rom): through the kelp and past the wreck, out through the surface, up
// between the islands, through the mist and the belt to the monolith, and out to where the giant fills the view.
// The world generator keeps the part in the water clear, dev.js flies along it.
const FLY = new Float32Array([
  10, -42.2, 7, -9, -31, -10,
  7.5, -41.8, 5.5, -10, -31, -12,
  9, -40.5, 18, 17, -37, 42,
  22, -39.2, 40, 48, -36, 45,
  38, -39.2, 46, 57, -27, 18,
  50, -40.4, 35, 58, -24, 8,
  55, -39, 20, 60, -18, -10,
  58, -34, -12, 40, -26, -60,
  50, -30, -44, 10, -26, -80,
  30, -30, -70, 4, -28, -90,
  12, -38.5, -62, 6, -27, -90,
  5, -30, -66, 12, 0, -52,
  8, -14, -63, 30, 40, -40,
  12, 3, -60, 42, 46, -28,
  16, 26, -64, 42, 46, -28,
  30, 62, -72, -10, 200, -10,
  72, 112, -18, -10, 215, -10,
  62, 172, 54, -10, 215, -10,
  0, 236, 52, -10, 219, -10,
  -52, 252, 0, 0, 330, 0,
  -40, 330, -80, 60, 420, 40,
  60, 420, -120, 0, 700, 0,
  220, 540, -60, 0, 760, 0,
  330, 700, 120, 0, 760, 0,
  200, 800, 330, 0, 760, 0,
  -80, 900, 330, 0, 760, 0,
  -300, 1050, 250, 16000, 26000, -14000,
  -380, 1180, 200, 16000, 26000, -14000,
]);
const FLYN = FLY.length / 6, FLYT = 90, LUTN = 1024, flyLUT = new Float32Array(LUTN + 1);
const flyPts = [];
// per-frame float state lives in one preallocated array, so the frame loop allocates no heap numbers
const F = new Float64Array(32), P6 = new Float64Array(6);
const CX = 0, CY = 1, CZ = 2, YAW = 3, PIT = 4, FX = 5, FY = 6, FZ = 7, RX = 8, RZ = 9, UX = 10, UY = 11, UZ = 12, VX = 13, VY = 14, VZ = 15, TIME = 16, FLT = 17, LAST = 18, GPU = 19, HUDT = 20, SPL = 21, MX = 22, MY = 23, MZ = 24, WET = 25, NEARB = 26, ROLL = 27;
F[NEARB] = 1e9; fillSystem(0, 0, 0);
// aim the camera from P6 = position + look-at point
function aim() {
  const dx = P6[3] - P6[0], dy = P6[4] - P6[1], dz = P6[5] - P6[2];
  F[CX] = P6[0]; F[CY] = P6[1]; F[CZ] = P6[2];
  F[YAW] = atan2(dx, -dz); F[PIT] = atan2(dy, sqrt(dx * dx + dz * dz));
}
const lookAt = (x, y, z, tx, ty, tz) => { P6[0] = x; P6[1] = y; P6[2] = z; P6[3] = tx; P6[4] = ty; P6[5] = tz; aim(); };
// viewpoints are on the home planet; one with a seventh number is a place in space
const pose = (p) => { if (p[6]) placeU(p[0], p[1], p[2], p[3], p[4], p[5]); else { if (sysX || sysY || sysZ) fillSystem(0, 0, 0); bound = 1; F[ROLL] = 0; lookAt(p[0], p[1], p[2], p[3], p[4], p[5]); } };
// camera spline (Catmull-Rom over position + look-at) at parameter F[SPL]
function flyRaw() {
  const s = F[SPL]; let i = floor(s) | 0; if (i > FLYN - 2) i = FLYN - 2;
  const u = s - i, i0 = (i > 0 ? i - 1 : 0) * 6, i1 = i * 6, i2 = (i + 1) * 6, i3 = (i + 2 < FLYN ? i + 2 : FLYN - 1) * 6;
  for (let o = 0; o < 6; o++) {
    const a = FLY[i0 + o], b = FLY[i1 + o], c = FLY[i2 + o], d = FLY[i3 + o];
    P6[o] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
  }
  aim();
}
{ // arc-length table: flyLUT[k] = spline parameter at fraction k/LUTN of the way (a metre counts for less the higher
  // it is, so the flight speeds up as the world opens out)
  const M = 4096, len = new Float32Array(M + 1); let px = 0, py = 0, pz = 0;
  for (let k = 0; k <= M; k++) { F[SPL] = k / M * (FLYN - 1); flyRaw(); if (k) len[k] = len[k - 1] + hypot(F[CX] - px, F[CY] - py, F[CZ] - pz) / (1 + clamp(F[CY], 0, 400) / 45); px = F[CX]; py = F[CY]; pz = F[CZ]; }
  for (let k = 0, j = 0; k <= LUTN; k++) { const d = k / LUTN * len[M]; while (j < M - 1 && len[j + 1] < d) j++; flyLUT[k] = (j + (d - len[j]) / max(len[j + 1] - len[j], 1e-6)) / M * (FLYN - 1); }
}
// camera on the scripted path at time F[FLT]
function flyAt() {
  let s = F[FLT] / FLYT; s = s < 0 ? 0 : s > 1 ? 1 : s; s = s * s * (3 - 2 * s) * 0.25 + s * 0.75;
  s *= LUTN; let k = floor(s) | 0; if (k > LUTN - 1) k = LUTN - 1;
  F[SPL] = flyLUT[k] + (flyLUT[k + 1] - flyLUT[k]) * (s - k); flyRaw();
}
for (let t = 0; t <= FLYT; t += 0.1) { F[FLT] = t; flyAt(); flyPts.push([F[CX], F[CY], F[CZ]]); }
for (const p of POSES) flyPts.push([p[0], -40, p[2]]);

await say('Growing kelp, raising islands…', 0.73, 2500);
const Wd = makeWorld(D, T, flyPts, POSES);
for (const p of POSES) p[1] += Wd.gy(p[0], p[2]);
POSES.push(...SKYPOSES);
D = Wd.gy = T.smp = null; // with gy goes the generator's working memory (about 200 MB)

await say('Building set pieces…', 0.94, 1200);
// mesh ids: 0-3 boulders, 4-6 sponges, 7-8 coral, 9 tube sponge, 10 whale fluke, 11 ship, 12 manta, 13 fish,
// 14-20 rock chunks + pebbles, 21-22 coral LOD, 23-25 far LOD of the large rock chunks
const meshes = [meshChunk(1, 3), meshChunk(7, 3), meshChunk(13, 3), meshChunk(22, 3),
  meshLathe([[0, 0, 0.5], [0.34, 0, 0.6], [0.5, 0.2, 0.85], [0.6, 0.6, 1], [0.55, 0.95, 1], [0.47, 1.08, 1], [0.38, 1.1, 0.9], [0.3, 1.0, 0.45], [0.26, 0.6, 0.15], [0, 0.35, 0.05]], 18, 0.3, 9),
  meshLathe([[0, 0, 0.5], [0.2, 0, 0.6], [0.26, 0.5, 0.85], [0.4, 1.25, 1], [0.4, 1.42, 1], [0.33, 1.48, 0.9], [0.26, 1.38, 0.4], [0.18, 0.8, 0.12], [0, 0.5, 0.05]], 16, 0.35, 8),
  meshLathe([[0, 0, 0.5], [0.5, 0, 0.7], [0.72, 0.18, 1], [0.74, 0.38, 1], [0.62, 0.5, 0.9], [0.48, 0.42, 0.45], [0.4, 0.2, 0.15], [0, 0.14, 0.06]], 18, 0.25, 10),
  meshCoral(0), meshCoral(1), meshTubes()].map((m) => m.build());
meshes.push(meshFluke(), meshShip().build(), meshManta().build(), meshFish().build(),
  meshChunk(3).build(), meshChunk(11).build(), meshChunk(29).build(), meshChunk(5, 3).build(), meshChunk(17, 3).build(), meshChunk(41, 3).build(), meshChunk(9, 1).build(), meshCoral(0, 1).build(), meshCoral(1, 1).build(), meshChunk(5, 2, 1).build(), meshChunk(17, 2, 1).build(), meshChunk(41, 2, 1).build());
meshes.push(...Wd.isl, Wd.cry); // 26-29, 30
let nV = 0, nI = 0;
for (const m of meshes) { m.v0 = nV; m.i0 = nI; nV += m.nv; nI += m.ib.length; }
const allV = new Uint8Array(nV * 16), allI = new Uint32Array(nI);
for (const m of meshes) { allV.set(new Uint8Array(m.vb), m.v0 * 16); allI.set(m.ib, m.i0); }
const vbMesh = buf(allV, BU.VERTEX), ibMesh = buf(allI, BU.INDEX);
const vbTerrain = buf(new Uint8Array(T.vb), BU.VERTEX), ibTerrain = buf(T.ib, BU.INDEX);
const nSolid = Wd.solids.data.length / 12;
const solidData = new Float32Array((nSolid + 1) * 12); solidData.set(Wd.solids.data); solidData.set([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0], nSolid * 12);
const ibSolids = buf(solidData, BU.VERTEX);
const ibChunk = Wd.chunks.map((c) => buf(c.data, BU.VERTEX)), ibProp = Wd.props.map((c) => buf(c.data, BU.VERTEX));
const ibBig = buf(new Uint8Array(Wd.big.buf), BU.VERTEX), ibBigF = buf(new Uint8Array(Wd.bigF.buf), BU.VERTEX), ibSmall = buf(new Uint8Array(Wd.small.buf), BU.VERTEX);
const ibFish = buf(Wd.fish, BU.VERTEX), ibManta = buf(Wd.mantas, BU.VERTEX), ibBubbles = buf(Wd.bubbles, BU.VERTEX), ibSnowB = buf(Wd.snow, BU.VERTEX);
const ibGl = buf(Wd.glints, BU.VERTEX), nGl = Wd.glints.length / 8;
const ibLakeFish = buf(LFISH, BU.VERTEX), ibLakeRay = buf(LRAY, BU.VERTEX);
const ibSky = buf(Wd.sky.data, BU.VERTEX), ibSkyBig = buf(new Uint8Array(Wd.skyBig.buf), BU.VERTEX), ibSkySmall = buf(new Uint8Array(Wd.skySmall.buf), BU.VERTEX);
const ibSkyGl = buf(Wd.skyGl, BU.VERTEX), nSkyGl = Wd.skyGl.length / 8, ibSkyManta = buf(Wd.skyMantas, BU.VERTEX), nSkyManta = Wd.skyMantas.length / 8, ibSkyFish = buf(Wd.skyFish, BU.VERTEX), nSkyFish = Wd.skyFish.length / 8;
const nFish = Wd.fish.length / 8, nManta = Wd.mantas.length / 8, nBub = Wd.bubbles.length / 8, nSnow = Wd.snow.length / 4;
const MANTA = meshes[12], FISH = meshes[13];
Q.writeTexture({ texture: tVol }, Wd.volD, { bytesPerRow: NX, rowsPerImage: NY / 2 }, [NX / 2, NY / 2, NZ / 2]);
Q.writeTexture({ texture: tMap }, Wd.gm, { bytesPerRow: 2048 }, [512, 512]);

// ---------------------------------------------------------------- one-time bakes: nebula cube, detail texture, shadow map
{
  const p = pNeb;
  for (let f = 0; f < 6; f++) {
    const e = device.createCommandEncoder(), r = e.beginRenderPass({ colorAttachments: [colorAtt(tNeb.createView({ dimension: '2d', baseArrayLayer: f, arrayLayerCount: 1 }), true)] });
    r.setPipeline(p); r.setBindGroup(0, device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: buf(new Float32Array([f, NEB, 0, 0]), BU.UNIFORM) } }] })); r.draw(3); r.end();
    Q.submit([e.finish()]);
  }
}
{
  const p = pDetail;
  const e = device.createCommandEncoder();
  let r = e.beginRenderPass({ colorAttachments: [colorAtt(tDetail.createView({ baseMipLevel: 0, mipLevelCount: 1 }), true)] });
  r.setPipeline(p); r.draw(3); r.end();
  for (let i = 1; i < 11; i++) {
    r = e.beginRenderPass({ colorAttachments: [colorAtt(tDetail.createView({ baseMipLevel: i, mipLevelCount: 1 }), true)] });
    r.setPipeline(pMip8); r.setBindGroup(0, blitBG(tDetail.createView({ baseMipLevel: i - 1, mipLevelCount: 1 }))); r.draw(3); r.end();
  }
  r = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: tShadow.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
  r.setBindGroup(0, bg0s);
  r.setPipeline(pTerrSh);
  r.setVertexBuffer(0, vbTerrain); r.setVertexBuffer(1, ibSolids); r.setIndexBuffer(ibTerrain, 'uint32');
  r.drawIndexed(T.ib.length, 1, 0, 0, nSolid);
  r.setPipeline(pSolidSh); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
  for (let i = 0; i < 12; i++) { const g = Wd.solids.ranges[i]; if (g[1]) r.drawIndexed(meshes[i].ib.length, g[1], meshes[i].i0, meshes[i].v0, g[0]); }
  // small rocks, sponges and corals (~35M triangles) only on High: too much for a phone's driver
  if (!LV) for (let i = 0; i < NCHUNK; i++) { r.setVertexBuffer(1, ibChunk[i]); r.drawIndexed(meshes[14 + i].ib.length, Wd.chunks[i].n, meshes[14 + i].i0, meshes[14 + i].v0, 0); }
  if (!LV) for (let i = 0; i < 6; i++) if (Wd.props[i].n) { r.setVertexBuffer(1, ibProp[i]); r.drawIndexed(meshes[4 + i].ib.length, Wd.props[i].n, meshes[4 + i].i0, meshes[4 + i].v0, 0); }
  r.setPipeline(pLeafSh); r.setVertexBuffer(0, ibBig); r.draw(6, Wd.big.n);
  r.end();
  Q.submit([e.finish()]);
}
// the GPU has its own copies now: let go of the generator's (about 300 MB)
for (const o of [Wd.big, Wd.bigF, Wd.small, Wd.skyBig, Wd.skySmall, Wd.sky, ...Wd.chunks, ...Wd.props]) o.buf = o.data = 0;
Wd.glints = Wd.volD = Wd.gm = Wd.isl = Wd.cry = Wd.skyGl = T.vb = T.ib = T.wp = T.wn = 0;

// ---------------------------------------------------------------- render targets (rebuilt on resize)
// The scene is drawn at `pix` pixels and scaled up to the window. frame() tunes it and the draw distance scale `det`
// for 60 fps; both start where the last visit left them.
const PIXMAX = 2560 * 1440, PIXMIN = mob ? 25e4 : 5e5, DETMIN = 0.4;
let W = 0, H = 0, DW = 0, DH = 0, pix = +SV[1] || (LV > 1 ? 41e4 : mob ? 1280 * 720 : PIXMAX), det = +SV[2] || 1, dynN = 0, dynT = 0, dynG = 0, dynGN = 0, dynBad = 0, dynOk = 0, dynWait = 3;
let passScene, passRays, passBlur, bgBlur, passPost, bgRays, bgPost, bloomPass = [], bloomBG = [], targets = [];
const NB = 6;
function resize() {
  DW = max(2, round(canvas.clientWidth * devicePixelRatio)); DH = max(2, round(canvas.clientHeight * devicePixelRatio));
  const s = min(1, sqrt(pix / (DW * DH)));
  const w = max(2, round(DW * s) & ~1), h = max(2, round(DH * s) & ~1);
  if (w === W && h === H) return;
  dynN = dynG = dynGN = 0; dynT = -300; // let the new size settle before measuring again
  W = w; H = h; canvas.width = W; canvas.height = H;
  ctx.configure({ device, format: FMT, alphaMode: 'opaque' });
  for (const t of targets) t.destroy();
  const tMS = tex(AA > 1 ? W : 1, H, HDR, TU.RENDER_ATTACHMENT, { samples: AA }), tDp = tex(W, H, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { samples: AA });
  const tRes = tex(W, H, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), tRay = tex(W / 2, H / 2, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), tRay2 = tex(W / 2, H / 2, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
  targets = [tMS, tDp, tRes, tRay, tRay2];
  const bl = [];
  for (let i = 0; i < NB; i++) { const t = tex(max(1, W >> (i + 1)), max(1, H >> (i + 1)), HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING); bl.push(t); targets.push(t); }
  const vDp = tDp.createView(), vRes = tRes.createView(), vRay = tRay.createView(), vRay2 = tRay2.createView(), vBl = bl.map((t) => t.createView());
  // without anti-aliasing (Low) the scene goes straight into the resolve target, and tMS is one unused column
  passScene = { colorAttachments: [{ view: AA > 1 ? tMS.createView() : vRes, resolveTarget: AA > 1 ? vRes : undefined, loadOp: 'clear', storeOp: AA > 1 ? 'discard' : 'store', clearValue: [0, 0, 0, 1] }],
    depthStencilAttachment: { view: vDp, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } };
  passRays = { colorAttachments: [colorAtt(vRay, true)] };
  passBlur = { colorAttachments: [colorAtt(vRay2, true)] };
  bgBlur = device.createBindGroup({ layout: pRB.getBindGroupLayout(0), entries: [{ binding: 0, resource: vRay }] });
  passPost = { colorAttachments: [{ view: null, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] };
  bgRays = device.createBindGroup({ layout: pRays.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sRep }, { binding: 2, resource: sCmp },
    { binding: 3, resource: tShadow.createView() }, { binding: 4, resource: tWater.createView() }, { binding: 5, resource: vDp }, { binding: 6, resource: tVol.createView() }, { binding: 7, resource: sClamp }, { binding: 8, resource: tNoise.createView() }] });
  bgPost = device.createBindGroup({ layout: pPost.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sClamp }, { binding: 2, resource: vRes },
    { binding: 3, resource: vRay2 }, { binding: 4, resource: vBl[0] }, { binding: 5, resource: vDp }] });
  bloomPass = []; bloomBG = [];
  // down: res -> b0 -> ... -> b5 ; up: b5 -> b4 (additive) ... -> b0
  for (let i = 0; i < NB; i++) { bloomPass.push({ colorAttachments: [colorAtt(vBl[i], true)] }); bloomBG.push(blitBG(i ? vBl[i - 1] : vRes)); }
  for (let i = NB - 1; i > 0; i--) { bloomPass.push({ colorAttachments: [colorAtt(vBl[i - 1], false)] }); bloomBG.push(blitBG(vBl[i])); }
  UB[52] = W; UB[53] = H; UB[54] = 1 / W; UB[55] = 1 / H;
}
resize();
addEventListener('resize', resize);

// ---------------------------------------------------------------- timing (GPU timestamp queries)
let qs, qResolve, qRead = [], tsBegin, tsEnd;
if (hasTS) {
  qs = device.createQuerySet({ type: 'timestamp', count: 2 });
  qResolve = device.createBuffer({ size: 16, usage: BU.QUERY_RESOLVE | BU.COPY_SRC });
  for (let i = 0; i < 6; i++) {
    const b = device.createBuffer({ size: 16, usage: BU.MAP_READ | BU.COPY_DST });
    const o = { b, busy: false, done: null };
    o.done = () => {
      const a = new BigInt64Array(b.getMappedRange());
      const ms = Number(a[1] - a[0]) / 1e6; F[GPU] = ms; b.unmap(); o.busy = false;
      if (dynT > 0 && ms > 0 && ms < 1e3) { dynG += ms; dynGN++; }
    };
    qRead.push(o);
  }
  tsBegin = { querySet: qs, beginningOfPassWriteIndex: 0 }; tsEnd = { querySet: qs, endOfPassWriteIndex: 1 };
}

// ---------------------------------------------------------------- frame
let hud = false;
let kf = 0, kb = 0, kl = 0, kr = 0, ku = 0, kd = 0, ks = 0, kc = 0, mdx = 0, mdy = 0, lkx = 0, lky = 0, l2x = 0, l2y = 0, hN = 0, hMax = 0, hMin = 1e9, hPer = 1e9, hLate = 0, hTot = 0, tId = -1, tN = 0, tx0 = 0, ty0 = 0, tx = 0, ty = 0;
let TANH = 0.6; const NEAR = 0.1, EXPO = 0.62, RAYS = 0.54;
const submitList = [null];
const rowOrd = new Uint8Array(CELLS);
// Draws the cells of a cell-sorted buffer that are in view and within [minD, maxD) (scaled by `det`, but not for the
// terrain) as merged runs, nearest rows first.
function drawCells(r, start, lo, hi, mar, indexed, verts, minD, maxD) {
  const cx = F[CX], cy = F[CY], cz = F[CZ], fx = F[FX], fy = F[FY], fz = F[FZ], rx = F[RX], rz = F[RZ], ux = F[UX], uy = F[UY], uz = F[UZ];
  const ds = indexed === 1 ? 1 : det * det;
  const tx = TANH * W / H, hw = CELLW * 0.5, ex = hw + mar, min2 = minD * minD * ds, max2 = maxD * maxD * ds;
  for (let k = 0; k < CELLS; k++) {
    const rw = rowOrd[k], row = rw * CELLS, pz = OZ + (rw + 0.5) * CELLW - cz, hz = max(abs(pz) - hw, 0);
    let run = -1;
    for (let x = 0; x <= CELLS; x++) {
      const c = row + x; let v = false;
      if (x < CELLS) {
        const l = lo[c], h = hi[c];
        if (l <= h) {
          const px = OX + (x + 0.5) * CELLW - cx, py = (l + h) * 0.5 - cy, ey = (h - l) * 0.5 + mar, hx = max(abs(px) - hw, 0), h2 = hx * hx + hz * hz;
          if (h2 < max2 && h2 >= min2) {
            const lim = px * fx + py * fy + pz * fz + ex * abs(fx) + ey * abs(fy) + ex * abs(fz);
            if (lim >= 0 && abs(px * rx + pz * rz) - ex * (abs(rx) + abs(rz)) <= lim * tx) v = abs(px * ux + py * uy + pz * uz) - ex * (abs(ux) + abs(uz)) - ey * abs(uy) <= lim * TANH;
          }
        }
      }
      if (v) { if (run < 0) run = c; } else if (run >= 0) {
        const a = start[run], n = start[c] - a;
        if (n > 0) { if (indexed === 1) r.drawIndexed(n * 6, 1, a * 6, 0, nSolid); else if (indexed) r.drawIndexed(indexed.ib.length, n, indexed.i0, indexed.v0, a); else r.draw(verts, n, 0, a); }
        run = -1;
      }
    }
  }
}
function render() {
  // camera basis (right vector is horizontal)
  const cx = F[CX], cy = F[CY], cz = F[CZ], pitch = F[PIT], yaw = F[YAW];
  const cp = cos(pitch), fy = sin(pitch), rx = cos(yaw), rz = sin(yaw), fx = cp * rz, fz = -cp * rx;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  F[FX] = fx; F[FY] = fy; F[FZ] = fz; F[RX] = rx; F[RZ] = rz; F[UX] = ux; F[UY] = uy; F[UZ] = uz;
  const asp = W / H, sx = 1 / (TANH * asp), sy = 1 / TANH, m = UB;
  // (after a hand-over to another planet the view is rolled, see space.js; here the right and up vectors turn with it)
  const cr = cos(F[ROLL]), sr = sin(F[ROLL]), Rx = rx * cr + ux * sr, Ry = uy * sr, Rz = rz * cr + uz * sr, Ux = ux * cr - rx * sr, Uy = uy * cr, Uz = uz * cr - rz * sr;
  m[0] = Rx * sx; m[4] = Ry * sx; m[8] = Rz * sx; m[12] = -(Rx * cx + Ry * cy + Rz * cz) * sx;
  m[1] = Ux * sy; m[5] = Uy * sy; m[9] = Uz * sy; m[13] = -(Ux * cx + Uy * cy + Uz * cz) * sy;
  m[2] = 0; m[6] = 0; m[10] = 0; m[14] = NEAR;
  m[3] = fx; m[7] = fy; m[11] = fz; m[15] = -(fx * cx + fy * cy + fz * cz);
  m[32] = cx; m[33] = cy; m[34] = cz; m[35] = F[TIME];
  m[36] = Rx; m[37] = Ry; m[38] = Rz; m[39] = TANH * asp;
  m[40] = Ux; m[41] = Uy; m[42] = Uz; m[43] = TANH;
  m[44] = fx; m[45] = fy; m[46] = fz; m[47] = NEAR;
  let ek = (-cy - 8) / 26; ek = ek < 0 ? 0 : ek > 1 ? 1 : ek;
  // above the water the exposure opens up as the air thins
  let ea = (cy - 150) / 450; ea = ea < 0 ? 0 : ea > 1 ? 1 : ea;
  m[56] = EXPO * (0.6 + 0.4 * ek + 0.3 * ea); m[57] = RAYS; m[58] = det; m[59] = F[WET];
  spaceUniforms(m);
  // sea: the camera is in a sea (every planet has one where its map begins); home: on the home planet, low enough for
  // its islands, belt and aurora to be worth drawing; ground: low enough for the land grids
  // (the land is not drawn from inside the home sea: its reef walls hide everything beyond)
  const sea = cy < 0.5, home = m[93] > 0 && cy < 30000, ground = cy < 2.5 * m[76] && !(cy < 0 && cx * cx + cz * cz < 30625);
  Q.writeBuffer(ubo, 0, UB);
  WT[0] = F[TIME]; Q.writeBuffer(uboW, 0, WT);

  { let cr = floor((cz - OZ) / CELLW) | 0; cr = cr < 0 ? 0 : cr > CELLS - 1 ? CELLS - 1 : cr; let n = 0; rowOrd[n++] = cr; for (let d = 1; d < CELLS; d++) { if (cr - d >= 0) rowOrd[n++] = cr - d; if (cr + d < CELLS) rowOrd[n++] = cr + d; } }
  const e = device.createCommandEncoder();
  let slot = null;
  if (hasTS) { for (let i = 0; i < qRead.length; i++) if (!qRead[i].busy) { slot = qRead[i]; break; } }
  waterPass[0].timestampWrites = slot ? tsBegin : undefined;
  passPost.timestampWrites = slot ? tsEnd : undefined;
  // animated water texture + mips
  let r = e.beginRenderPass(waterPass[0]); r.setPipeline(pWater); r.setBindGroup(0, bgWater); r.draw(3); r.end();
  for (let i = 1; i < 5; i++) { r = e.beginRenderPass(waterPass[i]); r.setPipeline(pMip16); r.setBindGroup(0, waterBG[i - 1]); r.draw(3); r.end(); }
  // what grows around the camera, worked out anew each frame
  const alive = LATE && ground && cy > 0.5 && cy < 5000, flora = alive && pBake[0].p && pBake[1].p && (m[95] & 31) > 0, beasts = LATE && pBakeB.p && ground && cy < 1500 && m[95] >= 32;
  if (beasts) { r = e.beginRenderPass(passBakeB); r.setPipeline(pBakeB); r.setBindGroup(0, bg0); r.draw(3); r.end(); }
  if (flora) for (let i = 0; i < 2; i++) { r = e.beginRenderPass(passBake[i]); r.setPipeline(pBake[i]); r.setBindGroup(0, bg0); r.draw(3); r.end(); }
  // scene
  r = e.beginRenderPass(passScene);
  r.setBindGroup(0, bg0);
  r.setPipeline(pTerrain); r.setVertexBuffer(0, vbTerrain); r.setVertexBuffer(1, ibSolids); r.setIndexBuffer(ibTerrain, 'uint32');
  drawCells(r, T.start, T.lo, T.hi, 1.5, 1, 0, 0, 240);
  r.setPipeline(pSolid); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
  if (sea) {
  for (let i = 0; i < 12; i++) { const g = Wd.solids.ranges[i]; if (g[1]) r.drawIndexed(meshes[i].ib.length, g[1], meshes[i].i0, meshes[i].v0, g[0]); }
  for (let i = 0; i < NCHUNK; i++) {
    const c = Wd.chunks[i], big = i > 2 && i < 6; r.setVertexBuffer(1, ibChunk[i]);
    drawCells(r, c.start, c.lo, c.hi, 3, meshes[14 + i], 0, 0, i > 5 ? 30 : big ? 40 : 96);
    if (big) drawCells(r, c.start, c.lo, c.hi, 3, meshes[20 + i], 0, 40, 150);
  }
  for (let i = 0; i < 6; i++) {
    const lod = i === 3 || i === 4; r.setVertexBuffer(1, ibProp[i]);
    drawCells(r, Wd.props[i].start, Wd.props[i].lo, Wd.props[i].hi, 3, meshes[4 + i], 0, 0, lod ? 6 : 110);
    if (lod) drawCells(r, Wd.props[i].start, Wd.props[i].lo, Wd.props[i].hi, 3, meshes[18 + i], 0, 6, 110);
  }
  r.setPipeline(pManta); r.setVertexBuffer(1, ibManta); r.drawIndexed(MANTA.ib.length, nManta, MANTA.i0, MANTA.v0, 0);
  r.setPipeline(pFish); r.setVertexBuffer(1, ibFish); r.drawIndexed(FISH.ib.length, nFish, FISH.i0, FISH.v0, 0);
  // kelp and plants: 9-row blades up close, 5 rows mid-range, a decimated set far away
  r.setPipeline(pLeaf); r.setVertexBuffer(0, ibBig); drawCells(r, Wd.big.start, Wd.big.lo, Wd.big.hi, 5, false, 18, 0, 24);
  r.setPipeline(pLeaf5); drawCells(r, Wd.big.start, Wd.big.lo, Wd.big.hi, 5, false, 10, 24, 58);
  r.setPipeline(pLeafF); r.setVertexBuffer(0, ibBigF); drawCells(r, Wd.bigF.start, Wd.bigF.lo, Wd.bigF.hi, 5, false, 6, 58, 150);
  r.setPipeline(pLeafS); r.setVertexBuffer(0, ibSmall); drawCells(r, Wd.small.start, Wd.small.lo, Wd.small.hi, 1.5, false, 6, 0, 70);
  } else if (home) {
    // above the water: islands, crystals and the belt, their plants, sky rays and wisps
    r.setVertexBuffer(1, ibSky);
    for (let i = 0; i < Wd.sky.ranges.length; i++) { const g = Wd.sky.ranges[i], ms = meshes[g[0]]; r.drawIndexed(ms.ib.length, g[2], ms.i0, ms.v0, g[1]); }
    r.setPipeline(pManta); r.setVertexBuffer(1, ibSkyManta); r.drawIndexed(MANTA.ib.length, nSkyManta, MANTA.i0, MANTA.v0, 0);
    r.setPipeline(pFish); r.setVertexBuffer(1, ibSkyFish); r.drawIndexed(FISH.ib.length, nSkyFish, FISH.i0, FISH.v0, 0);
    const b = Wd.skyBig, s = Wd.skySmall;
    r.setPipeline(pLeafA); r.setVertexBuffer(0, ibSkyBig); drawCells(r, b.start, b.lo, b.hi, 5, false, 18, 0, 34);
    r.setPipeline(pLeafB); drawCells(r, b.start, b.lo, b.hi, 5, false, 10, 34, 100);
    r.setPipeline(pLeafC); drawCells(r, b.start, b.lo, b.hi, 5, false, 6, 100, 440);
    r.setPipeline(pLeafG); r.setVertexBuffer(0, ibSkySmall); drawCells(r, s.start, s.lo, s.hi, 1.5, false, 6, 0, 180);
  }
  if (sea) {
    // kelp in the lakes and seas beyond the home reef
    if (cy < 0 && cx * cx + cz * cz > 30625) { r.setPipeline(pWeed); r.draw(16, 5184); }
    r.setPipeline(pSurf.p ? pSurf : pSurfU); r.draw(4);
    if (nLR) { r.setPipeline(pManta); r.setVertexBuffer(1, ibLakeRay); r.setIndexBuffer(ibMesh, 'uint32'); r.setVertexBuffer(0, vbMesh); r.drawIndexed(MANTA.ib.length, nLR, MANTA.i0, MANTA.v0, 0); }
    if (nLF) { r.setPipeline(pFish); r.setVertexBuffer(1, ibLakeFish); r.setIndexBuffer(ibMesh, 'uint32'); r.setVertexBuffer(0, vbMesh); r.drawIndexed(FISH.ib.length, nLF, FISH.i0, FISH.v0, 0); }
  }
  if (ground && LATE) {
    // the land: the finest grid whole, then each coarser ring with its hole over the grid inside it
    r.setPipeline(pLand); r.setIndexBuffer(ibLand, 'uint32'); r.drawIndexed(LANDN, 1, 0, 0, 0);
    for (let k = 1, s = 4; k < 9; k++, s *= 2) {
      const v = (floor(m[32] / s) & 1) + 2 * (floor(m[34] / s) & 1);
      r.drawIndexed(LANDR, 1, LANDN + v * LANDR, 0, k);
    }
  }
  if (flora) {
    r.setVertexBuffer(0, vbKit); r.setIndexBuffer(ibKit, 'uint32');
    for (let i = 0; i < 2; i++) { r.setPipeline(pFlora[i]); r.setBindGroup(1, bgFl[i]); r.drawIndexed(NKIT, 16384); }
  }
  if (beasts) { r.setVertexBuffer(0, vbKit2); r.setIndexBuffer(ibKit2, 'uint32'); r.setPipeline(pBeast); r.setBindGroup(1, bgBe); r.drawIndexed(NKIT2, 4096); }
  r.setPipeline(pBack.p ? pBack : pBackU); r.draw(4);
  if (!sea && home) {
    r.setPipeline(pGl); r.setVertexBuffer(0, ibSkyGl); r.draw(4, nSkyGl);
    r.setPipeline(pAur); r.draw(402, 3);
  }
  if (sea) {
    r.setPipeline(pBub); r.setVertexBuffer(0, ibBubbles); r.draw(4, nBub);
    r.setPipeline(pGl); r.setVertexBuffer(0, ibGl); r.draw(4, nGl);
  }
  if (alive && cy < 300 && m[867] > 0) { r.setPipeline(pBugs); r.draw(4, 2304); }
  if (cy < 20000) { r.setPipeline(pSnow); r.setVertexBuffer(0, ibSnowB); r.draw(4, nSnow); }
  // weather and the ground's own fire and steam
  // (over a scorched world, embers rise instead)
  const rn = m[91] === 3 ? 0.35 * sstep(400, 80, cy) : m[90];
  if (!sea && rn > 0.02) { r.setPipeline(pRain); r.setVertexBuffer(0, ibSnowB); r.draw(4, (nSnow * rn) | 0); }
  if (!sea && nGY) { r.setPipeline(pPlume); r.draw(4, nGY * 160); }
  r.end();
  // light shafts
  r = e.beginRenderPass(passRays); r.setPipeline(pRays); r.setBindGroup(0, bgRays); r.draw(3); r.end();
  r = e.beginRenderPass(passBlur); r.setPipeline(pRB); r.setBindGroup(0, bgBlur); r.draw(3); r.end();
  // bloom
  for (let i = 0; i < bloomPass.length; i++) {
    r = e.beginRenderPass(bloomPass[i]); r.setPipeline(i === 0 ? pDown0 : i < NB ? pDown : pUp); r.setBindGroup(0, bloomBG[i]); r.draw(3); r.end();
  }
  // composite
  passPost.colorAttachments[0].view = ctx.getCurrentTexture().createView();
  r = e.beginRenderPass(passPost); r.setPipeline(pPost); r.setBindGroup(0, bgPost); r.draw(3); r.end();
  if (slot) { e.resolveQuerySet(qs, 0, 2, qResolve, 0); e.copyBufferToBuffer(qResolve, 0, slot.b, 0, 16); }
  submitList[0] = e.finish();
  Q.submit(submitList);
  if (slot) { slot.busy = true; slot.b.mapAsync(GPUMapMode.READ).then(slot.done); }
}

// CS[j] = distance to the rock (metres, < 0 in water) at the camera + CE[3j..3j+2]: the camera, then ±0.375 m on
// each axis for the gradient
const CE = new Float64Array([0, 0, 0, .375, 0, 0, -.375, 0, 0, 0, .375, 0, 0, -.375, 0, 0, 0, .375, 0, 0, -.375]), CS = new Float64Array(7);
const cv = (x, y, z) => { const b = CI[(x >> 2) + CN * ((y >> 2) + NY / 4 * (z >> 2))]; return b > 1 ? CG[b * 64 - 128 + (x & 3) + 4 * (y & 3) + 16 * (z & 3)] : b * 254 - 127; };
function sd(j) {
  const x = (F[CX] + CE[j * 3] - OX) / VS - CO, y = (F[CY] + CE[j * 3 + 1] - OY) / VS, z = (F[CZ] + CE[j * 3 + 2] - OZ) / VS - CO;
  const ix = x | 0, iy = y | 0, iz = z | 0, u = x - ix, v = y - iy, a = cv(ix, iy, iz), b = cv(ix, iy + 1, iz), c = cv(ix, iy, iz + 1), d = cv(ix, iy + 1, iz + 1);
  const p = a + (cv(ix + 1, iy, iz) - a) * u, q = b + (cv(ix + 1, iy + 1, iz) - b) * u, r = c + (cv(ix + 1, iy, iz + 1) - c) * u, s = d + (cv(ix + 1, iy + 1, iz + 1) - d) * u;
  const e = p + (q - p) * v; CS[j] = (e + (r + (s - r) * v - e) * (z - iz)) / 127;
}
// Moves the camera by F[MX..MZ] in steps shorter than its radius CR (so it can't pass through thin rock), pushing it
// back out after each step and dropping velocity into the rock, so it slides along.
const CR = 0.5;
function collide() {
  const n = floor(sqrt(F[MX] * F[MX] + F[MY] * F[MY] + F[MZ] * F[MZ]) / 0.4) + 1;
  for (let i = 0; i < n; i++) {
    F[CX] += F[MX] / n; F[CY] += F[MY] / n; F[CZ] += F[MZ] / n;
    for (let k = 0; k < 2; k++) {
      sd(0); const s = CS[0] + CR; if (s <= 0) break;
      for (let j = 1; j < 7; j++) sd(j);
      let gx = CS[1] - CS[2], gy = CS[3] - CS[4], gz = CS[5] - CS[6]; const l = sqrt(gx * gx + gy * gy + gz * gz);
      if (l < 0.075) break; // flat: deep in rock
      gx /= l; gy /= l; gz /= l; const vn = F[VX] * gx + F[VY] * gy + F[VZ] * gz;
      F[CX] -= gx * s; F[CY] -= gy * s; F[CZ] -= gz * s;
      if (vn > 0) { F[VX] -= gx * vn; F[VY] -= gy * vn; F[VZ] -= gz * vn; }
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dtr = now - F[LAST]; F[LAST] = now;
  let dt = dtr / 1000; if (dt > 0.1) dt = 0.1; else if (!(dt > 0)) dt = 0;
  navPre(dt);
  // Dynamic resolution for 60 fps: every second (0.4 s behind the menu) scale the load by k
  if (dtr < 1e3 && (dynT += dtr) > 0 && (dynN++, dynT > (menu ? 400 : 1000))) {
    const a = dynT / dynN, g = dynGN ? dynG / dynGN : 0; let k = 1;
    // with GPU timing: keep it between 9.8 and 13.6 ms
    if (g) { if (g > 13.6 || g < 9.8) k = 11.7 / g; }
    // without: slow for two periods in a row means fewer pixels, and twice as long before trying to go back up
    else if (a > 17.6) { dynOk = 0; if (++dynBad > 1) { k = 15 / a; dynBad = 0; dynWait = min(dynWait * 2, 60); } }
    // at the display's rate there is no telling if there is room, so try a little more now and then
    else { dynBad = 0; if (a < 12.5) k = 15 / a; else if (++dynOk > dynWait) { k = 1.17; dynOk = 0; } }
    k = k < 0.5 ? 0.5 : k > 1.7 ? 1.7 : k; const top = min(PIXMAX, DW * DH), mid = max(top / 2, PIXMIN), was = pix + det;
    // too slow: pixels down to `mid` first, then draw distance, then the remaining pixels; faster goes back the same way
    if (k < 1 ? pix > mid || det <= DETMIN : pix < mid || det >= 1) {
      const end = k < 1 ? (det > DETMIN ? mid : PIXMIN) : det < 1 ? mid : top;
      pix *= k; if (k < 1 ? pix < end : pix > end) pix = end;
    } else { det *= sqrt(k); det = det < DETMIN ? DETMIN : det > 1 ? 1 : det; }
    if (was !== pix + det) keep('cosmos', [LV, pix < top ? pix | 0 : '', det]); // nothing kept at full resolution
    dynN = dynT = dynG = dynGN = 0; resize();
  }
  F[TIME] += dt;
  {
    // touch: holding the finger away from where it went down keeps turning, like a joystick
    if (tId >= 0) {
      const tr = 4 / (innerWidth < innerHeight ? innerWidth : innerHeight); let jx = (tx - tx0) * tr, jy = (ty - ty0) * tr;
      jx = jx > 1 ? 1 : jx < -1 ? -1 : jx; jy = jy > 1 ? 1 : jy < -1 ? -1 : jy;
      lkx += jx * 1.5 * dt; lky += jy * dt;
    }
    // mouse look through two cascaded low-pass stages
    const handOn = mdx !== 0 || mdy !== 0 || tId >= 0; // (any turn of the mouse lets go of what the view follows)
    const kq = 1 - exp(-dt * 30); lkx += mdx * 0.0037 * TANH; lky += mdy * 0.0037 * TANH; mdx = 0; mdy = 0;
    const ax = lkx * kq, ay = lky * kq; lkx -= ax; lky -= ay; l2x += ax; l2y += ay;
    const dyw = l2x * kq, dpt = l2y * kq; l2x -= dyw; l2y -= dpt;
    // the bodies move, and the camera may pass to another system or planet (space.js); nb: how far the nearest surface is
    const nb = universe(F[TIME]), Rb = RB(), PERb = TAU * Rb;
    F[NEARB] = nb; F[ROLL] *= exp(-dt * 2.2);
    let yaw = F[YAW] + dyw, pitch = F[PIT] - dpt; pitch = pitch < -1.55 ? -1.55 : pitch > 1.55 ? 1.55 : pitch;
    // after F on an animal or a being the view stays on it (nav.js): turned round by the shortest way, then held on it
    if (handOn) unfollow(); else { const fy = follow(dt); if (fy) { let d = fy[0] - yaw; d -= TAU * round(d / TAU); const dp = fy[1] - pitch, kf2 = abs(d) < 0.2 && abs(dp) < 0.2 ? 1 : 1 - exp(-dt * 8); yaw += d * kf2; pitch += dp * kf2; l2x = l2y = lkx = lky = 0; } }
    // The higher, the faster: 7 / 26 m/s in the water, six times that above the islands. From 1.4 km up the speed is set
    // by how far the nearest surface is, and grows a little faster than that distance: the emptier it gets the faster
    // you go, and you slow down again as you arrive. Between stars that is a few thousand km a second.
    let sa = 1 + F[CY] / 70; sa = sa < 1 ? 1 : sa > 6 ? 6 : sa;
    if (F[CY] > 1400) { sa = 6 * pow(nb / 1400, 1.3); if (sa < 3) sa = 3; }
    const sp = (ks || tN > 1 ? 26 : 7) * sa * (mB ? 4 : 1) * (THR || 1) * (kc ? 0.06 : 1), k = 1 - exp(-dt * 4.5), mf = tId >= 0 ? 0.7 : kf - kb, mr = kr - kl, mu = ku - kd, cp = cos(pitch), sy = sin(yaw), cw = cos(yaw);
    // (hover, J: forward is level whichever way the view is tilted, and only Q E go down and up)
    const cm = hov ? 1 : cp, sm = hov ? 0 : sin(pitch);
    let vx = F[VX] + ((sy * cm * mf + cw * mr) * sp - F[VX]) * k, vy = F[VY] + ((sm * mf + mu) * sp - F[VY]) * k, vz = F[VZ] + ((-cw * cm * mf + sy * mr) * sp - F[VZ]) * k;
    // fast travel steers instead of the keys (nav.js)
    if (pilot(dt)) { vx = F[VX]; vy = F[VY]; vz = F[VZ]; yaw = F[YAW]; pitch = F[PIT]; }
    let x, y, z, rad = 1e9;
    if (bound < 0) {
      // free in space: the camera's frame is space itself. Its "height" is how far the nearest thing is
      freeMove(vx, vy, vz, dt); x = 0; y = nb < 2000 ? 2000 : nb; z = 0;
    } else if (F[CY] > Rb * 0.5) {
      // high up: straight lines through space
      spaceMove(vx, vy, vz, yaw, pitch, dt); x = SPC[0]; y = SPC[1]; z = SPC[2]; yaw = F[YAW]; pitch = F[PIT]; vx = DIRU[0]; vy = DIRU[1]; vz = DIRU[2];
    } else {
      // near the ground: along the flat map. A metre sideways there is more than a metre high above the round ground:
      // keep the true speed
      const hk = Rb / (Rb + (F[CY] > 0 ? F[CY] : 0));
      x = F[CX] + vx * dt * hk; y = F[CY] + vy * dt; z = F[CZ] + vz * dt;
      if (!LATE && F[CY] < 0 && y > -1.2) { y = -1.2; lateSay(); }
      // the reef holds the swimmer in the home sea, and its rim keeps out who comes from outside. Beyond it every lake
      // and sea can be swum in, down to its bed; ice and lava are solid, and so is the land
      rad = sqrt(x * x + z * z);
      if (rad > 150 && y < 1 && F[CX] * F[CX] + F[CZ] * F[CZ] <= 22801 && F[CY] < 1) { x *= 150 / rad; z *= 150 / rad; }
      else if (rad >= 150 && rad < 180 && y < 5.7) y = 5.7;
      else if (rad >= 180 && y < 1500) { const fl = floorAt(x, z) + 1.7; if (y < fl) y = fl; }
    }
    if ((y > 0) !== (F[CY] > 0)) F[WET] = 1;
    F[WET] = F[WET] > dt ? F[WET] - dt : 0;
    F[YAW] = yaw; F[PIT] = pitch; F[VX] = vx; F[VY] = vy; F[VZ] = vz; F[MX] = x - F[CX]; F[MY] = y - F[CY]; F[MZ] = z - F[CZ];
    // the distance grid ends just under the surface: above it there is nothing to bump into
    if (y < 1.4 && F[CY] < 1.4 && rad < 152) collide();
    // once around the planet the flat map repeats
    else { F[CX] = x > PERb / 2 ? x - PERb : x < -PERb / 2 ? x + PERb : x; F[CY] = y; F[CZ] = z > PERb / 2 ? z - PERb : z < -PERb / 2 ? z + PERb : z; }
  }
  render(); navPost(dt);
  if (hud) {
    hN++; if (dtr > hMax) hMax = dtr; if (dtr < hMin) hMin = dtr; if (dtr > hPer * 1.5) { hLate++; hTot++; }
    F[HUDT] += dtr / 1000;
    if (F[HUDT] > 0.5) { info.textContent = `${(hN / F[HUDT]).toFixed(0)} fps  ·  worst frame ${hMax.toFixed(1)} ms  ·  late frames ${hLate} (total ${hTot})  ·  GPU ${F[GPU].toFixed(2)} ms  ·  ${W}x${H} (${W * 100 / DW | 0}%)`; F[HUDT] = 0; hPer = hMin; hN = 0; hMax = 0; hMin = 1e9; hLate = 0; }
  }
}

// ---------------------------------------------------------------- input
const key = (e, v) => {
  // (nothing that leaves the water before what is above it is there)
  if (!LATE && v && /^(Digit[7890]|Key[TNLG])$/.test(e.code)) { lateSay(); return; }
  if (NAV && navKey(e, v)) return; // (nav.js: not before it has run)
  switch (e.code) {
    case 'KeyW': kf = v; break; case 'KeyS': kb = v; break; case 'KeyA': kl = v; break; case 'KeyD': kr = v; break;
    case 'KeyE': ku = v; break; case 'KeyQ': kd = v; break; case 'ShiftLeft': case 'ShiftRight': ks = v; break;
    // creeping: a sixteenth of the speed, to come to rest at something (Z does the same: with Ctrl held the browser
    // keeps its own shortcuts, and Ctrl+W closes the tab)
    case 'ControlLeft': case 'ControlRight': case 'KeyZ': kc = v; break;
    default: if (v && !e.repeat) {
      if (e.code === 'KeyH') { hud = !hud; hTot = 0; hPer = 1e9; info.textContent = ''; }
      else if (e.code === 'KeyI') { surv = !surv; $('v').textContent = ''; svHTML = ''; }
      else if (e.code === 'KeyM') mute();
      else if (e.code === 'Escape') ui(true);
      else if (/^Digit\d/.test(e.code)) pose(POSES[(e.code.charCodeAt(5) - 39) % 10]);
    }
  }
};
// behind the menu only the stats and mute keys work
addEventListener('keydown', (e) => { if (menu && e.code !== 'KeyH' && e.code !== 'KeyM') return; sound(); key(e, 1); });
addEventListener('keyup', (e) => key(e, 0));
const release = () => { kf = kb = kl = kr = ku = kd = ks = kc = 0; tId = -1; tN = 0; };
const capture = () => { sound(); const p = canvas.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => canvas.requestPointerLock()).catch(() => 0); };
canvas.addEventListener('click', capture);
addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { mdx += e.movementX; mdy += e.movementY; } });
addEventListener('blur', release);
const touch = (e) => {
  e.preventDefault(); sound(); tN = e.touches.length;
  let f = null, first = false; for (let i = 0; i < tN; i++) if (e.touches[i].identifier === tId) f = e.touches[i];
  if (!f) { tId = -1; if (tN) { f = e.touches[0]; tId = f.identifier; first = true; } }
  if (f) {
    // the touch axes turn with the page when it lies on its side
    const x = rot.matches ? f.clientY : f.clientX, y = rot.matches ? -f.clientX : f.clientY, s = 1100 / min(innerWidth, innerHeight);
    if (first) { tx0 = x; ty0 = y; } else { mdx += (x - tx) * s; mdy += (y - ty) * s; } // the view follows the finger at once
    tx = x; ty = y;
  }
};
for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) canvas.addEventListener(n, touch, { passive: false });

// ---------------------------------------------------------------- menu
// The scene keeps rendering (blurred by CSS) behind the menu. Esc, losing the mouse or the corner button open it.
let menu = true;
const bDive = $('d');
const ui = (m) => {
  if (dead) return;
  menu = m; body.className = m ? 'm' : document.pointerLockElement ? 'g p' : 'g';
  // focus the dive button so Enter works (delayed: it can't take focus while still hidden)
  if (m) { release(); setTimeout(() => menu && bDive.focus(), 100); } else document.activeElement.blur();
};
const go = () => {
  sound(); ui(false); bDive.textContent = 'Resume';
  // phones: go fullscreen and ask for landscape; where that is refused the CSS rotation still applies
  if (mob) document.documentElement.requestFullscreen?.()?.then(() => screen.orientation.lock('landscape')).catch(() => 0);
  if (!mob) capture();
};
// the survey (I): the planet the camera is on, or the nearest one
let surv = false;
let svHTML = '';
setInterval(() => {
  $('t').textContent = menu ? '' : sayAhead();
  if (surv) { here(); const np = bound >= 0 ? bound : nearestPlanet(), h = np >= 0 ? panel(np) : ''; if (h !== svHTML) $('v').innerHTML = svHTML = h; }
}, 250);
setInterval(() => ecology(F[TIME]), 1000);
setInterval(() => { if (scanGround()) { if (nLF) Q.writeBuffer(ibLakeFish, 0, LFISH); if (nLR) Q.writeBuffer(ibLakeRay, 0, LRAY); } }, 500);
bDive.onclick = go; $('o').onclick = () => ui(true);
// detail buttons: the current level is lit, the others reload the page with theirs
$('q').querySelectorAll('button').forEach((b, i) => { if (i === 2 - LV) b.className = 'on'; else b.onclick = () => { keep('cosmos', 2 - i); location.reload(); }; });
document.addEventListener('pointerlockchange', () => ui(!document.pointerLockElement));

// draw the first frame and wait for the GPU to finish it (pipelines get compiled on first use) before the reveal
pose(POSES[0]);
await say('Lighting the stars…', 1, 400);
render(); await Q.onSubmittedWorkDone();
setTimeout(keep, 15e3, 'cosmosLoad', ''); // the load counts as survived after 15 s of frames
ui(true);
requestAnimationFrame((t) => { F[LAST] = t; requestAnimationFrame(frame); });
