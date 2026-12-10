# Magic Cosmos

**Start on the sea bed, swim up through the surface, and keep going: past floating islands, out into space, to other planets, other stars and other galaxies.**

Every planet can be landed on and every sea dived into. Some have peoples on them, with towns, languages and a history you can read.
And all of it is made by code: no images, no 3D models, no sound files. The whole universe fits in **one 305 KB HTML file**.

![An asteroid belt turning around a crystal monolith, high above the sea](.github/screenshots/monolith.jpg)

Magic Cosmos is built on [Abyssal Garden](https://github.com/Noniv/abyssal-garden) by Maksymilian Dendura, which supplies the renderer and the whole underwater world. This project adds everything above the surface.

## Try it

**[Play it in your browser](https://naranjii.github.io/magic-cosmos/)**, or run it from your own disk:

1. Download [`index.html`](index.html) and open it in **Chrome** or **Edge** on a desktop computer.
2. Wait while the world is built, then press **Dive in**.
3. Swim around, then hold `E` to rise. Keep holding it.

Nothing to install, and it works offline. It needs a browser with **WebGPU**. If you see *"This scene needs WebGPU"*, update your browser or switch to Chrome / Edge.

The first visit takes about half a minute before **Dive in** appears, while your graphics card compiles the shaders; later visits take a few seconds. The sky and the land go on compiling while you swim, so for the first minute the surface may hold you under water for a moment.

**On Linux** Chrome does not switch WebGPU on by itself. If you see *"No WebGPU adapter found"*, open `chrome://flags`, enable **Unsafe WebGPU Support** and **Vulkan**, and restart the browser (or start it with `--enable-unsafe-webgpu --enable-features=Vulkan`). It needs a working Vulkan driver.

| | |
|---|---|
| ![The reef on the sea bed](.github/screenshots/coral-reef.jpg) | ![Floating islands above the sea](.github/screenshots/floating-islands.jpg) |
| ![The home planet from orbit](.github/screenshots/home-planet.jpg) | ![A ringed water world and its moon](.github/screenshots/ringed-world.jpg) |
| ![A town on a shore, with its monument](.github/screenshots/shore-town.jpg) | ![A galaxy seen from outside](.github/screenshots/galaxy.jpg) |

![A planet seen through a nebula](.github/screenshots/nebula.jpg)

## The way up

| Height | What's there |
|---|---|
| Below the surface | The Abyssal Garden ocean, unchanged: kelp forests, light rays, a sunken ship, a stone whale tail, manta rays, a purple grotto |
| The surface | You can swim straight through it. Water runs off the lens, and from above the sea is dark and mirrors the sky. The reef shows as a ring around where you came up |
| Up to about 350 m | Floating islands with meadows, glowing flowers, fireflies and crystals on top and vines hanging underneath. Loose rocks drift around them; sky rays and glowing wisps circle |
| About 250 to 480 m | A band of violet and teal mist to fly through |
| Around the sea | Land: a flat shore at the reef, then meadows, valleys with rivers, hills, snow-capped mountains, volcanoes, geysers and other lakes. Woods, thickets, fungi and outcrops of ore and crystal grow on it, herds of animals wander it, insects glint over it by night, and on some planets peoples have built villages in clearings, a different mix on every planet. It goes all the way around the planet and is generated as you fly. Every lake, river and sea can be swum in, each with a depth of its own, kelp on its bed and the planet's own water animals: shoals, eels, rays, crawlers on the bed, and in the deepest seas a leviathan. Clouds drift over; where they are thick it rains and the low ground floods |
| About 400 to 1400 m | The air thins to black. A nebula, stars, a ringed giant with two moons, an asteroid belt slowly turning around a crystal monolith, aurora curtains and stardust |
| Above about 1400 m | Deep space. The horizon curves away, the nebula sinks into black and a dense field of faint, blinking stars comes out. From a few kilometres up the planet is a ball with a day side and a night side |
| 30 km from home | A ringed water world with two moons. You can land on it, and dive into its sea |
| The home system | The sun, 700 km away, close enough to skim; a scorched world near it, a desert world and a ringed ice world further out |
| Beyond | Other star systems, without end: suns, twin suns, red giants, white dwarfs sweeping beams around, and what supernovas left behind, glowing shells you can fly into. Four of them are always next to home: twin suns, a red giant, a white dwarf and a supernova remnant |

The sound follows you up: the deep rumble and the bubbles stay in the water, the rush of water becomes wind, and in space a high shimmer comes in.

## Controls

| | Keyboard & mouse |
|---|---|
| Look around | Move the mouse |
| Swim / fly | `W` `A` `S` `D` |
| Up / down | `E` / `Q` |
| Faster | Hold `Shift`; hold the **left mouse button** to sprint (four times faster again) |
| Close-up | Hold the **right mouse button**: the view narrows like a telescope |
| Travel | `T` travels to what the middle of the view rests on: a place on the ground, a planet, a moon or a star. It eases up to speed, streaks, and slows down as it arrives. `T` again or any move key stops it |
| Orbits | `O` draws the orbits of the system over the view, where they really are, with each body named and how far it is |
| Far map | `N` draws back from the view through six levels: the worlds of a system (pick one and click or `Enter` to fly there and land on it), the system, the stars around, the galaxy, the galaxies around and the cosmic web, a ball some 240 million light-years across (the mouse looks about, `W` `A` `S` `D` fly the map where you look, the wheel zooms, a scale bar in light-years). Click or `Enter` travels to what is picked: a star, a nebula, a place in the galaxy, another galaxy, or a thread of the web. `N` closes it the same way it opened |
| Logbook | `L` lists every place you have travelled to, newest first, with how far from home it is; it is kept in the browser. `↑` `↓` pick one and `Enter` or `T` travels back there, by way of its star if it lies in another system |
| Mark a place | `K` writes where you are into the logbook; discoveries are written there too, and `←` `→` in the logbook show all of it, the places, the marks or the discoveries |
| Scan | `F` names what the middle of the view rests on at once (from 350 m, or 900 m with the close-up) and shows its card |
| Stop / land | `X` full stop; `G` goes down to the ground below |
| Hold the close-up | `C` (when the survey is closed) |
| Speed | The **mouse wheel** flies slower or faster (a sixty-fourth to sixty-four times); holding `Z` or `Ctrl` creeps at a sixteenth, to come to rest at something (with `Ctrl` held the browser keeps its own shortcuts, so `Ctrl`+`W` closes the tab: `Z` is the safe one). Between the galaxies the speed follows the distance to the nearest one, so the flight slows as you come to a galaxy and you can fly into it |
| In the far map | It is flown like the camera: the mouse looks about, `W` `S` fly towards and away from what the ring in the middle rests on, `A` `D` sideways, `Q` `E` down and up, `Shift` faster: the stars, nebulae and galaxies round the middle are worked out as it moves, so the map can be taken anywhere, and what is shown fades out towards its edge and is renewed round the middle as it goes, so it flows past instead of jumping. What is picked is whatever lies nearest the ring in the middle (a thin line ties the two); `C` brings the map to what is picked, `R` back to you. Draw near a star with the map's middle on it and its system shows in a bubble: the orbits of its worlds, and their names and kinds beside; nearer still it is shown as it is. `J` switches to hover, where the mouse turns the map about its middle and `W` `A` `S` `D` move level (in flight too: `W` stays level whichever way you look). Closing the map leaves the camera looking the way the map looked. Every place in the logbook shows as a green diamond at every scale and can be picked to go back there. What is further than the scale being read stays in the picture, fainter, as the sky behind it |
| Clean view | `P` hides everything written over the view |
| Jump to a viewpoint | `1` to `6` in the ocean, `7` `8` `9` `0` above it (first island, among the islands, the belt, the water world) |
| Menu | `Esc` releases the mouse and opens the menu; **Resume** takes you back |
| Sound on / off | `M` (sound starts when you dive in) |
| Performance stats | `H` |
| Survey of the planet you are on | `I`: a panel in five tabs (the fifth is the chronicle, below); the first four (`Tab` moves on): the planet at a glance with a chart of where each kind lives; its life by group, with who hunts whom and whether there are many or few; its peoples and their ages; its star system. `V` shows the numbers behind the charts, `C` folds the groups |
| Detail level | **Low**, **Medium** or **High** in the menu (reloads the page) |

You move faster the higher you are: 7 m/s in the water (26 with `Shift`), six times that above the islands. From 1.4 km up your speed is set by how far the nearest surface is, so the emptier it gets the faster you go, up to 8000 km a second between stars, and you slow down again as you arrive. A neighbouring star is about half a minute away with `Shift` held, and about as long again to slow down into its system.

**A label at the bottom of the screen names what the middle of the view rests on and how far it is**, never something hidden behind a nearer body. Near the ground that is the tree, bush, fungus, rock, building or animal in the middle of the view, or the ground itself. Kinds you have not met show as *unknown*: hold the view on one from within 150 m for a second and it is **discovered**, named from then on, and counted in the survey (water life is discovered by swimming in its water). Discoveries are kept in your browser. Reachable suns are the steady points of light; the background stars twinkle.

**The planet is 8 km in radius, 50 km around.** Fly straight in any direction and you come back to the sea you started from. The sun, the stars and the other bodies stay where they are in space, so half of the planet is in the dark.

Under water the seabed, cliffs and arches are solid. Above it the land, ice, lava and the celestial bodies are solid; you can dive into any lake and swim down to its bed, but you can fly through islands, asteroids and the monolith.

**On a touchscreen:** hold one finger down to move forward and slide it to steer. Put a second finger down to go faster. (Touch support is experimental, as in the original.)

## Peoples, beings and the three chronicles

Where a planet has enough to eat a people arises on it (the home planet always has one), and everything about it is worked out from the planet's seed, never stored:

- **A language of its own**: its sounds, the shape of its words, and a word for everything that lives and lies on its planet. Some words are old; others were forged by one being from two plainer words ("swift-tooth") and spread. A town has a few words nobody else uses, known to those their forger shared them with.
- **Resources**: every animal, plant, mineral and insect yields something (hide, bone, antler, wool, wood, fruit, ore, lamp oil), and what a people can make depends on its age and on what its planet gives: a bone and obsidian sword, an iron scimitar, a goblet of shell, a coffin of spiral pine, a musket. A few works are remembered by name.
- **Beings**: each town is lived through year by year from its founding. People are born to parents, take up a trade (often a parent's), wed, have children, make things, go on journeys, fight in the planet's wars, live through its eruptions and droughts, and die. So everyone has a family, a temper, tastes, a fear, a friend, sometimes someone they cannot forgive, and a mood that follows from the last few years. They walk their settlements; look at one, or at a house, and the card says who it is, what they are doing and how they feel.
- **Each people builds its own way**: Sylvans in steads far apart under the trees of the middle heights, Kith in a ring of domes round an open yard up in the hills, Tide Singers in two rows along one street by the shore, Lumen Weavers in a close cluster.
- **At work**: by day most people stand at their work and you can see what it is (striking a block with a tool, bent over a basket, a jar on the head, a staff in hand); look at one and the card names the being who is doing just that. By night most are indoors.
- **History you can see**: one town in six stands in ruins, left in a year and for a reason its chronicle gives; every town has its graves at one side, and each grave is someone who lived there (look at one to read who); where a battle was fought, stones stand round a tall one and tell of the war; old roads run from town to town over trodden ground.
- **Monuments**: in six towns out of ten a shaft with a light on top stands near the middle, raised to a work that has a name. Look at it to read what the work was, who made it and what became of them.
- **Time moves on while you watch**: every minute and a half a year turns. The town you are at tells what the year brought (a birth, a wedding, a death, a work that got a name), the land has its disasters and comets, wars break out and end, and everyone is a year older on their card. The years you watched are not kept: a reload starts again from the year you first found the world in.
- **Three chronicles**, in the survey's fifth tab (`←` `→` change whose telling, `↑` `↓` the being):
  - **The world** tells what happened, with the true numbers.
  - **Each people** tells the same years in its own words and its own count of years: disasters have names, an early mind sees a will behind them, a high mind counts the dead and doubts the songs; in war each side is in the right, and the dead are counted differently.
  - **One being** tells its life as it lived it: what it was doing when the mountain woke, whom it lost, what it made and what it named.

## What is new, and how it works

- **Stars, moons and lava.** A star's skin is a field of convection cells that well up and drift, with spots, faculae, prominences and flares. Moons come in four kinds (cratered, ice, volcanic, rust). Lava seas are dark plates drifting on glowing seams under rising embers.
- **Animals have bodies of their own**: one mesh of three balls and twelve tubes is still all there is, but the vertex shader now gives it a chest, a muzzle, knees, paws, a waving tail, ears, horns, tusks, crests or antlers, and the pixel shader a coat (stripes, spots, scales, patches), a pale belly, eyes and a nose. People are the same mesh stood upright in a robe.
- **Travel** blurs more the further the trip, with a gentle shake that grows the same way (a switch in the menu turns it off).
- **One opaque sea surface separates two kinds of light.** Below it everything is shaded as before. Above it the same shaders switch to a thin haze that fades out with height, a brighter sun and sky light instead of caustics and water absorption.
- **The sky** is a nebula baked once into a cube map when the page loads, with stars, the giant, its ring, the moons and the sun drawn on top by ray tracing simple spheres every frame.
- **Islands** are sculpted like the stone whale tail: a density field turned into a mesh at load time. Four shapes are reused about sixty times at different sizes.
- **Plants** on the islands use the kelp leaf renderer with three new leaf types. **Fireflies** are the kelp sparkles, **sky rays** are the mantas, **wisps** are the fish.
- **The belt** is about 2600 asteroids drawn in one go. The graphics card carries each one around the monolith, so the orbit costs nothing on the processor.
- **The mist** reuses the light-shaft pass: above the water it marches through a small 3D noise texture instead.
- **The aurora** is three ribbons generated entirely in the vertex shader.
- **The planet is round because everything is bent at the last moment.** The world is laid out flat, with height as a plain number, and every shader that depends on height still works that way. On its way to the screen each point is wrapped onto a sphere under the camera. Under water nothing is bent.
- **The land** is nine square grids centred on the camera, each with cells twice the size of the last (2 m to 512 m), reaching past the horizon. Its height comes from a formula evaluated on the graphics card for every vertex, every frame: nothing is stored, so it costs no memory and no loading. The same formula runs in JavaScript to keep the camera above the ground. Where the land dips below sea level it is drawn as water.
- **The air** is integrated along each ray through a curved atmosphere, which gives the glowing rim around the planet.
- **Every sun, planet and moon** near enough to matter is in a short list the graphics card gets each frame, and each pixel of the sky traces a ray against it. That is why they stay sharp however close you get. A planet seen as a ball is coloured by the same height formula its ground is made from, so what you see from orbit is what you land on.
- **The universe is not stored.** Space is a grid of cells, and what is in a cell (which kind of star, how many planets, their sizes, colours and orbits) is worked out from the cell's coordinates. Only the system you are in is kept, and only as a few hundred numbers.
- **The camera belongs to the nearest planet** while it is within three of its radii, and is free in space beyond four. On each hand-over it stays where it is and keeps its heading; only the horizon turns, over a second or so. Positions are kept at double precision and the graphics card only ever gets places relative to the camera, so distance has no practical limit.
- **Other planets** have their own radius, relief, sea level and one of six palettes (land, water, air). Each has a sea where its map begins, and under it the same underwater world as at home, in that planet's own light and colours.
- **Water and geology** come from the same height formula: lakes are pushed down by a factor that drifts across the planet, volcanoes are cones added in cells of a grid, ice spreads from the poles by a share set per planet. Geysers, volcano plumes and lake fish are found twice a second in cells around the camera; rain is a slow noise field over the map. Nothing is stored.
- **The catalogue** in `life.js` is a rough list of trees, bushes, fungi, animals, peoples and minerals (78 kinds). Each planet picks its own combination by seed and climate.
- **Animals live together without being stored.** Hunters (six-legged stalker, ember drake, crested strider) go after a neighbouring herd of grazers in some half-minute windows, worked out from the two cells and the time; the herd scatters, the weakest is sometimes caught, and the hunters stay to eat. Grazers stop now and then with their heads down, the fourth of a herd is a young one, and the numbers of hunters and prey rise and fall in turn over eight minutes. The graphics card works all of this out each frame, for each animal, in the same pass that finds the ground under it.
- **Nothing pops in.** Plants and animals shrink away at the edge of the field drawn around you instead of vanishing, and the far clumps grow in where the near plants go.
- **What you look at** is found by reading the plant and animal fields back from the graphics card twice a second and testing a ray against them.
- **The galaxy is a real place.** Whether a star cell holds a star depends on where it is in its galaxy: thick in the arms and the bulge, thin between the arms, none between the galaxies. Home lies on a spiral arm two thirds of the way out of a four-armed barred spiral 32,000 light-years across. The band of light across the sky is worked out from the same formula the stars come from, with its dust lanes and a black hole in the middle; fly out of the disc and it becomes a spiral you can look at from outside.
- **A black hole at the heart of each galaxy.** Near it, light is followed as it really bends round a black hole: the stars behind are drawn twisted round a black shadow edged by a thin ring of light, and its disc of hot gas, drawn out into arcs that turn faster further in, shows over and under the shadow as well as in front, brighter on the side turning toward you. Look at it from inside its galaxy and `T` takes you there.
- **Comets.** Every system has one to three comets on long, tilted orbits. Far out they are dark lumps of ice; as one swings in near its star it wakes: a glowing head of gas and two tails turned away from the star, a straight blue one of gas and a broad gold one of dust that curves back along its path. You can watch them move, travel to one with `T`, and fly into a tail; a note tells you whose tail you are in.
- **Rogue worlds.** About one star in three has a world adrift far out between it and the next, thrown out of some system long ago. No sun lights it: it is a dark ball against the stars, lit only faintly at its rim, with the warmth still inside glowing red through cracks in its ice. Look for the stars it hides; `T` takes you there.
- **Eighteen classes of star, and worlds classed by what they are made of.** Most single suns are small and cool, as most stars are: red, orange and yellow dwarfs, with white stars, blue giants and a few supergiants among them; brown dwarfs that never lit, banded with cloud; violet Wolf-Rayet stars throwing their gas off; carbon stars with soot drifting over their face; red supergiants; magnetars. Some change as you watch: Cepheid and Mira variables swell and fade in a slow beat, flare stars erupt. Worlds are named for their make and size (a lava world, a buried ocean super-Earth, an iron dwarf planet, the chthonian remnant nearest a red giant). The plan this follows and what is built of it are in [docs/CATALOGUE.md](docs/CATALOGUE.md) and [docs/CATALOGUE-STATUS.md](docs/CATALOGUE-STATUS.md).
- **Giant planets.** About half the systems have one or two worlds of gas, mostly beyond the last rocky world: gas giants in tan and brown with a great red storm or in pale gold, calm cyan and deep-blue ice giants, small sub-Neptunes, helium planets round white dwarfs, and close in to some suns hot Jupiters whose cloud belts glow and puffy planets swollen with haze. Their bands slide past one another, storms turn, lightning flickers on the night side; many have rings and several moons. They have no ground: you fly round them, not down to them. The home system has one far out. See [docs/CATALOGUE-STATUS.md](docs/CATALOGUE-STATUS.md).
- **Belts and discs.** Most systems have a belt of small bodies round their star, in the plane its worlds circle in: an asteroid belt between the last world and the first giant (stony, dark with carbon, or of bright iron and nickel round a pulsar), a Kuiper belt of ice far beyond them all, or round a young blue or white star a broad disc of dust that glows in its light. From afar a belt is a ring of dust, gapped and clumped, brightest when you look back towards the star; fly into one and you are among its rocks, lumpy and turning, the far ones glinting. Each has a name, on the star's card and when you enter it. The home sun has two: a dark belt beyond the ice world, and a Kuiper belt.
- **Trojans, dwarf planets and visitors.** Many giants have two swarms of dark reddish rocks sharing their orbit, sixty degrees ahead of them and behind, that keep pace as they go round (the home giant Isya has them). Some Kuiper belts hold a dwarf planet, a small round world of ice on a tilted orbit that you can land on. And one system in five has an interstellar visitor crossing it: a comet from another star, or a bare rock, on a straight fast path; it wakes its tails as it passes the star and leaves for good, and the next one comes another way.
- **Black holes.** Some blue giants have a black hole circling them close, pulling a stream of gas off the star into a glowing disc; half of these throw out two jets along their axis. Far out between the stars, some black holes wander alone, and a few come in pairs circling each other. Fly near and the light bends round them: the stars behind twist round a black shadow, and the far side of the disc shows over and under it.
- **Pulsars and feeding stars.** At the heart of a supernova's remnant spins a pulsar, its two beams sweeping round many times a second and flashing each time one crosses you. Almost half of twin suns are a hot white dwarf feeding on its partner: a stream of gas falls off the big star, curves round and spirals into a disc round the dwarf, white at its heart and orange at its rim.
- **Ruins.** Rarely, someone was here before. About one plain sun in twelve has a ringworld round it, broken into arcs, its inner face still green and blue under cloud and its outer face dark but for a few lights; or a shell begun round the star and never finished, panels and bare struts with the star blazing through the gaps. Far out from some stars a row of nine beacons hangs on a thread of light, flashing one after another. Each has a name and a note when you reach it.
- **Star clusters are places.** Open clusters, a few dozen young blue stars born together some 10 to 30 light-years across, and globular clusters, old balls of thousands of gold stars thickening to a blazing core. From far off a globular is a soft glow; come closer and it breaks into stars that shift against each other as you move, and you can fly right through it.
- **Nebulae are places.** Clouds of gas some 50 to 140 light-years across hang where the galaxy is dense, most along its arms: glowing red and teal gas round the young blue stars born in it (its cells hold twice the stars), dust lit blue by a star, the small shell a dying star blew off round its white dwarf, dark clouds that hide the stars behind them, and the remnants of supernovae: ragged hollow shells of teal and pink filaments, the pulsar the star left flickering at the heart. Small Bok globules, knots of cold dust a few light-years across, black out the stars behind them. Some stars have a nebula of their own, named after them: a planetary nebula round a white dwarf (a ring, or two lobes from a bright waist), a Wolf-Rayet nebula of red clumps round a Wolf-Rayet star, blue-green near the star, and a thin round bubble blown by the wind of a blue supergiant; the star's card says so, and from inside one its glow wraps the sky. Each is drawn from the same noise wherever you see it from, so you can look at one from home, travel to it with `T`, and fly into it; a note tells you when you are inside.
- **The cosmic web is a real place too.** Galaxies sit one to a web cell (some 600,000 light-years) where a field over all of space is high: small threads inside great walls and threads some 40 million light-years apart, round voids where hardly anything is. Galaxies are spirals, ellipticals (in the knots) or irregular, and come in shapes: barred spirals with two arms from the ends of a bar of old stars, ring galaxies (a blue ring of young stars round a faint disc), smooth gold lenticulars with no arms or dust, dwarf ellipticals and dwarf irregulars a third the size, and, most often in the clusters, spirals caught up in a merger, with a second heart beside their own and two long tails flung out. Each has its own size, tilt, arms and tint, and a name; the label, the far map and the System tab say what shape it is. Home lies at the edge of a great void. Out between the galaxies the web itself glows faintly in the sky, worked out from the same field the galaxies are placed by: a lattice of threads, warmer where they knot, and the dark of the great voids. The knots are clusters of galaxies, filled with a violet haze of hot gas; fly into one and you are told its name. Travel to another galaxy takes seconds whatever the distance, slowing as it arrives where the whole galaxy fills the view.
- **Things happen in the sky.** Now and then the light of a supernova reaches you: a star tens or hundreds of light-years off flares brighter than everything round it, then yellows, reddens and fades over a few minutes; it is always a star that is a pulsar in its remnant now, so travel there and you find what the explosion left. A gamma-ray burst from a galaxy billions of light-years away flashes for a moment. And sometimes a star wanders too near the black hole at the heart of your galaxy and is torn apart, and the heart flares blue for two minutes. A note says what you are seeing, and the supernova and the flare can be picked and travelled to. They follow the clock and where you are, so everyone sees the same ones. Some great ellipticals in the clusters bend the light of a galaxy far behind them into blue arcs round themselves.
- **The far map** draws all of this from the same formulas: the real stars around, the galaxy as points spread by its density, the galaxies around as glows, and the great web as threads of light, built a little each frame so that opening the map never stalls.

## Not done yet

- **Performance on the target machine is not measured.** The scene was only run in an embedded browser on a slow graphics adapter while it was built. Run the benchmark below on your own hardware.
- **The round planet is a flat map that repeats, drawn as a sphere.** Straight lines close up correctly, but it has no poles, and a triangular route does not close the way it would on a real globe.
- **Little collision above the water.** The land, the suns, the moons and the water world are solid; islands, asteroids and the monolith are not.
- **The home sea is the only one with coral, sponges, the wreck and its own layout.** Other lakes and seas, on every planet, have sand, rock, kelp and fish, and the dive site at each planet's map origin has the home sea's layout in that planet's light and colours.
- **Plants, animals and villages are simple and exist only near you.** Trees, bushes, fungi, outcrops and buildings are drawn out to 1.4 km (beyond that the land only takes the colour of its woods), animals out to about 600 m. Single trees cast no shadows and you fly through everything. Animals hunt, flee, graze and rise and fall in number, but do not react to you, and walk through trees. Villages have houses and one great building but no people, roads or fields yet, and the home planet has no people at all; [ROADMAP.md](ROADMAP.md) says what comes next.
- **Rivers are valleys cut to sea level**, not water flowing downhill: no springs, no waterfalls, no real erosion.
- **Sky islands are the same set on every planet that has them**, in that planet's colours.
- **Seen from orbit a planet can differ from its ground near its poles**, because the flat map covers the sphere twice there.
- **Flying straight up or down from a planet** makes the view swing, since "up" is tied to the planet while you are near it.
- **Islands cast no shadows.** The shadow map is baked once and only covers the ocean.
- **No screenshots in this README yet.**

## Build it yourself

The readable source code is in the [`source`](source) folder. You need [Node.js](https://nodejs.org) 18 or newer:

```bash
cd source
npm install
npm run build
```

This writes a new `index.html` next to this README. `npm run build:readable` writes an unminified version instead.

`npm run build:dev` writes a separate `dev.html` with two extra tools: `Y` flies the camera along a 90-second path from the kelp up to space, and `B` runs that flight as a benchmark and reports frame and GPU times.

| File | What's inside |
|---|---|
| [`source/src/world.js`](source/src/world.js) | The world layout. The ocean comes first; the islands, the belt and the monolith are in the block marked *the sky*, and `meshIsland` and `meshCrystal` build their shapes |
| [`source/src/shaders.js`](source/src/shaders.js) | The look (WGSL shader code). The air and haze are near the top of the shared scene code; the sky, the giant and the sea seen from above are in `W_SURF`; the nebula is `W_NEB`; the mist is in `W_RAYS` |
| [`source/src/space.js`](source/src/space.js) | The universe: star systems and their bodies, orbits, water and volcanism per planet, which planet the camera belongs to, flight through space, rain, geysers and lake fish around the camera, the label |
| [`source/src/life.js`](source/src/life.js) | The catalogue of possible life and minerals, each planet's share of it, the survey |
| [`source/src/main.js`](source/src/main.js) | The renderer, the camera, the controls, the ten viewpoints and the camera path |
| [`source/src/audio.js`](source/src/audio.js) | The soundscape |
| [`source/src/quality.js`](source/src/quality.js) | The detail levels |
| [`source/src/math.js`](source/src/math.js) | Noise, random numbers and mesh-building helpers |
| [`source/src/dev.js`](source/src/dev.js) | Development tools (fly-through and benchmark), only in `dev.html` |
| [`source/template.html`](source/template.html) | The page around the scene |

Some easy first tweaks:

- **Sky colours:** `hazeC` in `shaders.js` (pink horizon, blue overhead)
- **Nebula colours:** the four `c +=` lines in `W_NEB`
- **Where the islands are:** `ISLES` in `world.js` (x, height, z, size, shape)
- **The home system:** the `addBody` lines in `fillSystem` in `space.js` (place, radius, kind, seed, palette, ring, relief, sea level)
- **What worlds are made of:** the `PALS` table in `shaders.js`
- **Crystal colours:** the `cc` lines under *crystal* in `W_SOLID`

[`prompt.txt`](prompt.txt) is the brief this project was built from, rewritten from Abyssal Garden's. [`ROADMAP.md`](ROADMAP.md) is what comes next: more of the peoples, a chronicle, then the galaxy, the cosmic web and wormholes.

## License

[MIT](LICENSE): free to use, change and share. The licence and copyright notice are Abyssal Garden's and stay with the code.
