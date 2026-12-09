# VERDANT — a 3D ASCII floral garden

A first-person 3D open-world botanical garden rendered entirely in dense, animated, full-color ASCII art. Built with React + Vite + TypeScript; zero image assets — every pixel is a character.

**Play it:** [teribehenkichut.duckdns.org](https://teribehenkichut.duckdns.org)

## Features

- **True 3D perspective** — every flower, tree, lantern and firefly is projected through a pinhole camera into a character grid with per-cell depth testing, full day–night lighting, and a procedural glyph atlas baked from JetBrains Mono.
- **A living garden** — 6 plantable species (plus 2 wild-only), flowers that physically part as you brush through them, swaying grass, wind-borne pollen & petals, butterflies, fireflies, koi, a cedar footbridge, lantern archways and 5 clearings to discover (3 of them hidden).
- **Full day–night cycle** — dawn, golden hour, starlit night with bioluminescent blooms, moon glow and shimmering pond reflections. Cycle time with `T` or the sun/moon button.
- **Mobile-first controls** — analog thumbstick to walk (push fully to sprint), drag to look, big plant trigger, collapsible seed satchel, tap-to-plant. Safe-area aware, no pinch-zoom, `100dvh`-correct.
- **Adaptive performance** — the renderer measures FPS and automatically trades glyph density for framerate on weak devices (55%–100% quality, quantized steps). Toggle the live FPS/quality readout with `G`.
- **Autosave** — your planted garden, discoveries, position and settings persist to `localStorage` automatically. Continue from the title screen anytime.
- **Photo mode** — hide the HUD, frame a shot, capture a PNG (`C` key or the shutter button). Shares natively on mobile, downloads on desktop.
- **Fast travel** — discovered clearings can be visited instantly from the Field Guide.
- **PWA / offline** — installable to the home screen; a service worker caches the app shell so it keeps working offline.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrows | walk & strafe |
| mouse / drag | look (click canvas to capture pointer) |
| `Shift` | run |
| click / `E` / `Space` | plant the selected species at the aim ring |
| `1`–`6` / scroll | switch species |
| `T` | jump between time-of-day presets |
| `C` | capture a photo (photo mode: `Esc` exits) |
| `G` | toggle FPS / quality readout |
| `H` | field guide · `Tab` minimap · `M` mute · `Esc`/`P` pause |

**Touch:** left stick walks (full deflection sprints) · drag right side to look · tap or `PLANT` to grow · seed button opens the satchel · camera button for photos.

## Run locally

```sh
cd ascii-flora
npm install
npm run dev        # http://localhost:3000
```

Requires Node.js 18+. `npm run lint` typechecks; `npm run build` produces `ascii-flora/dist`.

## Republishing the site

The repo root **is** the GitHub Pages site (custom domain `teribehenkichut.duckdns.org`, deployed from `main`). After changing anything in `ascii-flora/`:

```sh
node sync-site.mjs          # builds dist/ and copies it to the repo root
git add -A
git commit -m "Update Verdant build"
git push
```

GitHub Pages redeploys automatically within a minute. `.nojekyll` is included so Pages serves the built files untouched.

## Project layout

```
/                     ← published site (built output — do not edit by hand)
  index.html, assets/, icons/, manifest.webmanifest, sw.js
ascii-flora/          ← the React + Vite source project
  src/game/           ← ASCII renderer, world generation, simulation, save system
  src/components/     ← HUD, title, field guide, touch controls
  scripts/            ← PWA icon generator (zero-dependency PNG encoder)
sync-site.mjs         ← build + copy dist/ → repo root
```

## License

MIT — see [LICENSE](LICENSE).