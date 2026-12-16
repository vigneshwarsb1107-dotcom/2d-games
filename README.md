# Amber Potentiometer (G1195)

A 2D mechanical puzzle game set inside fossilized amber caverns. Slide wiper contacts along an amber-resin potentiometer track to divide 12.0 V between twin motors, drive coupled gear trains, and stabilize puzzle rings while managing hardening resin drip hazards.

## Table of Contents

- [Games Included](#games-included)
- [Key Gameplay Features](#key-gameplay-features)
- [Technologies Used](#technologies-used)
- [How to Run Locally](#how-to-run-locally)
- [Controls & Gameplay Instructions](#controls--gameplay-instructions)
- [Project Structure](#project-structure)
- [Testing & Verification](#testing--verification)

## Games Included

| Game ID | Title | Genre | Campaign |
| :--- | :--- | :--- | :--- |
| `G1195` | **Amber Potentiometer** | Hard Puzzle | 6 sequential levels |

## Key Gameplay Features

- **Two-Node Amber-Resin Potentiometer:** Continuous voltage division ($V_A = 12.0 \cdot (1 - t)$, $V_B = 12.0 \cdot t$) controlled by dragging the brass-and-amber wiper contact.
- **Twin Motors & Coupled Gears:** Substepped rotational inertia, damping, external-mesh direction reversal, and multi-stage gear ratios.
- **Ring Alignment & Stabilization:** Rings must enter their target angular tolerance window and hold steady for the configured duration to lock.
- **Hardening Resin Drip Hazards (Levels 4–6):**
  - **Track-targeted drips** temporarily harden sections of the potentiometer track, blocking the wiper from passing until they expire.
  - **Gear-targeted drips** add viscous drag to specific gears, increasing mechanical load and motor stall/overload risk.
- **6-Level Campaign & Persistence:** Sequential level unlocking, replayable cleared levels, and saved progress/audio preferences via `localStorage`.
- **Procedural Web Audio:** Rate-limited synthesized sound effects for wiper ticks, ring alignment/locking, resin impacts, overload warnings, and victory.

## Technologies Used

- **HTML5 Canvas** (`1280×720` logical coordinate system with `devicePixelRatio` scaling)
- **CSS3** (responsive `16:9` stage layout and fossilized amber cavern HUD)
- **Vanilla JavaScript** (modular zero-dependency architecture)
- **Web Audio API** (procedural sound synthesis)

## How to Run Locally

Serve the repository root with any static HTTP server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in a modern desktop or mobile browser.

## Controls & Gameplay Instructions

| Input | Action |
| :--- | :--- |
| **Pointer Drag** (Mouse / Touch / Stylus) | Grab and slide the potentiometer wiper knob along the track |
| `Space` | Pause / Resume gameplay |
| `R` | Restart the current level |
| `Escape` | Return to the level selection menu (from Pause, Won, or Lost) |
| **SOUND: ON / MUTED** button | Toggle procedural audio mute state |

## Project Structure

```text
.
├── index.html   # Entry point, Canvas stage, HUD, and state overlays
├── style.css    # Amber cavern theme, responsive layout, and level-select grid
├── game.js      # Main loop, state machine, and system integration
├── physics.js   # Potentiometer, motors, gears, rings, monitors, and resin hazards
├── input.js     # Pointer-event wiper dragging and track projection
├── renderer.js  # Canvas rendering for cavern, motors, gauges, gears, rings, and drips
├── levels.js    # Data-driven 6-level campaign configs and localStorage progression
├── audio.js     # Procedural Web Audio engine and preference persistence
├── tests.js     # Deterministic unit and simulation test suite
└── .gitignore   # Git exclusions
```

## Testing & Verification

Run the deterministic test suite using macOS JavaScriptCore (`jsc`):

```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc physics.js input.js renderer.js levels.js audio.js tests.js
```

All 240 automated unit, physics, campaign, and audio tests pass with `0` failures.
