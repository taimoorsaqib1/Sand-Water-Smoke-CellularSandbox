Sand, Water, Smoke — Cellular Sandbox
===================================

Quick demo you can open in a browser and record for your YouTube channel.

Files
- index.html — UI + canvas
- script.js — simulation logic (CA + smoke advection)
- style.css — basic layout

How to run
----------
Open `index.html` in a modern browser (Chrome/Edge/Firefox). For best performance, use a local server (e.g., `Live Server` in VS Code or `python -m http.server`), but double-clicking will usually work.

- Controls
- Material-only UI: choose Sand, Water, Oil, Wood, Glass, Lava, Steam, Acid, Fire or Erase using the Material dropdown.
- Keyboard shortcuts: 1=Sand, 2=Water, 3=Oil, e=Erase, space=Pause/Play
- Brush: brush radius
- Pause/Play: pause the simulation
- Clear: clear the world
- Resolution: trade quality vs performance
- Smoke: toggle smoke simulation
-- Speed: simulation steps per frame

Material behaviors (quick):
- Wood: static solid that can catch fire and burn into empty/ash.
- Glass: static, inert barrier.
- Lava: hot liquid — turns water into steam, ignites oil, and creates lots of smoke.
- Steam: rises quickly and dissipates.
- Acid: slowly dissolves wood and sand.

Recording tips
- Use medium resolution for clean video (Resolution=4). Scale the canvas via browser zoom or CSS if you want larger pixels.
- Try layered actions: pour sand over water, then add oil and ignite with the Fire brush.
- The demo is tuned to be visually satisfying; adjust brush size and speed while recording.

Notes & next steps
- This is a light-weight, single-file demo. You can extend rules (temperature, more fluid physics), add color palettes, record more macro-scale scenes, or export frames.

Title suggestion
- “I Mixed Sand, Water & Fire… Chaos Ensued 🔥💧”
