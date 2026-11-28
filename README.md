# Castle Invasion

A Wolfenstein 3D-style first-person raycasting prototype built in vanilla HTML, CSS, and JavaScript (no external dependencies or build steps).

## How to Run Locally

Serve the project directory over HTTP (required for ES modules):

```bash
python -m http.server 8080
```

Then open [http://localhost:8080](http://localhost:8080) in your browser.

## Controls

### Keyboard & Mouse
- `W` / `A` / `S` / `D` (or `Up` / `Down`): Move and strafe
- `Left` / `Right` Arrows (or click canvas for Mouse Look): Turn
- `Click` / `F`: Swing sword
- `E` / `Space`: Open/close wooden doors & unlock the Exit Gate
- `M`: Mute / unmute sound effects

### Controller (Xbox)
- **Left Stick** (or **D-Pad Up/Down**): Move and strafe
- **Right Stick** (or **D-Pad Left/Right**): Turn
- **RT** / **RB (R1)** / **X**: Swing sword
- **A** / **LT** / **LB (L1)**: Open/close doors & unlock the Exit Gate (`A` or **Start** also confirms Start/Retry)
- **Start / Menu**: Start or restart on menu/end screens
- **View / Back**: Mute / unmute sound effects

## Deployment (GitHub Pages)

Every push to `main` automatically validates (`npm run validate`) and deploys `index.html`, `styles.css`, and `src/` via [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml).

One-time repository setup on GitHub:
1. Go to **Settings → Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Once a commit is pushed to `main`, the live site will be available at `https://belassiter.github.io/castle-invasion/`.

## Features & Goal

- **Multi-Level Progression**: Clearing a castle advances to the next level with larger maps (Level 1: `16–24`, Level 2: `24–32`, Level 3: `32–40`, etc.), more defenders scaled by room area and `1.1^(Level-1)`, full HP heal between levels, and cycling castle palettes (**Gray → Tan → Red → Blue → Gold**).
- **Post-Treasure Ambush**: Stealing the Royal Crown spawns patrolling reinforcements (half of initial enemies randomly outside the vault, plus a guard in the entrance hall) before you escape!
- **Procedural Castles**: Seeded castles with rooms, corridors, a pillared central atrium, and a single-door treasure vault guarded at its door.
- **Fog-of-War Minimap**: The top-right minimap reveals tiles and doorways as you explore.
- **Death Summary**: Falling in battle resets to Level 1 and summarizes every level attempted in the run.
