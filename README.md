# Roadmuse

[Open Roadmuse](https://douphealth.github.io/roadmuse/) · [Published revision](https://douphealth.github.io/roadmuse/version.json) · [Build history](https://github.com/douphealth/roadmuse/actions)

The source branch is `main`. GitHub Pages serves the root of `gh-pages`, which contains the tested contents of `dist/`, a `.nojekyll` marker and a generated `version.json` with the source commit and directory ID. Only changes to the site files affect the app. A documentation commit may be newer than the live build.

Roadmuse is a browser-based route simulator with a static frontend. Choose two places or pins, select a car, motor scooter or bicycle, then start a guided ride. A recorded circuit in Monaco works without a search or routing request. Its layout is for simulation and does not imply public access.

## Try it locally

Use Node 22 or newer for the test suite. No dependency installation or bundling is needed.

```sh
node --test tests/roadmuse.test.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open [the local app](http://127.0.0.1:8080/). Use HTTP on localhost or HTTPS on a deployed host. Opening the HTML file directly will block modules and the scenery worker.

## Publishing from main

Use the following commands in Bash or Git Bash for a checked manual release. Run the first command for local verification. The second requires an authenticated Git checkout of this repository with push access and the latest committed version of `origin/main`.

```sh
bash scripts/publish-pages.sh --check
bash scripts/publish-pages.sh --publish
```

The script verifies the tests and module syntax, stages the committed website in an isolated Git index and checks the previous release before a fast-forward push. It stops for an unexpected remote, a stale source or different site files on the publishing branch. After the Pages run succeeds, compare the live `version.json` with the tested source. To roll back, revert the affected change on a review branch, run the checks and publish the corrected `main`. The previous release stays available in Git history.

## Alternative hosting

Serve the contents of `dist` as the website root. For a Git-connected Cloudflare Pages project use production branch `main`, no framework, build command `node --test tests/roadmuse.test.mjs`, and output directory `dist`. Keep access private while testing. A GitHub push alone does not configure hosting.

The preview uses shared routing and search services. Before inviting significant traffic, provision dedicated Photon and Valhalla servers or substitute compatible contracted services in `dist/geo.mjs`, check CORS including X-Client-Id and review the map providers' policies. The public Valhalla operators request notice of end user applications. Keep the existing attribution visible.

## Ride controls

- Start drive uses vehicle-specific routing. The three profiles are auto, motor_scooter (moped) and bicycle. A road may be unavailable to a profile. No line between disconnected points is invented.
- Choose Explore for the Italian coast, the Athens Riviera, San Francisco, Paris or Tokyo. Use the bookmark to store a snapshot in this browser.
- Drag to look around. The camera button cycles cockpit, unobstructed road and elevated views. The sun changes the simulated lighting. Sound is opt-in. Pause, skip turns or scrub. The speed control cycles from 1× to 32×.
- Map shows the whole route and exports GeoJSON. Tap the map, then choose Go to point. Street photos looks for a nearby photograph within 35 metres. It can step through available images in 20 m intervals and stops at gaps. Panoramas support dragging. Google Street View opens separately at the current coordinates and bearing.
- Import a single continuous GPX track or route or one GeoJSON LineString under 8 MB. Track data is interpreted as supplied, not snapped to the road network. A straight line between sparse track points cannot recover unrecorded bends.

## Accuracy and privacy

Routing uses OpenStreetMap via Valhalla. Playback speed is a simulation based on curvature. The ETA comes from the route provider. Intersections, road widths, lane positions, traffic rules, facades, vegetation, lighting, hills, vehicles and dials are illustrative. The renderer projects nearby mapped footprints, roads and water onto a local flat ground plane when tiles are available. It cannot reproduce traffic, tunnels, elevation or every actual building. Long or fast journeys can outpace streamed scenery. The application is for previews and is unsuitable for live navigation. The photographic cover is generated artwork.

The application has no analytics, sign-in or application database of its own. The hosting platform may require sign-in. Typed searches go to Photon. Origin and destination go to the router. Use my location requests the browser's one-time geolocation. OpenFreeMap receives tile requests along online routes. The optional map requests OSM tiles. Imports are processed in the browser and do not request scenery. Using map or photo features can reveal the selected area to external providers. Selecting Street photos sends the current vicinity to Panoramax and retrieves imagery from its contributors. Google receives the selected point if its link is opened. Providers may log requests and network addresses. Routes are saved only with the bookmark and stay in browser storage until removed. Use non-sensitive landmarks on shared devices.

## Project guide

| File | Purpose |
| --- | --- |
| dist/index.html, dist/style.css | Responsive planner, controls, dialogs and simulator layout |
| dist/app.mjs, dist/ui.mjs | Search, coordinate parsing UI, GPS, local files and saved routes |
| dist/geo.mjs | Provider adapters, decoding, path interpolation, headings and route checks |
| dist/world.mjs, dist/cockpit.mjs | Perspective projection, clipped 3D surfaces, vehicle dashboards |
| dist/scenery.mjs | Bounded worker for OpenMapTiles vector tiles |
| dist/ride.mjs | Playback state, sound, mini map, time controls and arrival |
| dist/views.mjs, dist/photos.mjs | Lazy map, export and panoramic viewer |
| tests/roadmuse.test.mjs | Deterministic geometry, API contract and asset tests |

## Sources and licenses

- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL. [Tile policy](https://operations.osmfoundation.org/policies/tiles/). [Report map issues](https://www.openstreetmap.org/fixthemap).
- [Valhalla](https://valhalla.github.io/valhalla/start/introduction/) and [Photon](https://photon.komoot.io/) public services have usage limits. Search and routing can be interrupted.
- [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/) supply vector data.
- [Panoramax](https://panoramax.fr/) images are requested when selected and keep their original license. The viewer identifies the source, credited provider and license when supplied. A perspective projection and optional vehicle overlay are applied to panoramas. [Street View links](https://developers.google.com/maps/documentation/urls/get-started) use the Google Maps URLs format.
- [Monaco track](https://github.com/bacinger/f1-circuits/blob/master/circuits/mc-1929.geojson) by Tomislav Bacinger. MIT notice in dist/assets/monaco-license.txt. No official endorsement.
- Leaflet, Lucide, DM Sans and Playfair Display notices accompany their assets under dist/lib and dist/assets.

## Validation and rollback

After changes run the test command above. Check one route per mode, the map line, a nearby photo, a missing-photo state, local save and reload, a seek to the end and replay. Verify phone and wide layouts. For a Git deployment use `git revert <change-commit>` on a review branch, run the tests and redeploy the reviewed version. A hosting rollback can restore an earlier successful build. Neither action removes locally saved routes.
