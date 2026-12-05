# Universe catalogue: the brief

The design brief for widening what can be found in Magic Cosmos, kept as it was given (pictures left out). What has been built from it so far is tracked in [CATALOGUE-STATUS.md](CATALOGUE-STATUS.md).

---

Your current catalogue has a good foundation, but there is enormous room to expand it. If your objective is to make space exploration feel like exploring a genuinely diverse universe, I'd recommend expanding beyond the conventional Star → Planet → Moon structure.

The real universe has several layers of diversity: stellar evolution, planetary composition, orbital configurations, interstellar phenomena, galactic morphology, compact objects, and large-scale cosmic structures.

I'd aim for **100–150 discoverable celestial object variants**, without necessarily making every variant a completely independent procedural generation system.

Below is a proposed expansion, prioritizing scientific plausibility while leaving room for exotic discoveries.

# **1. Stars and stellar objects**

Your existing five categories are a good start, but stellar diversity is particularly underrepresented.

| New kind        | Description                                               |
| --------------- | --------------------------------------------------------- |
| Red dwarf       | Small, cool, extremely common star                        |
| Orange dwarf    | K-type star, between red dwarf and Sun                    |
| Yellow dwarf    | Sun-like star                                             |
| White star      | Hotter, more luminous main-sequence star                  |
| Blue giant      | Massive, hot, short-lived star                            |
| Blue supergiant | Extremely luminous massive star                           |
| Red supergiant  | Enormous, cool star near the end of its life              |
| Red hypergiant  | Extremely massive and unstable star                       |
| Blue hypergiant | Exceptionally luminous massive star                       |
| Wolf-Rayet      | Hot star shedding enormous amounts of material            |
| Brown dwarf     | Substellar object, incapable of sustained hydrogen fusion |
| Protostar       | Star still forming inside a gas cloud                     |
| T Tauri star    | Young, active, developing star                            |
| Herbig Ae/Be    | Intermediate-mass young stellar object                    |
| Carbon star     | Star with carbon-rich atmospheric chemistry               |
| Variable star   | Star with changing brightness                             |
| Cepheid         | Pulsating star with periodic brightness variations        |
| Mira variable   | Long-period pulsating red giant                           |
| Flare star      | Star with powerful magnetic eruptions                     |
| Subdwarf        | Underluminous star for its spectral class                 |

**Additional stellar remnants:**

| Kind               | Description                                                |
| ------------------ | ---------------------------------------------------------- |
| White dwarf        | Dense remnant of a low/intermediate-mass star              |
| Black dwarf        | Hypothetical cooled white dwarf                            |
| Neutron star       | Extremely dense stellar remnant                            |
| Pulsar             | Rapidly rotating neutron star emitting periodic beams      |
| Magnetar           | Neutron star with an extraordinarily strong magnetic field |
| Quark star         | Hypothetical exotic compact star                           |
| Stellar black hole | Black hole formed through stellar collapse                 |

A distinction worth implementing: pulsars and magnetars are types of neutron stars, while white dwarfs and stellar black holes are different evolutionary outcomes. You can still represent them as distinct procedural object types.

# **2. Planets and worlds**

Your six planet types are mostly visual/environmental classifications. I'd introduce a second classification based on physical composition.

### **Terrestrial and solid worlds**

| Kind                 | Description                                                     |
| -------------------- | --------------------------------------------------------------- |
| Rocky world          | Earth-like rocky planet                                         |
| Super-Earth          | Larger terrestrial planet                                       |
| Mega-Earth           | Extremely massive terrestrial planet                            |
| Ocean world          | Global ocean covering much of its surface                       |
| Ice world            | Frozen surface and potentially subsurface ocean                 |
| Desert world         | Extremely dry, sandy or rocky                                   |
| Lava world           | Molten surface and extreme temperatures                         |
| Magma ocean world    | Surface dominated by molten rock                                |
| Volcanic world       | Exceptionally active volcanism                                  |
| Carbon world         | Potentially carbon-rich interior and surface                    |
| Iron world           | Unusually iron-rich composition                                 |
| Sulfur world         | Sulfur-dominated surface environments                           |
| Tidally locked world | Permanent day and night hemispheres                             |
| Eyeball planet       | Tidally locked ocean world with a liquid region facing its star |
| Chthonian planet     | Stripped planetary remnant of a former gas giant                |

### **Giant planets**

| Kind          | Description                                    |
| ------------- | ---------------------------------------------- |
| Gas giant     | Hydrogen/helium-dominated giant                |
| Ice giant     | Neptune-like world                             |
| Hot Jupiter   | Gas giant orbiting extremely close to its star |
| Hot Neptune   | Neptune-sized world in a very hot orbit        |
| Warm Jupiter  | Giant planet at intermediate orbital distances |
| Cold Jupiter  | Distant gas giant                              |
| Puffy planet  | Extremely low-density inflated gas giant       |
| Super-puff    | Exceptionally low-density planet               |
| Helium planet | Hypothetical helium-dominated atmosphere       |
| Sub-Neptune   | Planet between Earth and Neptune in size       |

### **More unusual worlds**

- **Diamond planet:** Hypothetical carbon-rich planetary composition.
- **Hycean world:** Hypothetical ocean-covered world with a hydrogen-rich atmosphere.
- **Subsurface ocean world:** Frozen exterior with a liquid ocean beneath.
- **Circumbinary planet:** Planet orbiting two stars.
- **Circumstellar planet:** Planet orbiting one component of a multiple-star system.
- **Rogue planet:** Planet without a host star.
- **Captured planet:** World gravitationally captured by another system.

You can also create visual modifiers that aren't separate planet classes:

- Rings.
- Multiple moons.
- Giant impact scars.
- Global storms.
- Planetary auroras.
- Massive canyons.
- Artificial-looking structures (if your game includes speculative discoveries).
- Extreme atmospheric colors.
- Global cloud coverage.

This is a particularly useful way to increase variety without multiplying your procedural generation code.

# **3. Moons and satellites**

I'd expand moons considerably. They're some of the most visually interesting environments in our Solar System.

| Kind                | Description                                |
| ------------------- | ------------------------------------------ |
| Rocky moon          | Solid rocky satellite                      |
| Icy moon            | Frozen surface                             |
| Ocean moon          | Subsurface liquid ocean                    |
| Volcanic moon       | Active volcanic surface                    |
| Cryovolcanic moon   | Eruptions of water, ice or other volatiles |
| Captured moon       | Captured asteroid-like satellite           |
| Irregular moon      | Unusual orbit and shape                    |
| Tidally locked moon | Same hemisphere always faces its planet    |
| Ring shepherd moon  | Helps maintain planetary ring structure    |
| Binary moon         | Two orbiting bodies of comparable size     |

Interesting real-world inspirations:

- Io — volcanic.
- Europa — subsurface ocean.
- Enceladus — icy with water geysers.
- Titan — methane lakes and dense atmosphere.
- Triton — retrograde orbit and cryovolcanism.
- Phobos — small, irregular satellite.

Also consider **submoons** (moons orbiting other moons). They are theoretically interesting but not confirmed natural examples.

# **4. Asteroids, comets and minor bodies**

This is one of the biggest missing categories in your current catalogue.

| Kind                   | Description                                                    |
| ---------------------- | -------------------------------------------------------------- |
| Asteroid               | Rocky minor body                                               |
| Carbonaceous asteroid  | Carbon-rich asteroid                                           |
| Metallic asteroid      | Iron/nickel-rich asteroid                                      |
| Silicate asteroid      | Rocky silicate composition                                     |
| Binary asteroid        | Two gravitationally bound asteroids                            |
| Contact binary         | Two lobes physically touching                                  |
| Rubble pile            | Loose collection of gravitationally bound material             |
| Trojan asteroid        | Shares an orbit near a gravitational equilibrium point         |
| Centaur                | Small body orbiting between giant planets                      |
| Trans-Neptunian object | Object beyond Neptune                                          |
| Kuiper Belt object     | Icy body in the Kuiper Belt                                    |
| Scattered disk object  | Distant, eccentric orbit                                       |
| Oort Cloud object      | Extremely distant icy body                                     |
| Dwarf planet           | Object massive enough to be rounded but not to clear its orbit |
| Comet                  | Icy body producing a coma and tail                             |
| Sungrazing comet       | Passes extremely close to its star                             |
| Interstellar object    | Object passing through a system from interstellar space        |
| Meteoroid              | Small rocky or metallic body                                   |
| Meteor                 | Visible atmospheric phenomenon                                 |
| Meteorite              | Material surviving atmospheric passage                         |

**Special discoveries:**

- Asteroid belts.
- Dense debris fields.
- Comet swarms.
- Planetary debris disks.
- Impact ejecta clouds.
- Collisional families.
- Interstellar visitors.

# **5. Nebulae and interstellar phenomena**

Your seven types are a good starting point. I'd expand them with more specific nebula classifications and stellar environments.

| Kind                    | Description                                          |
| ----------------------- | ---------------------------------------------------- |
| H II region             | Ionized hydrogen region surrounding young stars      |
| Molecular cloud         | Dense cold gas and dust                              |
| Giant molecular cloud   | Enormous star-forming gas complex                    |
| Bok globule             | Small, dense dark cloud                              |
| Dark nebula             | Dust obscuring background light                      |
| Reflection nebula       | Dust reflecting nearby starlight                     |
| Emission nebula         | Gas glowing from ionization                          |
| Planetary nebula        | Expanding shell around an evolved star               |
| Protoplanetary nebula   | Transitional stage before planetary nebula           |
| Supernova remnant       | Expanding material from a stellar explosion          |
| Wolf-Rayet nebula       | Material expelled by a massive star                  |
| Bipolar nebula          | Two opposing lobes                                   |
| Bubble nebula           | Expanding gas shell                                  |
| Superbubble             | Huge cavity produced by stellar winds and supernovae |
| Dark molecular cloud    | Dense starless or low-light region                   |
| Interstellar dust cloud | Diffuse cosmic dust                                  |

Other interesting phenomena:

- Herbig-Haro objects.
- Stellar jets.
- Bow shocks.
- Interstellar shockwaves.
- Protostellar disks.
- Accretion disks.
- Dust lanes.
- Star-forming regions.

# **6. Galaxies**

This is another area where you can substantially increase diversity.

Your three existing types are broad morphological categories. I'd expand them as follows.

| Kind                          | Description                                                  |
| ----------------------------- | ------------------------------------------------------------ |
| Grand-design spiral           | Prominent, organized spiral arms                             |
| Multi-arm spiral              | Numerous smaller spiral arms                                 |
| Flocculent spiral             | Patchy, fragmented spiral structure                          |
| Barred spiral                 | Central stellar bar with spiral arms                         |
| Unbarred spiral               | No prominent central bar                                     |
| Elliptical                    | Smooth, rounded or elongated structure                       |
| Dwarf elliptical              | Small elliptical galaxy                                      |
| Dwarf spheroidal              | Faint, low-density galaxy                                    |
| Lenticular                    | Disk galaxy with a central bulge but little spiral structure |
| Irregular                     | No defined symmetrical morphology                            |
| Ring galaxy                   | Prominent ring-shaped structure                              |
| Polar-ring galaxy             | Ring orbiting perpendicular to the main galaxy               |
| Peculiar galaxy               | Unusual or distorted structure                               |
| Interacting galaxy            | Galaxy undergoing gravitational interaction                  |
| Merging galaxy                | Two or more galaxies merging                                 |
| Starburst galaxy              | Exceptionally intense star formation                         |
| Ultra-diffuse galaxy          | Extremely faint, extended galaxy                             |
| Compact elliptical            | Small but dense elliptical galaxy                            |
| Low-surface-brightness galaxy | Very faint diffuse galaxy                                    |
| Active galaxy                 | Galaxy with an energetic central region                      |

**Especially interesting procedural possibilities:**

- Galaxies with two nuclei.
- Galaxies with tidal tails.
- Galaxies with warped disks.
- Galaxies with giant stellar streams.
- Galaxies with unusually bright central regions.
- Galaxies with satellite galaxies.
- Galaxies with enormous dust lanes.

These can be generated as morphological modifiers rather than entirely independent classes.

# **7. Black holes and exotic compact objects**

Your current black hole implementation is particularly restrictive: one supermassive black hole at the centre of each galaxy.

Black holes can be much more diverse.

| Kind                         | Description                                                     |
| ---------------------------- | --------------------------------------------------------------- |
| Stellar black hole           | Formed from stellar collapse                                    |
| Intermediate-mass black hole | Between stellar and supermassive scales                         |
| Supermassive black hole      | Millions or billions of solar masses                            |
| Primordial black hole        | Hypothetical black hole formed in the early universe            |
| Binary black hole            | Two orbiting black holes                                        |
| Wandering black hole         | Black hole not located at a galactic centre                     |
| Recoiling black hole         | Black hole displaced by gravitational-wave recoil               |
| Active black hole            | Accreting material and potentially producing powerful emissions |

**Black hole phenomena:**

- Accretion disks.
- Relativistic jets.
- Event horizons.
- Gravitational lensing.
- Tidal disruption events.
- Binary mergers.
- Hawking radiation (theoretical).
- Photon rings.

For visual exploration, an accreting black hole with a bright disk and relativistic jets can be dramatically different from an isolated, nearly invisible black hole.

Also worth considering:

- Neutron star binaries.
- Neutron star mergers.
- Black hole–neutron star binaries.
- X-ray binaries.
- White dwarf binaries.

# **8. Galaxies at larger scales**

You already have galaxy clusters. I'd expand the hierarchy beyond them.

| Kind                | Description                                            |
| ------------------- | ------------------------------------------------------ |
| Galaxy group        | Small gravitationally bound collection of galaxies     |
| Galaxy cluster      | Large collection of galaxies                           |
| Rich galaxy cluster | Particularly dense galaxy cluster                      |
| Fossil group        | Group dominated by one enormous central galaxy         |
| Supercluster        | Large association of galaxy groups and clusters        |
| Filament            | Long structure connecting galaxy concentrations        |
| Cosmic wall         | Large sheet-like cosmic structure                      |
| Cosmic void         | Enormous region with relatively few galaxies           |
| Great attractor     | Region associated with large-scale gravitational flows |
| Cosmic web          | Network of filaments, nodes and voids                  |

These structures could make your universe feel substantially larger than a collection of isolated galaxies.

# **9. Exotic phenomena and anomalies**

This is where I'd introduce the most memorable discoveries.

Not everything needs to be a celestial body. Some discoveries should be events, anomalies, or environmental phenomena.

| Phenomenon                   | Description                                            |
| ---------------------------- | ------------------------------------------------------ |
| Gamma-ray burst              | Extremely energetic cosmic explosion                   |
| Fast radio burst             | Brief, powerful radio emission                         |
| Magnetar flare               | Intense magnetic eruption                              |
| Supernova                    | Stellar explosion                                      |
| Kilonova                     | Explosion associated with compact-object mergers       |
| Hypernova                    | Extremely energetic stellar explosion                  |
| Tidal disruption event       | Star disrupted by a black hole                         |
| Gravitational lens           | Light distorted by massive objects                     |
| Einstein ring                | Ring-like gravitational lensing effect                 |
| Gravitational wave source    | Compact objects emitting gravitational waves           |
| Cosmic ray source            | Region producing high-energy particles                 |
| Relativistic jet             | Narrow high-speed outflow                              |
| Cosmic microwave background  | Relic radiation from the early universe                |
| Dark matter halo             | Invisible gravitational structure                      |
| Dark energy dominated region | Cosmological expansion context, not a localized object |
| Cosmic string                | Hypothetical topological defect                        |
| Wormhole                     | Hypothetical spacetime shortcut                        |
| White hole                   | Hypothetical time-reversed black hole                  |
| Naked singularity            | Hypothetical exposed singularity                       |
| False vacuum bubble          | Speculative cosmological phenomenon                    |

I'd separate the scientifically established phenomena from speculative ones in your procedural generation system.

# **10. Suggested expanded taxonomy**

Rather than treating everything as one flat list, I'd organize your game around these categories.

# **Universe catalogue**

Suggested content architecture · 10 major families

## **01**

**Stars & Stellar Remnants**

Main-sequence stars, giants, dwarfs, protostars, neutron stars, black holes

25+

## **02**

**Planets & Worlds**

Terrestrial, gas giants, ice giants, exotic atmospheres, rogue worlds

25+

## **03**

**Moons & Satellites**

Rocky, icy, oceanic, volcanic, captured and irregular moons

10+

## **04**

**Minor Bodies**

Asteroids, comets, dwarf planets, debris, interstellar visitors

15+

## **05**

**Nebulae & Interstellar Clouds**

Emission, reflection, dark, planetary, molecular clouds and remnants

15+

## **06**

**Star Clusters**

Open, globular, embedded and moving groups

5+

## **07**

**Galaxies**

Spiral, elliptical, lenticular, irregular, peculiar and interacting

20+

## **08**

**Black Holes & Compact Objects**

Stellar, intermediate, supermassive, binaries, neutron stars

10+

## **09**

**Cosmic Structures**

Galaxy groups, clusters, superclusters, filaments and voids

8+

## **10**

**Cosmic Phenomena & Anomalies**

Bursts, lensing, gravitational waves and hypothetical phenomena

20+

# **11. An important recommendation: separate object types from modifiers**

One of the biggest architectural decisions I'd make is to avoid implementing every possible combination as a separate object.

For example, instead of having:

- Blue ringed gas giant.
- Red ringed gas giant.
- Ice ringed gas giant.
- Violet ringed gas giant.
- Blue volcanic moon.
- Red volcanic moon.

Create a modular generation system.

**Example: Procedural celestial body**

**BASE CLASS**

# **Gas Giant**

Defines physical composition and general characteristics.

**ENVIRONMENT**

**Hot / Cold / Temperate**

Defines temperature, atmosphere and surface appearance.

**MODIFIERS**

**Rings / Storms / Auroras / Moons**

Adds distinctive visual and gameplay features.

**RARE PHENOMENA**

**Atmospheric anomalies / Extreme radiation / Unusual orbital resonance**

Creates unique discoveries and exploration rewards.

Generated result

## **Ancient storm giant**

A cold gas giant with extensive rings, persistent atmospheric storms and several moons.

This approach gives you potentially thousands of visual combinations without requiring thousands of handcrafted assets.

# **12. What I'd prioritize for your game**

If I were developing this catalogue, I'd prioritize content in three layers:

| Priority    | Content                                                                                                    | Reason                                   |
| ----------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Essential   | Asteroids, dwarf planets, red dwarfs, brown dwarfs, gas giants, ice giants, terrestrial subclasses         | Makes ordinary exploration feel complete |
| High        | Neutron stars, magnetars, Wolf-Rayet stars, planetary nebulae, galaxy subtypes, binary systems             | Adds significant diversity               |
| Exotic      | Rogue planets, interstellar objects, black hole binaries, pulsars, gamma-ray bursts, gravitational lensing | Creates memorable discoveries            |
| Speculative | Wormholes, white holes, cosmic strings, exotic compact objects                                             | Adds rare endgame content                |

**One final idea: introduce celestial events as discoverable content, not just celestial objects.**

Imagine entering a star system and discovering that its central star is undergoing a massive flare, a comet is approaching its sun, two neutron stars are orbiting each other, or a distant supernova is illuminating an entire nebula.

That distinction is important: your universe shouldn't only contain different things. It should also have things *happening*.

This will make exploration feel much closer to observing a living universe rather than browsing a collection of procedural 3D models.
