# Roadmuse

Explore a road before you go: pick two places or a famous drive, choose a car, scooter or bicycle, and see an approximate 3D simulation or actual street photographs where available.

Live: https://douphealth.github.io/roadmuse/

Roadmuse is a static website. It has no server, no database and no accounts; favorites and settings stay in the visitor’s browser. While riding, the browser talks only to open map, routing and street-photo services (OpenStreetMap-based routing and tiles, Panoramax, KartaView, Wikimedia Commons).

## Branches

- `main` — this code.
- `gh-pages` — the built website that GitHub Pages serves. Never edit it by hand; it is replaced on every release.
- `legacy` — the earlier, hand-written version of the app, kept as it was.

## Work on it

You need [Bun](https://bun.sh) (or Node 20+ with npm).

```sh
bun install
bun run dev      # http://localhost:8080
bun run test     # unit tests and engine tests
```

## Release to GitHub Pages

```sh
bun run pages                              # builds the static site into dist/pages
npx gh-pages -d dist/pages --dotfiles      # publishes it to the gh-pages branch
```

To have GitHub do this on every push to `main`, move `scripts/pages-workflow.yml` to `.github/workflows/pages.yml` once. It runs the tests, builds the site and commits it to `gh-pages`.

`bun run pages` prerenders the page and rewrites file addresses for the `/roadmuse/` folder of GitHub Pages. If the repository is renamed, change that folder name in `vite.config.ts` and `scripts/pages-paths.mjs`.

## How it is put together

- `public/engine/` — the ride engine: the 3D world, the vehicles, the street-photograph ride, sound, the route guide and the planner logic. Hand-written native ES modules, served as they are and never bundled (they use module workers).
- `src/components/roadmuse/EngineShell.tsx` — the page elements the engine looks up by id. Keep every id.
- `src/components/roadmuse/` and `src/data/` — the first page around the planner: famous drives, their highlights, favorites.
- React talks to the engine only through `window.roadmuse` (end of `public/engine/app.mjs`).
- `tests/*.test.mjs` — engine tests (`node --test`), `src/test/` — tests of the page (`vitest`).
- `scripts/export-pages.mjs` — turns a build into the files for GitHub Pages.

Build tooling: Vite, TanStack Start (used only to prerender one static page), React, Tailwind CSS. `vite.config.ts` lists every plugin; there is no preset and no hosting adapter.

## Photographs and data

Street photos use their original capture viewpoints: panoramas are projected with a rectilinear camera and available camera pitch/roll metadata; flat photos are uniformly cropped. No inferred depth mesh, fabricated camera travel or motion blur is applied. Brief cross-dissolves can still show overlapping objects because photographs were taken at different positions and times. This is not continuous video.

Driver, outside and drone views are approximate simulations based on mapped roads and terrain. Nearby scenery and building facades are not a photorealistic reconstruction. Coverage, camera position, image resolution and capture dates depend on the contributors; some routes have gaps or no street photography.

Three drives (Amalfi Coast, Cape Sounion, Grossglockner) have no street photographs on the open services the app uses and are labelled “3D simulation only”; several others are covered only in part or only by forward dashcam frames. The first page says so on every card, the details name the closest photographed drive, and during a ride a “Skip to photos” button jumps to the next photographed stretch. The shares in `src/data/drives.ts` and `public/engine/geo.mjs` were measured on 28 Dec 2026 and change as contributors upload.

In Paris the simulation uses a few things surveyed for that drive: the mapped street trees of the Champs-Élysées (`public/engine/world/places/paris-trees.json`, © OpenStreetMap contributors), simplified models of the Arc de Triomphe and the Luxor Obelisk at their real place and size (`public/engine/world/landmarks.mjs`), pale stone houses with zinc roofs, and the avenue at the width of all its lanes. Façades, shop fronts, street furniture and traffic are still generic.

Cover pictures of the drives are credited on the page under “Who took these pictures”. Street photographs are credited during the ride. Map data © OpenStreetMap contributors.
