# Career Odyssey on the water

Open [First passage](http://127.0.0.1:4321/career-odyssey?sea=godot) to sail between ExactTarget and Xhatch. The ordinary [seven-island voyage](http://127.0.0.1:4321/career-odyssey) still uses Three.js. The prototype has its own coordinates and uses the same chapter IDs and stories.

Both versions open in Map view. Choose a harbor on the chart or tap an island to follow the boat there. Select Boat view to steer from the starting point. Focus the sea to steer with the arrow keys or WASD. On a phone, hold the steering and throttle buttons together. Manual input takes over from the plotted route. The story opens at the wooden pier. Reduced motion uses the chart and skips travel when a port is selected. If the engine cannot start, the two buttons open the stories directly.

## Run locally

Use Godot 4.7 with the matching single-threaded Web release export template. Set `GODOT` to the executable path if it is outside your shell's search path. Run from the site root.

```sh
npm ci
npm run export:odyssey
npm run dev -- --host 127.0.0.1 --port 4321
```

After editing the Godot project, repeat the export and reload. Generated files under `public/odyssey-godot` are ignored. Vercel production builds set `VERCEL=1`, which runs `scripts/ensure-godot-odyssey-export.mjs` automatically before `astro build` (downloads Godot 4.7.1 and single-threaded Web templates). Local previews need `npm run export:odyssey` before build, or `EXPORT_ODYSSEY=1 npm run build` with Godot 4.7 already installed (macOS/Windows; Linux without Godot can use the same auto-download as Vercel). Ordinary `npm run build` and CI skip the export. No other route needs Godot installed. The export script suppresses the standalone player's title and favicon changes so Astro owns both.

## How it works

- `godot/odyssey/voyage.gd` builds the scene, samples water height at four points on the hull, and controls the camera. Keep the wave coefficients synchronized with `ocean.gdshader`.
- `navigation.gd` integrates steering, engine thrust and water resistance at the physics tick. The autopilot uses island clearances and a final approach to each pier. When moving a harbor, keep the chart coordinates in `CareerCanvas.tsx` and the shoreline in the shader aligned.
- `GodotSea.tsx` connects the canvas to the existing React chart, story panel and controls. The browser handles focus. The scene reports its location about eight times per second.
- The runtime is [Godot Engine](https://godotengine.org/license/), distributed under the MIT license. Only the opt-in route requests its WebAssembly binary.

## Checks

```sh
godot --headless --path godot/odyssey --script res://test_navigation.gd
npm test -- tests/careerOdyssey
npm run audit:ui:changed -- --check --strict
npm run audit:design:check
```

With the dev server running, use `node scripts/test-odyssey-mobile.mjs` for the touch and rotation checks. Set `PLAYWRIGHT_CHANNEL=chrome` for an installed Chrome browser or `ODYSSEY_ORIGIN` to test a different preview server. The script exercises two simultaneous fingers, independent release, a destination change under throttle, cancellation, phone rotation, story actions and reduced motion.

Verify a manual takeover immediately after departure, keyboard focus and a blocked engine request. Confirm that the default route makes no requests to `/odyssey-godot/`.

A physical iPhone Safari run over the local network took 9.4 s from navigation to the ready signal and 4.9 s to reach Xhatch from the starting position. The browser delivered about 60 animation callbacks per second during that crossing. This is a single local measurement. The stock WebAssembly file was 39.5 MB uncompressed and 10.1 MB with gzip. Measure startup separately from frame cadence when evaluating a smaller export template.
