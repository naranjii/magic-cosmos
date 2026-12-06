// ============================================================================
// what may live on a planet, and what lies in its ground: the catalogue, and each planet's own share of it
// ============================================================================
// Every planet picks from it by its seed and its climate, so any combination can happen and two planets rarely share
// the same one. Its plants and minerals grow on its land (see LOOK below and the flora shaders); animals and peoples
// are listed only (see ROADMAP.md). `I` shows the survey of the planet the camera is on.
//
// Climates: T temperate, W wet, D dry and hot, C cold, V volcanic, X strange (the violet worlds). An entry names the
// climates it can live in, and how often it turns up where it can (0-1).
const CLIM = ['T', 'W', 'D', 'C', 'V', 'X'];
const CATALOG = {
  trees: [['lantern oak', 'TWX', 0.6], ['spiral pine', 'TC', 0.6], ['glass birch', 'CX', 0.45], ['umbrella acacia', 'DT', 0.5],
    ['bottle baobab', 'D', 0.5], ['stilt mangrove', 'W', 0.6], ['weeping kelp-willow', 'WT', 0.45], ['crystal spire tree', 'XC', 0.35],
    ['ember palm', 'VD', 0.5], ['cloud cedar', 'TC', 0.4], ['bell-fruit tree', 'TX', 0.45], ['ironbark', 'VD', 0.4],
    ['blood maple', 'TC', 0.45], ['coral-horn tree', 'WX', 0.4], ['ash cypress', 'VC', 0.4], ['jade parasol', 'XW', 0.4]],
  bushes: [['sunberry bramble', 'TW', 0.6], ['frost heath', 'C', 0.6], ['saltbush', 'DW', 0.5], ['puffball shrub', 'XT', 0.45],
    ['thorn-coral bush', 'DV', 0.5], ['glowmoss tussock', 'CXW', 0.45], ['ember fern', 'VD', 0.45], ['bluebell thicket', 'TC', 0.45]],
  fungi: [['cap-lantern', 'TXW', 0.55], ['shelf fungus', 'TW', 0.55], ['ash morel', 'V', 0.6], ['ice mycel', 'C', 0.55],
    ['giant puffball', 'DT', 0.4], ['veil-web fungus', 'XW', 0.45], ['spore tower', 'XD', 0.35], ['ink cap', 'TC', 0.5]],
  land: [['grazing ambler', 'TD', 0.55], ['burrowing nib', 'CD', 0.5], ['long-neck browser', 'T', 0.45], ['six-legged stalker', 'TX', 0.4],
    ['shell crawler', 'DV', 0.5], ['woolly tusker', 'C', 0.5], ['glider squirrel', 'TW', 0.45], ['salt lizard', 'D', 0.5],
    ['lava skink', 'V', 0.55], ['prism hopper', 'X', 0.5],
    ['crested strider', 'DT', 0.4], ['moss tortoise', 'TW', 0.45], ['frost elk', 'C', 0.45], ['ember drake', 'V', 0.3]],
  water: [['drift ray', 'WT', 0.55], ['ribbon eel', 'TWCX', 0.5], ['lantern-fish shoal', 'TWX', 0.6], ['shell grazer', 'WTD', 0.5],
    ['deep leviathan', 'W', 0.2], ['ice crab', 'C', 0.5]],
  insects: [['glow moth', 'TX', 0.6], ['ash beetle', 'VD', 0.55], ['reed skater', 'WT', 0.5], ['frost mite', 'C', 0.55], ['lantern wasp', 'TD', 0.45], ['crystal mayfly', 'X', 0.5]],
  minerals: [['iron', 'TWDCVX', 0.8], ['copper', 'TDV', 0.55], ['quartz', 'TCDX', 0.6], ['salt', 'DW', 0.6], ['sulphur', 'V', 0.8],
    ['obsidian', 'V', 0.7], ['gold', 'TDV', 0.2], ['gemstones', 'TCDX', 0.25], ['brine ice', 'C', 0.7], ['aether crystal', 'X', 0.35], ['jade', 'TW', 0.3], ['cinnabar', 'V', 0.45]],
};
// What each plant and mineral looks like and where it grows: shape (0 round crown, 1 conifer, 2 umbrella, 3 weeping,
// 4 bottle trunk, 5 crystal spire, 6 palm, 7 bush, 8 fungus, 9 crystal outcrop, 10 rock outcrop), height, trunk radius,
// crown radius (m), crown colour, glow, trunk colour, lowest and highest ground it grows on (m above the water), the
// steepest ground it stands (the y of the ground's normal), and whether frost and snow leave it be.
const LOOK = {
  'lantern oak': [0, 11, 0.45, 4.2, 0.10, 0.30, 0.08, 0.25, 0.20, 0.13, 0.08, 3, 150, 0.8, 0],
  'spiral pine': [1, 16, 0.35, 3.0, 0.04, 0.20, 0.10, 0, 0.16, 0.10, 0.07, 20, 260, 0.82, 1],
  'glass birch': [0, 13, 0.22, 2.6, 0.55, 0.80, 0.75, 0.1, 0.80, 0.85, 0.90, 3, 200, 0.8, 1],
  'umbrella acacia': [2, 9, 0.35, 5.0, 0.25, 0.32, 0.07, 0, 0.25, 0.17, 0.10, 3, 120, 0.82, 0],
  'bottle baobab': [4, 10, 1.15, 3.2, 0.30, 0.34, 0.10, 0, 0.42, 0.30, 0.22, 3, 100, 0.85, 0],
  'stilt mangrove': [0, 7, 0.3, 3.4, 0.06, 0.26, 0.10, 0, 0.20, 0.15, 0.10, 0.4, 4, 0.8, 0],
  'weeping kelp-willow': [3, 10, 0.4, 4.0, 0.12, 0.34, 0.10, 0, 0.18, 0.14, 0.08, 0.6, 25, 0.8, 0],
  'crystal spire tree': [5, 12, 0.3, 2.2, 0.45, 0.75, 1.0, 0.9, 0.25, 0.30, 0.40, 5, 300, 0.78, 1],
  'ember palm': [6, 11, 0.28, 3.6, 0.45, 0.22, 0.05, 0.35, 0.12, 0.09, 0.08, 2, 120, 0.8, 0],
  'cloud cedar': [1, 20, 0.5, 4.2, 0.10, 0.28, 0.22, 0, 0.22, 0.16, 0.12, 90, 300, 0.82, 1],
  'bell-fruit tree': [0, 8, 0.35, 3.6, 0.36, 0.36, 0.08, 0.2, 0.28, 0.20, 0.12, 3, 120, 0.82, 0],
  'ironbark': [0, 12, 0.5, 3.5, 0.10, 0.14, 0.09, 0, 0.05, 0.05, 0.06, 3, 160, 0.82, 0],
  'sunberry bramble': [7, 1.4, 0, 1.5, 0.14, 0.30, 0.06, 0.1, 0, 0, 0, 2, 180, 0.7, 0],
  'frost heath': [7, 1.0, 0, 1.3, 0.45, 0.30, 0.50, 0, 0, 0, 0, 2, 320, 0.7, 1],
  'saltbush': [7, 1.2, 0, 1.6, 0.40, 0.45, 0.35, 0, 0, 0, 0, 0.5, 30, 0.75, 0],
  'puffball shrub': [7, 1.8, 0, 1.6, 0.75, 0.55, 0.85, 0.2, 0, 0, 0, 2, 200, 0.7, 0],
  'thorn-coral bush': [7, 1.5, 0, 1.4, 0.60, 0.20, 0.15, 0, 0, 0, 0, 2, 220, 0.65, 0],
  'glowmoss tussock': [7, 0.8, 0, 1.2, 0.15, 0.55, 0.40, 0.7, 0, 0, 0, 1, 260, 0.7, 1],
  'cap-lantern': [8, 1.8, 0.14, 1.0, 0.95, 0.55, 0.20, 1.0, 0.80, 0.75, 0.65, 2, 140, 0.8, 0],
  'shelf fungus': [8, 0.9, 0.2, 1.1, 0.55, 0.35, 0.20, 0, 0.50, 0.42, 0.34, 2, 140, 0.75, 0],
  'ash morel': [8, 1.4, 0.12, 0.55, 0.25, 0.22, 0.20, 0, 0.60, 0.55, 0.50, 2, 400, 0.6, 0],
  'ice mycel': [8, 1.2, 0.1, 0.8, 0.70, 0.85, 0.95, 0.4, 0.80, 0.88, 0.95, 1, 320, 0.7, 1],
  'giant puffball': [8, 3.2, 0.5, 2.3, 0.85, 0.80, 0.70, 0, 0.75, 0.70, 0.60, 2, 120, 0.82, 0],
  'veil-web fungus': [8, 2.2, 0.12, 1.2, 0.60, 0.30, 0.80, 0.6, 0.70, 0.60, 0.80, 1, 200, 0.75, 0],
  'iron': [10, 2.2, 0, 2.0, 0.35, 0.16, 0.10, 0, 0, 0, 0, 2, 600, 0.4, 1],
  'copper': [10, 1.8, 0, 1.7, 0.20, 0.50, 0.42, 0, 0, 0, 0, 2, 400, 0.4, 1],
  'quartz': [9, 2.4, 0, 1.5, 0.90, 0.90, 0.95, 0.15, 0, 0, 0, 2, 600, 0.4, 1],
  'salt': [10, 1.2, 0, 2.2, 0.92, 0.90, 0.86, 0, 0, 0, 0, 0.6, 14, 0.8, 1],
  'sulphur': [10, 1.6, 0, 1.8, 0.85, 0.75, 0.15, 0.05, 0, 0, 0, 2, 600, 0.4, 1],
  'obsidian': [9, 2.6, 0, 1.6, 0.04, 0.04, 0.06, 0, 0, 0, 0, 2, 600, 0.4, 1],
  'gold': [10, 1.3, 0, 1.3, 0.90, 0.65, 0.15, 0.2, 0, 0, 0, 2, 500, 0.4, 1],
  'gemstones': [9, 1.8, 0, 1.2, 0.80, 0.15, 0.45, 0.5, 0, 0, 0, 2, 500, 0.4, 1],
  'brine ice': [9, 2.8, 0, 1.8, 0.60, 0.85, 1.0, 0.3, 0, 0, 0, 0.6, 600, 0.4, 1],
  'aether crystal': [9, 3.4, 0, 1.8, 0.60, 0.30, 1.0, 1.2, 0, 0, 0, 2, 600, 0.4, 1],
  'blood maple': [0, 12, 0.4, 4.0, 0.55, 0.10, 0.08, 0, 0.20, 0.12, 0.09, 3, 180, 0.8, 0],
  'coral-horn tree': [5, 9, 0.35, 2.6, 0.95, 0.45, 0.55, 0.5, 0.60, 0.40, 0.45, 0.5, 90, 0.8, 0],
  'ash cypress': [1, 18, 0.4, 2.4, 0.22, 0.22, 0.20, 0, 0.12, 0.10, 0.10, 10, 320, 0.8, 1],
  'jade parasol': [2, 10, 0.3, 5.2, 0.20, 0.65, 0.45, 0.3, 0.30, 0.38, 0.30, 2, 160, 0.8, 0],
  'ember fern': [7, 1.3, 0, 1.4, 0.75, 0.25, 0.05, 0.6, 0, 0, 0, 2, 400, 0.65, 0],
  'bluebell thicket': [7, 1.1, 0, 1.4, 0.30, 0.35, 0.80, 0.25, 0, 0, 0, 2, 260, 0.7, 1],
  'spore tower': [8, 5.5, 0.4, 2.0, 0.70, 0.40, 0.75, 0.4, 0.60, 0.55, 0.65, 2, 200, 0.8, 0],
  'ink cap': [8, 1.0, 0.1, 0.5, 0.12, 0.10, 0.14, 0, 0.75, 0.72, 0.70, 2, 220, 0.75, 1],
  'jade': [9, 1.6, 0, 1.3, 0.25, 0.70, 0.45, 0.1, 0, 0, 0, 2, 500, 0.4, 1],
  'cinnabar': [10, 1.5, 0, 1.6, 0.70, 0.12, 0.10, 0.05, 0, 0, 0, 2, 600, 0.4, 1],
};
// What each land animal looks like and how it lives: body length, body radius, leg length, head radius, neck length,
// how far the neck is raised (-0.2 hanging to 0.9 upright), tail length, legs (2 hops), extra (1 a shell, 2 wool),
// colour, glow, lowest and highest ground it keeps to, how many go together (1-4), speed (m/s)
const BEAST = {
  'grazing ambler': [2.2, 0.55, 1.1, 0.32, 0.5, 0.3, 0.5, 4, 0, 0.45, 0.33, 0.20, 0, 3, 160, 4, 1.2],
  'burrowing nib': [0.7, 0.25, 0.2, 0.16, 0.1, 0.2, 0.2, 4, 0, 0.50, 0.42, 0.30, 0, 2, 300, 3, 1.5],
  'long-neck browser': [3.0, 0.7, 2.4, 0.35, 2.6, 0.9, 0.8, 4, 0, 0.60, 0.45, 0.20, 0, 3, 120, 2, 0.9],
  'six-legged stalker': [2.4, 0.4, 0.9, 0.3, 0.4, 0.2, 1.4, 6, 0, 0.12, 0.10, 0.18, 0.1, 3, 200, 1, 2.6],
  'shell crawler': [1.4, 0.5, 0.3, 0.2, 0.2, 0, 0.2, 6, 1, 0.40, 0.25, 0.20, 0, 2, 250, 3, 0.4],
  'woolly tusker': [3.0, 0.9, 1.3, 0.55, 0.6, -0.15, 0.3, 4, 2, 0.50, 0.42, 0.36, 0, 2, 320, 3, 0.8],
  'glider squirrel': [0.5, 0.14, 0.15, 0.12, 0.05, 0.3, 0.6, 4, 0, 0.55, 0.30, 0.15, 0, 3, 150, 3, 2.2],
  'salt lizard': [1.2, 0.18, 0.18, 0.14, 0.15, 0, 1.2, 4, 0, 0.80, 0.75, 0.60, 0, 0.6, 40, 2, 1.6],
  'lava skink': [1.0, 0.16, 0.16, 0.12, 0.15, 0, 1.0, 4, 0, 0.90, 0.30, 0.05, 0.8, 2, 400, 2, 1.8],
  'prism hopper': [0.8, 0.3, 0.9, 0.2, 0.2, 0.5, 0.3, 2, 0, 0.45, 0.60, 0.85, 0.2, 2, 250, 4, 2.0],
  'crested strider': [1.4, 0.35, 1.6, 0.25, 0.9, 0.7, 1.2, 2, 0, 0.75, 0.45, 0.25, 0, 3, 200, 2, 2.4],
  'moss tortoise': [1.6, 0.55, 0.35, 0.22, 0.3, 0.1, 0.2, 4, 1, 0.30, 0.42, 0.22, 0, 1, 120, 2, 0.25],
  'frost elk': [2.4, 0.5, 1.5, 0.3, 0.9, 0.75, 0.3, 4, 2, 0.82, 0.84, 0.88, 0, 5, 340, 4, 1.4],
  'ember drake': [2.8, 0.45, 0.8, 0.35, 1.0, 0.4, 2.4, 4, 0, 0.55, 0.12, 0.06, 0.6, 2, 450, 1, 1.6],
  // two of the water animals walk the beds of lakes and seas
  'shell grazer': [0.9, 0.35, 0.2, 0.14, 0.1, 0, 0.15, 6, 1, 0.50, 0.40, 0.30, 0, -40, -3, 3, 0.3],
  'ice crab': [0.6, 0.25, 0.25, 0.1, 0.05, 0, 0, 6, 1, 0.70, 0.85, 0.95, 0.15, -30, -2, 3, 0.6],
};
// What each people builds: its houses, then the one great building in the middle of each settlement. The same
// numbers as a plant's (see LOOK): shape (11 round hut, 12 tower, 13 dome house, or a plant's shape), height, wall
// radius, roof radius, roof colour, how much light shows from within, wall colour.
const HOMES = {
  'Sylvans': [[11, 4.5, 2.4, 3.2, 0.30, 0.24, 0.10, 0.5, 0.32, 0.22, 0.14], [12, 15, 1.8, 2.6, 0.34, 0.25, 0.10, 0.6, 0.30, 0.22, 0.15]],
  'Kith': [[13, 3.0, 3.2, 3.6, 0.30, 0.28, 0.27, 0.7, 0.22, 0.20, 0.20], [12, 12, 2.6, 3.0, 0.90, 0.35, 0.10, 1.2, 0.15, 0.14, 0.15]],
  'Tide Singers': [[13, 3.2, 2.8, 3.2, 0.85, 0.70, 0.72, 0.4, 0.80, 0.76, 0.70], [12, 13, 1.6, 2.2, 0.90, 0.80, 0.85, 0.5, 0.82, 0.78, 0.74]],
  'Lumen Weavers': [[9, 7.0, 0, 4.0, 0.55, 0.80, 1.0, 0.9, 0, 0, 0], [5, 26, 0.8, 5.0, 0.60, 0.85, 1.0, 1.2, 0.30, 0.35, 0.50]],
};
// the light each insect carries
const BUG = { 'glow moth': [0.9, 1.0, 0.5], 'ash beetle': [1.0, 0.4, 0.1], 'reed skater': [0.5, 0.8, 1.0], 'frost mite': [0.8, 0.9, 1.0], 'lantern wasp': [1.0, 0.75, 0.2], 'crystal mayfly': [0.6, 0.9, 1.0] };
// who eats whom: 1 hunts (grazers on land no more than half as big again), 2 eats anything; the rest graze
// its coat (0 plain, 1 stripes, 2 spots, 3 a dark back, 4 scales, 5 pale patches) and what it wears on its head
// (0 nothing, 1 ears, 2 horns, 3 tusks, 4 a crest, 5 antlers)
const COAT = { 'grazing ambler': [5, 2], 'burrowing nib': [3, 1], 'long-neck browser': [2, 2], 'six-legged stalker': [1, 1], 'shell crawler': [4, 0], 'woolly tusker': [0, 3],
  'glider squirrel': [3, 1], 'salt lizard': [4, 4], 'lava skink': [1, 0], 'prism hopper': [2, 1], 'crested strider': [3, 4], 'moss tortoise': [5, 0], 'frost elk': [3, 5], 'ember drake': [4, 2], 'shell grazer': [4, 0], 'ice crab': [0, 0] };
const DIET = { 'six-legged stalker': 1, 'ember drake': 1, 'crested strider': 1, 'lava skink': 2, 'burrowing nib': 2, 'glider squirrel': 2 };
// the names of what each people builds: its houses, its great building
const HOMEN = { 'Sylvans': ['hut', 'watch tower'], 'Kith': ['stone dome', 'smelter tower'], 'Tide Singers': ['shell house', 'pale spire'], 'Lumen Weavers': ['crystal dwelling', 'great crystal tree'] };
// how thickly each class stands where it grows (trees, bushes, fungi, minerals), and how many kinds of each one planet
// can show at once
// (umbrella, bottle and palm trees stand apart, as on a savannah)
const DENS = [0.6, 0.3, 0.14, 0.05], THIN_SHAPE = { 2: 0.4, 4: 0.28, 6: 0.45 }, CAP = { trees: 5, bushes: 2, fungi: 2, land: 4 };
// peoples: where they can arise, and what they are good at. One planet has at most two.
// where each people builds (see siteOk in the shaders) and how it lays a town out (see the bake)
const SITE = { 'Sylvans': 3, 'Kith': 2, 'Tide Singers': 1, 'Lumen Weavers': 0 }, LAY = { 'Sylvans': 3, 'Kith': 1, 'Tide Singers': 2, 'Lumen Weavers': 0 }, SLO = [2, 2, 40, 10], SHI = [140, 45, 180, 110];
const TOWNW = { 'Sylvans': 'steads far apart under the trees of the middle heights', 'Kith': 'a ring of domes round an open yard, up in the hills', 'Tide Singers': 'two rows of houses along one street, by the shore', 'Lumen Weavers': 'a close cluster on any dry ground' };
function siteOk(y, k) { const f = SHARE.folk && SHARE.folk.length ? SHARE.folk[min(k, SHARE.folk.length - 1)] : null, s = f ? SITE[f.name] : 0; return y > SLO[s] && y < SHI[s]; }
const PEOPLES = [['Sylvans', 'TW', 'tree-dwellers, wood and fibre crafts'], ['Kith', 'DCV', 'burrowers, miners and smiths'],
  ['Tide Singers', 'W', 'amphibious, shell and coral tools'], ['Lumen Weavers', 'XC', 'crystal and light']];
const MIND = ['early', 'mid', 'high'], AGE = ['stone age', 'bronze age', 'iron age', 'age of steam', 'electric age', 'orbital age'];
// a planet's climate letters, from its palette and its water and ice
function climates(o) {
  const pal = BODY[o + 6], sea = BODY[o + 9], ice = BODY[o + 15], c = new Set([['T', 'W', 'D', 'C', 'V', 'X'][pal]]);
  if (sea > 0.6) c.add('W'); if (sea < 0.2) c.add('D'); if (ice > 0.25) c.add('C'); if (VOLC[(o / 16) | 0] > 0.5) c.add('V');
  if (ice > 0.995) { c.delete('T'); c.delete('W'); c.delete('D'); }
  if (pal === 4) { c.delete('T'); c.delete('W'); }
  return c;
}
// planet i's share of the catalogue (kept until another planet is asked for), and what grows of it as the shaders
// want it: FLORA, 16 numbers for each of up to 12 kinds (see fl in the shaders)
// BEASTS: 16 numbers for each of up to four kinds of land animal, then the insects' colour and number (see an)
const SHARE = { x: NaN, y: 0, z: 0, i: -1, cl: null, L: null, minerals: null, wet: 0, froz: 0, folk: [] }, FLORA = new Float32Array(256), BEASTS = new Float32Array(100);
let nFlora = 0, nBeast = 0;
const FLNAME = [], FLCLS = [], BNAME = [], BASEH = new Float32Array(6), POP = new Float32Array(6);
function putBeast(name) {
  const k = BEAST[name], q = nBeast * 16; BNAME[nBeast] = name; BASEH[nBeast] = k[15]; POP[nBeast++] = 1;
  for (let j = 0; j < 7; j++) BEASTS[q + j] = k[j];
  BEASTS[q + 7] = k[7] + 10 * k[8] + 100 * (DIET[name] || 0) + 1000 * COAT[name][0] + 10000 * COAT[name][1];
  for (let j = 0; j < 8; j++) BEASTS[q + 8 + j] = k[9 + j];
  BEASTS[q + 14] = 800 + k[15];
}
// the buildings of people k (0 or 1) of a planet: the further its age, the bigger they are, the wider its settlements
// and the more light in its windows
function putHomes(name, k, age) {
  HOMES[name].forEach((b, great) => {
    FLNAME[nFlora] = name.replace(/s$/, '') + ' ' + HOMEN[name][great]; FLCLS[nFlora] = 4;
    const q = nFlora++ * 16, s = great ? 1 + 0.15 * age : 1 + 0.08 * age;
    for (let j = 0; j < 11; j++) FLORA[q + j] = b[j];
    FLORA[q + 1] *= s; FLORA[q + 2] *= s; FLORA[q + 3] *= s; FLORA[q + 7] *= 0.4 + 0.12 * age;
    FLORA[q + 11] = 0.17; FLORA[q + 12] = great; FLORA[q + 13] = 45 + 16 * age; FLORA[q + 14] = LAY[name]; FLORA[q + 15] = 4 + k;
  });
}
function putFlora(name, cls) {
  FLNAME[nFlora] = name; FLCLS[nFlora] = cls;
  const k = LOOK[name], q = nFlora++ * 16;
  for (let j = 0; j < 11; j++) FLORA[q + j] = k[j];
  FLORA[q + 11] = DENS[cls] * (THIN_SHAPE[k[0]] || 1); FLORA[q + 12] = k[11]; FLORA[q + 13] = k[12]; FLORA[q + 14] = k[13]; FLORA[q + 15] = cls + 0.5 * k[14];
}
function share(i) {
  if (SHARE.i === i && SHARE.x === sysX && SHARE.y === sysY && SHARE.z === sysZ) return SHARE;
  const o = i * 16, sd = BODY[o + 5], pal = BODY[o + 6], ice = BODY[o + 15];
  const cl = climates(o), pick = (list, salt) => list.filter((e, j) => [...e[1]].some((c) => cl.has(c)) && lhash(sd, j, 1 << 30, salt) < e[2]).map((e) => e[0]);
  const life = pal === 4 || ice > 0.995 ? 0.35 : 1; // fire and ice keep most life out
  const thin = (l, salt) => l.filter((e, j) => lhash(sd, j, 1 << 30, salt) < life);
  const L = {};
  for (const [k, salt] of [['trees', 1], ['bushes', 2], ['fungi', 3], ['land', 4], ['water', 5], ['insects', 6]]) L[k] = thin(pick(CATALOG[k], 200 + salt), 300 + salt).slice(0, CAP[k] || 99);
  const minerals = pick(CATALOG.minerals, 207).slice(0, 3);
  // its water, measured at 400 points of its ground
  let wet = 0, froz = 0; const R = BODY[o + 3], v = VOLC[i];
  for (let k = 0; k < 400; k++) {
    const z = Math.asin(2 * lhash(k, 1, 1 << 30, 990) - 1) * R, x = (lhash(k, 2, 1 << 30, 991) - 0.5) * TAU * R;
    if (landP(x, z, R, sd, BODY[o + 8], BODY[o + 9], v) < 0) { wet++; if (frozenAt(z, R, ice)) froz++; }
  }
  // a people needs land with enough to eat (the home planet always has one)
  const folk = [];
  const home = !sysX && !sysY && !sysZ && i === 1;
  if (home || (L.trees.length + L.bushes.length >= 3 && L.land.length >= 2 && wet < 360)) {
    PEOPLES.forEach((p, j) => { if ([...p[1]].some((c) => cl.has(c)) && folk.length < 2 && (lhash(sd, j, 1 << 30, 400) < 0.5 || (home && !folk.length))) {
      const m = (lhash(sd, j, 1 << 30, 401) * 3) | 0;
      folk.push({ name: p[0], what: p[2], mind: m, age: min(5, m * 2 + ((lhash(sd, j, 1 << 30, 402) * 2) | 0)) });
    } });
  }
  SHARE.wet = wet; SHARE.froz = froz; SHARE.folk = folk;
  nFlora = 0; FLORA.fill(0);
  folk.forEach((f, k) => putHomes(f.name, k, f.age)); if (folk.length === 1) putHomes(folk[0].name, 1, folk[0].age);
  [L.trees, L.bushes, L.fungi, minerals].forEach((l, cls) => l.forEach((name) => putFlora(name, cls)));
  nBeast = 0; BEASTS.fill(0); L.land.forEach(putBeast);
  for (const b of L.water) if (BEAST[b]) putBeast(b);
  // where there are people they walk their settlements: the sixth kind (a water animal gives up its place for them),
  // two legs, a robe in the colour of their roofs; no height of ground is theirs (the shader knows where they go)
  BNAME.length = nBeast;
  if (folk.length) {
    const h = HOMES[folk[0].name][0]; BEASTS.fill(0, min(nBeast, 5) * 16, 96);
    BEASTS.set([0.42, 0.33, 0.78, 0.17, 0.2, SITE[folk[0].name] + 4 * SITE[(folk[1] || folk[0]).name], 0, 60322, h[4] * 1.6 + 0.08, h[5] * 1.6 + 0.08, h[6] * 1.6 + 0.08, 0, 1e6, 1e6, 803, 1.1], 80);
    BNAME[5] = folk[0].name; BASEH[5] = 3; POP[5] = 1; nBeast = 6;
  }
  for (const b of L.insects) { for (let j = 0; j < 3; j++) BEASTS[96 + j] += BUG[b][j] / L.insects.length; BEASTS[99] = min(1, 0.5 * L.insects.length); }
  SHARE.x = sysX; SHARE.y = sysY; SHARE.z = sysZ; SHARE.i = i; SHARE.cl = cl; SHARE.L = L; SHARE.minerals = minerals;
  return SHARE;
}
// ---------------------------------------------------------------- living together
// Once a second: how many of each kind of animal live now. Where there are hunters, their prey and they rise and fall
// in turn (prey first, the hunters a quarter of a cycle behind, eight minutes a cycle); grazers do better where much
// grows. The shaders take it as fewer or more herds and smaller or bigger ones (see popN).
function ecology(t) {
  if (!nBeast || !SHARE.L) return;
  let hunters = 0; for (let k = 0; k < nBeast; k++) if (DIET[BNAME[k]] === 1) hunters++;
  const folkK = SHARE.folk.length ? 5 : -1;
  const food = min(1.2, 0.7 + 0.08 * nFlora), w = t * TAU / 480 + SHARE.i * 1.7;
  for (let k = 0; k < nBeast; k++) {
    const d = DIET[BNAME[k]] || 0, bed = BEASTS[k * 16 + 13] < 0;
    let n = d === 1 ? 1 + 0.4 * sin(w - PI / 2) : hunters && !bed ? (1 + 0.4 * sin(w)) * (d ? 1 : food) : d ? 1 : food;
    n = n < 0.5 ? 0.5 : n > 1.5 ? 1.5 : n;
    if (k === folkK || !BNAME[k]) n = 1;
    POP[k] = n; BEASTS[k * 16 + 14] = round(n * 100) * 8 + (BNAME[k] ? BASEH[k] : 0);
  }
}
// what a hunter on the planet hunts
const preyOf = (name) => SHARE.L.land.filter((b) => !DIET[b] || DIET[b] === 2 ? BEAST[b][0] <= BEAST[name][0] * 1.6 && DIET[b] !== 1 : false);

// ---------------------------------------------------------------- discoveries
// A kind is known once it has been looked at from close by (see nav.js). Kept in this browser only.
const SEEN = new Set((() => { try { return JSON.parse(localStorage.cosmosSeen || '[]'); } catch { return []; } })());
const ALLN = Object.values(CATALOG).reduce((n, l) => n + l.length, 0) + 8;
function discover(name) {
  if (SEEN.has(name)) return false;
  SEEN.add(name); try { localStorage.cosmosSeen = JSON.stringify([...SEEN]); } catch { }
  return true;
}

// ---------------------------------------------------------------- the survey panel (I)
// Four tabs (Tab moves on, or click them when the mouse is free): the planet at a glance, what lives on it, its
// peoples, its system. V switches the charts for the numbers behind them, C folds the groups.
let svTab = 0, svDet = 0, svFold = 0;
const TABS = [['◉', 'Planet'], ['❦', 'Life'], ['⌂', 'Peoples'], ['✶', 'System'], ['✎', 'Chronicle']];
const GROUPS = [['trees', '🌳', 'Trees'], ['bushes', '🌿', 'Bushes'], ['fungi', '🍄', 'Fungi'], ['minerals', '💎', 'Minerals'],
  ['land', '🐾', 'Animals'], ['water', '🐟', 'In the water'], ['insects', '🦋', 'Insects']];
const PCOL = ['#6fcf8f', '#5fb0e0', '#d9a066', '#dfe9f5', '#f0643a', '#b07be0'], SCOL = ['#ffd27a', '#9cc4ff', '#ff7a4a', '#f2f6ff', '#ffab5c', '#a05a48', '#fff4e0', '#b9a8ff', '#ff4a2a', '#ff8f66'];
const rgb = (c, k = 1.5) => `rgb(${c.map((v) => min(255, v * 255 * k + 25) | 0).join(',')})`;
const colOf = (n) => LOOK[n] ? rgb(LOOK[n].slice(4, 7)) : BEAST[n] ? rgb(BEAST[n].slice(9, 12)) : BUG[n] ? rgb(BUG[n], 1) : '#7fc3d8';
const bar = (f, c) => `<i class=br><i style="width:${(max(0, min(1, f)) * 100) | 0}%;background:${c}"></i></i>`;
// a small picture of the planet: its colour, its ice caps, its ring
function globe(o, s = 40) {
  const c = PCOL[BODY[o + 6]], ice = BODY[o + 15], cap = ice > 0.995 ? 20 : ice * 20;
  return `<svg width=${s} height=${s} viewBox="-24 -24 48 48"><defs><radialGradient id=gl cx=.35 cy=.3><stop offset=0 stop-color="#fff" stop-opacity=.5 /><stop offset=.5 stop-color="${c}" stop-opacity=0 /></radialGradient></defs>`
    + `<circle r=17 fill="${c}"/>${cap > 0.5 ? `<path d="M-17 -${17 - cap}A17 17 0 0 1 17 -${17 - cap}Z M-17 ${17 - cap}A17 17 0 0 0 17 ${17 - cap}Z" fill="#eef6ff" opacity=.85 />` : ''}`
    + `<circle r=17 fill="url(#gl)"/><circle r=17 fill="none" stroke="#000" stroke-opacity=.35 stroke-width=3 />`
    + (BODY[o + 7] ? '<ellipse rx=23 ry=6 fill="none" stroke="#f3e6c8" stroke-opacity=.8 stroke-width=1.5 />' : '') + '</svg>';
}
// where a kind lives: its band of heights (m above the water)
const band = (n) => LOOK[n] ? [LOOK[n][11], LOOK[n][12]] : BEAST[n] ? [BEAST[n][13], BEAST[n][14]] : null;
// the chart of where each kind lives, from the sea bed up to the peaks
function zones(L, minerals) {
  const X = (h) => 92 + 200 * sqrt(max(0, h + 40) / 640);
  const rows = [...L.trees, ...L.bushes, ...L.fungi, ...minerals, ...L.land, ...L.water.filter((b) => BEAST[b])];
  let g = '';
  for (const [h, t] of [[0, 'sea'], [50, '50'], [150, '150'], [300, '300'], [600, '600 m']]) g += `<line x1=${X(h)} x2=${X(h)} y1=10 y2=${14 + rows.length * 11} stroke="#d6b8ff" stroke-opacity=${h ? 0.15 : 0.45} /><text x=${X(h)} y=8 text-anchor=middle>${t}</text>`;
  rows.forEach((n, j) => {
    const [lo, hi] = band(n), y = 15 + j * 11, k = SEEN.has(n);
    g += `<text x=88 y=${y + 7} text-anchor=end fill-opacity=${k ? 0.9 : 0.45}>${k ? n : '???'}</text><rect x=${X(lo)} y=${y} width=${max(2, X(min(hi, 600)) - X(lo))} height=8 rx=4 fill="${k ? colOf(n) : '#777'}" fill-opacity=.8 />`;
  });
  return `<svg class=ch width=300 height=${20 + rows.length * 11} viewBox="0 0 300 ${20 + rows.length * 11}">${g}</svg>`;
}
const chip = (n, facts) => SEEN.has(n) ? `<span class=cp><i style="background:${colOf(n)}"></i>${n}${facts ? `<small>${facts}</small>` : ''}</span>`
  : `<span class="cp un"><i></i>???<small>not yet seen</small></span>`;
function facts(n, cls) {
  const l = LOOK[n], b = BEAST[n];
  if (l) return svDet ? `${l[1]} m · ${l[11]}–${l[12]} m up${l[7] ? ' · glows' : ''}${l[14] ? ' · frost-hardy' : ''} · gives ${yieldOf(n)}` : cls < 3 ? `${l[1]} m` : '';
  if (b) { const k = BNAME.indexOf(n), p = k >= 0 ? POP[k] : 1; return `${['grazer', 'hunter', 'eats anything'][DIET[n] || 0]} · ${p > 1.15 ? '▲ many' : p < 0.85 ? '▼ few' : 'steady'}${svDet ? ` · ${b[0]} m long · herds of ${b[15]} · ${b[16]} m/s · gives ${yieldOf(n)}` : ''}`; }
  return '';
}
function panel(i) {
  const o = i * 16, R = BODY[o + 3], pal = BODY[o + 6], ice = BODY[o + 15], v = VOLC[i];
  const S = share(i), L = S.L, minerals = S.minerals;
  if (bound >= 0 && bound !== i) share(bound); // the land shows the planet the camera is on
  const name = !sysX && !sysY && !sysZ && i === 1 ? 'Home' : nameOf(sysX, sysY, sysZ, 20 + i);
  const all = GROUPS.reduce((a, [k]) => a.concat(k === 'minerals' ? minerals : L[k]), []), known = all.filter((n) => SEEN.has(n)).length;
  let h = `<div class=hd>${globe(o)}<div><b>${name}</b><small>${bodyKind(i)} · ${(R / 1000).toFixed(1)} km · ${[...S.cl].map((c) => `<em>${c}</em>`).join('')}</small></div></div><nav>`
    + TABS.map(([ic, t], k) => `<span data-t=${k}${k === svTab ? ' class=on' : ''}>${ic} ${t}</span>`).join('') + '</nav><section>';
  if (svTab === 0) {
    const life = L.trees.length + L.bushes.length + L.fungi.length + L.land.length + L.water.length + L.insects.length;
    h += `<p class=st><span>${pal === 4 ? 'Lava' : 'Water'}</span>${bar(S.wet / 400, '#5fb0e0')}<small>${(S.wet / 4) | 0}%${S.froz ? `, ${(S.froz / 4) | 0}% frozen` : ''}</small>`
      + `<span>Ice</span>${bar(ice, '#e8f2ff')}<small>${ice > 0.995 ? 'all over' : ((ice * 100) | 0) + '% from the poles'}</small>`
      + `<span>Fire</span>${bar(v, '#f0643a')}<small>${v > 0.6 ? 'high' : v > 0.25 ? 'some' : v > 0 ? 'low' : 'none'}</small>`
      + `<span>Life</span>${bar(life / 24, '#6fcf8f')}<small>${life} kinds · ${known} of ${all.length} seen</small>`
      + `<span>Peoples</span>${bar(S.folk.length / 2, '#ffd27a')}<small>${S.folk.length ? S.folk.map((f) => f.name).join(', ') : 'none'}</small></p>`;
    h += svDet ? '<table>' + all.map((n) => { const b = band(n); return `<tr><td>${SEEN.has(n) ? n : '???'}</td><td>${b ? b[0] + '–' + b[1] + ' m' : 'water'}</td><td>${facts(n, 0)}</td></tr>`; }).join('') + '</table>'
      : `<h4>Where it lives</h4>${zones(L, minerals)}`;
    h += `<p class=nt>Discovered ${SEEN.size} of ${ALLN} kinds in the cosmos</p>`;
  } else if (svTab === 1) {
    for (const [k, ic, t] of GROUPS) {
      const l = k === 'minerals' ? minerals : L[k];
      if (!l.length) continue;
      h += `<details${svFold ? '' : ' open'}><summary>${ic} ${t} <small>${l.filter((n) => SEEN.has(n)).length}/${l.length}</small></summary>${l.map((n) => chip(n, facts(n, k === 'minerals' ? 3 : 0))).join('')}</details>`;
    }
    const web = L.land.filter((b) => DIET[b] === 1).map((b) => SEEN.has(b) ? `${b} hunts ${preyOf(b).map((q) => SEEN.has(q) ? q : '???').join(', ') || 'nothing here'}` : '??? hunts here');
    if (web.length) h += `<details${svFold ? '' : ' open'}><summary>🦴 Food web</summary><p class=nt>${web.join('<br>')}<br>Hunts come and go every half minute; numbers rise and fall over eight minutes.</p></details>`;
    if (!L.land.length + !L.trees.length + !L.bushes.length === 3) h += '<p class=nt>Barren: nothing grows here.</p>';
  } else if (svTab === 2) {
    if (!S.folk.length) h += '<p class=nt>No people live here. A people needs land with enough to eat: three kinds of plants and two of animals.</p>';
    for (const f of S.folk) {
      h += `<div class=pp><b>${f.name}</b><small>${f.what}</small><p>${MIND[f.mind]} minds · ${AGE[f.age]}</p><p class=ag>${AGE.map((a, k) => `<i class="${k <= f.age ? 'on' : ''}" title="${a}"></i>`).join('')}</p>`
        + `<small>builds: ${HOMEN[f.name].join(', ')} · settlements about every 640 m</small>`;
      const G = saga(i), C = G.cult[S.folk.indexOf(f)], a = ageAt(C, G.now);
      h += `<p><small>Call themselves</small> the ${C.self} · <small>speak</small> ${['water', 'fire', 'sun', 'home'].map((w) => `${w} <b>${word(C.L, w, 1, 2)}</b>`).join(', ')}</p>`
        + `<p><small>Make now</small> ${[0, 1, 2, 3, 4].map((j) => craft(rng(C.seed + j * 13), G.M, a, TRADE[(j * 3) % TRADE.length][0])).filter((s, j, l) => l.indexOf(s) === j).join(', ')}</p>`
        + `<p><small>Remembered works</small> ${G.ev.filter((e) => e.t === 'craft' && e.k === C.k).map((e) => `${e.nm} (${e.item})`).join('; ')}</p></div>`;
    }
  } else if (svTab === 4) h += chronicle(i);
  else {
    const home = !sysX && !sysY && !sysZ;
    const gk = nGL ? GKIND[GL[4]] : '';
    h += `<p class=nt>${home ? 'The home system' : nameOf(sysX, sysY, sysZ, 9)}, ${home ? 'yellow dwarf' : sysKind()}, in ${regionOf(sysX, sysY, sysZ)}${nGL && glIn > 0.01 ? ` of ${galName(GL[13], GL[14], GL[15])}, ${gk === 'elliptical' ? 'an' : 'a'} ${gk} galaxy` : ''}. O draws its orbits over the view; N opens the far map.</p><table>`;
    for (let k = 0, q = 0; k < nBody; k++, q += 16) {
      const ty = BODY[q + 4]; if (ty === 4) continue;
      const nm = ty === 1 ? (home ? 'The sun' : nameOf(sysX, sysY, sysZ, 9)) : ty === 3 ? 'moon' : ty === 11 ? giantName(k) : ty === 13 ? holeName(k) : home && k === 1 ? 'Home' : nameOf(sysX, sysY, sysZ, 20 + k);
      const d = hypot(BODY[q] - CAMU[0], BODY[q + 1] - CAMU[1], BODY[q + 2] - CAMU[2]) - BODY[q + 3];
      h += `<tr${k === i ? ' class=on' : ''}><td><i class=dt style="background:${ty === 1 ? SCOL[BODY[q + 6]] : ty === 3 ? '#bbb' : ty === 11 ? GNCOL[BODY[q + 6]] : PCOL[BODY[q + 6]]}"></i>${ty === 3 ? '&nbsp;&nbsp;' : ''}${nm}</td><td>${ty === 2 || ty === 11 ? bodyKind(k) : ty === 13 ? holeKind(k) : ty === 1 ? 'star' : ''}</td><td>${(BODY[q + 3] / 1000).toFixed(1)} km</td><td>${d < 50 ? 'here' : howFar(d)}</td></tr>`;
    }
    h += '</table>';
  }
  return h + `</section><p class=ft>Tab next · ${svTab === 4 ? '← → whose telling' : `V ${svDet ? 'charts' : 'numbers'} · C ${svFold ? 'unfold' : 'fold'}`} · I close</p>`;
}
