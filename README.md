# Göteborg Digital

An aerial explorer of Gothenburg built with Svelte 5, Three.js and TypeScript. This standalone project can be moved outside the showroom without changing imports.

## Run locally

Use Node 22.12+ or 24, then run `npm ci` and `npm run dev`. Use a WebGL 2 browser. Run `npm test`, `npm run check` and `npm run build` for verification. The production site in `dist` expects hosting at the domain root.

Drag to orbit, right-drag to pan and scroll to zoom. Select a district to fly there. N restores a north-up aerial view. Click the frame counter to see approximate geometry buffer memory, altitude, pending and failed requests. Retry after reconnecting if needed.

## Map pipeline

- `src/tiles.ts` reads vector tile features and projects them to local metres. The origin is 57.711015 N, 11.971882 E. X points east and Z south.
- `src/geometry.ts` triangulates footprints with courtyards, extrudes buildings and batches meshes. Near tiles add smaller buildings and trees.
- `src/world.ts` chooses a 3×3 or 5×5 window around the orbit target at zoom 14. It prioritises nearby tiles, cancels obsolete requests and retains up to 32 decoded tiles. It uses two visibility bands on the same vector data. A future 3D Tiles layer could supply progressively refined landmark models.
- The twelve bundled baseline vector tiles in `public/tiles` come from [OpenFreeMap](https://openfreemap.org/) snapshot 20261214_190122_pt at z14, x8734–8737 and y4958–4960. Additional tiles require network access. The live data may differ at the snapshot boundary. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL 1.0, using the [OpenMapTiles](https://openmaptiles.org/) schema. Keep the attribution visible.

## Phase 2 · Test drive

Select **Test drive → Backaplan** to load the showroom’s Polestar 2 on demand. Hold W to follow the 2.42 km route from the Centralstationen area across Hisingsbron. A/D steer within the road, S brakes then reverses, and Space brakes to a stop. Arrow keys also work. C cycles chase, bonnet and aerial cameras. R restarts and Esc restores the previous map view.

The spline in `src/route.ts` follows samples from the bundled OSM transport layer. The same distance and local frame drive the road mesh, car, wheels and cameras. Steering assistance follows bends and reduces the 60 km/h maximum on tight curves. Kerbs constrain lateral travel. This is a guided drive without branching or general building collisions.

The raised bridge, ramps, lane layout and widths are illustrative. The surrounding map uses surveyed relief, schematic transport lines and flat roofs. Missing building heights default to 12 m. Tunnels are omitted. Use for visual exploration only.

## Phase 3 · A recognisable Gothenburg

Choose Lilla Bommen or Karlatornet in the navigation bar to visit the new landmarks. Hisingsbron now appears in both map and drive views. The bridge carries tram tracks with overhead lines. The marina and station streetscape are visible at closer ranges.

- `src/landmarks.ts` batches architectural and street details into instances by site. The three landmark towers replace selected shells in the bundled map. Recheck the footprint and height filters in `src/geometry.ts` when refreshing the tiles.
- `src/surfaces.ts` builds windows, floor bands, roof seams and river ripples in the tile material. Patterns fade with screen size. District palettes use location and building dimensions.
- `src/trees.ts` samples green polygons deterministically, skips holes, reserves road space and caps each tile at 2,400 trees. Trees follow the near detail band. The small landmark batches are resident and distance culled.

These are stylised reconstructions. Façades, tree positions, transit stops, vessels and architectural details are illustrative. No live transit data is used.

## Phase 4 · A living Gothenburg

Open **Daylight** below the performance counter in either view. City activity switches the simulation on and off. The manual presets work offline. **Live Göteborg** computes an approximate solar position every minute from UTC and displays the Stockholm clock. It requests current conditions for a fixed city coordinate from [Open-Meteo](https://open-meteo.com/) on selection and every 15 minutes. A failed request retains the previous observation or falls back to clear conditions. The panel reports this status.

Traffic and transit are illustrative loops, independent of the weather data. Cars and buses use the test corridor with three timed signals. Two trams use the bridge, people and cyclists follow the station pavement, and two ferries shuttle across the river. Entities recycle at route ends. The simulation enforces spacing within the traffic queue. The player's car can pass signals freely and overlapping ambient vehicles are hidden in the player's lane. No live vehicle feeds, timetable matching or collision physics are included.

## Phase 5 · City data

Use **City data** in map mode. Simulated activity pauses until the panel closes. **Daylight → Live Göteborg** still controls real-time weather and lighting independently.

- **Reports** retrieves Sveriges Radio traffic messages every two minutes while open. The server filters road and planned disruption categories within 12 km of the centre. Red marks Swedish closure keywords and can include future or partial restrictions. Read the original text for details. These reports do not reroute the test drive.
- **Transport** uses the Västtrafik GTFS Regional VehiclePositions feed through Trafiklab. Set TRAFIKLAB_API_KEY in an ignored .env.local file and restart the server. Use a key with access to GTFS Regional real-time data. Never use a VITE_ prefix. The server refreshes on demand at most every 30 seconds. Blue markers represent recent coordinates, filtered to two minutes at ingestion. The map draws up to 2,048 combined markers.
- **Archive** checks OpenFreeMap on launch and every six hours while open. The server keeps the 12 latest downloaded central releases under .city-data alongside the permanent bundled baseline from 14 December 2026. A release must have all nine valid tiles. Earlier dates become selectable as releases accumulate. Only those nine tiles are frozen. Hand-authored geometry, peripheral tiles and weather remain independent.
- **Proposal** places 30 m square blocks from 10 to 250 m tall at the map centre. Up to 100 blocks persist in local storage on this origin. Undo removes the most recent block. These are exploratory designs without parcel, terrain or zoning checks.

The Node middleware in server/twin.ts runs under both npm run dev and npm run preview. Static dist hosting alone lacks the three server feeds and archive. Production hosting needs an equivalent same-origin /api/twin service with persistent storage. Weather, the bundled map and proposals can run separately.


## Terrain and elevation

Choose **Ramberget** and orbit at a low angle to see the slopes. The top-right readout gives the estimated ground height at the orange centre point, in metres relative to RH 2000. In drive mode it samples beneath the vehicle, including the ground or water beneath a bridge. Click it for camera altitude. **No height** indicates missing survey coverage or a failed grid load. The map then falls back to flat terrain with a short transition at survey edges.

The bundled grid uses [Göteborgs Stad Höjdmodell 2022](https://opengeodata.goteborg.se/files/hojdmodell/2022/hojdmodell_2022.html) ([product description](https://opengeodata.goteborg.se/files/hojdmodell/2022/hojdmodell_2022_en.pdf), CC0). Four 10 km squares cover the central area, with gaps outside the municipal survey. The source is airborne laser ground data on a 0.5 m grid in SWEREF 99 12 00. To rebuild with Python 3 and numpy, pyproj, tifffile and imagecodecs installed, run the following from the project root.

```sh
mkdir -p .city-data/dem
for id in 639_14 639_15 640_14 640_15; do
  file="hojdmodell_2022_${id}.zip"
  curl -fL -o ".city-data/dem/$file" "https://opengeodata.goteborg.se/downloads/hojdmodell/2022/$file"
done
python3 scripts/terrain.py .city-data/dem
```

The converter samples a neighbourhood median every ~10.2 m and stores signed little-endian decimetres in a gzip-compressed 2049 × 2049 grid, starting at tile 8729/4951 at zoom 14. Rows run north to south. The missing value is -32768. The viewer fetches it once and streams the meshes with the vector tiles. Adjacent tiles share heights and normals. Buildings use level roofs and extended foundations. The driving lane uses a smoothed grade with a separate bridge profile. Other streets, parks and water are draped on the terrain. Shorelines, steep cuts and changes since 2022 are approximate. This is a visualisation, unsuitable for engineering or flood modelling.

## Phase 6 · Sky and lighting

Select Golden hour in the Daylight menu and click the sunrise icon below N for a low view looking towards the sun. Dawn looks east, Golden hour west. N restores the overhead view. Live Göteborg uses the current solar direction and observed cloud cover when available.

The sky extends the Three.js Sky scattering shader with two animated procedural cloud layers, twilight colours and a weather-dependent horizon. ACES filmic tone mapping and a filtered HDR sky capture light the city and vehicle consistently. The reflection capture updates on lighting changes, so clouds move in the sky without requiring a new cubemap every frame. The probe contains sky and a ground approximation, excluding individual buildings. Fog visibility scales with weather and zoom.

## Phase 7 — Aerial imagery and ground materials

Open the lighting menu (Daylight by default) and toggle **Aerial imagery** to compare the terrain with the vector map. The default photo layer covers about 20.5 km² including all eight destinations. [Göteborgs Stad Ortofoto 2021](https://opengeodata.goteborg.se/files/ortofoto/2021/ortofoto_2021.html) is an April 2021 CC0 survey at 25 cm per pixel. Shadows and construction sites can predate the selected vector release. Changing archive dates does not change the photography.

The viewer streams 768 px WebP tiles and upgrades up to three nearby tiles to 2048 px (about 64 cm per pixel). Photography fades near the camera and around the outer boundary. Water retains its own shading. Roads and green areas blend with the map. The driving route adds asphalt aggregate, wheel tracks, weathered paint and kerb joints. Ground detail is calculated in metres and filtered at distance.

To rebuild the imagery, extract the 1 km RGB GeoTIFFs from survey archives 639_14 and 640_14 into a directory. Install Pillow, pyproj, tifffile and imagecodecs, then run `python3 scripts/imagery.py /path/to/extracted` from the project root. Only the derived WebPs are needed at runtime.

## Phase 8 · Göta älv and the waterfront

Select **Hisingsbron**, choose **Golden hour** or **Night** in the lighting menu and press **Skyline view**. Turn off **Water reflections** to skip the second camera pass while keeping waves and sky shading. The City activity switch also controls ferry wakes.

The harbour uses a single reflected view across the zero metre datum. It includes the sky, buildings, bridge and simulated traffic. The target is limited to 896 pixels on its longest side and refreshed at most 15 times per second. Ripples and reprojection update every frame. The pass fades out at high altitude and skips views outside mapped water bounds. Reflections are approximate away from sea level. The waves and wakes are visual effects, independent of measured currents or tides.

Window shading adds mullions, recesses, blind variation and warm and cool room lights. Hisingsbron has emissive deck edges and tower markers. The water mask beneath this raised deck replaces the flat road overlay.

## Phase 9 · Urban woodland and seasonal foliage

Choose Ramberget, open the lighting panel and set **Foliage** to Autumn. Choose Golden hour, close the panel and select Skyline view. Winter drops the broadleaf crowns and keeps conifers. Weather is independent, so choose Snow to frost the foliage. These controls affect the trees only. The ground photography stays in April 2021.

The viewer generates a shared texture atlas of three deciduous forms, a conifer, overhead crowns and bare branches. Instanced trees use a small wind displacement, alpha-tested shadows and the harbour reflection pass. Near tiles use a seeded distribution based on mapped cover classes, with denser woodland and more open grass. Placement excludes sampled roads, polygon holes, water and buildings. The station avenue is placed separately along the drive. Tree locations and species are illustrative. Intersecting foliage layers can be visible at close range.

## Phase 10 · Rooflines and street frontages

Zoom in around Centralstationen, then try the test drive in daylight and at night. The building shader combines sun and sky highlights with recessed display windows, door frames and interior lighting. Long ground-level façades on eligible multi-storey blocks receive shopfronts and projecting canopies.

Compact convex masonry footprints can have hipped roofs generated from the nearest eave, with the ridge at the mapped height. Large or irregular buildings and courtyard blocks retain flat, triangulated roofs. At close range the renderer adds roof edging and fits skylights or ventilation units within the largest available triangle incircle. The taller of two sections sharing an identical, same-direction ground-level wall takes precedence. These features are procedural interpretations of the vector footprints. Individual roof styles, shop locations and equipment are illustrative.

## Phase 11 · Street life and night driving

Start **Test drive**, press **C** for the bonnet camera and choose **Night** in the lighting menu. The Polestar beam tracks steering, lane position and the raised road profile. Lamp pools and headlight beams are road shading effects. They do not illuminate nearby walls or cast dynamic shadows.

With **City activity** enabled, the existing simulated traffic uses instanced fastbacks, estates, crossovers and buses. Painted panels, glazing, spinning wheel spokes and contact shading share resources across the fleet. Pedestrians and cyclists follow loops on the raised station pavement. Their strides and pedalling are procedural. The figures and vehicles are illustrative and can overlap. The original guided route and traffic signal logic are unchanged.

## Phase 12 · Weather on streets and roofs

Choose **Night rain** and start **Test drive** to see lit windows reflected in puddles. Press **C** for the bonnet view. For a sunset after rain, choose **Golden hour** and set **Surfaces** to **Wet**. Return to **Automatic** to follow the selected preset or live weather. **Snow** adds coverage to roofs, trees and verges, with worn wheel paths along the driving route. Pair it with **Winter** foliage for bare branches.

The map uses surface shading. Low driving views on wet roads also capture a reflection up to 24 times per second at a maximum of 768 pixels on the long edge. A single plane follows the local road slope, so distant reflections can drift over changes in gradient. Tyre paths are procedural and the weather does not change driving grip.

## Phase 13 · Photographic rendering

Open the lighting menu and toggle **Photographic rendering** to compare the city with and without screen-space contact shading, highlight bloom, a subtle colour grade and corner falloff. Try **Night rain** from the bonnet camera. The effect defaults on when float colour buffers are supported. Turn it off for native canvas resolution and lower GPU load.

The HDR pass renders the city once at up to about 2.1 megapixels. Opposing depth samples estimate contact shading at the current camera scale. Hidden geometry cannot contribute, and silhouettes can show slight halos. Bloom runs at quarter width and height before ACES tone mapping. The map controls and driving HUD stay outside the effect.

## Phase 14 · City tour

Choose **City tour** for a looping 2 minute 15 second flight through Centralstationen, Lilla Bommen, Hisingsbron, Göta älv, Karlatornet and Lindholmen. Try Golden hour or Night rain in the lighting menu as the camera moves. The tour uses the live city renderer and the existing tile cache.

**Pause** holds the camera while the city keeps moving. Use the previous and next buttons or the left and right arrow keys to step between shots, even when paused. **End tour** or **Esc** returns to the previous map view. The camera follows hand-authored arcs without collision detection.

## Phase 15 · Watch drive

Choose **Watch drive** beside City tour to follow the Polestar 2 from Centralstationen to Backaplan. Eight camera setups cut by route position, including a fixed pan across Hisingsbron. Weather and lighting remain adjustable throughout.

**Pause** holds the car, camera and simulated traffic. **Replay** or **R** returns the car to the start, keeping the current city clock. **Take over** switches to manual chase view at the current position and speed. **End drive** or **Esc** returns to the map.

The demonstration stays in the right lane and slows for curves and simulated traffic signals, with a 50 km/h cruise limit. Turning City activity off also disables signal stops. Other vehicles follow their own lane. There is no obstacle detection and foreground objects such as bridge towers can briefly pass in front of the camera.

## Phase 16 · Photo mode

Click the camera beside Göteborg Digital or press **P** while exploring, touring or driving. The simulation pauses while a separate camera lets you drag to orbit, right-drag to pan and scroll to move closer. Set the crop, lens zoom and exposure. **Grid** overlays a thirds guide. **Reset** returns to the original viewpoint and neutral exposure. **Esc** or **P** leaves the camera and restores the previous mode.

**Save PNG** exports the scene with attribution, without the guide or interface. Landscape is 1920 × 1080, portrait 1080 × 1920, square 1440 × 1440 and classic 1600 × 1200. **Last PNG** lets you download the most recent image again before you exit. Give map tiles time to load after moving the camera.
