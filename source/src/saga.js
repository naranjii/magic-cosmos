// ============================================================================
// the simulation: languages, resources, crafts, beings, and the three chronicles
// ============================================================================
// Everything here is worked out from the planet's seed when it is first asked for and kept only while the camera stays
// with that planet (nothing is saved). Three layers tell the same history:
//   the world's chronicle: what happened (saga().ev, told by truth());
//   a culture's chronicle: what its people say happened, in their words and by their count of years (told());
//   a being's chronicle: one life in a settlement (a town is lived through year by year in mkTown(), see bio()).
// A culture is one people on one planet: it has a language (sounds, word shapes) and a name in it for everything that
// lives and lies on its planet. Some of those names were forged by one being and spread; a town has a few words of
// its own besides, known to those its forger shared them with.

const strH = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const rng = (seed) => { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const pk = (r, l) => l[r() * l.length | 0];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const an = (s) => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;

// ---------------------------------------------------------------- languages
// the sounds each people leans to: consonants, vowels, what a syllable may end on
const SND = {
  'Sylvans': ['l r n m s v th y f w h', 'a e i o ae ia', 'n l r s th'],
  'Kith': ['k g d t r z kh b dr gr m n', 'a o u e', 'k r m g n z'],
  'Tide Singers': ['s l w m n h sh y v', 'a o u e i ua oa ei', 's n l'],
  'Lumen Weavers': ['x ts th l y z q n v s', 'i e y a ii ae', 'l n th x s'],
};
function mkLang(people, seed) {
  const r = rng(seed), S = SND[people].map((s) => s.split(' '));
  const sub = (l, keep) => { const o = l.filter(() => r() < keep); return o.length > 2 ? o : l; };
  return { seed, C: sub(S[0], 0.7), V: sub(S[1], 0.8), K: sub(S[2], 0.7), open: 0.3 + 0.5 * r(), ap: r() < 0.25 ? "'" : '', W: new Map() };
}
// the word of language L for a thing or an idea (the same key always gives the same word)
function word(L, key, lo = 1, hi = 3) {
  let w = L.W.get(key); if (w) return w;
  const r = rng(L.seed ^ strH(key)), n = lo + (r() * (hi - lo + 1) | 0); w = '';
  for (let i = 0; i < n; i++) {
    if (i || r() > 0.2) w += pk(r, L.C);
    w += pk(r, L.V);
    if (r() > L.open && (i === n - 1 || r() < 0.3)) w += pk(r, L.K);
    if (L.ap && i < n - 1 && r() < 0.2) w += L.ap;
  }
  L.W.set(key, w); return w;
}
const ROOT = ['water', 'fire', 'stone', 'tree', 'sky', 'sun', 'moon', 'star', 'night', 'tooth', 'bone', 'song', 'hand', 'eye', 'wind', 'ash', 'ice', 'salt', 'blood', 'gold', 'deep', 'bright', 'old', 'swift', 'silent', 'first', 'last', 'red', 'pale', 'dark'];
// two plain words that say what a thing is like: what a being who had no name for it would reach for
function traits(n) {
  const b = BEAST[n], l = LOOK[n];
  if (b) return [b[12] > 0.3 ? 'bright' : b[0] > 2.2 ? 'big' : b[0] < 1 ? 'small' : b[16] > 2 ? 'swift' : 'old',
    DIET[n] === 1 ? 'tooth' : b[8] === 1 ? 'shell' : b[8] === 2 ? 'wool' : b[7] === 6 ? 'many-leg' : b[7] === 2 ? 'leaper' : b[4] > 1.5 ? 'neck' : b[6] > 1 ? 'tail' : 'walker'];
  if (l) return [l[7] > 0 ? 'bright' : l[14] && l[0] < 9 ? 'ice' : l[1] > 12 ? 'sky' : l[4] > l[5] * 1.3 ? 'red' : l[4] + l[5] + l[6] > 1.8 ? 'pale' : l[4] + l[5] + l[6] < 0.5 ? 'dark' : 'old',
    l[0] === 5 ? 'spire' : l[0] === 7 ? 'bush' : l[0] === 8 ? 'cap' : l[0] === 9 ? 'shard' : l[0] === 10 ? 'stone' : 'tree'];
  return BUG[n] ? ['night', 'wing'] : ['deep', 'fin'];
}
// what culture C calls a thing: w the word, g what it means when it was put together from two words, and then y the
// year it was forged, by whom and where. The rest are old words nobody remembers the making of.
function called(C, n) {
  let c = C.lex.get(n); if (c) return c;
  const r = rng(C.seed ^ strH(n) ^ 99), L = C.L;
  if (r() < 0.36) {
    const t = traits(n);
    c = { w: word(L, t[0], 1, 2) + word(L, t[1], 1, 2), g: t[0] + '-' + t[1], y: C.arose + 3 + (r() * (SAGA.now - C.arose - 4) | 0), by: cap(word(L, 'F' + n, 2, 3)), town: cap(word(L, 'FT' + n, 2, 3)) };
  } else c = { w: word(L, n, 2, 3), g: '', y: 0 };
  C.lex.set(n, c); return c;
}

// ---------------------------------------------------------------- resources
// what a kind gives to those who live beside it
function yields(n) {
  const b = BEAST[n], l = LOOK[n], o = [];
  if (b) {
    o.push('meat', b[8] === 1 ? 'shell' : COAT[n][0] === 4 ? 'scaled hide' : 'hide', 'bone');
    if (b[8] === 2) o.push('wool'); if (COAT[n][1] === 2) o.push('horn'); if (COAT[n][1] === 3) o.push('ivory'); if (COAT[n][1] === 5) o.push('antler'); if (b[12] > 0.3) o.push('glow gland');
  } else if (l) {
    const s = l[0];
    if (s < 7) { o.push(s === 5 ? 'crystal' : 'wood'); if (s === 1) o.push('resin'); if (s === 3 || s === 6) o.push('fibre'); if (s === 4) o.push('water'); if (s === 6 || /fruit|oak|maple/.test(n)) o.push('fruit'); if (l[7] > 0) o.push('lamp pods'); }
    else if (s === 7) o.push(/berry|bell|bramble/.test(n) ? 'berries' : 'fibre', /thorn/.test(n) ? 'thorns' : /moss|heath/.test(n) ? 'bedding' : 'kindling');
    else if (s === 8) o.push(/ink/.test(n) ? 'ink' : 'food', l[7] > 0 ? 'cold light' : /tower|veil/.test(n) ? 'medicine' : 'tinder');
    else o.push(n === 'iron' || n === 'copper' ? n + ' ore' : n === 'gemstones' ? 'gems' : n === 'brine ice' ? 'salt, water' : n === 'cinnabar' ? 'red pigment, quicksilver' : n === 'aether crystal' ? 'aether' : n);
  } else if (BUG[n]) o.push(n === 'lantern wasp' ? 'wax, honey' : n === 'glow moth' ? 'silk' : n === 'ash beetle' ? 'black dye' : n === 'crystal mayfly' ? 'glass wings' : 'bait');
  else o.push(/shoal|eel/.test(n) ? 'fish' : 'meat', /shoal/.test(n) ? 'lamp oil' : /leviathan/.test(n) ? 'bone, oil' : 'skin');
  return o;
}
const yieldOf = (n) => yields(n).join(', ');
// where each stuff comes from on a planet: the kinds that give it
function mats(L, minerals) {
  const M = { wood: [], crystal: [], fibre: [], fruit: [], berries: [], food: [], hide: [], bone: [], wool: [], shell: [], horn: [], ivory: [], antler: [], fish: [], oil: [], stone: ['stone'], gem: [], metal: minerals.filter((m) => m === 'copper' || m === 'iron' || m === 'gold'), min: minerals };
  for (const n of [...L.trees, ...L.bushes, ...L.fungi, ...L.land, ...L.water, ...L.insects]) {
    const y = yields(n).join(' ');
    for (const k in M) if (k !== 'stone' && k !== 'gem' && k !== 'metal' && k !== 'min' && y.includes(k === 'oil' ? 'lamp oil' : k)) M[k].push(n);
  }
  for (const m of minerals) { if (m === 'obsidian' || m === 'quartz' || m === 'jade') M.stone.push(m); if (m === 'gemstones' || m === 'jade' || m === 'aether crystal' || m === 'quartz') M.gem.push(m === 'gemstones' ? 'gems' : m); }
  return M;
}

// ---------------------------------------------------------------- crafts
// What a people can make depends on its age and on what its planet gives. Each: the least age, the trades that make
// it, and how it is put together from what is at hand (nothing when the planet lacks what it needs).
const metalOf = (M, a) => a < 1 ? '' : a < 2 ? 'bronze' : a < 3 ? 'iron' : 'steel';
const CRAFT = [
  [0, 'hunter smith', (r, M, a) => a < 1 ? M.bone.length ? `a bone and ${pk(r, M.stone)} sword (the bone a ${pk(r, M.bone)}'s)` : `a ${pk(r, M.stone)}-edged club` : a < 2 ? `a bronze ${pk(r, ['sword', 'leaf-blade', 'axe'])}` : `${an(metalOf(M, a))} ${pk(r, ['scimitar', 'sabre', 'sword'])}`],
  [3, 'gunsmith smith', (r, M) => M.wood.length ? `a musket with a stock of ${pk(r, M.wood)}` : 'a musket'],
  [0, 'potter smith carver', (r, M, a) => { const o = []; if (M.min.includes('gold') && a) o.push('gold'); if (a) o.push(metalOf(M, a)); for (const k of ['horn', 'shell', 'crystal']) if (M[k].length) o.push(pk(r, M[k]) + ' ' + k); if (M.gem.length) o.push(pk(r, M.gem)); if (!o.length) o.push('clay'); return `a goblet of ${pk(r, o)}${M.gem.length && r() < 0.3 ? ' set with ' + pk(r, M.gem) : ''}`; }],
  [0, 'carver smith', (r, M, a) => `a two-tined ${a && r() < 0.6 ? metalOf(M, a) : M.antler.length ? 'antler' : M.bone.length ? 'bone' : 'wooden'} fork`],
  [0, 'carver mason', (r, M) => M.wood.length && r() < 0.7 ? `a coffin of ${pk(r, M.wood)}` : M.crystal.length ? 'a crystal coffin' : `a ${pk(r, M.stone)} coffin`],
  [0, 'potter smith', (r, M, a) => a > 1 && r() < 0.4 ? `${an(metalOf(M, a))} cauldron` : `a clay pot${M.min.includes('cinnabar') ? ' painted cinnabar red' : M.min.includes('salt') ? ', salt-glazed' : ''}`],
  [0, 'weaver herder', (r, M) => M.wool.length ? `a cloak of ${pk(r, M.wool)} wool` : M.hide.length ? `a cloak of ${pk(r, M.hide)} hide` : M.fibre.length ? `a cloak of ${pk(r, M.fibre)} fibre` : ''],
  [0, 'teller carver', (r, M) => M.bone.length && r() < 0.5 ? `a flute of ${pk(r, M.bone)} bone` : M.hide.length ? `a drum of ${pk(r, M.hide)} hide` : ''],
  [0, 'carver', (r, M) => { const k = pk(r, ['antler', 'ivory', 'shell', 'horn', 'wood']); return M[k].length ? `a comb of ${pk(r, M[k])} ${k}` : ''; }],
  [0, 'hunter', (r, M, a) => `a spear tipped with ${a ? metalOf(M, a) : pk(r, M.stone)}`],
  [0, 'hunter carver', (r, M) => M.wood.length ? `a bow of ${pk(r, M.wood)}` : ''],
  [0, 'fisher sailor carver', (r, M) => M.wood.length ? `a boat of ${pk(r, M.wood)}` : M.hide.length ? `a boat of ${pk(r, M.hide)} hide on a frame of bone` : ''],
  [0, 'fisher lampwright', (r, M) => M.oil.length ? `a lamp that burns ${pk(r, M.oil)} oil` : ''],
  [1, 'smith miner', (r, M, a) => `${an(M.min.includes('gold') ? 'gold' : metalOf(M, a))} ring${M.gem.length ? ' with a stone of ' + pk(r, M.gem) : ''}`],
  [0, 'healer gatherer', (r, M) => M.berries.length ? `a wine of ${pk(r, M.berries)}` : M.food.length ? `a broth of ${pk(r, M.food)}` : ''],
  [0, 'mason miner', (r, M) => `a standing stone of ${pk(r, M.stone)}`],
  [2, 'scribe teller', (r, M) => `a book on ${pk(r, M.hide.length ? M.hide : ['reed'])} skin`],
  [3, 'engineer', () => 'a brass clock'], [3, 'engineer smith', () => 'a steam engine'],
  [4, 'engineer wirewright', (r, M) => M.gem.includes('quartz') ? 'a telescope with quartz lenses' : 'a radio set'],
  [5, 'star-pilot engineer', () => 'a chart of the near stars etched in alloy'],
];
// a thing someone of that trade could have made in that age (any maker's thing when the trade has none of its own)
function craft(r, M, a, trade) {
  for (let t = 0; t < 12; t++) { const c = pk(r, CRAFT); if (c[0] <= a && (t > 7 || c[1].includes(trade))) { const s = c[2](r, M, a); if (s) return s; } }
  return 'a clay pot';
}
const TRADE = [['gatherer', 0], ['hunter', 0], ['herder', 0], ['fisher', 0], ['potter', 0], ['weaver', 0], ['carver', 0], ['healer', 0], ['teller', 0], ['mason', 0], ['miner', 1], ['smith', 1], ['trader', 1], ['scribe', 2], ['sailor', 2], ['gunsmith', 3], ['engineer', 3], ['wirewright', 4], ['star-pilot', 5]];
const BENT = { 'Sylvans': ['carver', 'weaver', 'gatherer'], 'Kith': ['miner', 'smith', 'mason'], 'Tide Singers': ['fisher', 'sailor', 'fisher'], 'Lumen Weavers': ['lampwright', 'teller', 'healer'] };

// ---------------------------------------------------------------- the world's chronicle
const SAGA = { key: '', i: -1, now: 0, ev: [], cult: [], towns: new Map(), L: null, M: null, things: [], v: 0 };
const HARM = { erupt: 0.03, flood: 0.012, drought: 0.012, winter: 0.014, plague: 0.035, quake: 0.008 };
const CAUSE = ['the water of a lake both drank from', 'a seam of ore', 'a stolen bride-gift', 'grazing land', 'an insult at a feast', 'a boundary stone moved by night', 'the right to the salt road'];
// Time goes on while you watch: every YEAR seconds one more year has passed, everywhere (YRS: how many so far).
const YEAR = 90; let YRS = 0, yrT = 0;
// a number from two, the same each time (who stays whose friend, whose house is whose, as the years add people)
const h01 = (a, b) => rng(Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263))();
const stay = (Ls, h) => { let b = Ls[0], bv = 9; for (const p of Ls) { const v = (h * 977 + p.id * 0.6180339887) % 1; if (v < bv) { bv = v; b = p; } } return b; };
// The years after the one a world was first met in: what the land does in each is rolled from the year itself, so a
// world come to late has had the same years. Now and then a war breaks out, and ends some years on. The towns are
// lived through again when next looked at (their past comes out the same: see mkTown), one year longer.
function grow(G) {
  while (G.now < G.now0 + YRS) {
    const y = ++G.now, r = rng(G.sd ^ Math.imul(y, 7919)), cult = G.cult;
    for (const [t, p] of G.nat) if (r() < p) G.ev.push({ y, t, m: 1 + (r() * 3 | 0), q: r() });
    for (const w of G.ev) if (w.t === 'war' && w.y > G.now0 && w.y2 + 1 === y) G.ev.push({ y, t: 'peace', two: w.two, ta: w.ta, tb: w.tb, ga: pk(r, G.things), gb: pk(r, G.things) });
    if (cult.length && r() < 0.014 && !G.ev.some((w) => w.t === 'war' && w.y2 + 1 >= y)) {
      const two = cult.length > 1, X = cult[0], B = cult[two ? 1 : 0], ta = cap(word(X.L, 'T' + (r() * 4 | 0), 2, 3)), tb = cap(word(B.L, 'T' + (two ? r() * 4 | 0 : 4 + (y & 3)), 2, 3));
      G.ev.push({ y, t: 'war', two, y2: y + 1 + (r() * 6 | 0), cause: pk(r, CAUSE), win: r() < 0.5 ? 0 : 1, da: 4 + (r() * 40 | 0), db: 4 + (r() * 40 | 0), ta, tb, at: r() < 0.5 ? ta : tb, omen: G.ev.some((c) => c.t === 'comet' && y - c.y >= 0 && y - c.y < 3) ? 1 : 0 });
    }
    G.towns.clear();
  }
}
// once a frame: the year turns, and what it brought is said: to the world, and to the town you are at
function yearTick(dt) {
  if ((yrT += dt) < YEAR) return ''; yrT = 0; YRS++;
  if (!SAGA.key) return ''; grow(SAGA); sgKey = '';
  const G = SAGA; if (bound !== G.i || G.key !== sysKey() + ':' + bound || !G.cult.length) return '';
  const now = G.now, out = G.ev.filter((e) => e.y === now && e.t !== 'peace').map(truth);
  if (G.ev.some((e) => e.y === now && e.t === 'peace')) out.push('The war is over.');
  if (townAt(F[CX], F[CZ]) && !TW.ruin) {
    const T = town(G, TW.ix, TW.iz, TW.k), P = T.P, s = [];
    for (const p of P) {
      if (p.b === now && p.fa >= 0) s.push(`${p.n} was born to ${P[p.mo].n} and ${P[p.fa].n}`);
      if (p.d === now) s.push(`${p.n} died ${diedOf(T.C, p)}, ${now - p.b} years old`);
      for (const e of p.ev) if (e[0] === now) { if (e[1] === 'wed' && e[2] > p.id) s.push(`${p.n} wed ${P[e[2]].n}`); else if (e[1] === 'made' && e[2].nm) s.push(`${p.n} made ${e[2].s}, and it is called ${e[2].nm}`); else if (e[1] === 'named') s.push(`${p.n} gave the ${e[2].n} a new name, “${e[2].w}”`); }
    }
    // (a year in which nothing befell the town is not announced)
    if (s.length) out.push(`In ${T.name}: ${s.slice(0, 3).join('; ')}.`);
  }
  return out.length ? `A year has turned: ${T0(G)}. ${out.join(' ')}` : '';
}
const T0 = (G) => 'year ' + G.now;
const ageAt = (C, y) => { let a = 0; for (const t of C.ages) if (t <= y) a++; return a; };
function saga(i) {
  const key = sysKey() + ':' + i; if (SAGA.key === key) return SAGA;
  const S = share(i), o = i * 16, sd = (BODY[o + 5] * 1000) | 0, r = rng(sd ^ 0x5a6a), v = VOLC[i], cl = S.cl, L = S.L, folk = S.folk, wet = S.wet;
  const now = 260 + (r() * 380 | 0), ev = [], E = (y, t, d) => ev.push(Object.assign({ y, t }, d));
  SAGA.key = key; SAGA.i = i; SAGA.now = SAGA.now0 = now; SAGA.sd = sd; SAGA.ev = ev; SAGA.towns.clear(); SAGA.L = L; SAGA.v = v; SAGA.min = S.minerals;
  SAGA.things = [...L.land, ...L.trees, ...L.bushes, ...L.fungi, ...S.minerals, ...L.water, ...L.insects];
  const M = SAGA.M = mats(L, S.minerals);
  const cult = SAGA.cult = folk.map((f, k) => {
    const seed = (strH(f.name) ^ Math.imul(sd, 40503) ^ Math.imul(sysX, 73856093) ^ Math.imul(sysY, 19349663) ^ Math.imul(sysZ, 83492791)) | 0, Lg = mkLang(f.name, seed), q = rng(seed + 7);
    return { f, k, seed, L: Lg, self: cap(word(Lg, 'we', 2, 2)), era: cap(word(Lg, 'era', 1, 2)), pride: 0.3 + 0.7 * q(), matri: q(), arose: 1, ages: [], lex: new Map() };
  });
  // what the land and the sky did, whether or not anyone was there to see
  const nat = [['erupt', v * 0.012], ['flood', wet > 120 ? 0.006 : 0.002], ['drought', cl.has('D') ? 0.007 : 0.002], ['winter', cl.has('C') ? 0.007 : 0.0015], ['quake', 0.003 + v * 0.004], ['comet', 0.005], ['plague', cult.length ? 0.004 : 0]];
  SAGA.nat = nat;
  for (let y = 1; y <= now; y++) for (const [t, p] of nat) if (r() < p) E(y, t, { m: 1 + (r() * 3 | 0), q: r() });
  // the peoples: when each arose, its ages, its towns of note, the names it forged, the things it made that are remembered
  cult.forEach((C, k) => {
    const Lg = C.L; C.arose = k ? 15 + (r() * now * 0.35 | 0) : 1;
    E(C.arose, 'arise', { k, hero: cap(word(Lg, 'hero', 2, 3)), town: cap(word(Lg, 'T0', 2, 3)) });
    for (let a = 1; a <= C.f.age; a++) { const y = C.arose + ((now - C.arose) * a / (C.f.age + 1) * (0.85 + 0.3 * r()) | 0); C.ages.push(y); E(y, 'age', { k, a, hero: cap(word(Lg, 'sage' + a, 2, 3)) }); }
    C.ages.sort((a, b) => a - b);
    for (let j = 1; j < 4; j++) E(C.arose + 5 + (r() * (now - C.arose - 20) | 0), 'found', { k, town: cap(word(Lg, 'T' + j, 2, 3)) });
    for (const n of SAGA.things) { const c = called(C, n); if (c.y) E(c.y, 'name', { k, n, c }); }
    for (let j = 0, nj = 2 + (r() * 3 | 0); j < nj; j++) {
      const y = C.arose + 10 + (r() * (now - C.arose - 12) | 0), a = pk(r, ROOT), b = pk(r, ROOT);
      E(y, 'craft', { k, item: craft(r, M, ageAt(C, y), pk(r, ['smith', 'carver', 'potter', 'hunter'])), nm: cap(word(Lg, a, 1, 2) + word(Lg, b, 1, 2)), g: a + '-' + b, by: cap(word(Lg, 'M' + j, 2, 3)), town: cap(word(Lg, 'T' + (j % 4), 2, 3)),
        fate: pk(r, ['It is kept in the great building there still.', 'It was buried with its maker.', 'It was lost in a flood two generations later.', 'It passed from hand to hand and no one now knows where it is.', 'It is shown to children once a year.']) });
    }
  });
  // wars: between the two peoples of a planet, or between two towns of the one
  if (cult.length) for (let j = 0, nw = (r() * (cult.length > 1 ? 4 : 2.4)) | 0; j < nw; j++) {
    const two = cult.length > 1, A = cult[0], B = cult[two ? 1 : 0], y0 = max(A.arose, B.arose) + 12, y = y0 + (r() * max(now - y0 - 8, 1) | 0), len = 1 + (r() * 7 | 0), win = r() < 0.5 ? 0 : 1;
    const ta = cap(word(A.L, 'T' + (r() * 4 | 0), 2, 3)), tb = cap(word(B.L, 'T' + (two ? r() * 4 | 0 : 4 + j), 2, 3));
    E(y, 'war', { two, y2: y + len, cause: pk(r, CAUSE), win, da: 4 + (r() * 40 | 0), db: 4 + (r() * 40 | 0), ta, tb, at: r() < 0.5 ? ta : tb, omen: 0 });
    E(y + len + 1, 'peace', { two, ta, tb, ga: pk(r, SAGA.things), gb: pk(r, SAGA.things) });
  }
  ev.sort((a, b) => a.y - b.y);
  // (a comet in the two years before a war is remembered as its omen)
  for (const e of ev) if (e.t === 'war') e.omen = ev.some((c) => c.t === 'comet' && e.y - c.y >= 0 && e.y - c.y < 3) ? 1 : 0;
  grow(SAGA);
  if (bound >= 0 && bound !== i) share(bound);
  return SAGA;
}
const deadIn = (e) => SAGA.cult.some((C) => C.arose <= e.y) ? e.m * (3 + (e.q * 25 | 0)) : 0;
// the world's telling: what happened
function truth(e) {
  const G = SAGA, C = e.k !== undefined ? G.cult[e.k] : null, nm = C ? C.f.name : '', d = HARM[e.t] ? deadIn(e) : 0, D = d ? ` ${d} people died.` : G.cult.length ? '' : ' No one was there to see it.';
  switch (e.t) {
    case 'erupt': return `A volcano erupted. Ash fell for ${e.m * 2} seasons.` + D;
    case 'flood': return `The waters rose ${e.m * 2} m over the low ground and stayed ${e.m} seasons.` + D;
    case 'drought': return `No rain for ${e.m + 1} years. The lakes shrank and the herds thinned.` + D;
    case 'winter': return `A winter ${e.m + 1} years long: the ice came down from the poles.` + D;
    case 'quake': return 'The ground shook and cliffs fell.' + D;
    case 'plague': return `A sickness passed from town to town.` + D;
    case 'comet': return `A comet stood in the sky for ${e.m * 20} nights.`;
    case 'arise': return `The ${nm} arose (${C.f.what}). Their first hearth was at ${e.town}.`;
    case 'found': return `The ${nm} founded ${e.town}.`;
    case 'age': return `The ${nm} entered the ${AGE[e.a]}: ${['', G.min.includes('copper') ? 'copper from their own hills, smelted with tin' : 'bronze, though their planet has no copper they could reach easily', 'iron worked in the forge', 'the first engines driven by steam', 'lightning led through wire', 'a craft of theirs circled the planet'][e.a]}.`;
    case 'name': return `${e.c.by} of ${e.c.town}, of the ${nm}, forged the word “${e.c.w}” (${e.c.g}) for the ${e.n}. It spread until all the ${nm} used it.`;
    case 'craft': return `${e.by} of ${e.town} (${nm}) made ${e.item}, called ${e.nm} (“${e.g}”). ${e.fate}`;
    case 'war': { const A = G.cult[0], B = G.cult[e.two ? 1 : 0]; if (e.y2 >= G.now) return `War broke out between ${e.two ? `the ${A.f.name} and the ${B.f.name}` : `${e.ta} and ${e.tb}, towns of the ${A.f.name}`}, over ${e.cause}. It is not over.`; return `War between ${e.two ? `the ${A.f.name} and the ${B.f.name}` : `${e.ta} and ${e.tb}, towns of the ${A.f.name}`}, over ${e.cause}: ${e.y2 - e.y} years. At ${e.at}, ${e.da} of ${e.two ? 'the ' + A.f.name : e.ta} and ${e.db} of ${e.two ? 'the ' + B.f.name : e.tb} died. ${e.win ? (e.two ? 'The ' + B.f.name : e.tb) : (e.two ? 'The ' + A.f.name : e.ta)} prevailed.`; }
    case 'peace': return `Peace. Trade opened between ${e.ta} and ${e.tb}: ${e.ga} for ${e.gb}.`;
  }
  return '';
}
// what a culture calls a year of disaster
const DIS = { erupt: ['fire', 'sky'], flood: ['deep', 'water'], drought: ['sun', 'bone'], winter: ['pale', 'ice'], quake: ['stone', 'hand'], plague: ['silent', 'night'], comet: ['star', 'eye'] };
const disName = (C, e) => cap(word(C.L, DIS[e.t][0], 1, 2) + word(C.L, DIS[e.t][1], 1, 2));
const exo = (C, O) => cap(word(C.L, 'them' + O.f.name, 2, 3));
// a culture's telling of the same thing: its own names and count of years; what it did not see it does not tell (or
// tells as a tale); in war it is in the right, its losses are small and its enemy's great; an early mind sees a will
// behind what the land does, a high mind counts and doubts
function told(e, C) {
  const G = SAGA, m = C.f.mind, L = C.L, mine = e.k === C.k, pre = e.y < C.arose;
  if (DIS[e.t]) {
    const nm = disName(C, e), g = DIS[e.t].join('-');
    if (pre) return e.m > 2 ? `Before the first hearth: ${nm}, the ${g}. So the oldest song says; no one living knows who sang it first.` : '';
    const d = deadIn(e);
    if (e.t === 'comet') return m < 1 ? `${nm}, the ${g}, looked down on us for ${e.m * 20} nights. The tellers warned of blood.` : m < 2 ? `${nm} (${g}) crossed the sky. Some took it for a sign.` : `A comet, ${e.m * 20} nights. Our watchers drew its path; the old name for such is ${nm}.`;
    const what = { erupt: 'The mountain woke', flood: 'The water climbed into the houses', drought: 'The rain forgot us', winter: 'The white did not leave', quake: 'The ground threw us down', plague: 'The coughing went from door to door' }[e.t];
    return m < 1 ? `${nm}, the ${g}. ${what}, for we had ${pk(rng(C.seed ^ e.y), ['grown proud', 'forgotten the songs', 'taken too much from the ' + (G.things[0] || 'land'), 'let strangers in'])}. We gave it ${pk(rng(C.seed + e.y), ['our best ' + called(C, G.things[0] || 'iron').w, 'a year of silence', 'the first fruit'])} and it slept.`
      : m < 2 ? `${nm}, the ${g}. ${what}. ${d * 2} of ours were lost, they say.`
      : `${nm} (${g}). ${what}; our records count ${d} dead. ${pk(rng(C.seed ^ e.y), ['The old songs say a thousand.', 'We know now why it happens, and still cannot stop it.', 'The measures taken then are still taught.'])}`;
  }
  const O = G.cult[1 - C.k];
  switch (e.t) {
    case 'arise': return mine ? `${e.hero} led us out of ${['the deep woods', 'the caves under the hills', 'the sea', 'the light inside the stone'][PEOPLES.findIndex((p) => p[0] === C.f.name)]} and lit the first hearth at ${e.town}. From that day we count our years.` : pre ? `When we came into the world the ${exo(C, O)} were already in it.` : `Strangers came out of the ${pk(rng(C.seed ^ 5), ['east', 'north', 'low country', 'far shore'])}. We named them ${exo(C, O)}.`;
    case 'found': return mine ? `Our kin raised ${e.town}.` : '';
    case 'age': return mine ? (m < 1 ? `${e.hero} ${['', 'stole the red metal from under the mountain', 'learned the grey metal from a falling star', 'bound the breath of boiling water', 'caught the lightning in a thread', 'climbed above the sky and came back'][e.a]}.` : `${e.hero} taught us ${['', 'to pour bronze', 'to work iron', 'the engine', 'the wire and the spark', 'the way to orbit'][e.a]}. We call it the ${AGE[e.a]} now.`)
      : O && ageAt(O, e.y) > ageAt(C, e.y) ? `The ${exo(C, O)} came carrying things we had not seen.` : '';
    case 'name': return mine ? `${e.c.by} of ${e.c.town} saw the ${e.c.w} and gave it its name: ${e.c.w}, “${e.c.g}”. (Others call it the ${e.n}.)` : '';
    case 'craft': return mine ? `${e.by} of ${e.town} made ${e.nm}, the “${e.g}”: ${e.item}. ${e.fate}` : '';
    case 'war': {
      if (e.y2 >= G.now) return e.two ? `The ${exo(C, O)} have come against us: they want ${e.cause}. The fighting goes on.` : `${e.ta} and ${e.tb} are fighting, kin against kin, over ${e.cause}.`;
      if (!e.two) return `${e.ta} and ${e.tb} fought, kin against kin, over ${e.cause}. ${m < 1 ? 'The tellers do not like to sing of it.' : `${e.da + e.db} died. ${e.win ? e.tb : e.ta} had the better of it.`}`;
      const A = C.k === 0, won = (e.win === 0) === A, ours = A ? e.da : e.db, theirs = A ? e.db : e.da, x = exo(C, O), k = 1 + C.pride * 3;
      return `${e.omen && m < 2 ? 'The star with the eye had warned us. ' : ''}The ${x} ${pk(rng(C.seed ^ e.y), ['fell on us without cause', 'broke their word', 'took what was ours'])}: they wanted ${e.cause}. ${won ? `We broke them at ${e.at}. ${(theirs * k) | 0} of them fell and ${(ours / k) | 0 || 1} of ours.` : `We held ${e.at} for ${e.y2 - e.y} years against ${m < 2 ? 'ten times our number' : 'greater numbers'}, and ${ours} of ours died well. ${m > 1 ? 'We lost.' : 'It was no defeat: we chose to leave.'}`}`;
    }
    case 'peace': return `The fighting ended. ${e.two ? `We trade with the ${exo(C, O)} now: our ${called(C, C.k ? e.gb : e.ga).w} for what they bring.` : `${e.ta} and ${e.tb} eat at one table again.`}`;
  }
  return '';
}

// ---------------------------------------------------------------- towns and the beings in them
// The settlement nearest to a point of the planet the camera is on (the same cells as the shader builds them in):
// TW holds its cell, its middle and which of the planet's peoples built it. False when there is none within reach.
const TW = { ix: 0, iz: 0, x: 0, z: 0, k: 0, d: 0 };
function townAt(x, z) {
  const o = bound * 16, R = BODY[o + 3], sd = BODY[o + 5], per = TAU * R, nS = max(floor(per / 640 + 0.5), 1), ts = per / nS; let bd = 400;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const ix = floor(x / ts) + dx, iz = floor(z / ts) + dz, th = lhash(ix, iz, nS, sd + 180); if (th >= 0.55) continue;
    const cx = (ix + 0.3 + 0.4 * lhash(ix, iz, nS, sd + 181)) * ts, cz = (iz + 0.3 + 0.4 * lhash(ix, iz, nS, sd + 182)) * ts, d = hypot(cx - x, cz - z);
    if (d >= bd) continue; const y = landH(cx, cz); if (!(siteOk(y, lhash(ix, iz, nS, sd + 183) < 0.5 ? 0 : 1) && hypot(cx, cz) > 320)) continue;
    bd = d; TW.ix = ix; TW.iz = iz; TW.x = cx; TW.z = cz; TW.k = lhash(ix, iz, nS, sd + 183) < 0.5 ? 0 : 1; TW.d = d; TW.ruin = th >= 0.45; TW.nS = nS; TW.sd = sd;
  }
  return bd < 400;
}
const ILL = ['of a fever', 'of a fall', 'of a winter cough', 'of the lung-rot', 'of a wound gone bad', 'by drowning', 'in the night, no one knows of what'];
const TRIP = ['walked to the edge of the ice and back', 'followed a herd for a season', 'climbed the highest hill in sight to see what lay beyond', 'went down the river to where it ends', 'spent a winter with strangers', 'looked for the place the old songs speak of, and did not find it'];
// A town lived through, year by year, from its founding (or 170 years back) to now: who was born to whom, who wed,
// what they made and named, what the world did to them, how they died. P holds everyone who ever lived there.
// A town that stands in ruins (ruin) was lived through the same way up to the year it was left: after a disaster or a
// war of the world's history if there was one, else when its wells failed.
function mkTown(G, ix, iz, k, ruin) {
  const C = G.cult[min(k, G.cult.length - 1)], L = C.L, seed = (C.seed ^ Math.imul(ix, 9973) ^ Math.imul(iz, 31337)) | 0, M = G.M;
  let now = G.now, rs = null, r = rng(seed);
  if (ruin) {
    const es = G.ev.filter((e) => (HARM[e.t] || e.t === 'war') && e.y > C.arose + 40 && e.y < G.now0 - 12), e = es.length ? pk(r, es) : null;
    now = e ? (e.y2 || e.y) + 1 : G.now0 - 15 - (r() * 90 | 0);
    rs = { y: now, e, s: !e ? 'when its wells failed' : e.t === 'war' ? 'after the fighting at ' + e.at : 'after ' + disName(C, e) };
  }
  // (n0: the year the world was first met in, by which its founding is reckoned; the years watched since come after)
  const n0 = ruin ? now : G.now0, name = cap(word(L, 'T' + ix + ',' + iz, 2, 3)), founded = min(n0 - 30, C.arose + (r() * (n0 - C.arose) * 0.8 | 0)), y0 = max(founded, n0 - 170);
  const P = [], T = { name, C, founded, P, live: [], items: [], words: [], seed, ix, iz, stores: '', ruin: rs, left: 0, read: null };
  const add = (b, fa, mo, clan) => { const p = { id: P.length, n: cap(word(L, 'P' + seed + ':' + P.length, 2, 3)), s: r() < 0.5 ? 0 : 1, b, d: 0, why: null, fa, mo, sp: -1, wid: -1, ch: [], clan, tr: '', c: r(), q: r(), w: r(), t: r(), h: r(), ev: [], war: null, from: '' }; P.push(p); return p; };
  const pool = (a) => { const o = TRADE.filter((t) => t[1] <= a).map((t) => t[0]); for (const b of BENT[C.f.name]) o.push(b, b, b); return o; };
  const evY = new Map(); for (const e of G.ev) if (e.y >= y0 && e.y <= now && (HARM[e.t] || e.t === 'comet')) { if (!evY.has(e.y)) evY.set(e.y, []); evY.get(e.y).push(e); }
  const wars = G.ev.filter((e) => e.t === 'war' && (e.two || e.ta === name || e.tb === name || h01(seed, e.y) < 0.3));
  for (let j = 0, nf = 6 + (r() * 5 | 0); j < nf; j++) { const p = add(y0 - 17 - (r() * 16 | 0), -1, -1, cap(word(L, 'clan' + (j >> 1) + seed, 1, 2))); p.tr = pk(r, pool(ageAt(C, y0))); p.from = founded === y0 ? 'first' : 'old'; }
  for (let y = y0; y <= now; y++) {
    const es = evY.get(y), age = ageAt(C, y), capN = 14 + 5 * age; let alive = 0, grown = 0, war = null;
    for (const p of P) if (!p.d) { alive++; if (y - p.b > 16) grown++; }
    for (const w of wars) if (y >= w.y && y <= w.y2) war = w;
    for (let j = 0, n = P.length; j < n; j++) {
      const p = P[j]; if (p.d) continue; const a = y - p.b;
      let die = a < 5 ? 0.012 : a < 50 ? 0.004 : 0.004 + (a - 50) * (a - 50) * 0.0004 * (1.3 - 0.12 * age), why = a > 62 ? 'of old age' : p.s && a > 16 && a < 41 && r() < 0.3 ? 'in the birthing bed' : pk(r, ILL);
      if (es) for (const e of es) { if (HARM[e.t] && r() < HARM[e.t] * e.m) { die = 1; why = e; } else if (a > 4) p.ev.push([y, 'saw', e]); }
      if (war && a >= 16 && a <= 45 && p.c > 0.35) { if (p.war !== war) { p.war = war; p.ev.push([y, 'fought', war]); } if (r() < 0.045) { die = 1; why = war; } }
      if (p.tr === 'hunter' && G.L.land.some((b) => DIET[b] === 1) && r() < 0.004) { die = 1; why = 'taken by a ' + G.L.land.find((b) => DIET[b] === 1); }
      if (r() < die) {
        p.d = y; p.why = why; alive--;
        if (p.sp >= 0) { const s = P[p.sp]; s.sp = -1; s.wid = p.id; s.ev.push([y, 'lost', p.id, 'my ' + (p.s ? 'wife' : 'husband')]); }
        for (const c of p.ch) if (!P[c].d && y - P[c].b > 4) P[c].ev.push([y, 'lost', p.id, 'my ' + (p.s ? 'mother' : 'father')]);
        for (const q of [p.fa, p.mo]) if (q >= 0 && !P[q].d) P[q].ev.push([y, 'lost', p.id, 'my ' + (p.s ? 'daughter' : 'son')]);
        continue;
      }
      if (a === 14) { const par = p.fa >= 0 ? P[r() < 0.5 ? p.fa : p.mo] : null; p.tr = par && par.tr && r() < 0.5 ? par.tr : pk(r, pool(age)); }
      if (a >= 17 && p.sp < 0 && r() < 0.3) for (let t = 0; t < 6; t++) {
        const q = pk(r, P); if (q.d || q.sp >= 0 || q.s === p.s || y - q.b < 17 || abs(q.b - p.b) > 12 || q.id === p.id || (p.fa >= 0 && (q.fa === p.fa || q.id === p.fa || q.id === p.mo || q.fa === p.id || q.mo === p.id))) continue;
        p.sp = q.id; q.sp = p.id; p.ev.push([y, 'wed', q.id]); q.ev.push([y, 'wed', p.id]); break;
      }
      if (p.s && p.sp >= 0 && a <= 40 && r() < (alive < capN ? 0.3 : 0.03)) { const f = P[p.sp], c = add(y, f.id, p.id, r() < C.matri ? p.clan : f.clan); p.ch.push(c.id); f.ch.push(c.id); p.ev.push([y, 'child', c.id]); f.ev.push([y, 'child', c.id]); alive++; }
      if (a >= 16 && a < 65 && p.tr && r() < 0.03) {
        const it = { y, s: craft(r, M, age, p.tr), by: p.id, nm: '', g: '' };
        if (r() < 0.07) { const x = pk(r, ROOT), z = pk(r, ROOT); it.nm = cap(word(L, x, 1, 2) + word(L, z, 1, 2)); it.g = x + '-' + z; }
        T.items.push(it); p.ev.push([y, 'made', it]);
      }
      if (p.q > 0.7 && a > 11 && r() < 0.012 && G.things.length) {
        const n = pk(r, G.things), t = traits(n), x = r() < 0.5 ? t[0] : pk(r, ROOT), wd = { n, w: word(L, x, 1, 2) + word(L, t[1], 1, 2), g: x + '-' + t[1], by: p.id, y, to: [] };
        if (!T.words.some((o) => o.n === n)) { T.words.push(wd); p.ev.push([y, 'named', wd]); }
      }
      if (p.q > 0.55 && a > 15 && a < 40 && r() < 0.012) p.ev.push([y, 'trip', pk(r, TRIP)]);
    }
    if (grown < 4 && (y < n0 - 5 || y > n0)) for (let j = 0; j < 2; j++) { const p = add(y - 19 - (r() * 9 | 0), -1, -1, cap(word(L, 'clan' + y + seed, 1, 2))); p.s = j; p.tr = pk(r, pool(age)); p.from = cap(word(L, 'T' + (r() * 4 | 0), 2, 3)); if (j) { p.sp = p.id - 1; P[p.id - 1].sp = p.id; } }
  }
  T.live = P.filter((p) => !p.d);
  // (of a ruin the dead are who can be read; the others walked away)
  if (ruin) { T.left = T.live.length; T.live = []; T.read = P.filter((p) => p.d); if (!T.read.length) T.read = P.slice(0, 1); } else T.read = T.live;
  // who each is close to and who each cannot stand; whom a forger shared a word with (in time everyone knows it)
  for (const p of T.live) { const o = T.live.filter((q) => q.id !== p.id && q.id !== p.sp && abs(q.b - p.b) < 15); p.fr = o.length ? stay(o, h01(seed, p.id)).id : -1; p.ri = o.length > 1 && p.t > 0.45 ? stay(o, h01(seed + 9, p.id)).id : -1; if (p.ri === p.fr) p.ri = -1; }
  for (const w of T.words) w.to = T.live.filter((q) => q.id !== w.by && (now - w.y > 25 || q.fr === w.by || P[w.by].fr === q.id || q.sp === w.by || q.fa === w.by || q.mo === w.by || h01(seed ^ w.y, q.id) < (now - w.y) / 40)).map((q) => q.id);
  r = rng(seed ^ Math.imul(now, 40503));
  // what lies in its stores
  const st = []; for (const [k, u] of [['wood', 'loads of # wood'], ['hide', '# hides'], ['wool', 'bales of # wool'], ['fish', 'baskets of #'], ['berries', 'jars of #'], ['fruit', 'baskets of # fruit'], ['metal', 'ingots of #'], ['gem', 'pouches of #']]) if (M[k].length && r() < 0.7) st.push(`${2 + (r() * 40 | 0)} ${u.replace('#', pk(r, M[k]).replace(' shoal', ''))}`);
  T.stores = ruin ? 'nothing: what was left was carried off, or rotted' : st.join(' · ') || 'little: what each house keeps for itself';
  return T;
}
function town(G, ix, iz, k, ruin) { const key = ix + ',' + iz; let T = G.towns.get(key); if (!T) G.towns.set(key, T = mkTown(G, ix, iz, k, ruin)); return T; }
const diedOf = (C, p) => { const wy = p.why; return !wy ? 'no one knows how' : typeof wy === 'string' ? wy : wy.t === 'war' ? 'in the fighting at ' + wy.at : 'in ' + disName(C, wy); };
// What a ruin, a grave or a battle stone the view rests on (pkC 8, 9, 10) has to tell: RL.T the town, RL.p who lies
// there, RL.w the war the stones stand for. The graves at a town's one side are its own dead; those round the tall
// stone on the other side are of the ones who fell in that war.
// A monument (pkC 11) stands for a work that is remembered: RL.m, one the town made itself and gave a name (RL.own), or
// else one of its people's that the chronicle tells of.
const RL = { T: null, p: null, w: null, m: null, own: false };
function relic() {
  if (bound < 0 || !PH[0] || pkC < 8) return false;
  const G = saga(bound); if (!G.cult.length || !townAt(PH[1], PH[2])) return false;
  const T = RL.T = town(G, TW.ix, TW.iz, TW.k, TW.ruin), a = lhash(TW.ix, TW.iz, TW.nS, TW.sd + 185) * TAU, hh = lhash(pkX, pkZ, 1048576, 78);
  const field = pkC === 10 || hypot(PH[1] - TW.x + cos(a) * 100, PH[2] - TW.z + sin(a) * 100) < 45, dead = T.P.filter((p) => p.d && p.d <= SAGA.now);
  RL.p = RL.w = RL.m = null;
  if (pkC === 11) {
    const hm = lhash(TW.ix, TW.iz, TW.nS, TW.sd + 188), its = T.items.filter((x) => x.nm && x.y <= (T.ruin ? T.ruin.y : G.now0)), cr = G.ev.filter((e) => e.t === 'craft' && e.k === T.C.k);
    RL.own = its.length > 0; RL.m = its.length ? its[(hm * its.length) | 0] : cr.length ? cr[(hm * cr.length) | 0] : null; return true;
  }
  if (field) {
    const fell = dead.filter((p) => p.why && p.why.t === 'war'), ws = G.ev.filter((e) => e.t === 'war');
    RL.w = fell.length ? fell[(lhash(TW.ix, TW.iz, TW.nS, TW.sd + 186) * fell.length) | 0].why : ws.length ? ws[(lhash(TW.ix, TW.iz, TW.nS, TW.sd + 186) * ws.length) | 0] : null;
    const of = fell.filter((p) => p.why === RL.w); if (of.length && hh < 0.6) RL.p = stay(of, hh);
  } else if (dead.length) RL.p = stay(dead, hh);
  return true;
}

// what is on a being's mind now, from what the last years did to it
function mood(T, p) {
  const now = SAGA.now, a = now - p.b; let m = a < 14 ? (p.q > 0.6 ? 'curious about everything' : p.w > 0.5 ? 'playful' : 'shy') : a > 60 ? 'weary, and at peace with it' : p.q > 0.7 && a < 30 ? 'restless: wants to see what lies past the hills' : p.w > 0.6 ? 'content' : 'watchful';
  for (const e of p.ev) { const dt = now - e[0];
    if (e[1] === 'lost' && dt < 5) m = `grieving for ${T.P[e[2]].n}`;
    else if (e[1] === 'child' && dt < 2) m = 'tired and glad: a child in the house';
    else if (e[1] === 'wed' && dt < 2) m = `in love with ${T.P[e[2]].n}`;
    else if (e[1] === 'made' && e[2].nm && dt < 6) m = `proud of ${e[2].nm}`;
    else if (e[1] === 'named' && dt < 4) m = `pleased: the word “${e[2].w}” is catching on`;
    else if (e[1] === 'fought' && now <= e[2].y2 + 1) m = p.c > 0.6 ? 'hard-eyed: the war is not over' : 'afraid, and hiding it';
    else if (e[1] === 'saw' && dt < 2 && HARM[e[2].t]) m = p.c > 0.5 ? 'shaken, but rebuilding' : 'afraid it will come again';
  }
  return m;
}
// what it is doing now: by its trade and the hour (the sun's height where the camera is), changing every two minutes
function doing(T, p) {
  const M = SAGA.M, r = rng(T.seed ^ p.id * 7919 ^ ((F[TIME] / 120) | 0)), a = SAGA.now - p.b, sun = UB[73], one = (k, d) => M[k].length ? pk(r, M[k]) : d;
  if (sun < -0.1) return r() < 0.8 ? 'asleep' : p.q > 0.6 ? 'awake, watching the stars' : 'keeping the night fire';
  if (a < 6) return 'playing in the dust between the houses';
  if (a < 14) return pk(r, ['learning the names of things from an elder', 'carrying a small jar of water, spilling half', 'chasing a ' + one('hide', 'bird') + ' calf']);
  if (sun < 0.12) return pk(r, ['carrying two skins of water up from the shore', 'eating with the household', 'mending by the fire']);
  const w = { gatherer: `gathering ${one('berries', 'roots')}; carries a full basket`, hunter: `out after ${one('hide', 'small game')}; carries a spear`, herder: `with the ${one('wool', one('hide', 'herd'))} herd`, fisher: `hauling a net of ${one('fish', 'small fry')}`,
    potter: 'at the kiln; carries wet clay', weaver: `at the loom with ${one('wool', one('fibre', 'reed'))}`, carver: `carving ${one('wood', 'driftwood')}`, healer: `grinding ${one('food', 'herbs')} for a poultice`, teller: 'teaching children the old names of things',
    mason: `dressing a block of ${pk(r, M.stone)}`, miner: `underground; brings up ${M.metal.length ? pk(r, M.metal) + ' ore' : 'stone'}`, smith: 'at the forge', trader: `on the road with a load of ${pk(r, SAGA.things)}`, scribe: 'copying the count of the stores', sailor: 'caulking a hull',
    gunsmith: 'boring a barrel', engineer: 'at the engine house', wirewright: 'stringing wire between the houses', 'star-pilot': 'checking a craft on the launch field', lampwright: 'tuning a crystal until it gives light' }[p.tr] || 'at work';
  return r() < 0.75 ? w : pk(r, [`hauling ${one('wood', 'stone')} to the stores`, 'fetching water', `trading ${M.hide.length ? pk(r, M.hide) + ' hides' : 'salt'} for ${M.fruit.length ? pk(r, M.fruit) + ' fruit' : 'grain'}`, 'resting in the shade']);
}
// the words a being has for things: its culture's, and those of its town that reached it
function words(T, p) {
  const o = [];
  for (const w of T.words) if (w.by === p.id) o.push(`“${w.w}” (${w.g}) for the ${w.n}: forged it, and shared it with ${w.to.length ? w.to.length > 3 ? w.to.length + ' others' : w.to.map((q) => T.P[q].n).join(', ') : 'no one yet'}`);
    else if (w.to.includes(p.id)) o.push(`“${w.w}” (${w.g}) for the ${w.n}: learned it from ${T.P[w.by].d ? 'the old ones, who had it from ' : ''}${T.P[w.by].n}`);
  return o;
}
const kin = (T, id) => id < 0 ? 'unknown' : T.P[id].n + (T.P[id].d ? ' †' : '');
// a being's chronicle: who it is, and its life as it would tell it
function bio(T, p) {
  const G = SAGA, C = T.C, now = G.now, a = (p.d || now) - p.b, r = rng(T.seed ^ p.id * 31), M = G.M, hunt = G.L.land.find((b) => DIET[b] === 1);
  const food = M.fruit.concat(M.berries, M.food, M.fish, M.hide), eat = food.length ? pk(r, food) : 'bread', eatW = called(C, eat), eatN = eat.replace(' shoal', '');
  const stuff = pk(r, [...M.gem, ...M.metal, 'shell', 'bone', 'clay']), fear = pk(r, [hunt ? 'the ' + hunt : 'the dark', 'deep water', G.v > 0.3 ? 'the mountain’s fire' : 'thunder', 'strangers', 'being forgotten']);
  let h = `<div class=pp><b>${p.n}</b><small>of clan ${p.clan} · ${p.d ? 'lived ' : ''}${a} years · ${a < 14 ? 'child' : p.tr} · ${T.name}</small>`
    + `<p>${p.c > 0.65 ? 'Brave' : p.c < 0.3 ? 'Timid' : 'Steady'}, ${p.q > 0.65 ? 'curious' : p.q < 0.3 ? 'set in old ways' : 'practical'}, ${p.w > 0.6 ? 'warm' : p.w < 0.3 ? 'cold to most' : 'slow to trust'}, ${p.t > 0.65 ? 'quick to anger' : 'even-tempered'}.</p>`
    + (p.d ? `<p><small>Died</small> ${now - p.d} years ago, ${diedOf(C, p)}.</p>` : `<p><small>Now</small> ${doing(T, p)}. <small>Feels</small> ${mood(T, p)}.</p>`)
    + `<p><small>Born to</small> ${p.fa < 0 ? 'people of ' + (p.from.length > 5 ? p.from : 'another place') : kin(T, p.mo) + ' and ' + kin(T, p.fa)}${p.sp >= 0 ? ` · <small>wed to</small> ${kin(T, p.sp)}` : p.wid >= 0 ? ` · <small>widowed of</small> ${T.P[p.wid].n}` : ''}${p.ch.length ? ` · <small>children</small> ${p.ch.map((c) => kin(T, c)).join(', ')}` : ''}</p>`
    + `<p><small>Loves to eat</small> ${BEAST[eat] ? 'roast ' : ''}${eatN} (“${eatW.w}”) · <small>has a taste for</small> things of ${stuff} · <small>fears</small> ${fear}</p>`
    + (p.fr >= 0 && !p.d ? `<p><small>Closest to</small> ${T.P[p.fr].n}, ${T.P[p.fr].tr || 'a child'}${p.ri >= 0 ? ` · <small>cannot forgive</small> ${T.P[p.ri].n}` : ''}</p>` : '');
  const ws = words(T, p); if (ws.length) h += `<p><small>Words of this town it knows</small><br>${ws.join('<br>')}</p>`;
  h += '</div><table class=cr>';
  const ls = [], line = (y, s) => ls.push([y, `<tr><td>${y - p.b < 1 ? 'born' : 'at ' + (y - p.b)}</td><td>${s}</td></tr>`]);
  line(p.b, p.fa < 0 ? (p.from === 'first' ? `I came with the first families to raise ${T.name}.` : p.from === 'old' ? `I am of the old families of ${T.name}.` : `I was born in ${p.from} and came here when ${T.name} was nearly empty.`) : `Born in ${T.name} to ${T.P[p.mo].n} and ${T.P[p.fa].n}, of clan ${p.clan}.`);
  if (p.tr && a >= 14 && p.fa >= 0) line(p.b + 14, `I became a ${p.tr}${T.P[p.fa].tr === p.tr || T.P[p.mo].tr === p.tr ? ', as my ' + (T.P[p.fa].tr === p.tr ? 'father' : 'mother') + ' was' : ''}.`);
  for (const e of p.ev) {
    const y = e[0], x = e[2], ag = y - p.b;
    if (e[1] === 'wed') line(y, `I wed ${T.P[x].n} of clan ${T.P[x].clan}.`);
    else if (e[1] === 'child') line(y, `${T.P[x].n} was born to us.`);
    else if (e[1] === 'lost') { const q = T.P[x], wy = q.why; line(y, `${cap(e[3])} ${q.n} died${typeof wy === 'string' ? ' ' + wy : wy.t === 'war' ? ' in the fighting at ' + wy.at : ' in ' + disName(C, wy)}.`); }
    else if (e[1] === 'made') line(y, `I made ${x.s}.${x.nm ? ` People call it ${x.nm}, “${x.g}”. It is the best thing I have done.` : ''}`);
    else if (e[1] === 'named') line(y, `I saw a ${x.n} ${called(C, x.n).g ? 'and the old word did not fit what I saw' : 'up close for the first time'}. I called it “${x.w}”: ${x.g}.`);
    else if (e[1] === 'trip') line(y, `I ${x}.`);
    else if (e[1] === 'fought') line(y, `I took up ${ageAt(C, y) > 2 ? 'a musket' : ageAt(C, y) ? 'a blade' : 'a spear'} ${x.two ? 'against the ' + exo(C, G.cult[1 - C.k]) : 'in the quarrel of ' + x.ta + ' and ' + x.tb}${p.c > 0.6 ? '. I was not afraid.' : '. I was afraid the whole time.'}`);
    else if (e[1] === 'saw') line(y, `${disName(C, x)}: ${ag < 8 ? 'I was small. I remember ' + ({ erupt: 'the sky dark at noon', flood: 'being carried on shoulders through water', drought: 'being thirsty', winter: 'the cold, and nothing else', quake: 'my mother holding the roof-post', plague: 'the houses with their doors shut', comet: 'being lifted up to look at it' }[x.t]) + '.' : { erupt: 'ash on everything we ate.', flood: 'we slept on the roofs.', drought: 'we walked two days for water.', winter: 'we burned the benches.', quake: 'the great building cracked.', plague: 'I carried food to doors and ran.', comet: p.q > 0.6 ? 'I watched it every night. It was only beautiful.' : 'I did not like it over us.' }[x.t]}`);
  }
  ls.sort((x, y) => x[0] - y[0]);
  return h + ls.map((x) => x[1]).join('') + '</table>';
}

// ---------------------------------------------------------------- reading them: the survey's fifth tab, and the card
// svV: whose voice (0 the world, then each culture, then the town here, then one being of it); svB: which being
let svV = 0, svB = 0, sgKey = '', sgHTML = '', hbLast = null;
// the being whose house the view rests on (pkX, pkZ: the cell the house stands in), or false
const HB = { T: null, p: null, now: '' };
// what a figure is seen doing, by the number the shader gives it (see vsB), and which of those a being's doing is
const WGEN = ['walking the bounds of the town, staff in hand', 'fetching water in a jar', 'splitting firewood', 'weeding the garden rows', 'resting, watching the others work'];
const wkOf = (s) => /spear|herd|on the road|chasing/.test(s) ? 0 : /carr|to the stores|fetching/.test(s) ? 1 : /carving|dressing|forge|underground|boring|engine|caulking|stringing|kiln/.test(s) ? 2 : /grinding|loom|net|gathering|mending|playing/.test(s) ? 3 : 4;
function houseBeing() {
  if (bound < 0 || !PH[0] || (pkC !== 4 && pkC !== 7)) return false;
  const G = saga(bound); if (!G.cult.length || !townAt(PH[1], PH[2])) return false;
  if (TW.ruin) return false;
  const T = town(G, TW.ix, TW.iz, TW.k); if (!T.live.length) return false;
  let Ls = T.live; const h = lhash(pkX, pkZ, 1048576, 77); HB.T = T;
  if (pkC === 7) {
    // a figure: the being is one of the right age who is now doing what the figure is seen doing, if there is one
    const cx = floor(pkX / 4), m = pkX - 4 * cx, v = Math.fround(Math.fround(cx * 5 + pkZ * 3 + m * 7) * Math.fround(0.618)), wk = m === 3 ? 5 : ((v - floor(v)) * 5) | 0, now = SAGA.now;
    const age = Ls.filter((p) => (now - p.b < 14) === (m === 3)); if (age.length) Ls = age;
    const fit = wk < 5 ? Ls.filter((p) => wkOf(doing(T, p)) === wk) : []; if (fit.length) Ls = fit;
    HB.p = stay(Ls, h); const d = doing(T, HB.p), late = UB[73] < -0.1;
    HB.now = late ? (/asleep/.test(d) ? 'out late, on the way home' : d) : wk > 4 || wkOf(d) === wk ? d : WGEN[wk];
  } else { HB.p = stay(Ls, h); HB.now = doing(T, HB.p); }
  return true;
}
function chronicle(i) {
  const G = saga(i), nv = 1 + G.cult.length + (bound === i ? 2 : 0); svV = ((svV % nv) + nv) % nv;
  const here = bound === i && G.cult.length && townAt(F[CX], F[CZ]), T = here ? town(G, TW.ix, TW.iz, TW.k, TW.ruin) : null;
  if (T && houseBeing() && HB.T === T && HB.p !== hbLast) { hbLast = HB.p; svB = T.live.indexOf(HB.p); }
  if (T && pkC === 9 && relic() && RL.T === T && RL.p && RL.p !== hbLast) { hbLast = RL.p; if (T.ruin) svB = T.read.indexOf(RL.p); }
  const key = G.key + G.now + svV + ':' + svB + ':' + (T ? T.name : '') + ((F[TIME] / 120) | 0) + (UB[73] > 0.12 ? 2 : UB[73] > -0.1 ? 1 : 0);
  if (key === sgKey) return sgHTML;
  const V = ['The world', ...G.cult.map((C) => 'The ' + C.f.name), ...(bound === i ? ['This town', 'One being'] : [])];
  let h = '<nav class=vo>' + V.map((v, k) => `<span data-v=${k}${k === svV ? ' class=on' : ''}>${v}</span>`).join('') + '</nav>';
  if (svV === 0) {
    h += `<p class=nt>What happened, as it happened. Year ${G.now} since the first hearth${G.cult.length ? '' : ' would have been lit: no people has arisen here'}.${G.now > G.now0 ? ` ${G.now - G.now0} of these years went by while you watched.` : ''}</p><table class=cr>`;
    for (const e of G.ev) h += `<tr><td>${G.now - e.y} y ago</td><td>${truth(e)}</td></tr>`;
    h += '</table>';
  } else if (svV <= G.cult.length) {
    const C = G.cult[svV - 1], O = G.cult[1 - C.k];
    h += `<p class=nt>What the ${C.f.name} tell, in their own count of years. They call themselves the ${C.self}${O ? `, and the ${O.f.name} the ${exo(C, O)}` : ''}; this is year ${G.now - C.arose + 1} of ${C.era}.</p>`
      + `<p class=nt><small>Their words</small> ${['water', 'fire', 'sun', 'star', 'home'].map((w) => `${w} <b>${word(C.L, w, 1, 2)}</b>`).join(' · ')}<br>${G.things.slice(0, 8).map((n) => { const c = called(C, n); return `${SEEN.has(n) ? n : '???'} <b>${c.w}</b>${c.g ? ` (${c.g})` : ''}`; }).join(' · ')}</p><table class=cr>`;
    for (const e of G.ev) { const s = told(e, C); if (s) h += `<tr><td>${e.y < C.arose ? 'before' : C.era + ' ' + (e.y - C.arose + 1)}</td><td>${s}</td></tr>`; }
    h += '</table>';
  } else if (!T) h += '<p class=nt>No settlement within reach. Go to one (its lights show at night) to read its people.</p>';
  else if (svV === G.cult.length + 1) {
    const a = ageAt(T.C, G.now);
    h += `<div class=pp><b>${T.name}</b><small>${T.ruin ? `a ruin of the ${T.C.f.name} · stood ${T.ruin.y - T.founded} years · empty for ${G.now - T.ruin.y}, left ${T.ruin.s} · ${T.left} walked away, ${T.P.length - T.left} lie in its graves` : `a town of the ${T.C.f.name} · founded ${G.now - T.founded} years ago · ${T.live.length} living, ${T.P.length - T.live.length} in its graves`}</small>`
      + `<p><small>In its stores</small> ${T.stores}</p>`
      + `<p><small>Made here and remembered</small><br>${T.items.filter((x) => x.nm).slice(-4).map((x) => `${x.nm} (“${x.g}”): ${x.s}, by ${T.P[x.by].n}, ${G.now - x.y} y ago`).join('<br>') || 'nothing yet that has a name'}</p>`
      + (T.ruin ? '' : `<p><small>Its makers can now make</small> ${[0, 1, 2, 3].map((j) => craft(rng(T.seed + j * 17), G.M, a, TRADE[(j * 5) % TRADE.length][0])).filter((s, j, l) => l.indexOf(s) === j).join(', ')}</p>`)
      + (T.words.length ? `<p><small>Words only this town has</small><br>${T.words.map((w) => `“${w.w}” (${w.g}) for the ${w.n}, forged by ${T.P[w.by].n} ${G.now - w.y} y ago; ${T.ruin ? 'no one uses it now' : w.to.length + 1 + ' use it'}`).join('<br>')}</p>` : '') + '</div><table class=cr>';
    T.read.forEach((p, k) => { const a = (p.d || G.now) - p.b; h += `<tr data-b=${k}${k === svB ? ' class=on' : ''}><td>${p.n}</td><td>${a}</td><td>${a < 14 ? 'child' : p.tr}</td><td>${p.d ? 'died ' + diedOf(T.C, p) : mood(T, p)}</td></tr>`; });
    h += '</table><p class=nt>↑ ↓ pick one, → reads that life.</p>';
  } else { const n = T.read.length; svB = ((svB % n) + n) % n; h += bio(T, T.read[svB]) + (T.ruin ? '<p class=nt>↑ ↓ the next of those who lie here. Look at a grave to read who it was.</p>' : '<p class=nt>↑ ↓ the next being of this town. Look at a house to meet who lives in it.</p>'); }
  sgKey = key; return sgHTML = h;
}
