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

On touch devices: a virtual stick to walk, drag the right side to look, `✻` to plant.

## What is in the garden

- A 176 × 176 m open world of winding paths, ponds, rolling meadows and a hedge horizon.
- ~20,000 procedural ASCII objects: **28 flower species**, 6,500 grass tufts, trees with roots and amber berries, bushes, rocks, lanterns, reeds, lily pads, a bell arch, plus mushrooms and fairy rings, ferns, clover, pebbles, fallen mossy logs and cattails in the shallows.
- Wildlife and water detail: butterflies, bees, dragonflies, fireflies, circling birds, koi and a duck on the pond, water striders, a shy white hare in Moonpetal Hollow, midge swarms, sun-glitter and ripples on the water.
- Fallen leaves and blossom drift accumulate under trees via a baked litter map; gusts sweep the whole garden in waves.
- True 3D perspective: every object is projected through a pinhole camera into a character grid, with per-cell depth testing, slope-shaded terrain and distance fog.
- Living animation: wind through stems and petals, flowers that part as you walk through them, drifting pollen and falling petals, shimmering water.
- A full day–night cycle (moon, stars, glowing blooms, lit lanterns) and five hidden glades to discover. Planted flowers grow from seed to bloom.

## How it is built

- `game.js` — the whole game: procedural world generation, terrain heightfield, the software 3D-to-ASCII rasteriser, collision, interactions, procedural audio, and a WebGL2 renderer that uploads the finished character/colour grid and draws it as two instanced passes (glyphs + additive glow) from a canvas-generated glyph atlas.
- `index.html` / `style.css` — the terminal-style HUD, title and pause screens.
- `build.js` — inlines the CSS and JS into `wildweave.html`.

The world is deterministic (fixed seed), so the same garden grows every time. No assets, dependencies or build tools are needed to play.
