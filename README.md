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

## Scope

This prototype uses flat ground, approximate street widths, schematic bridge elevations and flat roofs. Missing heights default to 12 m. Tunnels are omitted. The map is for visual exploration. For driving, add a separate continuous road surface with elevation, grade separation and collision geometry before importing vehicles.
