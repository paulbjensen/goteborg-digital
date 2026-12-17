# Göteborg Digital

An aerial explorer of Gothenburg built with Svelte 5, Three.js and TypeScript. This standalone project can be moved outside the showroom without changing imports.

## Run locally

Use Node 22.12+ or 24, then run `npm ci` and `npm run dev`. Use a WebGL 2 browser. Run `npm test`, `npm run check` and `npm run build` for verification. The production site in `dist` expects hosting at the domain root.

Drag to orbit, right-drag to pan and scroll to zoom. Select a district to fly there. N restores a north-up aerial view. Click the frame counter to see approximate geometry buffer memory, altitude, pending and failed requests. Retry after reconnecting if needed.

## Map pipeline

- `src/tiles.ts` reads vector tile features and projects them to local metres. The origin is 57.711015 N, 11.971882 E. X points east and Z south.
- `src/geometry.ts` triangulates footprints with courtyards, extrudes buildings and batches meshes. Near tiles add smaller buildings and minor transport lines.
- `src/world.ts` chooses a 3×3 or 5×5 window around the orbit target at zoom 14. It prioritises nearby tiles, cancels obsolete requests and retains up to 32 decoded tiles. It uses two visibility bands on the same vector data. A future 3D Tiles layer could supply progressively refined landmark models.
- The first nine vector tiles in `public/tiles` come from [OpenFreeMap](https://openfreemap.org/) snapshot 20261214_190122_pt at z14, x8735–8737 and y4958–4960. Additional tiles require network access. The live data may differ at the snapshot boundary. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL 1.0, using the [OpenMapTiles](https://openmaptiles.org/) schema. Keep the attribution visible.

## Phase 2 · Test drive

Select **Test drive → Backaplan** to load the showroom’s Polestar 2 on demand. Hold W to follow the 2.42 km route from the Centralstationen area across Hisingsbron. A/D steer within the road, S brakes then reverses, and Space brakes to a stop. Arrow keys also work. C cycles chase, bonnet and aerial cameras. R restarts and Esc restores the previous map view.

The spline in `src/route.ts` follows samples from the bundled OSM transport layer. The same distance and local frame drive the road mesh, car, wheels and cameras. Steering assistance follows bends and reduces the 60 km/h maximum on tight curves. Kerbs constrain lateral travel. This is a guided drive without branching, traffic or general building collisions.

The raised bridge, ramps, lane layout and widths are illustrative. The surrounding map uses flat ground, schematic transport lines and flat roofs. Missing heights default to 12 m. Tunnels are omitted. Use for visual exploration only.

## Phase 3 · A recognisable Gothenburg

Choose Lilla Bommen or Karlatornet in the navigation bar to visit the new landmarks. Hisingsbron now appears in both map and drive views. The bridge carries a stationary tram with overhead lines. The marina and station streetscape are visible at closer ranges.

- `src/landmarks.ts` batches architectural and street details into instances by site. The three landmark towers replace selected shells in the bundled map. Recheck the footprint and height filters in `src/geometry.ts` when refreshing the tiles.
- `src/surfaces.ts` builds windows, floor bands, roof seams and river ripples in the tile material. Patterns fade with screen size. District palettes use location and building dimensions.
- `src/trees.ts` samples green polygons deterministically, skips holes, reserves road space and caps each tile at 1,250 trees. Trees follow the near detail band. The small landmark batches are resident and distance culled.

These are stylised reconstructions. Façades, tree positions, transit stops, vessels and architectural details are illustrative. No live transit data is used.
