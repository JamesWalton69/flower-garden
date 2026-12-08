# WILDWEAVE

An explorable first-person 3D garden rendered entirely as dense, animated, full-colour ASCII art. Pure code: no images, no fonts, no audio files, no network requests.

## Play it

- **Locally:** open `index.html` in a current browser (WebGL2 required) and press **enter the garden**.
- **Single file:** `wildweave.html` is a self-contained build with the CSS and JavaScript inlined — upload that one file anywhere and it still works.
- **GitHub Pages:** push this repo, then in **Settings → Pages** choose **Deploy from a branch**, `main`, `/ (root)`. No build step, no Jekyll (`.nojekyll` is included). Your page will be at `https://<user>.github.io/flower-garden/`.

To regenerate the single-file build after editing the sources:

```sh
node build.js
```

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrow keys | walk |
| mouse | look (click to capture the pointer; `esc` pauses) |
| `shift` | run |
| `E` | plant a bloom where you are looking |
| hold `T` | let time rush forward |
| `M` | sound on / off |
| `Q` | cycle detail: low → medium → high → auto |

On touch devices: a virtual stick to walk, drag the field to look, `✻` to plant, and the `menu` button for sound and detail. The garden starts at the detail level that fits the device and, on **auto**, retunes itself while you play.

## What is in the garden

- A 176 × 176 m open world of winding paths, ponds, rolling meadows and a hedge horizon.
- ~20,000 procedural ASCII objects: **28 flower species**, 6,500 grass tufts, trees with roots and amber berries, bushes, rocks, lanterns, reeds, lily pads, a bell arch, plus mushrooms and fairy rings, ferns, clover, pebbles, fallen mossy logs and cattails in the shallows.
- Wildlife and water detail: butterflies, bees, dragonflies, fireflies, circling birds, koi and a duck on the pond, water striders, a shy white hare in Moonpetal Hollow, midge swarms, sun-glitter and ripples on the water.
- Fallen leaves and blossom drift accumulate under trees via a baked litter map; gusts sweep the whole garden in waves.
- True 3D perspective: every object is projected through a pinhole camera into a character grid, with per-cell depth testing, slope-shaded terrain and distance fog.
- Living animation: wind through stems and petals, flowers that part as you walk through them, drifting pollen and falling petals, shimmering water.
- A full day–night cycle (moon, stars, glowing blooms, lit lanterns) and five hidden glades to discover. Planted flowers grow from seed to bloom.
- Tone-mapped light: a soft highlight shoulder keeps petals, sun glitter and lanterns coloured instead of clipping to white, so the garden stays deep and saturated rather than washed out.

## Phones and tablets

The garden adapts to the device rather than shrinking the desktop view:

- **Detail tiers** (low / medium / high) are separate performance profiles, not just a resolution slider. Each one controls character-grid density, pixel-ratio cap, draw distance, grass blades and flower stride, leaf cap, particle stride, mist, and whether the additive glow pass runs.
- **Auto detail** watches the measured frame rate and moves one tier at a time, with hysteresis, a cooldown and several stable seconds required before it climbs back up. A manual choice is remembered in `localStorage`.
- Touch starts at medium (low on memory- or core-limited devices), caps the DPR, caps total cells, and limits animation to 60 fps on high-refresh screens. Hidden tabs and the pause screen stop rendering altogether; the garden clock freezes until you return.
- The HUD respects safe-area insets, the stick and plant button have dead zones and pointer capture, and the menu/sound row sits above the plant button so it never covers a toast.

## How it is built

- `game.js` — the whole game: procedural world generation, terrain heightfield, the software 3D-to-ASCII rasteriser, collision, interactions, procedural audio, and a WebGL2 renderer that uploads the finished character/colour grid and draws it as two instanced passes (glyphs + additive glow) from a canvas-generated glyph atlas.
- `index.html` / `style.css` — the terminal-style HUD, title and pause screens, plus the safe-area-aware touch controls and detail selector.
- `build.js` — inlines the CSS and JS into `wildweave.html`.

The world is deterministic (fixed seed), so the same garden grows every time. No assets, dependencies or build tools are needed to play.
