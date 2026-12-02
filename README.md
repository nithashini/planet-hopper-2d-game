# Planet Hopper — Space G0185 Core

A 2D HTML5 Canvas and vanilla JavaScript gravity-based space platformer. Harness planetary gravity wells, steer with mid-air RCS thrusters, dodge drifting asteroids, collect golden stars, and guide your astronaut across five progressively challenging space sectors.

## Screenshots

### Main Menu
![Planet Hopper Main Menu](screenshots/menu.png)

### Gameplay — Sector 01: Gravity Training
![Planet Hopper Gameplay](screenshots/gameplay.png)

## Features

- **2D Planetary Gravity Engine**: Inverse-distance gravity fields with dashed orbital range indicators and live gravity-aware trajectory previews.
- **5 Playable Sectors**:
  1. **Sector 01 — Gravity Training**: Learn planetary walking, jump charging, and orbital arcs across 4 worlds (3 stars).
  2. **Sector 02 — Asteroid Challenge**: Weave past vertical, horizontal, and orbiting asteroid hazards (4 stars).
  3. **Sector 03 — Space Adventure**: Chain high-mass slingshot arcs across 6 worlds and dual patrols (5 stars).
  4. **Sector 04 — Zero Gravity Challenge**: Cross zero-G void anchors using precision RCS thruster burns (5 stars).
  5. **Sector 05 — Ultimate Planet Escape**: Ride moving and orbiting planets through dense hazards to Omega Sanctuary (6 stars).
- **23 Collectible Stars & Local Progress**: Collect up to 23 stars across all sectors with automatic `localStorage` best-score and star-rating persistence.
- **Responsive Controls & Web Audio Synth**: Keyboard, mouse/touch drag-to-aim, on-screen mobile touch controls, and procedural sound effects with zero external audio assets.

## Controls

| Input | Action |
| --- | --- |
| `A` / `D` or `←` / `→` | Walk around current planet / fire lateral RCS thrusters in space |
| `Space` / `W` / `↑` | Hold to charge jump power and release to launch; boost upward in space |
| `Mouse` / `Touch Drag` | Drag anywhere on the canvas while grounded to aim and launch |
| `P` / `Esc` | Pause or resume mission |
| `R` | Restart current sector |

## Getting Started

1. Clone or download the repository:
   ```bash
   git clone https://github.com/<your-username>/planet-hopper-game.git
   cd planet-hopper-game
   ```
2. Open `index.html` directly in any modern browser, or serve the folder locally:
   ```bash
   npx serve .
   ```
3. Press **Start Game** or **Select Level** to launch your mission.

## Project Structure

```text
planet-hopper/
├── index.html          # Game shell, HUD, and mission overlay screens
├── style.css           # Space-themed UI, animations, and responsive styles
├── script.js           # Canvas physics engine, 5 levels, hazards, audio & UI logic
├── screenshots/        # Game screenshots for documentation
│   ├── menu.png
│   └── gameplay.png
├── .gitignore
└── README.md
```
