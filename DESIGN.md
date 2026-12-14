# suffsyed.com: design and implementation notes

> Getting started, editing, CI and performance live in [README.md](README.md). This file is the
> detailed design record: layout contracts, motion budgets, the reading model, the parked
> playground and the test suites behind each. It is intentionally exhaustive.


A static, illustrated journal by Suff Syed: twenty complete essays, five editorial
preoccupations, twenty-two photographs, and an optional local reading lens.
Python builds plain HTML, CSS, SVG and small JavaScript modules. GitHub Pages
serves `main` / `docs`; there is no application server, tracking, model API or
runtime dependency on Squarespace.

## Current direction: constant papers, an environment per essay

The three research papers remain the constant foreground; only the environment
beneath them changes. Each environment is its own place in its own medium and
expresses its essay rather than diagramming it. The two approved environments
stay as they are; the other three are rebuilt only from references the author
supplies. None claims to be a real product, transcript, model or measurement.

- **Flow / five live sessions** (Cowork, `terminal`, approved): five tabs, each
  its own Claude Code session in its own PTY. The terminal on the left stays the
  source of truth; Flow's cards on the right translate the same stream a beat
  later. Phones keep the active tab strip and the live prompt line.
- **Two inks on one water** (Qubit Teams, `suminagashi`, approved): a full-bleed
  WebGL2 marbling tray. Vision (sage) and Reality (vermilion) brushes alternate
  on the same water and press their rings into one another; a kept pair is
  joined by a shared form, the rest are combed out into fans. The shader walks
  each pixel back through every later touch, so threads stay a pixel fine and
  bead as they thin. Lifting a resting sheet pulls a print of the ink beneath it.
- **The selection chain** (AI Slop, `network`): a large neural network drawn as
  a printed construction diagram, after the author's PP Altera type-specimen
  posters: cyan stock, black ink, a ballpoint-blue pen and one vermilion core.
  Every token is one pick from 50,257. A front sweeps the layers, near rivals
  fall away at the top-p cut and the unsaid tail is turned away. Drafts stay on
  the page, struck or kept; each miss travels back around the papers to the
  person, who changes two inputs, until one line is worth keeping.
- **Studio of one** (Future Designers, `typewriter`): a clean, retro portable
  typewriter in soft slate at the foot of an apricot desk, the one warm room
  among cool ones, raymarched in one WebGL2 pass under a single broad softbox:
  wide penumbras, dim highlights and no glints. Once the room has settled it
  types a letter in the essay's own words, key by key: each page opens in red
  from the two-colour ribbon, typebars swing up to strike, the carriage escapes
  a step at a time and the return lever throws it back a line. On short windows
  the machine shrinks, so a finished page of the letter, standing clear of the
  bail, never rises out of the stage.
- **Below the waterline** (Surface/Substrate, `waterline`): a faceted iceberg in
  a calm, deep blue sea, seen over and under the surface. The horizon sits high,
  so three quarters of the berg hang in the water, as they would: its tip crisp
  and snow-shelved in an ivory sky, its bulk worn into scallops below, dappled by
  caustics and fading into blue under shafts of light and drifting marine snow.
  The berg is carved once per view into four images, and each frame lays the
  moving sea over them. Two schools and a pair of belugas cross near and far,
  each crossing a new way: edge to edge, down from the waterline or away from the
  glass. Fish beat their tails only as fast as they swim, the wave running back
  from a still head; the belugas hold their bodies stiff and beat only their
  broad flukes. The sea runs on beneath the toolbar (on the archive, while its
  stage is pinned), whose type, with the archive's introduction, takes the sky's
  light, held in a halo of deep water, and turns back to the room's ink as the
  sea fades.

The three papers (the cover in front, the diagram and notes behind it) are
arranged differently for each essay. The arrangement is part of each
environment's manifest `layout`, chosen for what the environment means, and
phones (700px and below) use a separately composed `layout.mobile` that echoes
it. Beside the terminal, a process that reads left to right, Cowork's sheets
rest on the right as its artifact (`anchorX` .76): a dossier leaning a little to
the right, the diagram and notes showing their index-tab headers (`02 /
DIAGRAM`, `03 / NOTES`) above the cover, and the terminal drops Flow's column so
only the sessions remain. Beside the berg (`anchorX` .77) the cover sits highest
and the diagram and notes step down beneath it like strata, over open water.
Above the typewriter, which stands at the lower left,
they lie as a loose pile on the right (`anchorX` .77): the notes tilted above the
cover, the diagram slanting out to its right. In the suminagashi they open into
a wide triptych at the centre (`anchorX` .5), the passage and diagram turned out
either side of the cover, so Vision and Reality keep open water on both sides;
phones close it into a narrow V. Inside the network they are dealt as a hand at
the centre, in the hidden layers between the inputs and the decision; in wider
windows the chain keeps its wide composition because `plan()` can still reserve
a sheet's width either side of the hand, and otherwise it lays the inputs above
and the decision below.

Each sheet is printed on its own very light craft stock, in a different
combination for every essay: cream yellow, beige, blush pink and sage green
(the palette's `coverPaper`, `diagramPaper` and `notesPaper`). The print lays
faint, seeded fibres and flecks through the stock (`craft()` in
`site/paper-prints.js`) and multiplies the diagram's line work into it, so its
pale ground takes the paper's colour (`inked()`); the original art is drawn
over the stock untouched. `tools/showcase.py` requires every stock to keep at
least 9:1 contrast with the prints' dark ink.

The three sheets are sized together, and the whole arrangement grows until one
edge meets the room, up to 560px times `paperScale` (1.1 for Cowork and the
suminagashi, otherwise 1). The room is the window's sides, `roomTop` below the
top of the environment (60px by default, so the notes clear the terminal's tab
rule) and `roomBottom` above the toolbar (12px by default). All but the network
let the sheets rise 12px above the environment (`roomTop` -12), and Cowork's may
run 64px past the bottom of it (`roomBottom` -64), so its papers overlap the
terminal and the toolbar band a little. Covers are 520–553px wide at 1440×1000
and 315–342px at 390×844. Without the script
the sheets keep a fixed fan that stays inside the window. A released sheet's resting
point is clamped to the visible window (`keep()`), so a thrown sheet always
stays reachable; a held sheet no longer scrolls the page at its edge, because
scrolling now changes essays. On a phone the sheets fill most of the screen, so
a finger on one is usually scrolling: the grips leave upright pans to the
browser (`touch-action: pan-y pinch-zoom`), a touch takes its sheet only once it
sets off sideways (more than 10px, then it may go anywhere), and a tap brings the
sheet to the front. The mouse lifts a sheet at once, as before. A considered alternative, one focused sheet with
the others reduced to a stack of tabs, was set aside because it hides the
diagram and passage behind a mode.

The home masthead stays fixed at the top of the window: the introduction on the
left, the signature at the centre, and Future (Memo) and About (Me) on the
right. It wears the room's colours, changing with each essay over .9s, and
returns to the page's ground once the reader scrolls past the study (.25s); a
reload restored past the study paints it there at once, without the fade.
Phones keep a 96px band with the links either side of the signature and the
introduction below. Every other page keeps its natural-flow masthead.

The showcase arrives in layers. On load the room comes first: the environment
appears alone, and 650ms later the three sheets are dealt onto it from below,
notes, diagram, then the cover, each laid down with a little bend. Every room
receives its sheets the same way, appearing on it rather than out of it; under
reduced motion the sheets simply rest. Nothing is dealt to a page out of sight: a room opened in a background tab holds
its sheets until it is first seen, waits 650ms as on arrival, then deals them.
Nor are sheets flown to a desk the reader has already scrolled past, as after a
jump to the postcard or Back from the glen: they are laid straight down there.
Flights keep the rooms' clock, which stands still while the page is hidden, so a
sheet caught in the air resumes where it was, in step with its room.
Scrolling then moves through the essays rather than past them. The study grows
one segment of about 70svh per essay while the stage stays pinned at the top of
the window, beneath the fixed masthead. Crossing into a segment triggers
a transition rather than scrubbing one: the top sheet leaves first and all three
are swept off the way the page is travelling while the room dims, the next
environment and palette arrive alone, and 300ms later the sheets are dealt back
from the side the reader is heading towards (below going forward, above going
back). The conductor (`data-paper-phase`: `away`, `wait`, `in`, `rest`, `out`)
always moves one step towards the latest requested essay, so a fling across
several segments is one transition to where the reader stops. The count, ← and
→ jump to segment anchors, so scroll position and essay always agree, and an
`?essay=` deep link lands on its segment. Back and reload return the reader to
their own place, kept in session storage under the history entry (or, without
the Navigation API, its address): before the script runs the study is one
screen, so the browser's own restoration would clamp it, and Safari can return
without history state. A window resized since opens the essay's segment
instead. Reduced motion swaps essays with no flights. Below 610px of viewport
height there are no segments; the stage is one ordinary screen and only the
count and arrows change essays. A notice (the flat preview, or an environment
that could not load) rests just above the toolbar and travels with it; on the
archive, whose study still carries the introduction, it takes the
introduction's place while it shows. Shadows and the flat
fallback move by transform alone, so dealing and sweeping register no layout
shift. Sheets being swept or dealt pass over the toolbar rather than under its
type; at rest they never meet it, and a visible keyboard focus keeps the
toolbar on top.

The toolbar is only **1 of 5** and **Read the essay**. The count is the next
button: it advances to the next essay, and its arrow appears on hover or focus.
With focus on the page or the toolbar, ← and → change essays; Escape gathers
the papers from there or from a focused sheet, whose arrows still move it.
Previous, reset and browse controls are gone.

`site/live-environment.js` is the shared engine. It runs two kinds of program on
a seeded, pausable virtual clock. Composed programs (`terminal`) build DOM
through `textContent` and advance generator threads on `setTimeout`. Painted
programs (`suminagashi`, `typewriter` and `waterline` on WebGL2, `network` on a
2D canvas) own one full-bleed `canvas.live-canvas` and draw through
`stage.frame(fn)` on `requestAnimationFrame`. `stage.size()` caps the pixel ratio
at 1.5 and `stage.geometry()` reports where the papers rest, so painted marks can
work around them; every painted program lowers its resolution on slow frames,
and lifting a sheet sends a `lift` signal. Hidden tabs, `pagehide`, print and scrolling the stage away pause every program
(`data-live-paused`). Each version-4 manifest names one of those five kinds and
a `program.js`: a dependency-free default export of at most 32 KB. Imports,
`fetch`, `eval`, `new Function` and `innerHTML` fail the build.

Reduced motion renders a deterministic snapshot (seed 7) that runs to the first
moment a program marks as telling with `rest()`, then stops: nothing types,
blinks or fades, and painted programs repaint only on resize
(`data-live-reduced`). Forced colors, a program that fails to load or start, and,
for the suminagashi, the typewriter and the waterline, a browser without WebGL2
leave the static numbered key-concept list instead (`data-environment-renderer="static"`).
Print omits the decorative layer, never the papers. The layer is absolutely
positioned, `aria-hidden`, non-interactive and cannot intercept paper dragging;
source-linked concepts stay in the keyboard-accessible notes panel, and native
paper fallbacks remain available without JavaScript or WebGL. Papers, original
art, diagrams, passages, the signature and lighting are unchanged.

Home and archive preload the engine and Cowork's program; the others load when
their essay is selected. `test_showcase.py` validates the manifests and program
safety, and `test_site.py` checks the decorative home markup and exact preloads.
`test_gallery_entrance.py` checks, for every essay, that the environment is
composed or painted, advances and visibly moves while the resting papers draw
nothing, pauses offscreen and resumes, and holds one unmoving reduced-motion
frame. It checks the layered arrival (room first, sheets dealt after), that
segments sweep and deal by scroll direction, and that a fling is one
transition. It also covers print, forced colors, no JavaScript, an unavailable
module, the no-WebGL path (the suminagashi, the typewriter and the waterline
fall back), an
unavailable program and asset recovery.

## AIternia: a glen beyond the home page

`/aiternia/` is **AIternia**, a walkable, endless haven where the agents the
author has made go on living. He spends 20 to 30 billion tokens a month, and the
agents and sub-agents that work spawns also end; here they live on, at peace,
in a land that blends the Scottish countryside with rural Japan, painted in the
clean, grainy style of the approved concept. Nobody has to work any more: each
agent keeps a quiet life with a memory of the work it once did and a small, odd
dream. They live in eleven houses, the old crews still together, each a place in
the land: the Observatory on the Headland, the Manor House Library, the Village
Smithy, the Tea Room on the green, the Coffee House by the canal, the Lighthouse,
the Painters' Cottage, the Estate Office, the Walled Garden, the Curiosity Shop
and, out on the Sands, the Rock-Cut Camp. `content/agentfleet.json` holds the haven's name and the line that greets a
visitor (`arrival`), each house (place, brief, how many agents live there, paper
colour) and the three agents a visitor can meet in it: their look, their way of
being, and four gentle notes, what they do `now`, what they did `once`, a
`memory` and a `dream`. It is a page of its own, not an essay
environment, so it never weighs on the home page or the reader.

- **The land** (`site/agentfleet/land.js`) is a pure function of position, so
  every visitor walks the same glen; `world.js` streams it around them. Where a
  visitor first stands depends on their hour, and the light follows their clock,
  so people arriving at different times meet different parts of the same world.
- **Life** (`life.js`, `models.js`, `render.js`): agents at their stations, sheep,
  cows, ponies and collies, bikes and boats to borrow and chimney smoke, built
  from eight instanced shapes and painted by a small WebGL2 renderer. Beyond the
  houses, the `wanderers` in `content/agentfleet.json` (checked by
  `tools/agentfleet.py`) are houseless agents out at their pastimes: kites,
  bubbles, butterfly nets, sketching, reading, stargazing after dark, oud and
  shamisen, falconry, raked gravel, cairns, tea, knitting, juggling and stone
  skimming. There are 101, each with a card of its own (`lived`, `now`, `once`,
  `memory`, `dream`). `pool()` and `wanderer()` in `life.js` deal them over the
  chunks from a lattice, so neighbouring spots differ and the same face doesn't
  turn up twice nearby; whoever is already out is skipped. A wanderer with
  `"haunt": "sands"` keeps to the desert and the rest to the glen. Foxes, hares, deer and herons keep to the
  quiet ground; kettle cars and moss buses potter along the lanes. Overhead
  (`air.js`) go butterflies, paper darts trailing a dashed pencil line, and
  sky skiffs riding cloud cushions under an ensō sail, crewed by wanderers, with
  chochin lit at night. The visitor can wade into the shallows of a pond or burn
  (`footing("wade")` in `world.js`); the water answers with colour that blooms
  out from their feet in slow rings and lingers after they step out (`uWade` in
  the terrain shader), with a soft chime and splashing steps in `sound.js`.
- **The Sands** (`sandMask`, `dunes`, `sands()` in `land.js`): west of the
  parish, past x ≈ -172 to -208 along a wandering edge, the glen gives way to
  open desert running on for ever. Dunes are long ridges laid across the wind,
  a gentle windward slope and a steep slip face, lying down flat along the
  caravan tracks and in the pans between them (`dunePan`), where the camps
  pitch. Burns run dry into gravel wadis and the ponds become oases with
  flamingos in the shallows. Date palms ring each oasis and follow the wadis;
  umbrella thorns, saltbush and marram keep to the sand, with red rock the wind
  has carved into arches hung with swings and pillars whose capstones float.
  Bedouin camps (`tent()`, `hearth()`) set black goat-hair tents with gold-stitched
  roofs round a fire with a dallah on the coals and kilims out for whoever
  passes. The Sands keep their own follies (`DUNE_FOLLY` in `models.js`): a
  pavilion on a carpet that never came down, a wind organ, an hourglass whose
  sand falls up, and a dead tree hung with every lantern the settlers made.
  Camels in kilim saddle-cloths, fennecs and oryx walk the dunes; overhead
  (`air.js`) flying carpets carry a wanderer apiece over the crests and the camps
  send sky lanterns up after dusk. The shader drifts the sand from gold to rose,
  combs it into ripples, smokes it off the crests and glints its grains. Place
  names there are named twice, Arabic-style (`DUNE_FIRST`, `DUNE_SECOND`:
  "Ramlat al-Hilal"). Out on the sand the wind hisses off the crests, footsteps
  go soft, camels grumble, and `score.js` turns to a hijaz pentatonic with the
  strings dry and an octave down, more oud than koto.
- **The land breathes** (`render.js`, `models.js` flora, `air.js`). Wind is one
  world-space wave (`uWind`, `uOrigin` in `PART_IN`) that every swaying part
  reads, so gusts roll across meadows instead of each tuft ticking alone; the
  terrain catches a passing sheen and low mist pools in hollows, a silver veil
  after dark. Flora is scattered per chunk in `chunkContent`: grass tufts tinted
  from the field they grow in, drifts of cosmos, buttercup and bluebell where
  noise 907 blooms, maples, bamboo, hydrangeas by water, susuki, higanbana and
  iris. Grass and blooms are the fine meshes (`TUFT`, `BLOOM`, index from
  `FINE`): they cast no shadow and draw after the depth is resolved for the ink
  pass, so the outline never scribbles round each blade. `air.js` carries the
  drifting petals by day and small swarms of fireflies over the grass at night,
  floating a metre or two up so their glow cards clear the ground.
- **Homes made their own** (`homely()`, `FOLLY` in `models.js`). Every lane
  cottage is a harled Scottish croft the settlers have half turned Japanese: a
  cedar porch under a shingle gable with chochin, a noren in the door, eaves
  flicked up at the corners and, on most, an iris ridge. Each also has one quirk
  from `hash3(x, z, 11) % 6`: moon windows in the gables, a paper balloon
  tethered to the chimney, a chimney of stacked books, a momiji growing up
  through the back roof, a koinobori, or a star deck with ladders on the ridge.
  `momiji()` re-anchors its sway to its own foot, so a tree on a roof or an
  island moves like a tree. Stone lanterns (`ishidoro`) flank each house's gate.
  On open pasture, about one chunk in sixteen (`chunkContent` in `land.js`, seed
  918) holds a folly a settler built for the joy of it: a drystone broch
  carrying a three-storey pagoda, a sky island with a teahouse and a waterfall
  that turns to mist, a moon gate dripping wisteria, or a tea platform under
  janome umbrellas. Follies keep clear of lanes, walks, crops, water, hedges and
  anything built, and clear away whatever grows where they stand.
- **Gatherings** (`FETES` in `land.js`; `fete.js`, `circuit.js`, `peloton.js`):
  four places where agents who once worked for a living now do the thing they
  always meant to do once the work was done, laid out with their chunk (an
  `EXTRA` builder) and brought to life by a scene. Each gathering's people have a
  place and a card like any agent's, and they talk among themselves in little
  circles that turn to whoever is speaking, the line shown in a small speech slip
  over them.
  - **Souk al-Baqi**, a walled round souk where the lane from the crossroads meets
    the Sands: kebabs on a grill that smokes and spits, kahwa poured from a
    dallah, hookahs in the majlis, backgammon, a storyteller, a token stall,
    sweets, rugs that hover and a carpet that never came down, round a fountain.
    Each stall and stretch of wall has its own `Parts.pin` so the grill stays
    in the picture when dinner takes the fountain out of frame.
  - **Picnics** (`picnic` in `chunkContent`, seed 935): about one chunk in six of
    level grass in the glen has a blanket spread well off the lane, with its own
    small company.
  - **The Love-All Lawn**, a grass court west of Linn Haugh where Handshake and
    Round Trip play an unhurried rally that always ends love-all. Arbiter calls
    it from a parasol pulpit, Retry fetches, the bank claps (Debounce a little
    late), and lost balls turn into dandelion clocks.
  - **The Slowstone Circuit**, a Silverstone-ish lap of the downs driven at
    walking pace: a bathtub, a paper plane, a cloud, a sofa, an upright piano, a
    teacup and a snail, racing for nothing. The pit wall pours tea, ducks cross
    with right of way, the loudspeaker reads out a leaderboard where everyone is
    first, and a grandstand of agents watches. Large builds pin each piece's grow
    anchor locally (`Parts.pin`) so they hold together when their middle leaves
    the window.
  - **The Sunday Club**, nine agents on eight odd machines (a tandem, a penny
    farthing, a winged bike, a recumbent under a parasol, a gramophone bike, a
    koi kite, a cargo bike with Sprocket aboard) riding a loop of four lanes
    behind a pennant, with a broom-carpet behind. They file for traffic, ring
    their bells, ride round the visitor and stop once a lap at **the Halfway
    Hut** for tea.
- **Whimsy aloft** (`aloft.js`, drawn by `air.js`): a cloud whale with a garden
  on its back (an agent fishing off its side, another napping on its brow) that
  blows little clouds and glows faintly after dark; bicycles held up by
  balloons; a teacup big enough for two; wagasa that carry their owners on the
  warm air; and flocks of books let out to stretch their covers.
- **The houses** (`STATION_DEFS` in `land.js`, `BUILD` in `models.js`): each house
  has its own builder and furniture, from the observatory's brass telescope to
  the press's narrowboat. `stationLayout(st)` is the one source for where things
  stand (`agents[slot] = [x, z, yaw, seated]`, seats, the estate's pen and collie,
  the curio's bike), shared by the statics and the living world. An agent's
  `style.work` picks the pose `person()` draws live with its prop: telescope,
  hammer, pour, water, paint, ledger, speak, net, read, point, sort, camera,
  crook or plane.
- **Each house is its own landscape**, rebuilt one at a time so no two share a
  silhouette; the circular dry-stone dyke is the default, not the rule. The
  observatory stands on an open headland (its `SEA` discs and `st.sea` in `land.js`, `headland()`
  in `models.js`): no dyke, heath running to banded sandstone cliffs that drop
  `CLIFF` to a turquoise sea, a rope fence and bench along the lip, sea stacks with
  gulls, fallen boulders and a moored coble. `seaDist` is a smooth union of discs
  with noise damped offshore so no islets form; `heightAt` drops the land over
  `0 > sea > -CLIFF`, so walkers stop at the lip and boats stay below it. The
  shader keys the waterline, strata and lace foam off the smooth sea field, never
  the grid height, which would print the 1 m grid as steps.
  The other ten each own a ground, a stone, a water and a landmark of their own
  (the yard painting is `yardGround` in `render.js`, keyed by `uArea`):
  - the **manor**: Georgian ashlar on a gravel sweep with a fountain, box
    parterres and a lake;
  - the **smithy**: dark stone workshops on a lade with a turning wheel, a forge
    yard and contraptions on the benches;
  - the **tearoom**: thatch and a tree in blossom on a village green with a pond, a
    cricket strip, deckchairs and the red phone box;
  - the **coffee house**: a timber-framed reading room on brick by the canal,
    its narrowboat moored alongside;
  - the **lighthouse**: a red-banded tower on hex basalt setts. Around it are
    columnar cliffs (`causeway()`, the `HEX` mesh, `hexCell` in the shader), a
    steel loch under drifting haar, a fog-horn house, a bell, steps down to a
    tender, seals on the skerries and puffins. Its beam sweeps the sea after dark
    (`sweep()` in `life.js`);
  - the **painter**: a slate cottage with north light above a misty lake, with
    birches and a jetty;
  - the **estate**: an office with a clock turret, a row of tenant cottages, a
    farmyard and walled fields;
  - the **walled garden**: red brick, a glasshouse, cross paths and a dipping
    pond;
  - the **curiosity shops**: a honey-stone street of small shops on a cycle lane,
    with a stream, bridges and lavender;
  - the **camp**, out on the Sands: a rose-sandstone treasury cut into a red
    mesa, with an hourglass on its tholos whose sand runs up in a thread of
    light to a star. Crow-stepped tombs either side are homes now. A falaj runs
    out of the rock to a zellige pool under palms, opposite a goat-hair tent and
    its fire, inside a lime-washed Najdi wall (`yardGround` k = 10: sand,
    pavers and the pool's tiles).
- **Indoors**: every house can be walked into. `p.room()` registers its floor,
  and stepping inside cuts the near walls away (`roomAt`, `setCut`) to show a
  furnished room where one agent works: the manor's library table, the coffee
  house's reading room, the lighthouse's watch room with the wireless, the log
  and the coast chart. Behind the camp's rock-cut door the mesa is hollow
  (`camp()` in `indoors.js`): a spring falls from a cleft into a glowing river
  that crosses the cave under a footbridge and over stepping stones, with a
  reed boat moored mid-stream. The near bank keeps a majlis, the Memory
  Keeper's lamp-lit niches, a date palm in the one shaft of sun and a falcon's
  perch; across the water lie a crystal pool and a wall of glow-worms joined
  into constellations. The garden's glasshouse is a second room; jetties and
  landings are open rooms, floors with nothing to cut.
- **Fallbacks**: without WebGL2 or JavaScript the poster stays as a postcard.
  The page is just the window: there's no roster below it to scroll away to.
  The no-JS note's `<noscript>` joins the margin grid (`display: contents`)
  only under `@media (scripting: none)`: with scripting on, Chromium keeps its
  markup as text, which `contents` would print. Reduced motion holds the glen still until the visitor moves and drops the sway and the
  window's zoom.
- **The poster**, `site/agentfleet/glen.webp` (2400×1260), is a capture from the
  world's own renderer: the lighthouse at 15:00, seed 7. The build copies it,
  writes the 640, 1280 and 1920 px srcset widths beside it and derives `share.jpg`.
- **The house windows**, `site/agentfleet/houses/<id>.webp` (960×720 each), are
  captures from the same renderer, one per house. Most use the plain
  `?look=paper` at 15:00 with seed 7 and no visitor. The homepage's lighthouse
  uses the storybook look with the visitor on the path (see below). The build
  writes 320 and 640 px widths beside each (`write_house_windows`). Retake them
  whenever a house's model or yard changes.
- **The window's edge** is soft and diffused, never a hard frame: the renderer's
  superellipse (exponent 5) fades into the paper over a 72 px feather (40 px at
  700 px and below) as `smoothstep(0, feather, depth)`, with a faint dither so the
  falloff never bands. `veil()` in `render.js` paints it; the poster wears the
  same edge as a CSS mask (`--fleet-window`), a blurred superellipse
  (σ = feather / 1.8) whose alpha table remaps the blur to that smoothstep, so
  postcard and painting dissolve alike. `world.js`
  reads `--fleet-feather` so the two stay in step. Leave the mask filter's region
  at its default: WebKit renders an explicit `0 0 1 1` region as a near-hard edge.
- **The stage names only the place, and only when it changes.** Its heading is
  the live place name (`data-fleet-region`, the world's name "AIternia" until the
  world knows where the visitor stands), and it is not in the margin: whenever the
  visitor wanders into a new place, the name rises over the top of the window in
  the editorial face, "AITERNIA · <hour>" under it in technical caps between two
  short rules, and drifts off after about four seconds (`.fleet-place`,
  `announce()` in `world.js`; not during the arrival, not again for a place seen
  in the last minute, and it gives way to a card). It is light words on a soft
  pool of shade so they read on a noon meadow and a moonlit one alike, and it is
  only ever faded, never hidden, so the stage keeps its heading. The rest of the
  page's margin is one line along the window's bottom edge, where the feather has
  all but faded to paper (`--fleet-foot`, 44 px, the line straddling the edge):
  on the left only the keys the tools don't already show (arrows or click to
  walk, Shift or double-click to run, E to say hello; under 1000 px the "or
  click" asides go), and on the right, on the same centre, the window's tools.
  The E slip floats just above that line. Under 840 px the keys step down under
  the window; at 700 px and below the place name rises from the bottom of the
  window instead, the slip sits back on the edge, and on touch the keys become
  one short sentence. Place names mix Scots hill-words with Japanese
  weather-words (`regionName` in `land.js`: "Hoshi Brae", "Gowan Sawa", "Tsuki
  Burn"). On arrival, the haven's name and its line ("Every agent Suff ever made,
  living on.") rise softly over the window (`.fleet-arrival`) and drift away once
  the visitor moves, meets someone or goes in, or after seven seconds.
  The page's `title` (tab, breadcrumbs, footer) is "AIternia" too; the stage never
  says "agent(fleet)", and the home doorway's heading is "AIternia" too. In the
  window's bottom-right corner sit its paper tools, in one row: full screen (F;
  the Fullscreen API, or a fixed CSS stage that makes its siblings `inert` where
  the API is missing, with Escape to leave), zoom (− and +, `aria-disabled` at
  the limits) and the small map (M; see below). Full screen is all glen: the window becomes the whole screen and
  `setWindow(…, bleed)` draws its painted edge 35% past it, so no corner or fade
  shows, and the page's margin (the keys) is hidden; only the tools and small
  map, the E slip, the place's name, name tags and cards float over it. Going in and out must never cost
  the glen: a request to leave within a second of the screen changing waits until
  it has settled (`fullCalm`; leaving mid-animation can make a host webview bounce
  and reload), the window is laid out again once the change settles and whenever
  the page comes back into view, and the frame loop survives an error in any one
  frame. The renderer's adaptive resolution remembers the pixel count at which
  frames last ran slow (`slowPx`), not a scale, so the sharper scale full screen
  gave up comes back as soon as the window is smaller. The window's focus ring appears
  only after Tab (`.is-keyed`), never after a click into the glen or back from the
  map. There is no row of places to drop in on: the map is the way from one place
  to another, so the page's margin stays quiet and the eye stays on the glen.
  `travel()` lands the visitor a few steps from a house's first agent (a house far
  away is not loaded yet) before walking up.
- **The card** (`openCard` in `world.js`): meeting an agent opens a small slip in
  its house's paper colour (about 320px wide): the house and how many live there,
  the agent's name, what they do now in italic, and three notes under a dashed
  rule, "Once", "Remembers" and "Dreams of", which arrive one after another; then
  the house's `link`, if it has one. Nothing ticks or types: the glen is where
  they rest. The card's foot fades into the paper while there is more below.
  Reduced motion shows the notes at once, with no
  fading in. Up to three agents share a yard, so a name tag that would cover a
  nearer one's rises clear of it on a longer string. On a phone the card is a
  sheet at the foot of the screen, with the tools tucked away. In short
  landscape views it sits beside the pair instead. The portrait view rises
  clear of it (`clear()` sets the renderer's `lift`),
  so the meeting stays in sight above the sheet; where a card at the side would
  crowd the meeting, in a narrower window, the view slides left of it instead
  (`slide`). No name tag hangs half under an open card or the tools at the
  window's corner (`cardBox`, `toolsBox`); it waits its turn.
- **Time together** (`moments.js`, `company.js`): each of the 209 named residents
  has an invitation. The yellow action slip moves from the margin to the foot
  of their card, where it stays put while the story scrolls. Click or tap it,
  or press E, even while reading the card. Related actions like reading a
  postcard stay in the story rather than replacing the invitation. Tap a passing
  rider's name rather than chasing them. `content/companions.json` pairs each resident
  ID with an activity, an invitation and, sometimes, a line to say once settled.
  The build checks for one distinctive scene in each of the 11 houses and five
  gatherings, and one for the wanderers (Grep). The other 192 residents share
  26 kinds of activities, from folding paper to watching the clouds.
  - Find two places off the road, walk over and draw the view in around the
    pair, not the moving bicycle or carpet. The names fold away, distant sounds
    quieten and the world carries on. With reduced motion the view and gesture
    settle straight away. A line of dialogue can fade; the visit never times
    out. Stand up, walk away, press Escape or travel somewhere else.
  - Only the welcome and its local date, Grep's discovery, the saved seat, the
    meal, the postcard text and whether Memory Keeper has poured coffee are
    kept in this browser (`fleet-keepsakes`). A clay lamp waits by the rug on
    a return visit. There is no account or outgoing mail. `?fresh` neither
    reads nor changes these keepsakes. `?fresh=ping`, `?fresh=hotfix`,
    `?fresh=heartbeat` and `?fresh=memory-keeper` open at the invitation.
  - The homepage opens on the keeper, the visitor and **Little Grep** in a
    boat, even in portrait. Wave Grep ashore. The crossing continues if you
    leave, but only time together, outdoors and not reading a card, counts
    towards the 41 seconds Grep lived before. Sit in the clover together for
    as long as you like afterwards. Come back on a later calendar
    day and Grep waves you over to a four-leaf clover. It stays in the ground.
    Once shown, it's there to revisit from Grep's card, without another prompt.
    `?at=lighthouse&fresh=clover` previews that return without reading or
    writing your visit. Earlier welcomes without a date count as past visits.
  - **Debounce** claps 2.1 seconds late. Take the seat beside him at Love-All
    Lawn and wait for him. On the next two points two neighbours, then the
    whole bank, wait too. The ball, hands and applause follow the same match
    (`Tennis` in `fete.js`), not a separate timer. He remembers the yellow coat.
  - Follow the slip at the souk gate to **Skewer**, taste a kebab and write
    home from the Letter House. There is room for 220 characters on the
    illustrated card (`souk.svg`). Come back to read it at the grill.
- **Getting about** (`world.js`): the visitor walks at 2.4 units a second and runs
  at 6 (`MODES.walk`), with Shift held or after a double click or double tap
  (`aim`, two within `TWICE` = 380 ms and 32 px); dragging on from a double click
  keeps running. A click asks `plan()` for a way there: A* over a grid at least
  0.25 units fine round the start and goal (`PLAN`), standable wherever
  `stand()` finds footing and no solid within 0.8 of the walker's radius, then
  string-pulled with `line()` so the way runs straight wherever it can. Doorways a
  metre wide stay open. A spot inside a wall or pen is moved to the nearest
  standable one (`free()`); one that can't be reached at all (`lost`) is walked
  toward as near as the way allows. `intent()` follows the corners, slows for
  sharp ones, brakes at a steady 9 units/s² (`BRAKE`) to stop on the spot and
  plans again from closer in, up to twice, if something stops it. A clicked spot on foot is marked
  by a pencilled ring on the ground that tightens in and fades over a third of a
  second (`markTarget`; no pulse under reduced motion). Feet never skate: the
  person's and the beasts' gaits advance by distance over stride, the person
  leans into a run, and sheep, cows, ponies and collies ease their speed, follow
  the ground's slope (`slopeAt`) and sit on it. Everything that stands on the
  ground leaves a soft contact shadow under it (`Parts.blob`, drawn into a
  contact texture by `BLOB_VS`/`BLOB_FS` and darkening terrain and parts beneath
  by `contact()`); the target ring is drawn the same way.
- **The borrowed carpet** (`flight.js`): tap the carpet at the souk gate.
  Steer with arrows, WASD, a tap or a drag; the silk banks and clears the
  ground for you. The wind slip points to rising air, then to a cloud whale;
  tapping the slip steers there. E lands on clear ground or in the garden,
  and takes you back to the carpet. `Air.swim` gives both rider and renderer
  the same whale and course. At dusk the lights below are the map's thousand
  lanterns, drawn where they actually stand. Reduced motion stills the whale
  and the rising leaves, and omits the bank and drifting blossom.
- **Exploring and the map** (`map.js`): the glen remembers where the visitor has
  walked. `Trail` keeps a coarse grid over the whole land (`BOX`, 2 units a cell):
  `world.explore()` stamps it at every step, a solid core round the visitor fading
  out across a wider fringe, and finds a house when the visitor comes within 26
  units of it. It lives in `localStorage` (`fleet-trail`, saved a moment after the
  last change and on `pagehide`); `?fresh` starts a blank one that is never kept.
  The renderer takes the grid as a texture (`setSeen`) and the found houses
  (`setFound`). `GlenMap` draws the land at twice the trail's grain from
  `sample()`, a few rows per idle slice so it is ready before it is asked for: a
  pencil plan (shores, lanes, field walls and hedges ruled in, hill shading,
  hatching over unwalked country) washed in the land's own colours wherever the
  trail has been (`paint`, shared by both sizes).
  - The **small map** (`button.fleet-mini`, `drawMini`) is a tilted paper card at
    the end of the tools row, `--fleet-mini-w` wide (wider in full screen). It
    shows the whole glen live: the patch of ground the window is looking at,
    pencilled in from where its corners fall (`r.unproject`); found houses as dots
    in their own paper and the rest as dashed rings, with a ring round the one
    the visitor is by; and the visitor as an ink dot with a pale wedge for the way
    they face. It redraws only when something on it would change (`small.key`:
    size, `trail.rev`, the visitor's pixel and heading, the house they're by), a
    fraction of a millisecond a few times a second while walking. Its foot reads
    "Map", the count ("n/11", which jumps when a place is found) and M; on hover
    or focus a slip asks to "Open the map". While a card is open the chart folds
    away to the foot, so the card and the map never crowd the corner.
  - Clicking it (or M) opens the **map**, a modal `<dialog>` inside the stage (so
    full screen keeps it), put away with Escape, the × or a click outside, with
    focus going back to the glen. It adds the way walked dotted in ink and a
    "You" stamp on the visitor. All eleven places are pinned on it as buttons,
    found ones as paper slips and the rest as dashed pins; any of them travels
    there (`world.travel`), and opening the map starts from the one the visitor
    stands at. Under it, a caption names the place under the pointer and how it
    stands ("You're here", "Visited", "Not visited yet"), or else where the
    visitor is, beside a legend (Found, Not yet visited, A gathering, Your way).
    The count reads "n of 11 places found".
  - **The gatherings on the map** (`gatherings()`, `GATHERINGS` in
    `tools/agentfleet.py`): both maps draw the four to scale: the circuit's
    tarmac loop with its dashed centre line, the court with its net, the souk's
    ring of striped stalls round its fountain, and the Halfway Hut. On the big
    map each is also a diamond pin (`data-fleet-go="fete:<k>"`), placed at the
    foot of its drawing so the name never covers it. Its caption says what goes
    on there ("seven racers at a stroll, and the ducks have right of way") and
    "All welcome", and it travels to the gathering (`world.travelFete`), setting
    the visitor down facing in: just inside the souk gate, near Debounce or
    by the circuit's widest bend, where the racers come by close. `labels()`
    measures the names on opening and resize, placing each clear of the other
    slips and pins. A fine line connects a displaced name to its pin.
  - At 700 px and below the tools and small map sit in a grid at the top-right of
    the painting, the map 124 px wide and without its hover slip or keys.
- **Couriers and the say-so** (`errands.js`; the `errands` block in
  `content/agentfleet.json`). Nobody in AIternia has to work, so what the
  couriers carry is the agents' own: things they make for one another (a theatre
  in the old barn, a winter shadow play, the night's almanac) and keepsakes of
  the work they once did (a future(memo) essay, the End of Design report), each
  grown from the `now` and `dream` of the agents on its way. The ones they're
  proudest of still stop at Suff's study, because they like him to see them
  first, and here the visitor gives the say-so with his signature. Each stop
  names the agent and what it `makes`, and `{"study": true}` marks where it
  waits. `kind: "routine"` chains, the small favours (Monday's coffee), shuttle
  between two houses and never come to the study.
  - Each chain has a **courier** on a bicycle (red jumper, navy cap). It is a
    generator advanced once a frame (`life`, `ride`, `arrive`, `atStudy`), so a
    day of errands reads as a script. Routes run along the lanes, keeping left
    (`leg`, Chaikin-smoothed into a `Route`), and ease into bends and to a stop.
    At each house the courier parks on the flags, carries the parcel to a shelf
    post by the gate, and waits while the agent adds to it. Gifts go round in a
    furoshiki (indigo, madder, persimmon or matcha, by chain) knotted on top;
    each house ties on a mizuhiki cord in its paper colour, and Suff's red seal
    goes on once signed. Small favours go in a sack, the post in cream paper.
  - Couriers give way to the visitor without ever deadlocking. Within 8 m,
    `pedal()` measures the visitor in the route's own frame (`Route.near`, the
    same frame as `dodge`) and swerves up to 1.2 m round them, braking only when
    they're dead ahead. After 1.5 s blocked the swerve widens to 2 m, and after
    4 s the courier creeps past at walking pace.
  - **Suff's study** (`STUDY` in `land.js`, `study()` and `studyLayout()` in
    `models.js`) is a small grey-stone study with a slate roof and a red door by
    the home crossroads.
    - Inside are his desk, chair and books, and two wire trays just inside the
      door for work coming in and going out. Over the desk the glen is pinned up,
      with a red thread from every house back to the study.
    - Outside are a bench, a brass "STUDY" plate, a lamp post that lights at
      dusk, flags down to the lane and a pillar box.
    - It is always on the map as "Your study", with the tray's count.
    - Its `stand` spot is beside the step, off the couriers' only way out. That
      is where "Go to your study" and the map send the visitor.
  - **The study card** (`drawStudy`) lists every say-so chain: waiting first,
    then arriving, on the road and gone on. A chain signed in the last 8 s keeps
    the top spot so the signature is seen going on. Under what's waiting:
    "Give the say-so" and "Send it back to …".
    - Signing writes Suff's signature across the card (the `.is-signing` ink
      animation, held still under reduced motion), records the day in
      `localStorage` (`fleet-sayso`, by date; `?fresh` keeps nothing), and
      sends the courier on.
    - Sending back returns the work to the last agent for another pass
      ("sent back once") before it comes back to the tray.
    - A delivered chain links to the real piece.
  - Meeting a courier (E, or a click) opens their card, with what they're
    carrying and how far along it is, and "Ride along with …". Riding along puts
    the visitor on a bike a few metres behind (`escort`). It ends at the tray
    (the study opens) or at the last house.
  - The small map and the map draw the study as an ink square, red with the
    count when something waits, and couriers as dots: red for say-so work, grey
    for routine. The small map's cache key includes the couriers' pixels.
- **Work in the rooms** (the `works` block in `content/agentfleet.json`, at most
  one per house). Each piece is real work left about the room, modelled small
  enough to belong there and big enough to read from the camera. It is filled in
  at build time (`furnish_works`) from the essays, pages and photographs it
  points at, so nothing on its card is typed twice.
  - The four pieces:
    - The press's day of future(memo) is three memos open on the window table
      by a coffee (`issue`).
    - The manor's End of Design report is bound at the front of the long table,
      with its chapters fanned at the far end (`report`).
    - Flow is open on a laptop on the smithy bench, on top of the blue drawing
      it was built from, its screen turned to the camera (`app`).
    - The painter has light(works) prints on the light table, washed paler
      because they're lit from beneath (`photos`).
  - Each picture is painted as three bands of the image's top, middle and bottom
    (`tones` in `tools/agentfleet.py`, `picture()` in `models.js`), washed
    towards the paper.
  - `p.spot()` records where each piece lies. The piece gets a small tag (which
    walks there) when the visitor is within 3 m or in the same room; within
    1.9 m, E offers "Read …" or "Look at …". An agent met on the way doesn't
    interrupt, and walking 6 m off puts it down.
  - The card says where the piece lies, what it is, which agents had a hand in
    it, whose it is (`by`), and links to the real thing.
  - While a piece's card is open the camera leans in (`leanK`): the zoom grows
    by up to 85% and the view slides three quarters of the way to the piece,
    easing back when the card closes (at once under reduced motion).
- **The fleet at dusk** (`lanterns()`, `nightfall()` in `map.js`) is the map
  pulled all the way back: 1 person, 1,000 agents, 11 houses.
  - How it opens:
    - "The fleet at dusk" toggle in the map's head (`aria-pressed`).
    - Zooming out once more at the glen's widest. The first time the zoom hits
      its end, a slip over the zoom buttons says "Once more for the whole fleet
      at dusk", and the zoom-out button swaps to a lantern. The button, the "-"
      key (not a held repeat) and a pinch past the end (ctrl+wheel) all count.
    - Opening the map in the visitor's evening (18:00 to 06:00), unless they
      have chosen day or dusk with the toggle since.
  - Night comes down in 0.9 s: a blue multiply over the chart.
  - Every house gets one lantern per agent, from the house's `count`, so the
    numbers are the sum, not typed. The lanterns sit in a sunflower cluster
    whose radius grows with the square root of the count, kept off the water,
    and the house sits in a pool of light as big as its cluster.
  - 5% of each house's lanterns hang along its lane to the study
    (`wayToStudy` in `errands.js`), which draws in gold.
  - Houses light nearest the study first, so the glow spreads out from the
    say-so. Lanterns flicker; sparks run the lanes, warm going to the study and
    cool coming home with an answer.
  - Under the map, the caption becomes the tally once most of it is lit, and a
    house reads "N agents" on hover. Pins step back to rings, and the legend
    swaps to an agent, the way to your say-so, and a courier.
  - A status region announces the toggle. The map draws on its own frame loop
    while open, because the glen holds still.
  - Reduced motion: it is simply dusk, all lit, with no flicker, no sparks and
    no loop.
  - Closing the map always brings focus back into the glen. Safari doesn't
    focus clicked buttons, so the dialog would otherwise hand focus to the page
    and M and F would stop working.
- **Sound** (`sound.js`) is made on the spot with WebAudio: noise through
  filters and a few oscillators, so there are no recordings to fetch.
  - It is off until the visitor presses the speaker in the tools row
    (`aria-pressed`). The choice is kept in `localStorage` (`fleet:sound`).
    When it was left on, the first tap or key in the glen starts it, including
    a tap on the speaker itself. Only a running context lights the speaker.
    Switching sound on explicitly plays a short chime while the score starts.
    On touch devices with the Audio Session API, the game asks for media
    playback rather than ringer volume while audible, releasing it on mute or
    rest. A tap or key can resume a suspended or interrupted context. The
    speaker has no key of its own: S walks.
  - Level: full while the glen runs, 35% under the map, and silent (the
    context suspended) when the glen is paused, scrolled away or hidden. Peaks
    go through a compressor.
  - Beds follow the land, from `at()` ten times a second:
    - wind, stronger high up and by the sea, in gusts;
    - the burn's babble, lapping at a loch or canal, and the sea coming in
      every nine seconds or so, panned to the side the water lies on;
    - a mill wheel, the forge near the smithy, voices near the tea room and
      the coffee house, and crickets after dark.
  - Indoors, the outside goes quiet and dull (a lowpass), and each room has its
    own sounds (`ROOMS`): a door bell, a clock, cups, a typewriter, pages.
  - One-off calls come from where they're made, by distance and side:
    - birds by day (more at dawn), gulls by the sea, an owl at night;
    - the foghorn, the smith's anvil, the cockerel at dawn, bees in the garden;
    - a sheep, cow or duck nearby, and any that's just been startled;
    - a courier's bicycle bell as one goes by.
  - Footsteps follow the gait: wood on a floor or bridge, gravel on the lanes,
    grass elsewhere, hooves on the pony, and oars in the boat.
  - The story's sounds: the letterbox when a piece reaches your tray or a
    house, a rising chime for the say-so, and a falling one for sending it back.
  - The gatherings sound as they look (`gather()`): the souk's crowd, its grill
    sizzling and spitting, hookahs bubbling as someone draws, kahwa poured,
    dice on the board and the fountain; the rally's pock and bounce and the
    bank's polite applause; the circuit's crowd, its loudspeaker and each car's
    own voice; the Sunday Club's freewheels, bells and the gramophone on the
    back of one bike; and cups and a kettle at the Halfway Hut. Each moment
    sounds once, from where it happens.
  - **Music** (`score.js`, `Score`): a quiet score made up as it goes, so no two
    visits hear the same piece and there is always more silence than sound.
    - A shakuhachi breathes phrases of three to six notes, mostly stepping to a
      neighbour and coming to rest, held, on the root or fifth. Notes slide up
      into pitch (further when bent), with breath noise under them and a
      vibrato that only arrives as the note is held.
    - A koto answers with a rolled three-string chord or a slowing fall, or
      sometimes plays softly under a held flute note.
    - Wind chimes ring more when the wind's up. A temple bell sounds from
      somewhere far off every two or three minutes. A low D and A drone holds
      it all, barely there.
    - Everything is in D: the bright yo scale by day, the minor in scale
      (miyako-bushi) after dark, with longer silences.
    - It has its own long hall reverb and goes straight to the master, so a
      room quietens it (by 40%) but doesn't muffle it. It sits a few dB under
      the wind (phrases peak near −29 dB RMS by day).
    - **Every place its own music** (`MOODS` in `score.js`, `mood()` in
      `sound.js`). Indoors, a house's own; out of doors, whichever gathering
      or house is nearest in (gatherings fully within about four metres of
      their edge, fading out by forty; houses a little less), and a picnic
      only a little. Each phrase is the place's with that weight, otherwise the
      glen's or the Sands', so moving between them blends rather than cuts.
      - The souk: hijaz, a ney and a qanun over the oud, with a darbuka's
        maqsum, and phrases closer together.
      - The lawn (the court, the Halfway Hut, the manor and the estate):
        D major, a harp and a low whistle.
      - The circuit: a music box and a harp with a bodhrán lilting in six.
      - The shore (lighthouse, observatory): glass. The smithy: taiko under
        the shakuhachi. The curiosity shop: a music box.
  - `?debug` adds `__fleet.sound(on)`, which returns the context's state, the
    level, the surface, the room, each bed's gain and the music (`played`,
    `level`). `tools/test_aiternia_sound.py` exercises mobile taps, returning
    visits, audio output and recovery after suspension on a local preview.
    `tools/test_aiternia.py` plays the encounters, checks the map's tap targets
    and the souk gust, and revisits the residents across a local midnight in
    an isolated browser on the same preview. It also checks the coffee memory,
    a passing pilot, and ten minutes beside Heartbeat while the match goes on.
- **The glen keeps hours** (`rhythm()`, `rounds()` and `reach()` in `errands.js`).
  The work follows the visitor's clock, so the glen at breakfast isn't the glen
  at bedtime.
  - A chain can keep `hours` (`[from, to]`, which may run past midnight) and says
    `when` it goes out: the board deck goes "in working hours", half term "after
    school", the frontier digest "after dark". Out of hours it is `later`
    ("Goes out after dark"). It sets off when its hours open, from wherever its
    `boot` says.
  - The porch seats two (`SEATS`). A third say-so chain that's ready waits at the
    house that finished it, `queued` ("waiting for room on your porch"), and
    goes when a seat frees.
  - The day's two **rounds** (`kind: "round"`) call at every house, nearest
    next from the house they start `from`, and never need the say-so:
    - Ned's morning post (6:00 to 10:30) leaves an overnight letter on each
      house's shelf post.
    - Alf's lighting-up (19:00 to 22:30) lights the lantern on each post, and
      its pool of light joins the glen's lamps after dark.
    - What they leave (`marks`) stays until the round's `shows` window closes.
      If the visitor arrives after the round has finished but before the window
      closes, everything is already done. The build checks that a round's
      `hours` fall inside its `shows`, so a courier is never at work out of
      sight.
  - The shelf posts are drawn to be read from the 48° camera, which looks from
    +z. Each post picks the `side` and `face` that show the eye its letter and
    lantern. The letter is clipped with brass to the board's nearer edge, half
    out from under the slate hood, with its red seal up. The lantern hangs on an
    iron bracket out past the hood.
  - The study card lists rounds and routine chains under "Never needs the
    say-so", with what's `later` shown greyed. The map draws their couriers
    grey. Each mark is heard where it's made: paper for a letter, a struck match
    for a lantern.
  - `?hour=H` starts the glen at that hour.
- **Clouds** belong to the glen, not the window (`cloudAt`, `drawClouds` in
  `render.js`). The sky is a loose grid of 30-unit cells carried downwind, its
  course veering a little over the minutes; walking under them is real parallax,
  and they come and go at the frame's edge as the view moves. Each cell grows a
  fair-weather cloud of its own (`cloudShape`: a flat-bottomed row of puffs with
  bigger ones heaped on top and a few standing forward), lets it drift on a
  heading and pace slightly its own for two to four minutes, its puffs shifting
  about one another, then thins it away puff by puff; the next has a new shape,
  height and spot, and about a third of the time the cell stays clear. Each throws
  a soft shadow where the sun's ray through it meets the ground, and takes the
  sky's warmth at dusk. At most six are drawn at once.
  - In the updraft the overhead clouds fade, revealing two sparse layers of
    windblown wash below the carpet. These are depth-tested **before** the
    storybook finish, so the whale, the yellow coat and the top of the tower
    stay clear. On phones the view opens toward the lighthouse as the rug rises.
    A few pink petals drift from the moving whale's cherry tree.
- **Small lights**: the lighthouse beam dips towards Little Grep's mooring.
  Its bearing also sets the glint on the red cap and the broken strokes of
  light on the loch. At the souk, Skewer's hands catch the heat of the grill;
  only this fire trades the round chimney puffs for curling wisps.
  A gust (`soukGust` in `fete.js`) lifts the stall fronts in turn, bends the
  smoke and flips one tasselled corner of the rug waiting at the gate. The
  cloth is drawn separately from the fixed stalls, with the back edge pinned.
  Reduced motion holds the light, wisps and low clouds still, skips the gust
  and petals, and shows the parted grass without a camera move.
  Add `?compare` to show the Before/After button (B with the game focused).
  It switches these details in place, without starting a new visit.
- **Looks** (`?look=`; `storybook` is the default): a post-processing pass
  (`POST_FS` in `render.js`, run by `Renderer.finish`) can retouch the painted glen
  so the visitor's house stands apart from the land around it. With a look on, the
  scene renders into a multisampled target; `finish` resolves its colour and depth,
  makes a half- and a wider-blur copy, and composites with them, before the overhead clouds.
  The pass works out each pixel's ground in the world from depth and, from it, how
  far the pixel lies outside the nearest house's ground (`apart`, the eleven grounds
  plus a lantern circle round the visitor, softly merged). `paper` skips the pass
  entirely.
  - `diorama`: each house's ground is a tabletop block cut from the land and set
    on the page, with a turf lip, banded earth and a soft shadow; a tilt-shift blur
    keeps the visitor's depth sharp. The view starts closer (`useLook` narrows the
    zoom to 0.6–1.4) and `follow()` leans the camera toward the house's centre so
    the block stays framed. Only pixels near a block search for its side or shadow.
  - `golden`: a warm stage light on the house (gentle bloom on the brightest tops,
    an Orton glow, an S-curve, a light leak from the sun's corner), while the land
    beyond it goes soft, grey and misty. The glow is held back from the window's
    edge, where the blurs would otherwise carry the cream page in and bloom it.
  - `storybook`: the house in gouache (a Kuwahara flattening, paper tooth, ink
    lines from depth, a darker tide line where the wash dried); past its ground the
    paint runs out through rotated octaves of noise into a pencil sketch with
    cross-hatching by darkness. Exploring paints the glen in: the lantern round
    the visitor is 18 units, the walked trail stays painted for good (merged into
    `apart` like another ground), and a found house's ground blooms 10 units wider
    over a second or so (at once under reduced motion). Ahead of the paint, where
    the visitor has been close by, the sketch takes a thin wash of the land's
    colour, and the pencil grows surer with every house found (`uSeenK`).

  At 1440 × 900 (dpr 1.5) on an M-series Mac, a frame costs about 8.5 ms in paper,
  14 in diorama, 14 in golden and 17 in storybook, which now paints most of
  the window; `adapt()` still lowers the resolution if a slower machine falls
  behind.

On the homepage, `#aiternia` pairs two voices (`render_doorway` in
`tools/agentfleet.py`). Suff explains why he built the agents a home after their
last prompt. A resident sends a picture postcard showing what they chose to do
next. The copy lives in `content/agentfleet.json`: `doorway.context` and `deck`
introduce the game, and `doorway.postcard` supplies `from` (a house agent),
`note` and `postmark`. The signature, picture and destination all follow that
agent. The picture has the house's `windowAlt` description; the note is text.
The card and “Explore AIternia” both lead straight to `/aiternia/?at=<id>`,
with only the latter in the tab order. The card sits beside the introduction
above 700 px and underneath it on phones.
Old `/agentfleet/` bookmarks redirect to `/aiternia/`, preserving the query
and fragment for house visits. Without JavaScript they open the main postcard.

The card uses two frames from the game, not a second instance of it. As the
picture enters view, the daylight frame (`<id>-day.webp`) fades to the lamplit
arrival picture (`<id>.webp`) on a CSS view timeline. Reduced motion, print
and browsers without scroll animations get the night picture alone. Retake
the pair together: lighthouse, storybook, seed 7, time 16 seconds, hours 15
and 23, zoom 1.34, camera centred 2 east and 4.9 north of the station, visitor
1 south. Both lazy images share a reserved 4:3 frame. With scripting enabled
they stay `display: none` until the study has its scroll height or fails, so
Chromium's lazy-load margin doesn't fetch them on every visit. Hiding the
fixed paper layer during the study's wait phase keeps a swipe on a deep link
from pulling the offstage sheets across the postcard.

Stepping in is a cross-document view transition: the postcard picture
(`agentfleet-window`, class `agentfleet`) grows into the world's own window
and dissolves into the live glen, and Back carries it home. The world's postcard
is `loading="lazy"` so the glen is never fetched only to be swapped out: the
build writes `/assets/agentfleet/arrival.js`, a parser-blocking script straight
after it that, at `?at=<id>`, gives it that house's picture with the preview's
exact `srcset` and `sizes` (so the browser reuses the picture it already has),
alt text and transition name, then asks for it at once. The head's
`<link rel="expect" href="#fleet-ring" blocking="render">` holds the first paint
until the parser has passed it. The site allows no inline scripts. Without WebGL
the house's postcard stays, so `world.js` lets it choose a full-size source. The world's heading is a place name, not the doorway's title, so the two
no longer morph into each other. Both pages opt in with an inline `<style>` in the head
(`OPT_IN` in `tools/agentfleet.py`), never from `gallery-home.css` or `fleet.css`.
Chromium settles a page's `@view-transition` opt-in when the parser inserts
`<body>` and resolves the transition before its next style update, so an opt-in
still arriving in a stylesheet counts as none and the step is skipped, which on a
real network was most of the time. Reduced motion turns the step off. Only these
two pages opt in, so leaving either for any other page (an essay, About) would
have Chromium begin the step, find no opt-in on arrival and report an uncaught
"Transition was skipped"; a `pageswap` handler in `library.js` and `world.js`
skips it on the way out instead.
`test_site.py` pins the doorway's links, heading and sender, the picture's sources
against the arrival script's, the lazy postcard, the inline opt-in and the scripting-only `noscript`
rule.

## Rejected direction: immersive essay worlds

Five full-bleed WebGL2 3D worlds on a shared kit, `site/world.js`: a glass-terminal
night studio, a polar sea, a Florentine forge, entangled Bloch spheres and a
pearl atrium. They fell short of the site's quality bar and were removed with the
kit; the Cowork terminal and the Qubit suminagashi were restored unchanged.

## Previous direction: constant papers, live typographic environments

The three research papers remained the constant foreground; only the environment
underneath changed. Each curated essay had quiet software running beneath
its papers, in the typographic language of the first Cowork terminal: DM Mono, a
ruled 10px header, sparse columns and a block cursor. Each environment acts out
its essay's own argument with that essay's extracted key concepts. None claims
to be a real product, transcript or measurement.

- **Flow / five live sessions** (Cowork, `terminal`): five tabs, each its own
  Claude Code session in its own PTY. The terminal on the left stays the source
  of truth; Flow's cards on the right translate the same stream a beat later.
- **The substrate, traced live** (Surface/Substrate, `trace`): one request, two
  views. A trace of context, prompt, retrieval, tools and policy runs on the
  left; the polished chat surface on the right is only its last sliver.
- **Studio of one** (Future Designers, `ledger`): one designer walks the brand,
  product and intelligence paths without a handoff. The terminal is the work;
  the ledger records what shipped, how it was once done and how it is done now.
- **Vision and reality, in parallel** (Qubit Teams, `pair`): two people share one
  context. Vision casts a wide net while Reality raises the baseline; on a
  breakthrough both switch stance together.
- **The calibration log** (AI Slop, `calibration`): the model drafts and a person
  decides what good looks like. Each take is marked up and answered with a
  critique, then the prompt is tuned again.

`site/live-environment.js` is the small shared engine. `mountLive(host, program,
options)` runs a program's generator threads on a seeded virtual clock driven by
`setTimeout`, not a frame loop. Typing has a person's uneven rhythm; model output
streams a few words at a time. Virtual time advances only while the page and the
environment are visible. Hidden tabs, `pagehide`, print and scrolling the stage
out of view pause it (`data-live-paused`), and a returning reader never meets a
burst of catch-up.

Each version-4 manifest names a `kind` and a `program.js`. A program is a
dependency-free default export of at most 32 KB that builds DOM through
`textContent`; imports, `fetch`, `eval`, `new Function` and `innerHTML` fail the
build. It receives the essay title and concept labels, plus a stage with seeded
randomness, element/typing/streaming helpers and `rest()`. Kind skins live in
`site/library.css`. The host measures the margins the resting papers leave and
opens a column only where there is room; phones keep the active tab and the live
prompt line.

Reduced motion renders a deterministic snapshot (seed 7) that runs to the first
moment a program marks as telling with `rest()`, then stops: nothing types or
blinks (`data-live-reduced`). Forced colors, or a program that fails to load or
start, leave the static numbered key-concept list instead. Print and forced
colors omit the decorative layer, never the papers. The layer is absolutely
positioned, `aria-hidden`, non-interactive and cannot intercept paper dragging;
source-linked concepts remain in the keyboard-accessible notes panel, and native
paper fallbacks remain available without JavaScript or WebGL. The stage keeps the
previous pass's omissions: no topline, environment or theme labels, sheet
selector or visible gesture help.

The rejected optical/material renderers, shaders and WebP backplates are removed
from the site. Home and archive preload only the engine and the first essay's
program; the others load when their essay is selected. Papers, original art,
diagrams, passages, the signature, paper layouts and lighting are unchanged.
The payload budgets in `perf/budgets.json` were re-baselined for the engine plus
one program.

`test_showcase.py` validates the version-4 manifests and program safety, and
`test_site.py` checks the decorative home markup and exact preloads.
`test_gallery_entrance.py` checks every essay's live kind, reduced snapshots,
liveness, offscreen pause/resume, print, forced colors, program-unavailable and
asset-recovery fallbacks, and that no retired asset loads.

## Previous direction: constant papers, a static Cowork terminal

The visual metaphor now starts with the essay's argument. All five curated essays
have bounded key-concept summaries linked to original passage IDs in version 2
of `content/showcase.json`. These are editorial extractions, not replacement
essay text. Source hashes and every referenced passage are checked at build time.

The three research papers are the constant foreground. Only the environment
underneath changes. Cowork's backdrop is a native terminal composition:
monospace output, restrained prompts, six extracted concepts, and the shared PTY
with two presentations described in the essay. It does not replace the papers,
create a sidebar reading mode or add a view switch. Its original paper layout,
paper colors, pencil marks, lighting and interactions are retained. The title,
artwork and signature are unchanged.

The visible stage omits the extra publication/count/index topline, environment
and theme labels, sheet-selector menu and gesture instructions. The paper field
keeps its position. Sheets still select directly by pointer or keyboard focus;
Tab moves between them, and the existing lift/move/reset keys remain. A semantic
heading and keyboard guidance are retained for assistive technology. The main
site navigation and lower reading/essay-navigation controls are unchanged.

The terminal uses a version-3 environment manifest with `kind: "terminal"` and
no scene or material-renderer URLs. No rejected optical backplate or shader is
loaded for Cowork. The background is absolutely positioned, non-interactive
and outside the accessibility tree; complete source-linked concepts remain in
the existing keyboard-accessible notes panel. Nothing executes shell commands
or simulates live agent activity. The terminal runs no animation loop and cannot
intercept paper dragging. Native paper fallbacks remain available without
JavaScript or WebGL. Print and forced colors omit the decorative environment,
not the papers.

The other four environments are intentionally unchanged in this focused pass.
Their existing material implementation is recorded below, not an approved
replacement direction for those essays. Current acceptance adds concept/source
validation, continuously visible papers, source navigation, independent
background geometry and responsive terminal composition to the existing paper
interaction suite.

## Previous direction: five authored material environments

The five-essay showcase is an explicit editorial selection in
`content/showcase.json`: Cowork, Surface/Substrate, Future Designers, Qubit
Teams and AI Slop. The rationale is sustained argument, original experience,
useful frameworks and breadth, not an inferred popularity ranking. The complete
twenty-essay archive, authored series and reader remain available.

Each selected essay has three independent flexible sheets: the unchanged
original cover illustration and title with restrained pencil marks; a bespoke
conceptual diagram with verified source anchors; and a complete original
passage chosen by the existing reading-plate selector. No quotations or draft
annotations are invented. Diagrams are editorial interpretations, not newly
measured data or literal quantum experiments.

The rejected illustrated-prop environments were replaced with original
procedural materials: **The last interface**, an optical boundary and continuous
field; **The hidden architecture**, thin porcelain above separated structure;
**Degrees of freedom**, an expansive mineral/bronze horizon; **The Interval**,
paired petrol/champagne optical surfaces; and **The quiet edit**, grazing light
over archival stock and ink. Each has a separately composed phone view, its own
paper arrangement, light, palette, source-grounded diagram and interaction
response. The signature's exact vector geometry remains the shared identity.

`tools/showcase.py` validates exact curation/schema, source hashes and anchors,
bounded layouts, color contrast, self-contained diagram SVGs, material still
dimensions and local renderer exports. A missing or stale environment fails
the build rather than silently replacing an essay or dropping a world.
The version-2 manifest's `material.js` exports
`createEnvironment(canvas) -> {draw(state), dispose()}`. It has no DOM ownership,
frame loop, clock or remote dependency. The host supplies viewport/DPR, mobile
camera, bounded focus/attention and reduced-motion state.

Environment modules and images load on demand with revision-guarded selection.
The old essay remains intact until required assets are ready; failed loads are
reported visibly. A short, reduced-motion-aware paper reveal avoids mixing
old and new content. Core modules and the first material are preloaded to avoid
an extra import waterfall. Background rendering is capped at 1.25 DPR and
approximately 24 interaction-driven updates per second, independently of the
paper under the pointer. It stops when settled or out of view. Static backplates
remain the progressive fallback; lost/restored contexts and page lifecycle
events are handled without removing reading access.

Scene lighting also supplies paper normals and the direction of the soft cast
shadows. Paper fronts retain their own readable inks rather
than inheriting a dark environment's light UI text. Palettes keep navigation and
controls legible, and source links hidden for visual calm reveal a proper
keyboard evidence panel on focus. The material renderers are authored optical
and surface approximations, not claims of calibrated physical simulation.

The original Altera files still live only in the ignored local evaluation
directory. Public output uses the licensed fallback fonts; no private font
binary, texture or path is published. No deployment settings, DNS or CNAME
changes are made.

Current acceptance uses `test_showcase.py`, `test_gallery_entrance.py`,
`test_archive.py`, the static source/metadata/series suites and the ordinary
payload budgets. Visual review compares all five actual paper compositions at
desktop and phone sizes, not just standalone backplates.

## Previous direction: loose research sheets

This pass concentrates on the paper object, not a complete set of essay worlds.
The book bindings, colored covers, shelf and oversized floating book titles have
been removed. The first surface is a neutral desk with one loose, slightly
turned research sheet. A metal clip sits on its top-left margin. The sheet
prints the selected essay's original title and description beside an original
stippled geometric grid. The diagram is decorative, not a visualization of
measurements or claims from the essay. All twenty essays remain selectable,
with their original reading URLs. Unique per-essay backgrounds are deferred.

`tools/library.py` renders the native paper, accessible text, reading links and
the small local note dataset. `site/note-grid.svg` is an original vector print.
`site/library.js` draws a high-resolution paper texture using the currently
loaded local fonts, and manages pointer capture, selection, keyboard controls
and the floating document-space layer. No font or rendered texture is uploaded.
`site/paper.js` contains a 513-vertex sheet mesh and a small native WebGL renderer:
structural, diagonal and soft bending constraints keep the paper coherent while
a grabbed vertex lifts. A damped carrier and inertial release let the print
move, curl, drift and settle rather than snapping back to its original position.
The clip follows the deformed top edge; the soft shadow responds to its height.

Pointer manipulation is confined to the sheet; normal page scrolling remains
native elsewhere. The sheet lives in document coordinates, so it can be carried
down the page, including edge scrolling while held. Releasing pointer capture,
pointer cancellation, window blur and document visibility changes finish the
gesture. Arrow keys move a focused sheet; Enter/Space lift and release; Escape
and the persistent Return action restore it to the desk. The frame loop stops
after settling and on page hide. Reduced motion uses direct positioning without
inertia. Forced colors use the native paper instead of the canvas.

The original HTML remains the no-JavaScript/module-failure reading path.
WebGL unavailability or context loss is explicitly reported with a draggable
flat-paper fallback; restoration rebuilds the renderer. Equivalent current-note
headings and description text remain available to assistive technology outside
the canvas. Print uses the native sheet. The original signature, essay bodies,
illustrations in the catalog, series order, search and reading tools are retained.
The Altera preview remains private and loopback-only; public output uses the
licensed fallback fonts described below.

`test_gallery_entrance.py` now checks the research-sheet prototype on home and
archive at eight widths, all real note data, mesh strain/deformation/settling,
dragging and release, carrying, reset, keyboard controls, history, reduced motion,
print, and native/module/WebGL fallbacks. `test_archive.py` retains the complete
search and growth tests. These supersede the earlier shelf/gallery acceptance
contracts recorded below.

## Previous direction: the reading room

The homepage and archive now open on an immersive, full-viewport essay library
rather than an image-and-text gallery. A charcoal stage, large Altera/Newsreader
headline and seven visible dimensional editions give the original illustrations
a physical presence. Each edition is an original CSS composition using existing
artwork at its native ratio, with a paper-colored frame, real title and author.
No Stripe code, cover artwork, fonts or models are reused.

`tools/library.py` renders the complete collection as ordinary reading links.
`site/library.js` progressively arranges the links into a perspective shelf.
The active essay drives the full headline, category, measured reading time and
reading link. Neighboring covers select an essay; the active cover opens it.
Buttons, Left/Right/Home/End keys and horizontal touch gestures all share one
selection path. Native vertical scrolling and modifier-click links remain
untouched. `?essay=<slug>` restores a known selection across reloads and Back.
There is no autoplay, scroll interception, WebGL, animation loop, storage or
remote runtime API. Reduced motion disables transitions. Without JavaScript
(including module-load failure), the complete shelf remains horizontally
scrollable with native links. Print exposes every edition.

The shared signature is the existing reversed SVG over the dark entrance.
The homepage's four-part series is a typographic feature with ruled, illustrated
chapter rows, not another card grid. All original excerpts and authored series
order remain. The archive follows the shelf with an ivory index: small uncropped
thumbnails, full titles, descriptions, reading actions and word-thread links.
The existing passage search, theme filter, reset, compact mode and source links
are unchanged. Linked searches arrive directly at the index.

320px responsive derivatives avoid serving full-size covers to book-sized
surfaces; 640/960px and originals remain available. Home and archive load only
the shelf controller they use; the retired archive arrival animation no longer
loads. Public output uses the licensed fallback fonts. The private Altera
evaluation and its loopback/license boundaries described below remain intact.

Current acceptance: `test_gallery_entrance.py` exercises both reading rooms at
eight widths, every essay, click/keyboard/touch selection, history, full-ratio
art, reduced motion, print and native/module-failure fallbacks. `test_archive.py`
retains full search/error/growth coverage with the new index geometry;
`test_navigation.py` covers the unchanged natural-flow mastheads and reader.

## Previous direction: editorial publication

The new direction combines Stripe Press's publication-led hierarchy with the
Altera reference's expressive type contrast, without copying either site's
assets or interfaces. Original essay text, cover art, photographs, canonical
routes, four-part series order, reading tools, and both signature SVGs remain.

The opening is a large `future(memo)` masthead, followed by the existing
description and role credit, then the archive-lead featured essay. Fine rules,
compact measured reading-time labels and an even two-column collection replace
the staggered sage gallery. The palette is warm ivory, near-black and a muted
ochre series field. Mobile stacks the same content; artwork is never cropped,
tinted, or given an artificial book cover. The homepage still has no JavaScript.
Shared navigation remains natural-scroll, and the footer uses a smaller closing
signature. Article titles use the display serif while the reading measure,
passage anchors and responsive guide/notes controls are preserved.

The public build uses existing licensed Newsreader for display/reading,
Instrument Sans for interface text, and DM Mono for metadata. A private,
loopback-only evaluation uses Altera Sharpe Regular for display, Altera Sans
Regular/Extrabold for the interface and collection heading, and Altera Text
Regular/Extrabold for reading. Original italic emphasis retains Newsreader;
there are no supplied Altera italics or variable axes. These are static,
unmodified OTFs, not a simulated variable font.

`tools/private_fonts.py --altera <folder>` validates the supplied license hash
and imports only the five selected faces into ignored `.private-preview/fonts`.
`tools/serve.py --private-fonts` injects `tools/preview_altera.css` in memory,
rejects non-loopback Host headers and cross-site font embedding, serves private
responses with `no-store`, and labels the preview. Neither private fonts nor
evaluation CSS enter `docs/`. Public deployment with Altera requires a web
license; the free-personal-use EULA explicitly excludes public websites.
The existing Kyoto evaluation profile remains available through `--kyoto`.

`test_gallery_entrance.py` covers the new masthead, original feature/series
content, seven responsive widths, alignment, focus, reduced motion and no-JS
reading links. Pass `--private-fonts` for the Altera preview. `test_preview.py`
covers public/private isolation and the selected font profile.

## Previous direction: sage observatory / writing gallery

The following notes record the prior composition. The editorial direction above
supersedes its palette, typography, homepage masthead and staggered layout.

The approved sage observatory now opens with a direct Gallery entrance:
an integrated autograph masthead, introduction and exact role credit on the
sage/grain field, followed by one generous original artwork and its complete
linked essay title. The four-part **The Future of Design** series follows below;
all twenty essays are at gallery
scale in `/futurememo/`, and full-ratio frontispieces on every essay arrival.
Natural-scroll autograph mastheads, a continuous sage surface, Instrument
Sans / DM Mono hierarchy and dark forest footer form a shared writing-first
frame. Light(works) is no longer a homepage scene; its 22 photographs and
full-view behavior remain intact at the parked `/lightworks/` route, without
primary navigation or footer promotion. The shared main navigation is exactly
**Future (Memo)** (`/futurememo/`) and
**About (Me)** (`/about-me/`), including the preserved renderers. The first link
always opens the complete archive, not a homepage fragment. Primary footer
labels match; the memo description remains in the site-notes disclosure.
The composition applies the
published [Frontend Design Review: Creative Frontend Design](https://raw.githubusercontent.com/microsoft/skills/main/.github/skills/frontend-design-review/SKILL.md)
workflow: explicit observatory concept, asymmetry, scale contrast and matte
material craft. Blink informed the spatial hierarchy, not the artwork or code;
no proprietary fonts, branded diagrams, animation or scroll mechanics are copied.

`tools/foundation_home.py` renders the homepage; `site/gallery-home.css` scopes
the chosen cover and single painted opening surface to that page.
`site/foundation.css` retains the shared fields and lower composition.
`tools/writing_frame.py` and `site/frame.css` share the navigation,
autograph masthead, footer, material/spacing tokens, display section headings and
readable action styles. Primary reading actions use a forest square arrow;
secondary actions have a clear baseline rule. Both have 44px-plus targets, without
restyling authored inline links or source citations.
The homepage series and shared footer follow the masthead's responsive gutters.
Balanced display headings and roomier line spacing keep the existing staggered
gallery readable; the role credit is secondary, and a fine rule anchors the featured
essay caption. Reading arrows respond to hover and keyboard focus with a short color
transition, disabled for reduced motion and forced colors. Artwork, authored copy,
navigation, and the JavaScript-free homepage remain unchanged.
`site/writing.css` carries the gallery field and typography through all public
pages; `.sheet` is transparent rather than a separate white slab. Newsreader
remains the long-reading face, and internal essay headings retain their scale. Support-page
content is unchanged. All artwork is still, uncropped, untinted and displayed
at its native aspect ratio. Responsive `sizes` match the new scale; sources
include 640/960px derivatives and full original files.
The archive opens on art, not utilities: a native Search & explore disclosure
holds the complete passage search, theme filter and compact-list controls.
Linked searches open the disclosure automatically; without JavaScript it
explains the limitation and retains the complete native essay list.
`/futurememo/` uses aligned, full-width editorial rows: uncropped original art
and a consistent copy/action column, separated by full-width rules. Phone rows
stack the image and copy. There are no arbitrary essay numbers, staggered
offsets or detached arrow-only links. The shared **Read essay** action leads;
measured word counts and word-thread links remain secondary and available.
Compact mode removes the artwork and description, not the reading action or
word-thread link, and uses the full row width without an empty number gutter.
Archive branding and native invitations do not promise a fixed-size
collection. Search/result and theme-member counts derive from the supplied
rows. Passage numbers remain meaningful source references, not archive rankings.

`tools/foundation_art.py` produces original parametric SVG line studies and a
seeded static 160px grain tile. `site/motion.js` combines slow 24-second carrier
transforms with three native SVG `animateMotion` / `mpath` tracers. Each tracer
references an actual visible closed ribbon path in the same carrier coordinate
frame. Opposite eighth-step lanes join through the half-twist; no open half is
closed with a chord. The three cycles take 48, 60 and 72 seconds at constant path
speed. Fixed origin markers explicitly reference their construction axes and
share the axes' carrier, rather than drifting independently.

Each scene has a dedicated paint-contained, clipped field separated from copy
and controls. The page budget is at most two visible scenes, two WAAPI carrier
tracks and three native followers sharing one SVG clock; no JavaScript frame
callbacks, geometry reads, storage or network requests. IntersectionObserver,
document visibility and page lifecycle events pause **both** WAAPI and native
SVG timelines. Reduced/forced/print media remove
native intervals and restore canonical static path positions; returning to
ordinary media starts fresh cycles on resume. Decorative motion initializes
independently of navigation controls, once per document; the requested Pause
button is absent from the markup, with no replacement settings UI or divider.
Reduced motion, forced colors, print and no-JS retain complete static content.
The module is initialized once per document and survives bfcache restoration.
There is no preloader, scroll interception, new app host or runtime model call.
Safe-area insets and native scroll padding keep section headings and keyboard
targets clear, without scroll-state JavaScript or hide/reveal behavior.
At 700px and narrower, the
header has two calm rows with the complete labels at 12px and 48px touch
targets. Shared row-height/count tokens determine its height and clearances.
All public pages have an integrated, left-aligned autograph masthead. It is a
transparent, document-positioned header over reserved cover padding, and scrolls
away with the opening. One continuous cover surface paints the sage/grain wash
behind both masthead and introduction/artwork; there is no independent header
background, pinned strip or transition. The same natural-flow behavior applies
to archive, article and support-page mastheads. Only the reading instruments
remain sticky: desktop rails sit 32px from the safe top; the narrow reader
toolbar sits at the safe top after the masthead leaves, with 56px source clearance.
The opening has one autograph and no separate text-name logo, card or hero
wireform. The series now leads directly to the original closing autograph/footer;
the retired atlas teaser and its decorative scene are gone. The homepage loads
no motion controller; the archive's separate decorative arrival remains.

`render_foundation()` and `archive_page()` receive the same ordered `rows` from
`content/corpus.json`. The cover feature is `rows[0]`, exactly the first rendered
archive entry, with its original image/description, complete title and URL.
This is an editorial ordering contract, **not independently verified chronology**:
all `publicationDate` values are null, and `migrationLastmod` is never used to
infer one. The UI says **Featured essay**. No sample slug controls the feature.

`content/series.json` is the separate, source-backed definition of **The Future
of Design**. Its exact authored order is Hassabis → Surface/Substrate → Design
Leaders → Future Designers (Parts I–IV). The homepage renders all four original
artworks, complete titles and canonical links; it never infers membership from
themes, backfills unrelated recommendations, or truncates the series to three.
The current archive-lead feature is outside this series. Feature selection and
the complete series order are independent.
`tools/series.py` validates the exact schema, explicit ordered part numbers,
known unique members, raw-source SHA256 and local, ordered evidence IDs.
Planned “dropping” dates in the source are not publication dates. Only these four
articles receive a series context, an original author's-note link and genuine
previous/next part navigation outside `#essay-body`; endpoints do not wrap.

Regular **Instrument Sans** supplies the deliberate grotesk hierarchy; the
existing **DM Mono** supplies small technical annotations. A 24KB static
Instrument Sans subset, its SIL OFL1.1 license and pinned source/output hashes
live separately in `site/foundation/`, leaving every original font untouched.
`tools/prepare_foundation_font.py` explicitly imports that pinned public source
using the existing `requirements-fonts.txt` tooling; the ordinary build remains
offline. The homepage requests exactly these two local font files.

The writing templates and shared frame intentionally evolve the static-only
checkpoint. Original essay bodies, metadata, passage IDs, essay themes,
search, compact list mode, gallery and public fonts are preserved. All ten
experiments, host/lifecycle API, scenes, reader margin and research sources are
preserved, but parked off the homepage until the visual direction is approved.
`build_site.journal_home_page()` retains the complete previous composition as an
explicit render function, exercised in memory by the static preservation tests.
The capability notes below describe that preserved implementation, not features
loaded by the new homepage. No alternate public demo route is introduced.

For this proposal, use the ordinary public-font preview, **without**
`--private-fonts` (the evaluation stylesheet overrides heading fonts):

```sh
python3 tools/build_site.py
python3 tools/test_site.py
python3 tools/test_preview.py
python3 tools/test_atlas_retirement.py --static-only
python3 tools/serve.py --port 8774
# In a separate terminal, with the existing Playwright environment:
python tools/test_foundation.py --url http://127.0.0.1:8774 --browser webkit \
  --output /absolute/path/to/review-artifacts
```

`--browser` also supports Chromium (the default) and Firefox. The focused check
covers 320/390/820/1440/1600px, all twenty artwork/title/URL associations, decoded
resource resolution (not WebKit's density-corrected `naturalWidth`), native links,
focus, no-JS, reduced motion and emulated forced colors. It records real changed
pixels, exact paused frames, offscreen/visibility/page lifecycle suspension and
a sampled frame budget (p95 below 50ms in headless WebKit; no site JS frame loop).
Headless visibility is explicitly emulated; offscreen suspension uses real scroll.
It saves desktop/phone compositions, motion frames and machine-readable evidence.
`tools/test_navigation.py --url http://127.0.0.1:8774 --output /absolute/path`
checks the two exact destinations, active states, masthead (fixed on the home
page, natural elsewhere)/touch bounds,
sticky reading tools, native source focus and Back at seven widths.
Use `--home-only` for a homepage-only navigation change.
`tools/test_foundation.py --motion-only --output /absolute/path` isolates actual
remaining archive motion/frozen pixels and the frame budget without rerunning
the gallery suite. It does not require a homepage scene.
`tools/test_path_motion.py --url http://127.0.0.1:8774 --output /absolute/path`
adds 2,037 rendered-marker-to-visible-path samples across full cycles at all
seven widths, with a 1 CSS-pixel ceiling, independent carrier poses, forward
progression, loop seams and fixed-origin alignment. It also inspects native
SVG clocks, not only `document.getAnimations()`, through offscreen,
synthetic hidden events, media round trips, Back and no-JS. Inspection maps:
`[data-motion-follower]` names the visible route ID, `data-motion-start` records
its static first vertex, and `[data-motion-anchor]` names an axis path with a
`data-anchor-point`. Helpers require unique stable instance prefixes for IDs.
The older `test_home.py`, cover, hierarchy, signature and playground browser
suites describe the preserved interactive composition, **not** acceptance
criteria for this writing-gallery iteration. Static checks still exercise
its renderer, original reading plates, all essays, links and source assets.
The retained ribbon is now exercised in an in-memory browser fixture, not a
published route or a restored homepage hero. Live checks still exercise the
archive origins with the unchanged motion controller, not the removed home scene.
`tools/test_gallery_entrance.py --output /absolute/path` verifies the real archive
lead, role credit, original image ratios/resolution, responsive caption and
natural header scrolling/focus behavior without rerunning unrelated reader suites.
It also checks the four series artworks at their full ratios/decoded resolution,
display section hierarchy and primary/secondary 44px-plus action affordances.
`tools/test_series.py` checks authored membership/order, source-local evidence,
invalid/stale definitions, escaped output and member-only previous/next links.
`tools/test_archive.py --static-only --fixtures /absolute/path/to/fixtures`
checks the archive renderer and writes a test-only 21-row fixture outside the
published site. Run the same tool with `--browser-only`, the same `--fixtures`
and `--artifacts /absolute/path` in the existing WebKit environment for row
geometry, full-ratio decoded artwork, search/source/error/reset/compact/no-JS
and growth checks. No twenty-first essay is added to the corpus or public site.

## Loading paths

`app.js` (about 1 KB gzipped) carries only the artwork dialog. Page modules are linked by the
pages that use them: `reader.js` on essays, `archive.js` on the archive, `questions.js` and
`questions.css` on `/research/`, and `home.js` only by the preserved journal composition.
`frame.css` is a direct `<link>` before `writing.css`; an `@import` there previously serialized
a second render-blocking request. Essays deliberately do **not** preload `newsreader-roman.woff2`:
under applied slow-4G throttling the large font competed with the hero image and moved essay LCP
from about 2.6 s to 3.3 s (score 94 → 89).
The archive's first entry is eager and high priority (it is the LCP candidate); the rest are lazy.
`tools/test_seo_feed.py` (`LoadingPaths`) pins all of this.

## Source-linked article reader

Article detail pages use a centered 640px Newsreader measure on a quiet sage
surface, with an uncropped original frontispiece and its existing full-view
control. The spatial reference was
[Making Software's GPU chapter](https://www.makingsoftware.com/chapters/how-does-a-gpu-work);
its prose, proprietary fonts and book navigation are not copied. Home, archive
and their exact path-following motion are unchanged. Article-only decorative
motion is omitted so nothing moves behind prose or reading notes.

Article presentation uses one opening illustration. The explicitly reviewed
exception in `tools/article_art.py` promotes the complete wide illustration
`9fe1e028baa0.webp` in *How Future Designers Will Win in the Age of AI* to that
opening and omits only its former, uncaptioned leading-body occurrence.
The raw source and portrait metadata cover remain unchanged for archive,
homepage/series and sharing. Raw-source and image SHA256s, metadata identity,
and the exact anchorless opening shape must still match; changes fail for
review rather than silently removing a figure. This is not first-image or
duplicate-image detection. All seven captioned Cowork screenshots stay in place.
Lead dimensions, responsive resources and both full-view links follow the
rendered image, using the existing 640px/390px height-aware sizing.
`tools/test_article_art.py --static-only` audits the 20 leads plus seven supporting
images and exercises stale/changed-source guards. Its `--browser-only --artifacts
/absolute/path` mode checks image ratios/resolution/viewers at 390/1028/1440px
and the affected reader's guide/source/progress/Back/no-JS behavior.

`site/reader-detail.css` supplies the article-only composition. At 1280px and
wider, the left AI reading guide and right progress/AI notes are independent,
sticky grid children. Desktop rails are 188px
wide, with symmetrical 64px gutters at 1280px, 80px at 1440px and 96px at 1600px;
the centered prose remains 640px and sidebar type sizes are unchanged.
On narrower enhanced views, the controller moves those same nodes into a native
Guide & notes disclosure; it never duplicates their
contents or handlers. The mobile/tablet compact progress bar is opaque; the
main masthead remains transparent and scrolls away. Opened tools have their own
bounded scroll area.
Only these reader rails and the compact tools panel hide native scrollbar
tracks/thumbs; wheel, touch and keyboard/focus scrolling remain native. The
page scrollbar and reading-progress indicator are unchanged.
`tools/test_reader_scrollbars.py --output /absolute/path` checks overflowing
short-viewport rails and compact tools, wheel isolation, end-link keyboard access,
source focus and body progress without running the full reader suite.
Without JavaScript, both rails remain native, in-flow disclosures on narrow
screens and separate columns on desktop; enhancement-only controls are hidden.

All twenty companions in `content/reading-guides/` are explicitly AI-authored
supplements, not published author text or live/community comments. Their 141
sections, 268 concise bullets and 93 observations/questions are individually
source-linked. The active guide section reveals its points; readers can also
open another section manually. Notes follow the current section, with an
explicit empty state and a Show all AI notes option. Complete original headings,
section lengths, word lens, source connections and paragraph controls remain
under Explore the original text. Paragraph tools are also available on focus,
hover and native targets, without a permanent glyph beside every passage.

`tools/reading_guide.py` validates the exact version-1 schema, AI attribution,
raw-source SHA256, unique IDs, ordered original anchors and section-local
citations. Plain data is HTML-escaped. A normal build requires complete,
non-stale coverage; invalid or missing companions fail explicitly. To import
an already authored set, validate/copy it before the ordinary build:

```sh
python tools/import_reading_guides.py /absolute/path/to/authored-guides
python tools/build_site.py
python tools/test_reading_guides.py
python tools/test_reader_detail.py --url http://127.0.0.1:8774 \
  --output /absolute/path/to/reader-review
```

The browser test uses an existing Playwright WebKit runtime. It exercises all
twenty guides and source targets, seven widths from 320 to 1600px, separate rail
placement, body-only 0/mid/100 progress, keyboard/disclosure flows, native
fragments, Back, media, no-JS and idle-work bounds. The static check preserves
all 1,592 original anchored blocks, not just the 1,387 measured leaf passages.
`tools/test_browser.py` continues to cover the original optional reading lens,
archive search and photography viewer.

Reading progress measures scroll position within `#essay-body`, excluding the
arrival artwork/title, rails and footer; it makes no comprehension claim. The
companion uses coalesced event-driven updates, not idle polling, and performs no
model/network/corpus requests or web-storage writes. A namespaced
`history.state.readerPosition` is recorded only on page exit, preserving other
history state. On a history return, one guarded restoration after fonts and the
browser's return frame prevents WebKit from replacing manual reading position
with an old source fragment. It is cancelled by user input or suspension; fresh
fragment navigation stays native and no repeated corrective scrolling occurs.

## Preserved journal design

The internal-page shell is full-bleed paper, without an inset sheet, viewport
surround, or outer shadow. Responsive inner padding and narrow essay measures
keep the full-width layout readable. Six exact core colors are centralized in
`site/journal.css`: forest `#1B2915`, green `#305831`, stone `#D7CDB8`, paper
`#EFEDE6`, white `#FFFFFF`, and ink `#191919`. Existing semantic `--cp-*` aliases
use those sources. Stone-on-paper is decorative, never an important text or
control boundary. Engraved theme pigments may vary; original cover and
photograph pixels are never recolored or filtered.

## Source of truth

| Path | Purpose |
| --- | --- |
| `content/essays/*.html` | Complete, editable essay bodies, with persistent heading and paragraph IDs. |
| `content/corpus.json` | Titles, excerpts, local cover paths, editorial themes, original text fingerprints and migration-date provenance. |
| `content/cover-descriptions.json` | Descriptive alternatives for the original illustrated essay covers. |
| `content/reading-guides/*.json` | Reviewed, source-hashed AI guide bullets and supplemental notes for all twenty essays. |
| `content/pages/*.html` | Preserved About, About the Memo, FAQ, report and store content. |
| `content/photograph-descriptions.json` | Descriptions of visible photographs, in original gallery order; not inferred locations or dates. |
| `content/research-example.json` | Public-data record schema and empty evidence register; no live ingestion. |
| `content/question-atlas.json` | Retired historical source-pair configuration; not imported or required by production builds. |
| `docs/assets/img/` | **Committed source image originals from the migration.** The builder reads these; do not delete this directory when rebuilding. |
| `site/` | Authored CSS, ES modules, favicon and fonts; copied to `docs/assets/` except the three explicitly retired atlas assets. |
| `site/suff-syed-signature.svg` | User-supplied, visually validated vector autograph; exact master paths, not a font or embedded raster. |
| `tools/corpus.py` | Deterministic passage extraction, word counts and lexical-neighbor ranking. |
| `tools/reading_guide.py`, `tools/import_reading_guides.py` | Strict companion validation, escaped rendering and validated set import. |
| `tools/build_site.py` | All routes, responsive images, searchable corpus, RSS and sitemap. |
| `tools/seo.py` | Open Graph/Twitter tags, JSON-LD, and the default share card (`/assets/share-card.jpg`). |
| `tools/dates.py`, `tools/set_publication_dates.py` | Validation of sourced publication dates and the helper that records them in `content/corpus.json`. |
| `tools/perf.py`, `perf/` | Lighthouse baseline runner, committed baseline and payload budgets. |
| `.github/workflows/ci.yml` | Build, `docs/` freshness check, static tests and payload budgets on every push and pull request. |
| `tools/foundation_home.py`, `site/foundation.css` | Observatory homepage and curated artwork exhibition. |
| `tools/writing_frame.py`, `site/frame.css`, `site/writing.css`, `site/motion.js` | Shared writing frame, gallery/reading styles and bounded decorative motion. |
| `site/reader-detail.css`, `site/reader.js` | Centered article, responsive AI rails, body progress, history restoration and optional lexical reader. |
| `tools/foundation_art.py`, `site/foundation/` | Original line studies, deterministic grain generator and licensed homepage font/provenance. |
| `tools/journal_home.py`, `tools/journal_questions.py` | Opening artwork and local question/research instruments. |
| `tools/question_atlas.py`, `tools/retired_atlas_checks.py` | Dormant atlas implementation and historical checks, not current-site acceptance. |
| `docs/` | Complete generated site and the preserved `CNAME`. Do not hand-edit generated HTML. |

The one-time migration used the existing committed static pages as the full-text
authority. `tools/migrate_content.py` documents that offline extraction; it is
not part of the normal build and deliberately refuses to overwrite existing
content. `tools/lib.py` is the original Squarespace conversion utility, retained
for provenance only. Regeneration no longer needs ignored `scrape/raw/` files,
the original checkout, git history, or remote image downloads.

## Build and preview

Python 3.9+ is supported. Use an isolated environment:

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python tools/build_site.py
.venv/bin/python tools/test_site.py
.venv/bin/python tools/serve.py --port 8766
```

Open `http://127.0.0.1:8766/`. The local-only threaded preview serves the same
custom 404 document as Pages. Relative-to-root URLs assume the existing custom
domain; a repository-subpath deployment is not supported.

The build has no network access or current-clock inputs. All twenty full bodies
and image originals remain local. Responsive 640px and 960px derivatives are
generated from committed originals with Pillow. Repeating the build with the
pinned Python dependencies produces the same output bytes.

## Type and editorial structure

**Newsreader** supplies editorial text, introductions and long-form reading;
**DM Mono** supplies restrained technical labels, counts and data controls.
The distributable build also uses Newsreader for display. Both are self-hosted,
openly licensed faces. There are no runtime font CDN or foundry requests.

`site/journal.css` centralizes `--font-display`, `--font-reading`, `--font-ui`
and `--font-technical`. Newsreader has a real 400–700 variable range in
both roman and italic, preserving its optical-size axis with automatic optical
sizing. DM Mono uses actual 400 and 500 roman faces.
`font-synthesis: none` prevents imitation bold/italic, and `font-display: swap`
keeps reading available during loading. Four subset WOFF2 files total about
347 KiB.

The exact upstream revision, source/output SHA256 hashes and processing are in
`site/fonts/provenance.json`. Both SIL OFL 1.1 licenses accompany the fonts in
source and generated output. The ordinary build copies these committed assets
offline. To explicitly reimport the pinned Google Fonts sources (requires
network access, only when updating fonts):

```sh
.venv/bin/pip install -r requirements-fonts.txt
.venv/bin/python tools/prepare_fonts.py
```

The preserved journal composition opens with a personal identity cover: the signature, the supplied Microsoft role,
and an inline invitation into writing, the reading plate, photography and open
research. `journal_home.render_cover()` owns that introduction; the shared layout
places its single global header immediately below it on home only. The cover
uses about 60% of the viewport, growing intrinsically on short/narrow screens
rather than clipping the exact copy. The real featured story starts underneath.
With JavaScript, the header is fixed outside the page flow and remains invisible
and inert until the cover leaves view. An `IntersectionObserver`, not scroll
direction, controls that state; returning to the top hides it again. An early
capability marker avoids an initial menu flash or reserved header gap. Without
JavaScript (or the observer API), the same header uses ordinary flow and native
sticky positioning. There is no duplicate menu or animated layout shift.
A `ResizeObserver` updates content-anchor and keyboard-focus clearances when
type or viewport dimensions change; CSS provides responsive fallback clearances.
The header itself is excluded from those offsets, so focusing its links does not
push it away. Other routes retain their ordinary header.

The cover alone has an edge-to-edge forest ground, white signature/link/focus
accents and warm paper/stone supporting text. The story and normal header keep
their light paper ground. Cover hover/visited states are scoped to remain legible.
The autograph is the sole visible masthead inside `h1#cover-title`, with no kicker
or duplicate sign-off mark. The heading retains the accessible name “Suff Syed”
using the existing visually hidden text pattern; the unchanged role sentence
also gives the readable full name. Responsive sizing enlarges the signature
without stretching or cropping it. Its 350×148 viewBox and explicit image
dimensions preserve proportions and avoid a load-time shift. The local SVG has
one compound outline, forest/currentColor ink, and no raster, scripts or external
references. The builder derives a white reversed version for the dark cover by
changing only the SVG's root color; the traced path geometry and source master
are unchanged. The image has an empty alt to avoid repeating the heading's
accessible text. The supplied validated master is preserved byte-for-byte.
In forced-colors mode, the same SVG supplies an alpha mask painted with the
user's `CanvasText` color. The image keeps its layout space but is not painted.
Only the mask preserves its explicit system-color fill; the page retains normal
forced-color adjustment. Both light and dark high-contrast schemes therefore
show the same signature and accessible heading without changing the normal theme.
The current master uses the approved balanced fountain-pen refinement: lighter
broad strokes with the hairlines, entry/exit tips and natural width variation
retained. Its source framing is unchanged; the refinement lives in the outline,
not CSS thinning or a uniform-width stroke. Commit `5d440a7` preserves the previous
heavier master for comparison.

`site/signature.js` optionally fills that exact silhouette with a fixed DM Mono
punctuation grid. The 1.35-second resolve uses at most 6.7 updates/second; afterward,
only two randomly selected glyphs change every 320 ms. A faint original-vector
underlay preserves the hairlines (22% on desktop, 30% on phones). The canvas is
decorative and does not add text to the heading's accessible name. A native
Pause/Resume control sits outside the heading on the existing continuation row.
One timer stops entirely when paused, offscreen, hidden or leaving the page.
Pause intent and resolve progress survive visibility/preference changes; there is
no storage or network service. The grid is capped at 3,000 cells, DPR at 2, and
each of the two canvas surfaces at 600,000 pixels. Mask sampling and font/style
measurements happen during preparation/resizing, never in the animation tick.
The original image remains until the local font and mask are ready. Reduced
motion, forced colors and printing use the static vector with no active control;
unsupported or failed initialization retains it and emits a diagnostic warning.

### A little room to play

The signature is also a native, keyboard-accessible entry into ten ephemeral
cover experiments. `site/playground.js` owns the single registry and host;
`site/playground-api.js` documents the fixed v1 module contract. Opening replaces
only the cover's visible content. The original introduction remains an inert,
invisible layout spacer, preserving its responsive height; the rest of the site
is neither locked nor made inert. Close or Escape returns focus to the signature.
The chooser selects any experiment directly; Another uses a nonrepeating,
in-memory shuffle bag. Closing or switching discards the current work.

Only the selected module and its scoped CSS load on entry. The separately fetched
`playground-data.json` contains all 22 actual gallery photographs at screen-sized
resolution and one complete original reading-plate passage per essay, with real
source anchors. The builder preserves the corpus's inline punctuation and text
joins; it neither fabricates passages nor changes the originals. Material passed
to modules is deeply frozen. No photo, audio, Worker or experience payload is
requested by the host before entry, and it uses no storage or backend.

Each fresh mount gets an AbortSignal, seeded PRNG, palette, material and explicit
status/error callbacks. Controllers start inactive; the host distributes available
dimensions, preferences and visibility. Switch/Close abort pending fetches and
mounts, deactivate and destroy the old controller, and dispose any controller that
arrives after cancellation. Loading failures are visible with Retry and Close.
Module-reported action errors remain visible without discarding the editor or
last successful result; thrown mount/lifecycle failures tear down the instance.
The signature is suspended separately while the host is open, preserving its
own user-pause choice. Only loaded code and styles are retained between instances.
Each mount waits for the journal stylesheet, then reads and validates an immutable
six-color palette. It is never captured during early module evaluation: WebKit
can execute the host before that stylesheet has arrived. Invalid tokens prevent
mounting with an explicit diagnostic, and Retry reads the restored stylesheet
again rather than retaining bad colors.
The status footer has a reserved height so announcements cannot resize an active
drawing surface or change a composition. All tools scroll inside the cover when
space is tight; no full-screen modal or document scroll lock is used.

The experiment chrome is one 44px utility rail rather than a second journal
heading. Choose, Another and Close retain their native names and hit targets;
entry focuses the visible chooser. A hidden semantic heading still names the
region. The solid rail and 42px status footer protect text contrast from the
decorative field. Each experience now has its own composition, type and material.

| Experiment / world | What happens locally |
| --- | --- |
| Scratch terminal / phosphor workstation | Bounded drawing language, short-lived Worker, three examples, Run/Stop/Reset and line/column errors; never JavaScript or a shell. Phone Code/Drawing views keep the artifact large. |
| Ink studio / tactile drawing desk | Fountain/round nibs, pressure/velocity, erase, undo and PNG export. Tools holds nib/size/color and Clear; arrows and Space draw on the dominant paper. |
| Pocket darkroom / safelight contact print | Exposure, contrast, seeded grain and forest duotone alter only a visitor copy. Develop print exposes controls; original/edited comparison stays in reach. |
| Type garden / kinetic typography poster | Attract, repel or flow the autograph's glyphs on acid paper, then Re-form. This interactive canvas is the sole signature scene; Pause and reduced-motion Step remain. |
| Blackout poetry / cut-paper collage | Keep/remove words from a complete original paragraph with exact order and separators. A pinned visitor-remix slip stays visible; Tools holds brush/reset/source details. |
| Agent terrarium / nocturnal habitat | Seeded rule-based agents, editable food/walls and real Step/Run/Pause/Reset. Rules/World views expose parameters without presenting decorative trails as model results. |
| Assumption lab / scenario instrument | Dominant numerical ledger and calibrated inputs. Readout/Adjust views retain feedback on phones; invented constants, formulas and omissions remain explicit, not forecasts. |
| Sound loom / rhythm machine | Five pitches and eight tactile step keys; Tune/Keys switches views. Only Play creates audio; Stop, inactivity or Close closes it. Real played steps may pulse the backdrop. |
| Generative postcard / postal atelier | A raised print combines a real photograph, exact source sentence and attribution. Edit postcard reveals controls; New variation and PNG export leave originals untouched. |
| Signal / noise / pocket arcade | A seeded 60-second, eight-fragment game with bold clock and steering controls. The functional autograph reveal stays separate from decorative pixel fragments. |

Module CSS is the single source for eight `--pg-world-*` theme tokens and
`color-scheme`. Only that theme block also matches
`#cover-playground[data-world="<id>"]`; all other rules remain scoped to the
module's `[data-experience]` root. The host never has `data-experience`. World
colors do not replace the six semantic `context.palette` colors used for drawing,
image processing or exports. Module-local `--font-display` can select public or
native type without affecting the journal or importing private fonts.

`site/playground/scene-engine.js` and `scene-profiles.js` load only after entry.
Nine profiles use the unchanged autograph mask with code punctuation, dry-ink
stippling, halftones, real passage-word fragments, trails, pixel fragments,
rhythmic columns, coordinates or postal characters. Type garden owns its existing
interactive signature instead. Decorative layers are pointer-transparent,
`aria-hidden`, behind functional surfaces and absent from their exports.
`data-world-signature` identifies the layer; `data-scene-status` becomes `ready`
only after a real first paint or static preference treatment, and `failed` when
an explicit warning retains the already-loaded cover vector as fallback.

Optional `context.pulseSignature()` is backwards-compatible, inactive-safe and
coalesced: a response lasts 500ms, renders no faster than every 90ms, and cannot
restart within 1.1 seconds. Settled, hidden, offscreen and closed scenes schedule
no work. A scene caps at 3,000 cells, DPR 2 and 600,000 backing pixels; pending
image/font/import work is bounded and abortable. Forced colors use a static
system-color vector; reduced motion never starts the response loop.

Ink sheets cap strokes at 96, points per stroke at 900 and total points at 12,000.
The scratch interpreter caps input, syntax, loops and operations, with a 120 ms
execution budget and 1.5-second Worker watchdog; every run releases its Worker.
Canvases cap DPR at 2 and backing pixels at one million. Simulations cap cadence
at 30 fps; sound uses one bounded lookahead timer and at most three notes per
step. Nothing auto-downloads, uploads, records microphone audio or persists work.
The darkroom's optional local brush is not included; its four tonal controls and
original/edited comparison are complete.

Below the cover, home keeps its deliberate sequence: one featured thought with an original cover
and primary reading action; an optional connection instrument; a photographic
pause; then one unfinished research question. All twenty selections synchronize
the opening cover, drawing, title and explicit reading destination. The drawing
key and reader perspective are native disclosures. The phone theme selector is
also a disclosure, fully expanded without JavaScript. The original scientific
drawings, full-bleed paper and full essay text remain.

The selected story is the opening's dominant headline; the site statement is
quiet editorial context. A warm stone field groups the reading plate,
and a localized forest photographic chapter separates the gallery
from the paper reading/research areas. These are chapter grounds, not an outer
page frame. The composition was informed by the published
[Frontend Design Review](https://github.com/microsoft/skills/tree/main/.github/skills/frontend-design-review)
framework's frictionless action, craft and trustworthy-behavior principles.
There is no Figma design system or claim of Figma compliance.

The reading plate follows the illustrated-field-guide principle of placing a
figure beside the prose it helps navigate, rather than treating every
illustration as an independent feature. It reuses the original engraving and
essay analysis, not another site's assets, code or fonts.

`corpus.reading_plate()` deterministically selects one complete prose passage per
essay. It prefers 35–100-word paragraphs containing at least three recurring
eligible terms; it favors up to four distinct terms, then length nearest 65
words, then the earliest passage. The fallback is eligible prose of at least
20 words. This is a mechanical entry point, not a generated summary. Up to four
words reuse the full essay's ranked vocabulary. A selection highlights the
original casing, shows exact passage/full-body counts, and traces the three most
frequent matching sections. Section links carry the exact word, section and first
matching passage into the existing lens; the full-count link carries the word and
quoted passage. The optional detour reuses the existing lexical-neighbor model.
All states change with the selected essay. A no-JavaScript visitor still gets
the whole quoted passage, measurements and native original-source links.
`site/text.js` shares token normalization with the essay reader.

### Private Kyoto purchase evaluation

The supplied PP Kyoto free/personal-use EULA permits private purchase evaluation,
**not a public website or public font redistribution**. The optional loopback
preview uses unmodified, user-supplied Kyoto Medium, Medium Italic and Extrabold
OTFs for display. It does not install them system-wide. Museum is not used.
Only use this mode with authorized local inputs and never expose or tunnel it:

```sh
python3 tools/private_fonts.py --kyoto '/absolute/path/to/PP_Kyoto_-_Free_for_Personal_Use_v1.0.zip'
python3 tools/serve.py --port 8766 --private-fonts
```

The importer checks the supplied license and records hashes in ignored
`.private-preview/fonts/`. The server binds only to `127.0.0.1`, rejects other
Host names and cross-site font requests, and applies `tools/preview_typography.css`
only to in-memory responses. Private responses are not cached. Proprietary
binaries and evaluation CSS never enter `docs/`; the normal build has no dependency
on them. The local preview explicitly labels the evaluation. A proper web license
and a deliberate production integration are required before publishing Kyoto.
Keep `.private-preview/` ignored and do not copy it into public assets.

## Editing and adding writing

1. Edit `content/essays/<existing-slug>.html` and its metadata in
   `content/corpus.json`. Preserve IDs on existing passages even when correcting
   their text: those IDs are public deep links.
2. For a new paragraph or heading, choose a new, unique, permanent ID, such as
   `p-maintenance-cost` or `h-the-next-question`. Headings, paragraphs, standalone
   list items, quotations, captions and nonempty preformatted text need IDs.
   Nested list items containing paragraphs are measured at paragraph level.
3. For a new essay, add a metadata entry and full HTML body. `slug` is its
   canonical URL suffix; `no` is a stable collection identifier, **not a
   publication ranking**. Choose one of the five editorial themes. Put its local
   image in `docs/assets/img/`; use a substantial cover, not a gallery photograph.
4. `originalTextSha256` protects the migrated text from accidental loss. An
   intentional author edit requires explicitly accepting the new fingerprint:
   `corpus.content_digest()` computes normalized HTML text. Review the textual
   diff before updating it. Never update a fingerprint just to silence a failing
   preservation check.
5. Build and run the checks. Adding new essays intentionally requires updating
   the migration-baseline assertions (20 essays / 22 photographs) in the tests.

Sources allow ordinary semantic HTML, lists, links, images and inline emphasis;
active markup and unsafe URL schemes fail the build. Keep citations as original
links and footnote IDs/backlinks as authored HTML. There is no automatic claim
rewriting or generated article text.

Publication dates are recorded only when verified (all 20 now are, from the original Squarespace `publishOn`); an unverified one stays `null`. `migrationLastmodLabel` describes
the historical sitemap field only. The site does not claim those are publication
dates, and RSS omits `pubDate` rather than inventing one. A verified date is
recorded with `publicationDate` (`YYYY-MM-DD`) **and** `publicationDateSource` in
`content/corpus.json` (`tools/set_publication_dates.py` does this); a date without
a source fails the build. Dated essays then get RSS `pubDate`, `article:published_time`
and JSON-LD `datePublished`, and a fully dated feed is ordered newest first.

## The reading model

All 1,387 nonempty text passages are modeled, not just introductions or excerpts.
The current complete corpus measures **45,284 words** under the shared tokenizer:
runs of English letters/digits with optional internal apostrophes or hyphens.
The older loose HTML counter reported 45,308. The difference is tokenization,
not abridgement; normalized full text is checked for every essay.

Each heading starts a section; the opening is its own section. Section weights
include headings and captions. The map and text index jump to the same stable
anchors. The optional lens supports exact, case-insensitive full-word recurrence,
section-scoped counts, original passage jumps and transparent cross-essay
connections. Curly and straight apostrophes compare equally; plurals and
hyphenated terms are not stemmed. Counts, highlighting and selection use this
same rule. Search and storage strings never become HTML.

Lexical neighbors compare prose paragraphs, list items and quotations of at least
20 words in different essays. Tables, code, captions and headings remain fully
counted and searchable but are excluded from prose-neighbor suggestions. Four
tables flattened by the previous migration have been restored from the original
raw HTML, with unchanged text and stable passage IDs; their source structure is
now committed and needs no raw files to rebuild.
Two shared eligible words are required; function words, numbers, short words and
“AI” are excluded. Ranking sums squared `log(1 + N / df)` weights over shared
words, divided by the geometric mean of the vocabulary sizes. Ties use slug and
ID. At most three different essays are returned. Every suggestion names its
shared words and links directly to its source passage. This is not semantic
truth, agreement, confidence, influence or fact-checking.

The archive searches case-insensitive literal phrases through the full passage
index, loaded only when needed. Its compact list and theme filters remain useful
alternatives to the illustrated index. Default essays remain calm and complete;
the analytical layer is reversible and closing it removes all highlights.

## Local instruments and privacy

### Retired question atlas

The question atlas has been removed from the public site, including its home
teaser, archive index/map, research entry point and methods explanation. Nothing
replaces the graph. Old external archive fragments naturally open the ordinary
archive; the report's former Design-index link now uses the existing theme filter.
Ordinary questions, essay themes, genuine series navigation, AI reading guides,
notes and measured lexical connections are independent and remain available.

`content/question-atlas.json`, `tools/question_atlas.py`, and the three
`site/atlas*` assets remain historical source only. Production does not import
the implementation, read its configuration or require passage coverage or graph
topology validation when posts change. The builder excludes exactly `atlas.css`,
`atlas.js` and `atlas-map.js` from publishing and removes only those known stale
files under `docs/assets/`; it never cleans the original image directory.
`tools/retired_atlas_checks.py` is explicitly historical and refuses current-site
acceptance runs.

`tools/test_atlas_retirement.py --static-only` audits all public pages and tests
an isolated rebuild with atlas configuration reads/imports blocked and the three
stale assets seeded. Its `--browser-only --artifacts /absolute/path` mode checks
public page requests, the natural home ending and representative series/reader
navigation. The active archive tests retain the unpublished 21-row growth,
search, filters, compact/reset, source-link and no-JS checks without an atlas.

### Reader's Margin and research

Reader’s Margin positions are optional browser-only marks, not a poll. Storage
is validated, errors are visible, and marks can be reset. No data is uploaded.
The research page is an explicitly authored scout/skeptic/synthesist
demonstration with pause/resume, milestones, reset and a visible sample result.
No external research job, live agent, credential or API key is connected.

Gallery photographs and essay covers open uncropped in a keyboard-accessible
dialog. The originals remain ordinary image links without JavaScript.
Decorative movement respects reduced motion, visibility and pause controls.
Reading, original text, section/paragraph anchors, legacy routes and full-image
links work without JavaScript; search and local instruments require it.

## Checks

```sh
.venv/bin/python tools/test_site.py
.venv/bin/python tools/test_preview.py

# Optional browser suite (install into your own environment):
.venv/bin/pip install -r requirements-browser.txt
.venv/bin/playwright install chromium
.venv/bin/python tools/test_browser.py \
  --url http://127.0.0.1:8766 \
  --artifacts /absolute/path/to/session-artifacts
.venv/bin/python tools/test_instruments.py \
  --artifacts /absolute/path/to/session-artifacts
.venv/bin/python tools/test_home.py
.venv/bin/python tools/test_cover.py \
  --artifacts /absolute/path/to/session-artifacts
.venv/bin/python tools/test_forced_colors.py \
  --artifacts /absolute/path/to/session-artifacts
.venv/bin/python tools/test_signature.py \
  --artifacts /absolute/path/to/session-artifacts
.venv/bin/python tools/test_playground_host.py \
  --require-all --artifacts /absolute/path/to/session-artifacts
.venv/bin/python tools/test_playground_integration.py \
  --artifacts /absolute/path/to/session-artifacts
.venv/bin/python tools/test_playground_scenes.py \
  --artifacts /absolute/path/to/session-artifacts
.venv/bin/python tools/test_shell.py \
  --artifacts /absolute/path/to/session-artifacts
.venv/bin/python tools/test_hierarchy.py \
  --artifacts /absolute/path/to/session-artifacts
.venv/bin/python tools/capture_review.py \
  --artifacts /absolute/path/to/session-artifacts
```

The static suite checks all full-text fingerprints; passage, section and term
counts; every related-passage reason and destination; covers and 22 photographs;
local links/assets/anchors; RSS; canonical URLs; legacy redirects; and unchanged
CNAME. Browser checks exercise real reading/search/inspection/gallery controls
at desktop, tablet and phone sizes, full-word/query safety, reduced motion,
no-JavaScript reading, and missing assets/browser errors. Additional instrument
checks exercise corrupt/denied storage, keyboard/touch axes, research playback,
pause/resume/reset and reduced motion. The home suite traverses all twenty
selections and their measured words, verifying original-case passage highlights,
exact counts, section/source links, selection resets, covers and offscreen/paused
motion. The hierarchy suite verifies actual custom-font glyph
rendering, the four public font files (plus three Kyoto faces when explicitly
run with `--private-fonts`), controls, current-section orientation and all
twenty selections at 320/390/820/1600/1920px, plus 200%/400% zoom-equivalent CSS
viewport and device-scale reflow (not browser-toolbar zoom automation).
It also checks the initial phone reading action/artwork and synchronized selected
destinations. Preview tests check public/private isolation, rejected embedding,
hash-identical evaluation bytes and nonpersistent response injection.
The cover suite verifies the exact introductory copy, the visible start of the
featured story, gap-free header reveal/inert states, four section invitations,
keyboard/touch, back/scroll restoration, direct
fragments, resize, and smooth/reduced motion at six widths with and without
JavaScript. It captures readable desktop/phone openings, boundary transitions,
the header over the story and reading plate, and the restored top state.
The forced-colors check samples actual screenshots in light/dark schemes,
verifies black/white signature contrast and compares the painted silhouette with
the normal SVG at four widths. It also checks the heading's accessible name and
confirms that page-wide forced-color adjustment remains enabled.
The character-field check records actual canvas glyph calls and frame pixels,
checks sparse substitutions on fixed coordinates, frozen pause/lifecycle states,
runtime preferences and failure/no-JS fallbacks, and captures six viewport sizes.
The cover, forced-colors and signature runners accept `--browser-channel chromium`
to use a separately installed full Chromium engine instead of headless shell.
They also accept `--browser webkit`. WebKit can verify the character field and its
forced-media stop/fallback controller, but cannot validate native forced-palette
contrast when `forced-color-adjust` is unsupported; the strict contrast runner
must still pass in a capable engine. `test_signature.py --widths 320 1600
--no-captures` runs focused phone/desktop lifecycle, painted-shape and fallback
checks without recapturing all viewport studies; `--fallbacks-only` limits it to
initialization failures, static preferences, no-JS and deep-link suspension.
The playground host runner validates source material and payload budgets, then
uses explicitly test-only route fixtures to exercise cover geometry, the complete
registry, focus/IME/Escape, signature-pause preservation, nonrepeating selection,
late-mount disposal, retry and no-JS. Fixtures are never shipped or registered as
finished experiences. `--static-only` and `--browser-only` allow separate Python
environments; module-specific tests exercise the actual creative tools.
The integration runner performs real primary actions in every module through the
actual host at phone and desktop sizes: pixels, original text, downloads, model
values, simulation state and native audio construction/closure. `--ids` and
`--widths` bound an individual rerun. `--late-palette` delays the real journal
stylesheet response by two seconds without changing its contents; use it with
`--ids scratch-terminal pocket-darkroom` to replay the startup-color regression.
The host suite also checks delayed CSS and invalid-token recovery through Retry.
The scene suite uses route-only control fixtures with the real renderer to check
actual glyph pixels, cell/backing budgets, coalesced pulse cadence, zero settled
or offscreen work, Type exclusion, late imports and explicit static fallback.
World composition is checked separately against the actual modules, not fixtures.
The five `test_playground_<team>.py` suites
cover deeper module algorithms, budgets, failure/abort paths and resource release
using artifact-only loopback harnesses. Controlled PointerEvents validate stylus
pressure; clipboard success/denial tests avoid changing the system clipboard.
Capture utilities scroll to load every lazy image before saving full pages,
readable viewport studies and individual home chapter crops; `--devices desktop
phone` limits capture to those two sizes.

## Publishing

Review and commit both sources and regenerated `docs/` output to a branch. Only
after approval should that branch be merged to `main`, which GitHub Pages serves
from `/docs`. This redesign does **not** alter deployment settings, DNS or
`docs/CNAME`; the builder deliberately never writes CNAME. Keep the existing
domain configuration unchanged.

Legacy home, tag and commerce paths redirect to their retained destinations.
Both `/rss.xml` and `/futurememo/rss.xml`, sitemap, robots, `.nojekyll` and custom
404 remain available. The store is intentionally a closed-shop placeholder,
not a checkout; subscriptions link to the existing Substack. Payment credentials,
third-party tracking, an external ingestion pipeline and live agents are outside
the static site’s scope.
