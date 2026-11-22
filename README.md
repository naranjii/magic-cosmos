# Magic Cosmos

**Start on the sea bed, swim up through the surface, and keep going until you are in space.**

**Then turn around and look at the small round planet you came from, or fly all the way around it.**

**Then pick a star and go there.** Every bright steady point in the sky is a sun with planets of its own, and you can land on them and dive into their seas.

One continuous world in your browser: a kelp forest under water, floating islands in a pink and blue sky, a band of glowing mist, and above it an asteroid belt turning around a crystal monolith under a ringed giant.
All of it is made by code: no images, no 3D models, no sound files. The whole world fits in **one 137 KB HTML file**.

Magic Cosmos is built on [Abyssal Garden](https://github.com/Noniv/abyssal-garden) by Maksymilian Dendura, which supplies the renderer and the whole underwater world. This project adds everything above the surface.

## Try it

1. Open [`index.html`](index.html) in **Chrome** or **Edge** on a desktop computer.
2. Wait while the world is built, then press **Dive in**.
3. Swim around, then hold `E` to rise. Keep holding it.

Nothing to install, and it works offline. It needs a browser with **WebGPU**. If you see *"This scene needs WebGPU"*, update your browser or switch to Chrome / Edge.

## The way up

| Height | What's there |
|---|---|
| Below the surface | The Abyssal Garden ocean, unchanged: kelp forests, light rays, a sunken ship, a stone whale tail, manta rays, a purple grotto |
| The surface | You can swim straight through it. Water runs off the lens, and from above the sea is dark and mirrors the sky. The reef shows as a ring around where you came up |
| Up to about 350 m | Floating islands with meadows, glowing flowers, fireflies and crystals on top and vines hanging underneath. Loose rocks drift around them; sky rays and glowing wisps circle |
| About 250 to 480 m | A band of violet and teal mist to fly through |
| Around the sea | Land: a flat shore at the reef, then meadows, hills, snow-capped mountains and other lakes. It goes all the way around the planet and is generated as you fly |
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
| Faster | Hold `Shift` |
| Jump to a viewpoint | `1` to `6` in the ocean, `7` `8` `9` `0` above it (first island, among the islands, the belt, the water world) |
| Menu | `Esc` releases the mouse and opens the menu; **Resume** takes you back |
| Sound on / off | `M` (sound starts when you dive in) |
| Performance stats | `H` |
| Detail level | **Low**, **Medium** or **High** in the menu (reloads the page) |

You move faster the higher you are: 7 m/s in the water (26 with `Shift`), six times that above the islands. From 1.4 km up your speed is set by how far the nearest surface is, so the emptier it gets the faster you go, up to 8000 km a second between stars, and you slow down again as you arrive. A neighbouring star is about half a minute away with `Shift` held, and about as long again to slow down into its system.

**A label at the bottom of the screen names what is ahead of you and how far it is.** Reachable suns are the steady points of light; the background stars twinkle.

**The planet is 8 km in radius, 50 km around.** Fly straight in any direction and you come back to the sea you started from. The sun, the stars and the other bodies stay where they are in space, so half of the planet is in the dark.

Under water the seabed, cliffs and arches are solid. Above it the land and the celestial bodies are solid, but you can fly through islands, asteroids and the monolith.

**On a touchscreen:** hold one finger down to move forward and slide it to steer. Put a second finger down to go faster. (Touch support is experimental, as in the original.)

## What is new, and how it works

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

## Not done yet

- **Performance on the target machine is not measured.** The scene was only run in an embedded browser on a slow graphics adapter while it was built. Run the benchmark below on your own hardware.
- **The round planet is a flat map that repeats, drawn as a sphere.** Straight lines close up correctly, but it has no poles, and a triangular route does not close the way it would on a real globe.
- **Little collision above the water.** The land, the suns, the moons and the water world are solid; islands, asteroids and the monolith are not.
- **The seas of other planets share one layout.** Only the light, the water and the colours of plants and corals differ.
- **Other planets are bare.** Islands, mist, the asteroid belt and the aurora are only over the home sea; there are no trees or rocks on any land.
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

`npm run build:dev` writes a separate `dev.html` with two extra tools: `F` flies the camera along a 90-second path from the kelp up to space, and `B` runs that flight as a benchmark and reports frame and GPU times.

| File | What's inside |
|---|---|
| [`source/src/world.js`](source/src/world.js) | The world layout. The ocean comes first; the islands, the belt and the monolith are in the block marked *the sky*, and `meshIsland` and `meshCrystal` build their shapes |
| [`source/src/shaders.js`](source/src/shaders.js) | The look (WGSL shader code). The air and haze are near the top of the shared scene code; the sky, the giant and the sea seen from above are in `W_SURF`; the nebula is `W_NEB`; the mist is in `W_RAYS` |
| [`source/src/space.js`](source/src/space.js) | The universe: star systems and their bodies, orbits, which planet the camera belongs to, flight through space, the label |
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

[`prompt.txt`](prompt.txt) is the brief this project was built from, rewritten from Abyssal Garden's.

## License

[MIT](LICENSE): free to use, change and share. The licence and copyright notice are Abyssal Garden's and stay with the code.
