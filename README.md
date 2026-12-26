# Roadmuse

Pick two places anywhere, choose a car, a scooter or a bicycle, and see the real road before you go.

[Open Roadmuse](https://douphealth.github.io/roadmuse/) · [Published revision](https://douphealth.github.io/roadmuse/version.json) · [Build history](https://github.com/douphealth/roadmuse/actions)

## What the ride shows

- **Real photographs, in motion.** Where somebody has photographed the road and published the pictures under an open licence, the ride plays through them, with the depth of each picture worked out in the browser so that one flows into the next. Fourteen famous drives come with their list of pictures (`dist/films`).
- **The real land.** Open height data with aerial photographs (Switzerland, France, Spain, Austria, the Netherlands, the United States, Japan) or satellite colours (everywhere else), drawn with WebGL 2.
- **The real road.** The route comes from OpenStreetMap through Valhalla, with lanes, surface, limits, tunnels and bridges where the map knows them.
- **The driver’s seat** of a car, a scooter or a bicycle, a view from outside, and a drone.
- **A route guide**: heights, steep parts, bends, tunnels, places to stop, each with its source.

Nothing here needs a key, an account or a payment. If WebGL 2 is missing, a simple drawn view takes over.

## Honest limits

- Photographs appear only where somebody has published them. On all other roads the 3D land leads.
- Where only a satellite picture exists (10 m per pixel), nearby grass, rocks and trees are added by the app. Fronts of houses are always invented.
- Pictures and land can be older than today. The date of a street photograph is shown with it.
- Speeds and times are estimates. This is a preview, not navigation.

## Try it locally

Node 22 or newer for the tests. No installation, no bundling.

```sh
node --test tests/*.test.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open [the local app](http://127.0.0.1:8080/). Opening the HTML file directly blocks modules and workers.

## Publishing from main

A push to `main` that changes the site runs the tests and publishes `dist/` to `gh-pages` ([workflow](.github/workflows/pages.yml)). By hand, in Bash or Git Bash:

```sh
bash scripts/publish-pages.sh --check
bash scripts/publish-pages.sh --publish
```

`version.json` on the live page names the commit it was made from. To go back, revert the change on a branch, run the checks and merge.

## Project guide

| File | Purpose |
| --- | --- |
| `index.html`, `style.css`, `ride.css`, `real.css` | Planner, ride and dialogs |
| `app.mjs`, `ui.mjs`, `geo.mjs` | Search, routing, saved routes, imports, geometry |
| `ride.mjs`, `timeline.mjs`, `blend.mjs`, `edges.mjs`, `warm.mjs` | The ride page: keeps world, vehicle, photographs and guide at the same metre; `warm.mjs` makes everything ready on the graphics card before the ride begins |
| `world3.mjs`, `world/` | Land, road, houses, plants, water, sky, vehicle from outside |
| `cabin.mjs`, `cabin/`, `drive.mjs`, `sound.mjs` | The driver’s seat, the motion, the sound |
| `real.mjs`, `real/`, `films/` | Street photographs in motion, photographs of places. `real/chain.mjs` holds the rules that keep the ride going forward (`tests/smooth.test.mjs`) |
| `guide.mjs` | The route guide |
| `world.mjs`, `cockpit.mjs`, `scenery.mjs` | The simple view without WebGL 2 |
| `lib/` | three.js and Leaflet with their notices |

## Sources and licences

Every picture and map names its source on the screen while it is shown.

- Routes: [Valhalla](https://valhalla.github.io/valhalla/) of FOSSGIS, search: [Photon](https://photon.komoot.io/). Shared services with fair-use limits. Before a site gets a lot of visitors, run your own or rent a compatible one.
- Map: [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Vector tiles: [OpenFreeMap](https://openfreemap.org/) © [OpenMapTiles](https://openmaptiles.org/).
- Heights and satellite colours: [Mapterhorn](https://mapterhorn.com/attribution/), contains modified Copernicus Sentinel data.
- Aerial photographs: ©swisstopo; IGN France, BD ORTHO, Licence Ouverte 2.0; PNOA, CC BY 4.0 scne.es; NOAA and USGS; basemap.at; PDOK; GSI Japan.
- Street photographs: [Panoramax](https://panoramax.fr/) (licence shown with each picture), [KartaView](https://kartaview.org/) CC BY-SA 4.0.
- Photographs of places: [Wikimedia Commons](https://commons.wikimedia.org/), author and licence shown with each picture.
- Route guide: heights from Mapterhorn, places to stop from OpenStreetMap through the [Overpass API](https://overpass-api.de/), short texts from [Wikipedia](https://en.wikipedia.org/), CC BY-SA 4.0, travel articles linked from [Wikivoyage](https://en.wikivoyage.org/).
- Small pictures on the list of drives: authors and licences in `dist/assets/drives/credits.json` and under the list itself.
- [Monaco track](https://github.com/bacinger/f1-circuits/blob/master/circuits/mc-1929.geojson) by Tomislav Bacinger, MIT, notice in `dist/assets/monaco-license.txt`.
- three.js, Leaflet, Lucide, DM Sans and Playfair Display: notices beside their files.
- The picture on the first page is generated artwork.

## Privacy

No account, no analytics, nothing stored outside the browser. To show a ride, the browser asks the services above directly for the area of the route. An imported track is only used for that when its owner agrees; otherwise the simple view keeps it on the device.
