# 3D Interactive Space — Physics Toybox & Creative Sandbox

A self-contained 3D interactive physics sandbox built with **Three.js** and **cannon-es**, packaged as a native Windows desktop application using **pywebview** and **PyInstaller**.

## Features

- **Physics Toybox (`1–4` Tools)**
  - **1 Grab**: Left-click & drag any toy or built piece freely in 3D (`Scroll` while dragging adjusts Z depth) and release to toss with momentum.
  - **2 Blast**: Left-click anywhere to trigger a radial shockwave impulse.
  - **3 Freeze**: Left-click any object to pin/unpin it in mid-air.
  - **4 Build**: Place static environment pieces (**Platform**, **Ramp**, **Pillar**, **Bounce Pad**) on the floor (click an active piece again to unselect).
  - **Fun Presets**: Instant **Domino Line**, **Block Tower**, and **Zero-G Chaos** setups.
- **Creative Mode (2D → 3D Extrude)**
  - Draw custom shapes in **Freehand** or **Polygon** mode on the built-in 2D sketch pad.
  - Automatically smooths freehand curves, splits self-intersecting loops, and generates accurate concave compound physics colliders.
  - Choose **Filled**, **Border**, or **Both** styles and adjust **Extrude Depth** (`0.06m–3.00m`).
- **Object Edit Menu (Right-Click Select)**
  - Right-click any toy or built piece to inspect and edit it (right-click empty space to deselect).
  - Toggle per-object **Zero-G**, **Freeze**, **Strict X/Y/Z Axis** (with 3D axis gizmo and exact coordinate inputs), **Rotation (°)** (`X/Y/Z` + Reset), **Color**, **Size**, **Bounciness**, **Style**, **Duplicate**, or **Remove**.
- **Biomes, Lighting & Workspace**
  - Switch between **Studio Lab**, **Lunar Space**, **Meadow**, and **Arctic Ice** biomes.
  - Resize the arena dynamically (`10m × 10m` up to `40m × 40m`), customize floor color & grid, and adjust **Shadow Angle** & **Shadow Height**.
  - **Save Scene** / **Load Saved** via `localStorage`.

## Controls

| Input | Action |
| --- | --- |
| **Right-Click** | Select object & open Edit Menu (or deselect on empty space) |
| **Left-Click / Drag** | Use active tool, or orbit camera on empty space |
| **Middle-Drag / Scroll** | Pan camera / Zoom camera (`Scroll` while dragging moves object depth) |
| **Double-Click Object / `F`** | Focus camera close to object (with anti-clipping collision) |
| **`WASD` / Arrows + `Q` / `E`** | Move selected object in 3D, or fly Observer Camera when nothing is selected |
| **`1` – `4`** | Switch tools (`Grab`, `Blast`, `Freeze`, `Build`) |
| **`G` / `P` / `Del`** | Toggle Gravity / Pause Physics / Remove Selected |

## Running Locally

### Desktop Window (Python)
```powershell
pip install pywebview
python app.py
```

### Web Browser (Static Server)
```powershell
python -m http.server 8080
# Open http://localhost:8080
```

### Build Standalone Windows `.exe`
```powershell
pip install pywebview pyinstaller
python -m PyInstaller --noconfirm --onefile --windowed --name "3DInteractiveSpace" --add-data "index.html;." --add-data "style.css;." --add-data "src;src" --add-data "vendor;vendor" app.py
```

## Project Structure

- `app.py` — Native desktop launcher (`pywebview` + embedded local HTTP server)
- `index.html` / `style.css` — Liquid Glass HUD, Creative Sketch Pad, Object Edit Menu & System Manual
- `src/main.js` — Three.js scene, `cannon-es` physics loop, tools, camera controls & inspector
- `src/biomes.js` — Biome presets and static environment piece builders
- `src/creative.js` — 2D sketch pad, curve smoothing, self-intersection splitting & 3D extrusion
- `vendor/` — Bundled offline copies of `three` and `cannon-es`
