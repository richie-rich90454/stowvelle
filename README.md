# Stowvelle

A local 3D packing planner for luggage, boxes and drawers. All models, UI elements, planning code and fonts are embedded in the portable build.

## Start

Open `Stowvelle.html` in a current browser. In the source bundle, open `dist/index.html`. No server, network connection, installation or account is required to run it. For consistent browser storage, keep the file at the same location.

The first visit loads a 12-piece example named **Kyoto weekend**. The plan menu beside the logo creates an empty plan, switches plans and imports saved ones. Use the pencil beside the container to set its internal dimensions, empty mass and total weight limit.

## Try it

1. Select **Jeans**. The model reveals the jeans under the sweater. Select the blue instruction to see the removal order. Toggle **First reach** to prefer a clear path out.
2. Open **Find room** in the original sample. The largest fully supported flat gap is 31 × 18 × 3 cm. Select **Tablet** or test your own dimensions and choose **Add here**. The other pieces stay where they are. The next ordinary edit to a bag or list runs the packing search again.
3. Choose **Start packing** to step through the order. Check off each item. Closing the guide keeps your progress in this browser. Editing the bag or items starts a new sequence.
4. Choose **Export** for a view image, a printable plan, a text checklist or an editable JSON file. To move between browsers or keep a backup, save the JSON and import it through the plan menu. Browser storage for local files varies by browser and can be cleared.

Drag to orbit and use the wheel or pinch to zoom. Press 1, 2 and 3 for the three views, R to reset, F to expand, Esc to close, and ? for help. Use Ctrl or Command with Z to undo an edit. Add Shift to redo.

## How fit is estimated

The solver tests horizontal rectangular footprints, quarter turns when permitted, several placement orders, weight, reach constraints and at least 85% area support. Dimensions specify the rectangular volume occupied by a piece after folding or enclosing it. The opening faces upward. The handle marks the front. A cutaway removes the lid in the 3D view.

**First reach** tries to leave each pinned footprint clear from above. If another piece overlaps it from above, the app follows all such overlaps upward to find an order for removing the blockers. **Find room** builds a height map from the exact edges of the placed boxes and searches level, unblocked surfaces for additional pieces. First reach items are excluded from these surfaces.

The search is heuristic. An item outside the bag means no suitable placement was found in the tested layouts. The tool does not model deformation, tapered sides, structural strength or the stability of irregular items. Bag limits are editable examples. Check actual dimensions, weight and fit before use. Each plan holds up to 60 pieces.

## Build and test

Use Node.js 22 or newer and npm. Run `npm install`, `npm test` and `npm run build`. The build checks TypeScript types before producing the single HTML file in `dist/`. Run `npm run typecheck` to check types on their own. The geometry tests can also run directly with `node --test tests/packing.test.ts`, without any build step or third-party modules.

For the optional browser test install Playwright with `npm install --no-save playwright` and use an installed Chrome. Run `npm run qa`. Set the environment variable `CPU` to `1` to exercise the software renderer. The optional `APP_HTML` variable selects an alternate built file. Browser captures are local test output under `.temp/`.

## Project map

| File | Role |
| --- | --- |
| `src/types.ts` | Shared TypeScript domain types |
| `src/packing.ts`, `src/packing/` | Presets, validation, placement, clearance and retrieval |
| `src/webgl/` | WebGL 2 renderer, depth postprocess, studio helpers and Three.js models |
| `src/studio.ts` | Camera, thumbnails, picking, input and motion |
| `src/software.ts` | CPU triangle rasterizer with a depth buffer for browsers without WebGL 2 |
| `src/main.ts`, `src/app/` | Planner, dialogs, history, local storage, export and import |
| `src/document.html`, `src/icons.ts`, `src/theme.css`, `src/theme/` | Responsive interface and artwork |
| `vite.config.js`, `tsconfig.json`, `.github/workflows/deploy.yml` | Single-file Vite bundle, TypeScript settings and GitHub Pages deployment |

Stowvelle is copyright 2027 richie-rich90454 and distributed under the Apache License 2.0; see `LICENSE`. Three.js is distributed under the MIT license and Noto Sans under the SIL Open Font License. The complete notices are included in the built HTML.
