// Cellular sandbox: sand, water, oil, fire + simple advected smoke
(() => {
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const brushEl = document.getElementById('brush');
  const playBtn = document.getElementById('play');
  const clearBtn = document.getElementById('clear');
  const resEl = document.getElementById('resolution');
  const smokeToggle = document.getElementById('smokeToggle');
  const speedEl = document.getElementById('speed');

  const W = 480; // logical width (will scale with resolution)
  const H = 330; // logical height (taller)

  let scale = parseInt(resEl.value, 10);
  let img = null;
  function resize() {
    scale = parseInt(resEl.value, 10);
    canvas.width = W;
    canvas.height = H;
    // scale CSS pixel size to keep large visible pixels but adapt to resolution setting
    const cssScale = Math.max(1, Math.floor(8 / scale));
    canvas.style.width = (W * cssScale) + 'px';
    canvas.style.height = (H * cssScale) + 'px';
    // recreate image buffer
    img = ctx.createImageData(W, H);
  }
  resize();

  // state constants
  const EMPTY = 0, SAND = 1, WATER = 2, OIL = 3, FIRE = 4,
    WOOD = 5, GLASS = 6, LAVA = 7, STEAM = 8, ACID = 9;

  // typed arrays for speed
  let cells = new Uint8Array(W * H);
  let smoke = new Float32Array(W * H); // scalar smoke density
  let temp = new Float32Array(W * H); // temperature field (0..1)
  let vx = new Float32Array(W * H); // velocity field for smoke (x)
  let vy = new Float32Array(W * H); // velocity field for smoke (y)

  let running = true;

  // helpers
  const idx = (x, y) => (y * W + x);
  function inBounds(x, y) { return x >= 0 && x < W && y >= 0 && y < H; }

  // simulation parameters
  const gravity = 1; // 1 or 0

  // brush interactions
  let mouseDown = false;
  const materialEl = document.getElementById('material');
  let currentMaterial = materialEl ? materialEl.value : 'sand';
  if (materialEl) materialEl.addEventListener('change', e => currentMaterial = e.target.value);
  brushEl.addEventListener('input', () => {});

  let lastFrame = 0;

  function clear() {
    cells.fill(EMPTY);
    smoke.fill(0);
    vx.fill(0); vy.fill(0);
  }

  clearBtn.addEventListener('click', () => { clear(); });

  playBtn.addEventListener('click', () => { running = !running; playBtn.textContent = running ? 'Pause' : 'Play'; });
  resEl.addEventListener('change', () => resize());

  // drawing brush
  function applyBrush(mx, my) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = Math.floor((mx - rect.left) * scaleX);
    const y = Math.floor((my - rect.top) * scaleY);
    const r = parseInt(brushEl.value, 10);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const sx = x + dx;
        const sy = y + dy;
        if (!inBounds(sx, sy)) continue;
        if (dx*dx + dy*dy > r*r) continue;
        const id = idx(sx, sy);
  // erase shortcut handled by keyboard or currentMaterial === 'erase'
  if (currentMaterial === 'erase') { cells[id] = EMPTY; smoke[id]=0; temp[id]=0; continue; }
  const mat = currentMaterial;
  if (mat === 'sand') cells[id] = SAND;
  else if (mat === 'water') cells[id] = WATER;
  else if (mat === 'oil') cells[id] = OIL;
  else if (mat === 'fire') { cells[id] = FIRE; smoke[id] = 1.0; vy[id] = -1.5; temp[id] = Math.max(temp[id], 0.8); }
  else if (mat === 'wood') cells[id] = WOOD;
  else if (mat === 'glass') cells[id] = GLASS;
  else if (mat === 'lava') { cells[id] = LAVA; smoke[id] = 0.8; vy[id] = -0.5; temp[id] = 1.0; }
  else if (mat === 'steam') { cells[id] = STEAM; smoke[id] = 0.9; vy[id] = -1.2; temp[id] = Math.max(temp[id],0.7); }
  else if (mat === 'acid') cells[id] = ACID;
      }
    }
  }

  canvas.addEventListener('mousedown', e => { mouseDown = true; applyBrush(e.clientX, e.clientY); });
  window.addEventListener('mouseup', e => mouseDown = false);
  canvas.addEventListener('mousemove', e => { if (mouseDown) applyBrush(e.clientX, e.clientY); });

  // simple CA tick (cleaned up)
  function stepCA() {
    for (let y = H - 1; y >= 0; y--) {
      for (let x = 0; x < W; x++) {
        const id = idx(x, y);
        const c = cells[id];

        // SAND behavior
        if (c === SAND) {
          if (y + 1 < H) {
            const down = idx(x, y + 1);
            if (cells[down] === EMPTY || cells[down] === WATER || cells[down] === OIL) {
              const belowWasWater = cells[down] === WATER;
              cells[down] = SAND; cells[id] = belowWasWater ? WATER : EMPTY; continue;
            }
            const dlx = x - 1, drx = x + 1, dyy = y + 1;
            if (dlx >= 0) {
              const dl = idx(dlx, dyy);
              if (cells[dl] === EMPTY || cells[dl] === WATER || cells[dl] === OIL) { const belowWasWater = cells[dl] === WATER; cells[dl] = SAND; cells[id] = belowWasWater ? WATER : EMPTY; continue; }
            }
            if (drx < W) {
              const dr = idx(drx, dyy);
              if (cells[dr] === EMPTY || cells[dr] === WATER || cells[dr] === OIL) { const belowWasWater = cells[dr] === WATER; cells[dr] = SAND; cells[id] = belowWasWater ? WATER : EMPTY; continue; }
            }
          }
        }

        // Liquids and reactive fluids
        else if (c === WATER || c === OIL || c === LAVA || c === ACID) {
          const liquidType = c;
          // lava gets priority handling for reactions
          if (liquidType === LAVA) {
            temp[id] = Math.max(temp[id], 1.0);
            // react with neighbors
            const neigh = [[0,1],[1,0],[-1,0],[0,-1]];
            for (const d of neigh) {
              const nx = x + d[0], ny = y + d[1]; if (!inBounds(nx, ny)) continue; const nid = idx(nx, ny);
              if (cells[nid] === WATER) {
                // explosive contact: make steam and push velocities outward
                cells[nid] = STEAM; smoke[nid] = 1.0; temp[nid] = 0.9; vy[nid] = -1.5;
                // add outward velocity to local area
                const r = 2; const force = 1.2;
                for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
                  const sx = x+ox, sy = y+oy; if (!inBounds(sx, sy)) continue; const sid = idx(sx, sy);
                  vx[sid] += (ox/ (r+1)) * force * (Math.random()*0.6+0.6);
                  vy[sid] += (oy/ (r+1)) * force * (Math.random()*0.6+0.6);
                }
                continue;
              }
              if (cells[nid] === OIL) { cells[nid] = FIRE; smoke[nid] = 1.0; vy[nid] = -1.2; continue; }
              if (cells[nid] === WOOD) { if (Math.random() < 0.8) { cells[nid] = FIRE; smoke[nid] = 1.0; temp[nid]=0.9; } }
              if (cells[nid] === GLASS) { if (Math.random() < 0.25) { cells[nid] = SAND; smoke[nid]=0.4; } }
            }
            // try to flow down or sideways slowly
            if (y + 1 < H) {
              const down = idx(x, y+1);
              if (cells[down] === EMPTY) { cells[down] = LAVA; cells[id] = EMPTY; temp[down] = temp[id]*0.9; temp[id]=Math.max(0, temp[id]-0.02); continue; }
            }
            const dir = Math.random() < 0.5 ? -1 : 1;
            const nx = x + dir; if (nx>=0 && nx<W) { const nid = idx(nx,y); if (cells[nid]===EMPTY) { cells[nid]=LAVA; cells[id]=EMPTY; continue; } }
          } else {
            // generic liquid rules (water, oil, acid)
            if (y + 1 < H) {
              const down = idx(x, y+1);
              if (cells[down] === EMPTY) { cells[down] = liquidType; cells[id] = EMPTY; continue; }
              // acid eating below
              if (liquidType === ACID && (cells[down] === WOOD || cells[down] === SAND)) { if (Math.random() < 0.08) { cells[down] = EMPTY; smoke[down]=0.3; } }
            }
            // sideways
            const dir = Math.random() < 0.5 ? -1 : 1;
            const nx = x + dir; if (nx>=0 && nx<W) { const nid = idx(nx,y); if (cells[nid]===EMPTY) { cells[nid]=liquidType; cells[id]=EMPTY; continue; } }
            const nx2 = x - dir; if (nx2>=0 && nx2<W) { const nid = idx(nx2,y); if (cells[nid]===EMPTY) { cells[nid]=liquidType; cells[id]=EMPTY; continue; } }
            // oil ignites if adjacent to fire
            if (liquidType === OIL) {
              const adj = [[1,0],[-1,0],[0,1],[0,-1]];
              for (const d of adj) { const nx = x+d[0], ny = y+d[1]; if (!inBounds(nx,ny)) continue; const nid=idx(nx,ny); if (cells[nid]===FIRE && Math.random()<0.6) { cells[id]=FIRE; smoke[id]=1.0; temp[id]=0.8; } }
            }
          }
          }

        // FIRE behavior
        else if (c === FIRE) {
          smoke[id] = Math.min(1, smoke[id] + 0.4);
          if (Math.random() < 0.02) { cells[id] = EMPTY; continue; }
          const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
          for (const d of dirs) {
            const nx = x + d[0], ny = y + d[1]; if (!inBounds(nx, ny)) continue; const nid = idx(nx, ny);
            if (cells[nid] === OIL || cells[nid] === WOOD) { if (Math.random() < 0.5) { cells[nid] = FIRE; smoke[nid] = 0.8; vy[nid] = -1; } }
            if (cells[nid] === WATER) { if (Math.random() < 0.3) { cells[id] = EMPTY; smoke[id] = 0.3; } }
          }
        }

        // WOOD: static but can catch fire
        else if (c === WOOD) {
          const dirs2 = [[1,0],[-1,0],[0,1],[0,-1]];
          for (const d of dirs2) { const nx = x + d[0], ny = y + d[1]; if (!inBounds(nx, ny)) continue; const nid = idx(nx, ny); if (cells[nid] === FIRE && Math.random() < 0.25) { cells[id] = FIRE; smoke[id] = 0.6; } }
        }

        // GLASS: inert/static
        else if (c === GLASS) { /* no-op */ }

        // STEAM: gas that rises and dissipates
        else if (c === STEAM) {
          if (y - 1 >= 0) {
            const upId = idx(x, y - 1);
            if (cells[upId] === EMPTY) { cells[upId] = STEAM; cells[id] = EMPTY; smoke[upId] = Math.max(smoke[upId], 0.6); vy[upId] = -1.2; continue; }
          }
          if (Math.random() < 0.02) { cells[id] = EMPTY; smoke[id] = Math.max(0, smoke[id] - 0.2); }
        }

      }
    }
  }

  // smoke advection: very simple semi-Lagrangian step using vx,vy
  function stepSmoke(dt) {
    const newSmoke = new Float32Array(W * H);
    // add buoyancy from smoke to vy
    for (let i = 0; i < smoke.length; i++) {
      vy[i] -= smoke[i] * 0.02; // smoke rises
    }
    // advect smoke
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const id = idx(x, y);
        const sx = x - vx[id] * dt;
        const sy = y - vy[id] * dt;
        // bilinear sample
        const x0 = Math.floor(sx), y0 = Math.floor(sy);
        const tx = sx - x0, ty = sy - y0;
        let val = 0;
        if (inBounds(x0, y0)) val += smoke[idx(x0, y0)] * (1 - tx) * (1 - ty);
        if (inBounds(x0+1, y0)) val += smoke[idx(x0+1, y0)] * tx * (1 - ty);
        if (inBounds(x0, y0+1)) val += smoke[idx(x0, y0+1)] * (1 - tx) * ty;
        if (inBounds(x0+1, y0+1)) val += smoke[idx(x0+1, y0+1)] * tx * ty;
        // small dissipation
        newSmoke[id] = Math.max(0, val - 0.002);
        // velocities diffuse slightly
        vx[id] *= 0.995; vy[id] *= 0.995;
        // small ambient upward flow
        vy[id] -= 0.001;
        // if cell is FIRE, reinforce smoke and upward velocity
        if (cells[id] === FIRE) { newSmoke[id] = Math.min(1, newSmoke[id] + 0.6); vy[id] -= 0.6; }
      }
    }
    smoke = newSmoke;
  }

  // render to canvas
  function render() {
    if (!img) img = ctx.createImageData(W, H);
    const data = img.data;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = idx(x, y);
        const di = i * 4;
        const s = Math.min(1, smoke[i]);
        if (cells[i] === SAND) {
          data[di] = 194; data[di+1] = 178; data[di+2] = 128; data[di+3] = 255;
        } else if (cells[i] === WATER) {
          data[di] = 40; data[di+1] = 120; data[di+2] = 200; data[di+3] = 200;
        } else if (cells[i] === OIL) {
          data[di] = 40; data[di+1] = 40; data[di+2] = 40; data[di+3] = 220;
        } else if (cells[i] === FIRE) {
          data[di] = 255; data[di+1] = 140; data[di+2] = 0; data[di+3] = 255;
        } else if (cells[i] === WOOD) {
          data[di] = 120; data[di+1] = 78; data[di+2] = 30; data[di+3] = 255;
        } else if (cells[i] === GLASS) {
          data[di] = 120; data[di+1] = 180; data[di+2] = 200; data[di+3] = 200;
        } else if (cells[i] === LAVA) {
          data[di] = 220; data[di+1] = 60; data[di+2] = 0; data[di+3] = 255;
        } else if (cells[i] === STEAM) {
          data[di] = 200; data[di+1] = 200; data[di+2] = 220; data[di+3] = 140;
        } else if (cells[i] === ACID) {
          data[di] = 30; data[di+1] = 220; data[di+2] = 100; data[di+3] = 200;
        } else {
          data[di] = 0; data[di+1] = 0; data[di+2] = 0; data[di+3] = 255;
        }
        // blend smoke as a gray overlay
        if (s > 0.001) {
          const g = Math.floor(255 * s);
          // alpha blend smoke on top
          const alpha = Math.min(0.9, s);
          data[di] = data[di] * (1 - alpha) + g * alpha;
          data[di+1] = data[di+1] * (1 - alpha) + g * alpha;
          data[di+2] = data[di+2] * (1 - alpha) + g * alpha;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  // main loop
  function frame(t) {
    const fpsScale = parseInt(speedEl.value, 10);
    const dt = (t - lastFrame) / 16.6667 || 1;
    lastFrame = t;
    if (running) {
      for (let i = 0; i < fpsScale; i++) {
        stepCA();
        if (smokeToggle.checked) stepSmoke(0.5);
      }
    }
    render();
    requestAnimationFrame(frame);
  }

  // initialize with some defaults
  clear();
  requestAnimationFrame(frame);

  // handy presets: clicking with middle (wheel) clears area
  canvas.addEventListener('auxclick', e => {
    if (e.button === 1) {
      // middle click - clear local area
      const rect = canvas.getBoundingClientRect();
      const x = Math.floor((e.clientX - rect.left) * (canvas.width / rect.width));
      const y = Math.floor((e.clientY - rect.top) * (canvas.height / rect.height));
      const r = 12;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const sx = x + dx, sy = y + dy; if (!inBounds(sx, sy)) continue; cells[idx(sx, sy)] = EMPTY; smoke[idx(sx, sy)] = 0; vx[idx(sx, sy)] = vy[idx(sx, sy)] = 0;
      }
    }
  });

  // touch support
  canvas.addEventListener('touchstart', e => { e.preventDefault(); mouseDown = true; const t = e.touches[0]; applyBrush(t.clientX, t.clientY); });
  canvas.addEventListener('touchmove', e => { e.preventDefault(); const t = e.touches[0]; if (mouseDown) applyBrush(t.clientX, t.clientY); });
  window.addEventListener('touchend', e => { mouseDown = false; });

  // quick keyboard shortcuts
  window.addEventListener('keydown', e => {
    if (e.key === ' ') { running = !running; playBtn.textContent = running ? 'Pause' : 'Play'; }
    // quick material shortcuts
    if (e.key === '1') { if (materialEl) { materialEl.value = 'sand'; currentMaterial = 'sand'; } }
    if (e.key === '2') { if (materialEl) { materialEl.value = 'water'; currentMaterial = 'water'; } }
    if (e.key === '3') { if (materialEl) { materialEl.value = 'oil'; currentMaterial = 'oil'; } }
    if (e.key === 'e') { if (materialEl) { materialEl.value = 'erase'; currentMaterial = 'erase'; } }
  });

})();
