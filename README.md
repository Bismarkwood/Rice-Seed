# Seed Atlas

An interactive crop-science atlas: eight staple crops, three 3D specimen states
each, with anatomical markers anchored to the models themselves.

**Seed Library → select a seed → select one of three model states → rotate and
zoom → hover a marker to identify a structure → click to read it → open a
seed-science card for the full account and footage → lesson → quiz.**

```bash
npm install
npm run assets      # one-off: build the web-ready assets (see below)
npm run dev
```

---

## Assets

The repository ships the source assets, and they are the source of truth. They
are never regenerated or replaced — but they are not directly shippable:

| Source | Count | Size | Problem |
| --- | --- | --- | --- |
| `<seed>/<seed>-{whole,section,germinating}.glb` | 24 | **1.35 GB** | ~1.9 M triangles and 4 K textures each |
| `<seed>/<uuid>.png` | 56 | **89 MB** | 1254² opaque PNG on a cream card |

`npm run assets` derives everything the app loads into `public/seeds/`, leaving
the sources untouched:

```
npm run assets:draco     # vendor three's Draco decoder to /public/draco
npm run assets:images    # cut out backgrounds → trim → WebP          89 MB → 10.3 MB
npm run assets:models    # simplify → resize textures → Draco     1.35 GB → 11.6 MB
npm run assets:thumbs    # render each GLB offline for the selector + library
npm run assets:globe     # rasterise the globe's land + per-seed growing textures
```

A first visit downloads **one model, ~450 KB**. The other two states of the same
seed are prefetched afterwards at low priority; other seeds are not, because
that would pull megabytes for a choice the user may never make.

### The image cutout

The illustrations arrive on an opaque cream card, so each one carried its own
slightly-different rectangle into whatever panel it was placed in. The pipeline
cuts the background out, which is less trivial than it sounds:

- **A colour key would erase the subjects.** Polished rice, wheat flour and
  cotton lint are themselves near-white. The cut is a flood fill inward from the
  border instead.
- **A flood fill alone leaks.** Where a bright mound of flour rises above its
  bowl and touches the background, the fill walks straight in and punches a hole
  through the subject. So the fill also refuses to cross a Sobel edge: the
  background is smooth, and a real silhouette carries a gradient even when the
  two colours nearly match.
- Two colour thresholds give the edge its anti-aliasing back, so there is no
  cream fringe and soft drop shadows survive.

The pipeline reports any image whose cutout removed suspiciously little or
suspiciously much, rather than shipping it silently.

With the background gone, each drawing is then trimmed to its own bounds. Every
illustration was drawn centred on a square card, so roughly **29% of each one was
empty margin** — margin the UI had to reserve space for instead of the drawing.
Trimming lets the same box show the artwork substantially larger.

### Two more points worth knowing

- **`scripts/asset-map.mjs` is the record of what each illustration depicts.**
  The source artwork is named by UUID. Every file was inspected and assigned the
  educational role it shows — `hero`, `plant`, `storage`, `germination`,
  `geography`, `uses`. All 48 map to exactly one role, with none left over.
- **The model-selector and seed-library images are renders of the actual GLBs**,
  produced by `assets:thumbs` in headless Chromium using the same studio rig and
  the same decoders as the live viewer. No stand-in artwork is used for a model.
  `assets:thumbs --grid` additionally writes calibrated front elevations with a
  model-space coordinate overlay — that is how the anatomical hotspot
  coordinates in `src/data/seeds/*.ts` were authored.

## Architecture

```
src/
  data/            one file per crop — the complete content model (types.ts)
  three/           renderer, studio lighting, materials, transitions, annotations
    tsl/           the TSL shading graph
  components/      the interface
  state/           selection and panel state (zustand)
  hooks/           SeedScene lifecycle
```

Nothing in `components/` hard-codes crop content. Adding a ninth crop means
adding one file to `src/data/seeds/`, its assets, and one line in
`src/data/index.ts`.

### The 3D layer

`SeedScene` owns the render loop, the GSAP transitions and the annotation
projection — all outside React, so nothing re-renders during interaction.

- **Renderer.** `WebGPURenderer`, chosen because it is the node-based renderer
  that TSL requires. Where WebGPU is unavailable the same node materials compile
  to GLSL on its WebGL2 backend. The canvas is transparent; the viewer's ivory
  ground is CSS, so the design tokens define it exactly.
- **Lighting.** A key-led studio rig plus a procedural environment probe,
  calibrated against the eight `seed` studio photographs — the same seeds, shot
  on a high-key ground, rendered side by side with the model until they agreed.
  What those references corrected: the key belongs **upper left**, not upper
  right; rim light is nearly absent, because the seeds are shot against light
  rather than separated from dark; and ambient has to stay low, because a real
  seed's saturation comes from contrast, and fill is what made the earlier
  renders read pale. Khronos PBR Neutral tone mapping: ACES and AgX both
  desaturate a maize pericarp away from gold.

  The rig was tuned by measuring both sets rather than by eye, which corrected
  the diagnosis: the renders were not *duller* than the photographs, they were
  **darker and more saturated** — which is what reads as muddy. Mean subject
  luminance sat 22/255 below the references while spanning only half their
  5th-to-95th percentile range. The gap was contrast, so the key light and
  surface gloss carry the correction and fill/ambient deliberately did not move —
  raising them would have lifted the shadow side and lost the range again. Mean
  error closed from 22 to 12, and tonal range rose on seven of eight.

  Two seeds still measure dark and are **deliberately left alone**: the rice
  photograph is a polished white grain where the model is a hulled gold
  caryopsis, and the cotton photograph is a whole boll of fibre where the model
  is a bare seed. Those are different subjects, and tuning a light rig until a
  hulled grain matches a milled one would only make the model wrong.
- **Materials.** Each crop's `MaterialProfile` drives roughness remapping,
  procedural micro-variation, a faux-subsurface rim and sheen on top of the
  GLB's baked maps — so a bean reads glossy and dense, a sunflower hull dry and
  matte, cotton fibrous. The profile is adapted per model state: cut tissue in a
  section is matte and more translucent than an intact coat.
- **Annotations.** Each marker is authored as a coordinate in the model's own
  space, then *welded* to the specimen at load: one ray down the resting view
  axis finds the surface, and the marker is placed at that intersection, nudged
  out along the face normal.

  The weld only holds if the ray and the geometry come from the same matrices.
  `Raycaster` does not refresh them, and the entry transition is moving the
  holder right when this runs — so the resolve explicitly updates the world
  matrices, and runs again once the specimen has settled. Without that, markers
  landed slightly off the surface, and an off-surface point visibly parallaxes
  across the anatomy as the camera orbits: it looks exactly like the markers
  sliding around. Markers hold a constant size — scaling them with
  facing made them read as UI drifting over the specimen rather than points fixed
  to it — and use opacity alone to fade as they turn away. The same face normal
  drives that facing test, which is why it costs a dot product instead of a ray
  cast.

  The weld was then audited offline against the shipped GLBs — replaying the
  same ray-triangle intersection outside the browser, over all 104 markers in
  all 24 views. It found two real defects. Twelve rays missed the mesh entirely,
  all on thin germinating structures where a straight drop passes beside a
  radicle instead of through it; markers now spiral outward through a ring of
  offsets until they find geometry, and the miss count is zero. The audit also
  measured how far the authored coordinates sat from the true surface — up to
  0.296 model units, which is the drift the weld exists to absorb. Hovering
  identifies a structure; clicking pins the full teaching copy and
  turns the camera toward it without reframing. The structure highlight is
  spatial — a soft falloff around the marker, driven through a TSL uniform.
- **The stand.** The specimen sits clear of its plinth rather than flush on it,
  by 7.5% of its height, so the two read as a mounted specimen and its stand.
  The shadow widens and softens across that gap the way a real cast shadow does.
  The stand can be hidden entirely from the control rail, for an unobstructed
  view of the seed.
- **Memory.** Models are cached with a strict LRU bound per device tier and
  everything outside it is genuinely disposed.

### Performance

The viewer was rebuilt around four findings, each measured rather than assumed:

- **Per-frame raycasting dominated the frame.** Occlusion was five ray casts per
  frame against a 70 k-triangle mesh, on the main thread. Surface normals are
  now resolved once at load and facing is a dot product.
- **Rendering while nothing moves is pure waste.** The loop now draws only while
  something is actually moving — a drag, a coast, a transition, a highlight fade.
  An idle specimen costs no GPU at all.
- **The bloom pass cost more than the entire rest of the scene** and was
  invisible against this design's flat editorial ground. It is gone; the warm
  vignette it also carried is baked into the stage's CSS gradient.
- **Clearcoat was a second specular lobe for an effect nobody could see** at the
  0.03–0.15 strengths the design wanted. Also gone, along with the second octave
  of gradient noise, which was finer than a pixel at the sizes the specimen is
  drawn.

Alongside those: geometry halved to 70 k triangles and Draco-compressed
(decoding in a worker pool), textures down from 2048² to 1024², the three.js
chunk deferred so the page paints before it parses, and the first model plus the
Draco decoder preloaded from the HTML so both start before any JavaScript runs.

The globe is loaded on demand for the same reason. Importing it statically from
the card pulled the whole renderer chunk back onto the first-paint critical path
and silently undid that deferral — worth checking after any change that adds a
three.js import outside `src/three`:

```
node -e "const fs=require('fs');const i=fs.readdirSync('dist/assets').find(f=>/^index-.*\.js$/.test(f));\
console.log([...fs.readFileSync('dist/assets/'+i,'utf8').matchAll(/from\"\.\/([\w-]+\.js)\"/g)].map(m=>m[1]))"
```

`three-*.js` should not appear in that list, nor in the `modulepreload` tags in
`dist/index.html`.

`dist/` also contains three's own bundled copies of the Draco decoder. They are
never requested — the decoder is vendored at `/draco/` so it can be preloaded by
a stable path — but three declares them at module scope, so the bundler emits
them regardless.

### Tissue segmentation

The models arrive as one closed mesh: the anatomy lives in the basecolour
texture, not in the geometry. That single fact used to mean a structure could
only be highlighted as a soft sphere of influence around its marker, and that one
roughness range had to cover both a waxy pericarp and the matte cut parenchyma
beside it.

The information was already there, though — every triangle samples a colour that
encodes its tissue. `scripts/segment-tissues.mjs` recovers it:

1. sample the basecolour at each triangle's UV centroid
2. cluster those colours with k-means++, deterministically seeded so a rebuild is
   byte-identical
3. **merge clusters that are the same colour to within tolerance** — k-means will
   find five groups whether or not five exist, and was splitting one pea
   cotyledon in two. The threshold (weighted d² < 3000) was picked from the
   measured closest-pair distances across all 24 models: near-duplicates sat at
   84–961, genuinely different tissues above 9000
4. smooth the labels across triangle adjacency, which kills the speckle colour
   clustering leaves along boundaries
5. collapse each vertex to the majority label of its triangles
6. write a `_TISSUE` vertex attribute

The result is 2–5 tissues per model, falling out of the data rather than being
asked for, and it is anatomically right: maize's pericarp ring, wheat's bran and
germ, bean's testa and plumule all land where they should. It costs about 200 KB
across all 24 models, because a piecewise-constant attribute compresses to almost
nothing.

Two things it buys:

- **A real selection.** Choosing the endosperm lights every pixel of the
  endosperm, with the boundary exactly where the segmentation put it — including
  the far side of the pericarp ring, which a sphere of influence could never
  reach. The whole tissue lifts and it lifts further near the marker, so the
  reader sees both the extent of the structure and where they clicked. Where a
  label covers more than 60% of the mesh — a whole seed is one surface colour,
  with nothing to separate — it falls back to the spatial highlight, which is the
  honest answer for those.

  There is a second, subtler way a tissue selection can lie, and the audit found
  it in all 24 views: two neighbouring markers frequently resolve to the *same*
  label. Lighting a shared tissue for both makes them indistinguishable, so a
  marker only gets the crisp tissue highlight when its label is unique among its
  siblings, and otherwise keeps the spatial one. Across the 104 markers that
  leaves 33 crisp and 71 spatial — fewer than the segmentation could technically
  drive, and the right number, because the rest genuinely cannot be told apart
  from surface colour alone.
- **Per-tissue surface response.** Saturation separates a pigmented, glossy
  cuticle from pale matte cut tissue without needing to know which is which, so
  the roughness range and the sheen now follow the tissue. Taking the cut faces
  off the specular budget flattened them, so they get more of the subsurface
  term instead — pale tissue is the translucent tissue, which is how cut
  parenchyma actually behaves.

An exploded view is now possible too — displacing vertices by tissue label — but
is not built.

### Quality tiers

Detected from device signals, overridable with `?quality=low|medium|high`.
Device signals say little about GPU fill rate, so detection is deliberately
conservative and `SeedScene` measures real frame cost from there: it trims
resolution first, and only drops a tier — switching off shadows and the
procedural shading terms — once resolution has bottomed out. Both recover as
well as degrade.

### Analytics

Vercel Web Analytics (`@vercel/analytics/react`) reports visitors and page
views. `<Analytics />` is mounted in `src/main.tsx` beside `<App />` rather than
inside it, so it stays outside the application's render tree — it returns `null`
and only injects a script tag, and has no reason to re-run when app state
changes.

It costs **+1.2 kB gzip** on the entry chunk (50.7 → 51.9 kB), and the script it
loads is same-origin (`/_vercel/insights/script.js`), served by Vercel's edge.
That keeps the no-third-party-host-on-the-critical-path rule intact. Off Vercel
the endpoint does not exist, the request 404s and the component is inert — so
local dev and `vite preview` are unaffected.

**Web Analytics has to be enabled for the project in the Vercel dashboard**
(Project → Analytics). The package alone does not switch it on; without that
step the script 404s in production exactly as it does locally.

## Things that look like design bugs but are not

Two failure modes here are worth knowing about, because both were introduced by
otherwise-correct optimisations and both look like styling problems:

- **A marker or tooltip that flashes at the stage's top-left corner.** The render
  loop owns `transform` on those elements. Anything else that writes `transform`
  — a GSAP tween, most obviously — wipes the translate for a frame and the
  element jumps to the origin. Entrance animations therefore go on an inner
  wrapper, never on the positioned element. For the same reason, `opacity` starts
  hidden via a *class*: the loop owns inline opacity, inline beats the class, and
  a React re-render can never flash the element back to invisible.
- **A panel that appears to breathe as the pointer moves.** Anything that grows
  on hover inside a grid row resizes its siblings. The globe's legend originally
  revealed each region's note inside its own row, which grew the column and
  resized the globe beside it.

## The growing-regions globe

The "Where it grows" card opens onto an interactive 3D globe: drag it, click a
named region to turn to it, or let it spin. A **Globe / Flat map** toggle switches
to the watercolour map for anyone who reads a distribution faster flat, and the
choice is remembered for the session — it is a preference, not a per-crop
decision. The flat map also stays on the card face, since it is the repository's
artwork and part of the reference design.

The camera distance is derived rather than dialled in: at a 26° field of view the
half-height subtends 13°, so `RADIUS / sin(0.8 × 13°)` puts the sphere at about
80% of the frame. Hard-coding a distance had it touching the panel's top and
bottom edges.

**Where its data comes from, and why not from the artwork.** The flat map is a
country-level choropleth, so in principle its greens could be sampled and warped
onto the sphere. That was the first attempt. The artwork's projection is
undocumented and does not fit a linear one: registering it against real
coastlines topped out around IoU 0.57, and the best-fit parameters implied a
latitude span greater than 180° — no consistent cylindrical projection describes
it. A bad fit would put crops in the wrong countries, which in a teaching tool is
worse than not drawing them.

So the globe is driven by explicit country-level data in
`src/data/distribution.json`, chosen to agree with what the artwork shows.
Crucially it covers the *whole* range the flat map does, not just the majors:
**908 country fills and 48 named regions** across the eight crops, graded over
five tiers from dominant down to minor, so a crop grown a little in fifty
countries looks like that rather than like nothing.
`scripts/build-globe.mjs` rasterises it against Natural Earth geometry — and
**fails the build** on any country name the dataset does not contain, because a
typo would otherwise just silently drop that country off the map.

The textures are small: a 39 KB shared land mask and roughly 20 KB per seed.

Two things that needed care in the rasteriser and the shader:

- **The antimeridian.** Projected naively, Alaska and Chukotka each jump from
  +179° to −179° in a single step and their fill smears a band right across the
  map. Each ring's longitudes are unwrapped into a continuous run first, and a
  ring that reaches past ±180° is emitted again a full turn over so the part that
  belongs on the far edge lands there.
- **Object space vs world space.** The ring that marks the focused region tests
  the highlight direction against the *object-space* normal. Against the
  world-space normal it drifted as the globe turned and ended up parked over the
  north pole as a bright blob. Its edges are cosines of angular radius — about
  5.4° to 2.6° — because the first attempt used 0.955, which is seventeen degrees
  and bleached half a continent.

## Seed-science cards

The six cards under the viewer are summaries; each one opens into the full
account. A card's expanded view shows its illustration uncropped, its own
structured data — germination stages, embryo parts, climate, use categories —
and then **the lesson sections that already cover the topic**, rather than a
parallel set of copy that could drift out of step with them. A footer button
carries on into the lesson proper, opened at that section.

The germination card also carries footage. Each crop has its own germination
time-lapse, and **every video id was resolved against YouTube's oEmbed endpoint**
— the titles and channels shown are the ones it returned, so nothing here is a
plausible-looking guess. Two of the first candidates turned out to be
unavailable and were replaced.

The embed sits behind a click-to-play facade: until someone asks for it, all that
exists is a poster image and a button. A YouTube embed pulls several hundred
kilobytes of player JavaScript and sets cookies the moment it loads, and this one
lives inside a modal most visitors will never open. A "Watch on YouTube" link is
always present rather than being a fallback — some uploaders disallow embedding,
and the footage should be reachable either way.

## The knowledge check, in two forms

The Quiz holds both, on a tab pair — assessment lives in one place rather than
scattered between a modal and a button on the viewer.

**Written questions** are multiple choice, answered irreversibly, with the
explanation shown at once.

**Identify on the model** takes the labels off the specimen, names a structure
and asks you to click it. A wrong answer reveals the right one *with its full
explanation*, which is the part a written question cannot do — you learn where
you thought it was. It runs on the viewer rather than inside the dialog, so
starting it closes the dialog and the result offers a way back. Finishing the
written round also links straight across to it.

It reuses the annotation system wholesale: the markers, the occlusion test and
the highlight are the same ones the reading mode uses. Marker accessible names
during a question are positional (`Unnamed structure 3 of 5`), since naming them
would hand over the answer — so the written round stays as the route for anyone
who cannot use a positional task.

## Scale

The viewer compresses real size differences by 55%, so a 7 mm rice grain stays
inspectable beside a 15 mm bean. That is the right call for usability and the
wrong one to leave implicit: the information panel states a seed's length in
millimetres directly beside a specimen drawn at a different scale.

So the stage carries a scale bar, measured from the live camera and labelled in
real millimetres. It tracks zoom, and comparing it between crops is what makes
the compression visible — rice reads about 40 px/mm where bean reads 21 px/mm,
which is the compression, on screen, in numbers a reader can check.

## Accuracy

The numeric claims were checked against published sources rather than written
from memory. Most held; five were tightened:

- maize endosperm from "roughly 80%" to 80–85% of kernel weight, and the
  scutellum noted as about 90% of the germ
- wheat's bran described by its actual tissues — pericarp (itself layered into
  epidermis, cross cells and tube cells), testa, hyaline layer, aleurone — rather
  than a bare count of six
- wheat's aleurone noted as botanically the outermost *endosperm* layer, which
  milling removes with the bran
- cotton fibre length-to-width from "roughly 1000:1" to one to three thousand to
  one, and elongation to 2.5–3 cm over about sixteen days

Confirmed unchanged: wheat 83% endosperm and 2.5–3% germ; soybean 40% protein and
20% oil; sunflower kernels 45–50% oil; rice amylose from under 2% in glutinous
types to over 25% in indica; pea hypogeal with the epicotyl elongating against
bean epigeal with the hypocotyl lifting the cotyledons — and every hotspot's
anatomy and placement.

## Accessibility

The 3D view is never the only route to the content. Markers are focusable
buttons with accessible names, tooltip text is real DOM, and every view's
structures are listed as expandable text — visible on compact stages, available
to assistive technology everywhere.

**The specimen can be turned from the keyboard**: arrow keys orbit, `+`/`−` zoom,
`Home` resets, and the handler sits on the stage container so it works whether
focus is on the stage or on one of its markers. This one is load-bearing rather
than a nicety — occlusion deliberately hides markers on the far side, so without
keyboard orbit the tip cap and the hilum were simply unreachable, and the claim
above was not true.

Reduced motion is honoured by both CSS and the GSAP timelines. Search is
keyboard-driven (`⌘K` / `/`), and dialogs trap focus and restore it on close.

## Verifying a change

```bash
npm run dev
npm run shots                                   # desktop
VIEWPORTS=desktop,tablet,mobile npm run shots
FULL=1 VIEWPORTS=mobile npm run shots
URL='http://localhost:5180/?quality=low' npm run shots
```
