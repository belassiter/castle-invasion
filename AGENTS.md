# Developer & Agent Guidelines

## Read-Only / Proposal Mode & Explicit Approval Gate
- **Respect "Make no changes" / "Propose" / "Discuss"**: When the user asks to inspect, propose, or discuss without making changes, do not create, edit, move, or rename any files.
- **Require explicit written approval**: After presenting a proposal in read-only mode, NEVER treat an empty continuation, UI resume, or ambiguous prompt in a subsequent turn as approval to execute the proposal. Wait until the user explicitly approves the changes in plain text. If you're unsure, ask for confirmation.

## Definition of Done
- **Confirm the intended changes are actually present**.
- **Run the validation suite**: After any code changes, before declaring any task complete, run `npm run validate` (which runs `npm run check` and `npm test`). All syntax checks and tests must pass with 0 failures.
- **Clean up temporary files**

## Architecture & Core Application Rules

### 1. Zero-Dependency Vanilla ES Modules
- The game runs directly in any modern browser over static HTTP (`python -m http.server 8080`) using native ES modules (`index.html`, `styles.css`, `src/`), with no bundler or external runtime dependencies.
- Keep `package.json` free of external packages unless explicitly approved.

### 2. Pure Logic vs. DOM Separation
- Keep core game simulation, procedural generation, and input modules (`src/generator.js`, `src/themes.js`, `src/map.js`, `src/entities.js`, `src/game.js`, `src/gamepad.js`) free of direct DOM/Canvas/Window top-level access so they remain cleanly testable in Node (`node --test`).
- Isolate DOM wiring, `requestAnimationFrame`, and canvas rendering to `src/main.js`, `src/raycaster.js`, `src/textures.js`, and `src/audio.js`.

### 3. Raycaster & Door Rendering
- **DDA Safety**: Always clamp map bounds and cap DDA traversal (`MAX_RAY_STEPS`) so rays never loop infinitely.
- **Sliding Doors**: Door tiles (`TILE_DOOR`) render on the mid-plane (`+0.5`) of the tile based on neighboring wall orientation and slide along `openAmount` (`0` = closed, `1` = open). Rays hitting the open portion must continue traversing behind the doorway.
- **Pixel-Art Crispness & Depth**: Keep `ctx.imageSmoothingEnabled = false` on both offscreen textures and the main viewport, and clip billboard sprites column-by-column against `zBuffer`.

### 4. Input Handling (Keyboard, Mouse, Xbox Controller)
- Support simultaneous **Keyboard/Mouse** (`WASD`/Arrows, optional Pointer Lock) and **Xbox Gamepad** (`src/gamepad.js` via `navigator.getGamepads()`).
- Apply analog stick deadzones (`0.18`) and edge-trigger discrete actions (`A` / `LT` / `LB` for interact, `RT` / `RB` / `X` for attack, `A` / `Start` for menu confirm, `View` for mute) so holding a button does not repeat every frame.

### 5. Procedural Textures & Web Audio
- Textures (`src/textures.js`) are generated once on startup onto `32x32` offscreen canvases—never recreate them per frame.
- Web Audio (`src/audio.js`) must lazily initialize/resume `AudioContext` on user interaction inside `try/catch` so autoplay policies never throw uncaught errors.

## Testing Philosophy: High-Value, Pragmatic Testing
- **Test real business logic**: Focus tests on map queries, collision & wall sliding, door mechanics, guard/monster AI & combat math, win/loss conditions, and gamepad deadzone/edge-trigger mapping.
- **Keep tests fast and deterministic**: Use Node's built-in test runner (`node --test` via `npm test`) with `node:assert/strict`, avoiding heavy browser mocks when pure logic can be tested directly.
- **Test real edge cases**: Closed vs. partially open doors, angled wall sliding, attacks behind vs. in front of the player, and controller button hold vs. press transitions.

## Documentation
*   You must maintain `copilot_journal.md`. 
*   After the verification steps pass, add an entry to the journal quoting the user's exact prompt text (do not paraphrase or ellipsis) and summarizing the changes, using standard file editing commands. Include the date and time for each entry, and add new entries to the top of the file.
