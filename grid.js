// === GRID SIZE ===
let ROWS = 3, COLS = 3;
let GR, GC; // internal grid dimensions
function updateGridSize() { GR = ROWS * 2; GC = COLS * 2; }
updateGridSize();

const T = {
  FULL: 'full',
  HALF_PYLON: 'half-pylon',
  HALF_EMPTY: 'half-empty',
  EMPTY: 'empty',
  EXTRA: 'extra',
};

// Base tiles (always present)
const BASE_TILES = [
  { id:'arena',   type:T.FULL,       name:'Arena' },
  { id:'mercato', type:T.FULL,       name:'Mercato' },
  { id:'tempio',  type:T.FULL,       name:'Tempio' },
  { id:'vasche',  type:T.FULL,       name:'Vasche' },
  { id:'tunnel',  type:T.FULL,       name:'Tunnel' },
  { id:'pylon-a', type:T.HALF_PYLON, name:'Pilone ½A' },
  { id:'pylon-b', type:T.HALF_PYLON, name:'Pilone ½B' },
  { id:'half-e1', type:T.HALF_EMPTY, name:'Vuota ½1' },
  { id:'half-e2', type:T.HALF_EMPTY, name:'Vuota ½2' },
  { id:'half-e3', type:T.HALF_EMPTY, name:'Vuota ½3' },
  { id:'half-e4', type:T.HALF_EMPTY, name:'Vuota ½4' },
  { id:'empty',   type:T.EMPTY,      name:'Vuota' },
];
// Base = 9 tile-units (5 full + 3 half-pairs + 1 empty)

function createAllTiles() {
  const tiles = BASE_TILES.map(t => ({ ...t, rot: 0 }));
  const totalNeeded = ROWS * COLS; // tile-units
  const baseUnits = 9; // 5*1 + 6*0.5 + 1*1
  const extra = totalNeeded - baseUnits;
  for (let i = 1; i <= extra; i++) {
    tiles.push({ id:`extra-${i}`, type:T.EXTRA, name:`Extra ${i}`, rot:0 });
  }
  return tiles;
}

// Dot position based on rotation (clockwise):
// rot 0   -> bottom center
// rot 90  -> left center
// rot 180 -> top center
// rot 270 -> right center
function dotStyle(rot) {
  switch (rot) {
    case 0:   return 'bottom:4px; left:50%; transform:translateX(-50%);';
    case 90:  return 'left:4px; top:50%; transform:translateY(-50%);';
    case 180: return 'top:4px; left:50%; transform:translateX(-50%);';
    case 270: return 'right:4px; top:50%; transform:translateY(-50%);';
  }
  return '';
}

function randomRot() {
  return [0,90,180,270][Math.floor(Math.random()*4)];
}

// Half tile -> 0.5x1 or 1x0.5. Full/Empty -> 1x1.
// On the 6x6 grid: full=2x2, half=1x2 or 2x1.
function tileSize(tile) {
  if (tile.type === T.FULL || tile.type === T.EMPTY || tile.type === T.EXTRA) return [2, 2];
  return tile._orient === 'h' ? [1, 2] : [2, 1];
}


function isHalf(tile) {
  return tile.type === T.HALF_PYLON || tile.type === T.HALF_EMPTY;
}

function countsFull(tile) {
  return tile.type === T.FULL;
}

function shuffle(a) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

// === STATE ===
// placements: [{ tile, gx, gy, gw, gh }] — positions on 6x6 grid
let placements = [];
let staging = [];

// === 6x6 GRID HELPERS ===
function emptyGrid() {
  return Array.from({length:GR}, () => Array(GC).fill(null));
}

function canPlace(grid, gx, gy, gw, gh) {
  if (gx+gw > GC || gy+gh > GR) return false;
  for (let y=gy; y<gy+gh; y++)
    for (let x=gx; x<gx+gw; x++)
      if (grid[y][x] !== null) return false;
  return true;
}

function doPlace(grid, gx, gy, gw, gh, id) {
  for (let y=gy; y<gy+gh; y++)
    for (let x=gx; x<gx+gw; x++)
      grid[y][x] = id;
}

function undoPlace(grid, gx, gy, gw, gh) {
  for (let y=gy; y<gy+gh; y++)
    for (let x=gx; x<gx+gw; x++)
      grid[y][x] = null;
}

// === ADJACENCY VALIDATION ===
// No 3+ consecutive full in a row AND 3+ consecutive full in a column
// crossing at the same cell. (3 in row alone = OK, 3 in col alone = OK)
function validateLines(plcs) {
  const coarse = Array.from({length:ROWS}, ()=>Array(COLS).fill(false));
  for (const p of plcs) {
    if (!countsFull(p.tile)) continue;
    const cx1 = Math.floor(p.gx / 2);
    const cy1 = Math.floor(p.gy / 2);
    const cx2 = Math.floor((p.gx + p.gw - 1) / 2);
    const cy2 = Math.floor((p.gy + p.gh - 1) / 2);
    for (let cy=cy1; cy<=cy2; cy++)
      for (let cx=cx1; cx<=cx2; cx++)
        if (cy<ROWS && cx<COLS) coarse[cy][cx] = true;
  }
  // For each cell, check if it's in a 3+ run in BOTH row and column
  for (let r=0; r<ROWS; r++) {
    for (let c=0; c<COLS; c++) {
      if (!coarse[r][c]) continue;
      // Count consecutive full in this row containing (r,c)
      let rowRun = 1;
      for (let cc=c-1; cc>=0 && coarse[r][cc]; cc--) rowRun++;
      for (let cc=c+1; cc<COLS && coarse[r][cc]; cc++) rowRun++;
      // Count consecutive full in this column containing (r,c)
      let colRun = 1;
      for (let rr=r-1; rr>=0 && coarse[rr][c]; rr--) colRun++;
      for (let rr=r+1; rr<ROWS && coarse[rr][c]; rr++) colRun++;
      // Bad only if BOTH are 3+
      if (rowRun >= 3 && colRun >= 3) return false;
    }
  }
  return true;
}

// === GENERATION (backtracking) ===
// Strategy: find first empty cell, try fitting each remaining tile there.
// Much faster than trying all positions for each tile.

// Prepare a shuffled tile set with random orientations
function prepareTiles() {
  const tiles = shuffle(createAllTiles());
  tiles.forEach(t => {
    t.rot = randomRot();
    t.locked = false;
    if (isHalf(t)) t._orient = Math.random() < 0.5 ? 'h' : 'v';
  });
  return tiles;
}

// Try to produce a valid layout (pure — no side effects)
// Returns placement array or null
function tryGenerateLayout() {
  const tiles = prepareTiles();
  const grid = emptyGrid();
  const result = [];
  const used = new Set();
  if (fillNext(grid, tiles, result, used) && validateLines(result)) return result;
  return null;
}

// Generate a valid layout with retries (pure — no side effects)
function generateLayout(maxAttempts = 500) {
  for (let i = 0; i < maxAttempts; i++) {
    const layout = tryGenerateLayout();
    if (layout) return layout;
  }
  // Fallback: return best-effort (may not pass validateLines)
  const tiles = prepareTiles();
  const grid = emptyGrid(), result = [], used = new Set();
  fillNext(grid, tiles, result, used);
  return result;
}

// Generate and render (the only function that touches global state)
function generateRandom() {
  placements = generateLayout();
  staging = [];
  render();
}

function firstEmpty(grid) {
  for (let y=0; y<GR; y++)
    for (let x=0; x<GC; x++)
      if (grid[y][x] === null) return [x, y];
  return null;
}

function fillNext(grid, tiles, result, used) {
  const empty = firstEmpty(grid);
  if (!empty) return true;
  const [ex, ey] = empty;

  const order = shuffle([...tiles.keys()].filter(i => !used.has(i)));
  for (const i of order) {
    const tile = tiles[i];
    const [gw, gh] = tileSize(tile);

    if (canPlace(grid, ex, ey, gw, gh)) {
      doPlace(grid, ex, ey, gw, gh, tile.id);
      result.push({ tile, gx:ex, gy:ey, gw, gh });
      used.add(i);
      if (fillNext(grid, tiles, result, used)) return true;
      used.delete(i);
      result.pop();
      undoPlace(grid, ex, ey, gw, gh);
    }

    if (isHalf(tile)) {
      const orig = tile._orient;
      tile._orient = orig === 'h' ? 'v' : 'h';
      const [gw2, gh2] = tileSize(tile);
      if (canPlace(grid, ex, ey, gw2, gh2)) {
        doPlace(grid, ex, ey, gw2, gh2, tile.id);
        result.push({ tile, gx:ex, gy:ey, gw:gw2, gh:gh2 });
        used.add(i);
        if (fillNext(grid, tiles, result, used)) return true;
        used.delete(i);
        result.pop();
        undoPlace(grid, ex, ey, gw2, gh2);
      }
      tile._orient = orig;
    }
  }
  return false;
}

// === RENDER ===
function render() {
  renderGrid();
  renderStaging();
}

function renderGrid() {
  const c = document.getElementById('grid-container');
  c.innerHTML = '';
  // Set aspect ratio based on grid dimensions
  const maxSide = Math.min(window.innerWidth * 0.9, window.innerHeight * 0.75);
  const aspect = COLS / ROWS;
  if (aspect >= 1) {
    c.style.width = maxSide + 'px';
    c.style.height = (maxSide / aspect) + 'px';
  } else {
    c.style.height = maxSide + 'px';
    c.style.width = (maxSide * aspect) + 'px';
  }
  // Force reflow to get correct dimensions
  const cWidth = c.clientWidth || parseFloat(c.style.width);
  const cHeight = c.clientHeight || parseFloat(c.style.height);
  const unitX = cWidth / GC;
  const unitY = cHeight / GR;
  console.log(`renderGrid: ${COLS}x${ROWS} container=${cWidth}x${cHeight} unit=${unitX.toFixed(1)}x${unitY.toFixed(1)}`);

  for (const p of placements) {
    // Clamp to grid bounds
    p.gx = Math.max(0, Math.min(GC - p.gw, p.gx));
    p.gy = Math.max(0, Math.min(GR - p.gh, p.gy));

    const el = document.createElement('div');
    el.className = 'tile ' + p.tile.type + (p.tile.locked ? ' locked' : '');
    el.style.position = 'absolute';
    el.style.left = (p.gx * unitX) + 'px';
    el.style.top = (p.gy * unitY) + 'px';
    el.style.width = (p.gw * unitX - 2) + 'px';
    el.style.height = (p.gh * unitY - 2) + 'px';
    el.dataset.tileId = p.tile.id;
    el.draggable = !p.tile.locked;

    // Name label
    const label = document.createElement('span');
    label.textContent = p.tile.name;
    el.appendChild(label);

    // Lock checkbox
    // const lockWrap = document.createElement('label');
    // lockWrap.className = 'lock-wrap';
    // lockWrap.addEventListener('click', e => e.stopPropagation());
    // const cb = document.createElement('input');
    // cb.type = 'checkbox';
    // cb.checked = !!p.tile.locked;
    // cb.addEventListener('change', () => { p.tile.locked = cb.checked; render(); });
    // lockWrap.appendChild(cb);
    // lockWrap.appendChild(document.createTextNode('🔒'));
    // el.appendChild(lockWrap);

    // Dot indicator for orientation (all tiles except empty)
    if (p.tile.type !== T.EMPTY) {
      const dot = document.createElement('span');
      dot.className = 'rot-dot';
      dot.style.cssText = dotStyle(p.tile.rot);
      el.appendChild(dot);
    }

    if (!p.tile.locked) {
      el.addEventListener('click', () => rotatePlacement(p));
      el.addEventListener('dragstart', (e) => onDragStartGrid(e, p));
      el.addEventListener('dragend', () => { el.style.opacity = '1'; hideHighlight(); });
      el.addEventListener('touchstart', (e) => onTouchStart(e, 'grid', p), { passive: true });
    }
    c.appendChild(el);
  }
}

function rotateStaging(t) {
  t.rot = (t.rot + 90) % 360;
  if (isHalf(t)) t._orient = t._orient === 'h' ? 'v' : 'h';
  renderStaging();
}

function renderStaging() {
  const el = document.getElementById('staging');
  el.innerHTML = '';
  for (const t of staging) {
    const d = document.createElement('div');
    d.className = 'tile ' + t.type;
    d.style.position = 'relative';
    // Half tiles: flip visual dimensions based on orientation
    if (isHalf(t)) {
      d.style.width  = t._orient === 'h' ? '30px' : '60px';
      d.style.height = t._orient === 'h' ? '60px' : '30px';
    } else {
      d.style.width = '60px';
      d.style.height = '60px';
    }
    d.style.cursor = 'grab';

    const label = document.createElement('span');
    label.textContent = t.name;
    d.appendChild(label);

    // Dot indicator (same as grid tiles)
    if (t.type !== T.EMPTY) {
      const dot = document.createElement('span');
      dot.className = 'rot-dot';
      dot.style.cssText = dotStyle(t.rot);
      d.appendChild(dot);
    }

    d.draggable = true;
    d.addEventListener('click', () => rotateStaging(t));
    d.addEventListener('dragstart', (e) => onDragStartStaging(e, t));
    d.addEventListener('dragend', () => { d.style.opacity = '1'; });
    d.addEventListener('touchstart', (e) => onTouchStart(e, 'staging', t), { passive: true });
    el.appendChild(d);
  }
}

// === INTERACTION ===
let dragData = null; // { source: 'grid'|'staging', tileId, placement }

// === DROP HIGHLIGHT ===
let highlightEl = null;

function showHighlight(clientX, clientY, gw, gh) {
  const container = document.getElementById('grid-container');
  const rect = container.getBoundingClientRect();
  const px_x = clientX - rect.left;
  const px_y = clientY - rect.top;
  const unitX = container.clientWidth / GC;
  const unitY = container.clientHeight / GR;

  let gx = Math.round(px_x / unitX - gw / 2);
  let gy = Math.round(px_y / unitY - gh / 2);
  gx = Math.max(0, Math.min(GC - gw, gx));
  gy = Math.max(0, Math.min(GR - gh, gy));

  if (!highlightEl) {
    highlightEl = document.createElement('div');
    highlightEl.className = 'drop-highlight';
    container.appendChild(highlightEl);
  }
  highlightEl.style.left = (gx * unitX) + 'px';
  highlightEl.style.top = (gy * unitY) + 'px';
  highlightEl.style.width = (gw * unitX) + 'px';
  highlightEl.style.height = (gh * unitY) + 'px';
  highlightEl.style.display = 'block';
}

function hideHighlight() {
  if (highlightEl) { highlightEl.remove(); highlightEl = null; }
}

function rotatePlacement(p) {
  p.tile.rot = (p.tile.rot + 90) % 360;
  if (isHalf(p.tile)) {
    const oldW = p.gw, oldH = p.gh;
    p.gw = oldH; p.gh = oldW;
    p.tile._orient = p.tile._orient === 'h' ? 'v' : 'h';
  }
  render();
}

// --- Snap pixel coords to nearest grid-aligned position for a tile size ---
function snapToGrid(px_x, px_y, gw, gh) {
  const container = document.getElementById('grid-container');
  const unitX = container.clientWidth / GC;
  const unitY = container.clientHeight / GR;
  // Subtract half tile size to center the tile on the cursor,
  // matching the drop-highlight preview in showHighlight().
  let gx = Math.round(px_x / unitX - gw / 2);
  let gy = Math.round(px_y / unitY - gh / 2);
  gx = Math.max(0, Math.min(GC - gw, gx));
  gy = Math.max(0, Math.min(GR - gh, gy));
  return [gx, gy];
}

// --- Find all placements overlapping a rect ---
function overlapping(gx, gy, gw, gh, exclude) {
  return placements.filter(p =>
    p !== exclude &&
    p.gx < gx + gw && p.gx + p.gw > gx &&
    p.gy < gy + gh && p.gy + p.gh > gy
  );
}

// --- Move grid tile to staging ---
function toStaging(p) {
  const idx = placements.indexOf(p);
  if (idx === -1) return;
  staging.push(p.tile);
  placements.splice(idx, 1);
}

// --- Drop a tile onto the grid: displace overlapping tiles to staging ---
function dropOnGrid(tile, gx, gy, gw, gh, fromPlacement) {
  // Remove dragged tile from current position (if from grid)
  if (fromPlacement) {
    const idx = placements.indexOf(fromPlacement);
    if (idx !== -1) placements.splice(idx, 1);
  }
  // Move all overlapping tiles to staging
  const victims = overlapping(gx, gy, gw, gh, null);
  for (const v of victims) toStaging(v);
  // Place tile
  placements.push({ tile, gx, gy, gw, gh });
}

// === DRAG (desktop) ===
function onDragStartGrid(e, p) {
  dragData = { source: 'grid', tileId: p.tile.id, placement: p };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', p.tile.id);
  e.target.style.opacity = '0.4';
  console.log(`[drag] START from grid — tile="${p.tile.name}" (${p.tile.id}) at grid(${p.gx},${p.gy}) size ${p.gw}x${p.gh}`);
}

function onDragStartStaging(e, tile) {
  dragData = { source: 'staging', tileId: tile.id, tile };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', tile.id);
  e.target.style.opacity = '0.4';
  console.log(`[drag] START from staging — tile="${tile.name}" (${tile.id})`);
}

function handleDrop(clientX, clientY) {
  if (!dragData) return;
  const container = document.getElementById('grid-container');
  const rect = container.getBoundingClientRect();
  const px_x = clientX - rect.left;
  const px_y = clientY - rect.top;
  const unitX = container.clientWidth / GC;
  const unitY = container.clientHeight / GR;

  // Find which tile we're dropping onto
  const gxMouse = px_x / unitX;
  const gyMouse = px_y / unitY;
  const fromPlacement = dragData.source === 'grid' ? dragData.placement : null;
  const target = placements.find(p =>
    p !== fromPlacement &&
    gxMouse >= p.gx && gxMouse < p.gx + p.gw &&
    gyMouse >= p.gy && gyMouse < p.gy + p.gh
  );

  console.log(`[drag] DROP — source="${dragData.source}" tile="${dragData.tileId}" px(${px_x.toFixed(1)},${px_y.toFixed(1)}) → grid(${gxMouse.toFixed(2)},${gyMouse.toFixed(2)}) target=${target ? `"${target.tile.name}"` : 'none'}`);

  // Can't drop onto a locked tile
  if (target && target.tile.locked) {
    console.log(`[drag] DROP cancelled — target "${target.tile.name}" is locked`);
    dragData = null; return;
  }

  // Helper: check if any overlapping tile is locked (cancel if so)
  function hasLockedOverlap(gx, gy, gw, gh, exclude) {
    return overlapping(gx, gy, gw, gh, exclude).some(p => p.tile.locked);
  }

  if (dragData.source === 'grid' && target) {
    const src = fromPlacement;
    const sameSize = src.gw === target.gw && src.gh === target.gh;
    if (sameSize) {
      // Same size: clean swap
      console.log(`[drag] SWAP (same size) "${src.tile.name}" grid(${src.gx},${src.gy}) ↔ "${target.tile.name}" grid(${target.gx},${target.gy})`);
      const tmpX = src.gx, tmpY = src.gy;
      src.gx = target.gx; src.gy = target.gy;
      target.gx = tmpX; target.gy = tmpY;

    } else {
      // Different size: snap to cursor (same logic as highlight), not to target's origin
      const [destX, destY] = snapToGrid(px_x, px_y, src.gw, src.gh);
      if (hasLockedOverlap(destX, destY, src.gw, src.gh, src)) {
        console.log(`[drag] DROP cancelled — locked tile would be displaced at grid(${destX},${destY})`);
        dragData = null; return;
      }
      console.log(`[drag] MOVE over target (different size) "${src.tile.name}" → grid(${destX},${destY}), displacing overlapping tiles to staging`);
      const srcIdx = placements.indexOf(src);
      placements.splice(srcIdx, 1);
      const victims = overlapping(destX, destY, src.gw, src.gh, null);
      for (const v of victims) { console.log(`[drag]   displaced "${v.tile.name}" to staging`); toStaging(v); }
      src.gx = destX; src.gy = destY;
      placements.push(src);

    }
  } else if (dragData.source === 'grid' && !target) {
    const [gx, gy] = snapToGrid(px_x, px_y, fromPlacement.gw, fromPlacement.gh);
    if (hasLockedOverlap(gx, gy, fromPlacement.gw, fromPlacement.gh, fromPlacement)) {
      console.log(`[drag] DROP cancelled — locked tile overlaps destination grid(${gx},${gy})`);
      dragData = null; return;
    }
    console.log(`[drag] MOVE to empty space "${fromPlacement.tile.name}" → grid(${gx},${gy})`);
    const srcIdx = placements.indexOf(fromPlacement);
    placements.splice(srcIdx, 1);
    const victims = overlapping(gx, gy, fromPlacement.gw, fromPlacement.gh, null);
    for (const v of victims) { console.log(`[drag]   displaced "${v.tile.name}" to staging`); toStaging(v); }
    fromPlacement.gx = gx; fromPlacement.gy = gy;
    placements.push(fromPlacement);
  } else if (dragData.source === 'staging') {
    const tile = dragData.tile;
    const [gw, gh] = tileSize(tile);
    // Always snap to cursor (same as highlight), regardless of whether there's a target under it
    const [gx, gy] = snapToGrid(px_x, px_y, gw, gh);
    if (hasLockedOverlap(gx, gy, gw, gh, null)) {
      console.log(`[drag] DROP cancelled — locked tile overlaps destination grid(${gx},${gy})`);
      dragData = null; return;
    }
    console.log(`[drag] PLACE from staging "${tile.name}" → grid(${gx},${gy}) size ${gw}x${gh}`);
    const idx = staging.indexOf(tile);
    if (idx !== -1) staging.splice(idx, 1);
    const victims = overlapping(gx, gy, gw, gh, null);
    for (const v of victims) { console.log(`[drag]   displaced "${v.tile.name}" to staging`); toStaging(v); }
    placements.push({ tile, gx, gy, gw, gh });
  }

  dragData = null;
  render();
}

function getDragSize() {
  if (!dragData) return [2, 2];
  if (dragData.source === 'grid') return [dragData.placement.gw, dragData.placement.gh];
  return tileSize(dragData.tile);
}

function setupGridDrop() {
  const container = document.getElementById('grid-container');
  container.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const [gw, gh] = getDragSize();
    showHighlight(e.clientX, e.clientY, gw, gh);
  });
  container.addEventListener('dragleave', e => {
    console.log('[drag] LEFT grid-container');
    hideHighlight();
  });
  container.addEventListener('drop', e => {
    e.preventDefault();
    hideHighlight();
    console.log('[drag] DROP event on grid-container at client(' + e.clientX + ',' + e.clientY + ')');
    handleDrop(e.clientX, e.clientY);
  });
}

function setupStagingDrop() {
  const el = document.getElementById('staging');
  el.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
  el.addEventListener('drop', e => {
    e.preventDefault();
    if (!dragData || dragData.source !== 'grid') return;
    console.log(`[drag] DROP on staging — moving "${dragData.placement.tile.name}" from grid to staging`);
    toStaging(dragData.placement);
    dragData = null;
    render();
  });
}

// === TOUCH (mobile) ===
let touchData = null;
let touchMoved = false;
let ghostEl = null;

function onTouchStart(e, source, pOrTile) {
  const touch = e.touches[0];
  touchData = { source, startX: touch.clientX, startY: touch.clientY };
  touchMoved = false;
  if (source === 'grid') {
    touchData.placement = pOrTile;
    touchData.tileId = pOrTile.tile.id;
    console.log(`[touch] START from grid — tile="${pOrTile.tile.name}" (${pOrTile.tile.id}) at grid(${pOrTile.gx},${pOrTile.gy})`);
  } else {
    touchData.tile = pOrTile;
    touchData.tileId = pOrTile.id;
    console.log(`[touch] START from staging — tile="${pOrTile.name}" (${pOrTile.id})`);
  }
}

function onTouchMove(e) {
  if (!touchData) return;
  const touch = e.touches[0];
  const dx = touch.clientX - touchData.startX;
  const dy = touch.clientY - touchData.startY;
  if (!touchMoved && Math.abs(dx) + Math.abs(dy) > 10) {
    touchMoved = true;
    const name = touchData.source === 'grid' ? touchData.placement.tile.name : touchData.tile.name;
    console.log(`[touch] DRAG started for "${name}" (threshold exceeded: dx=${dx.toFixed(1)}, dy=${dy.toFixed(1)})`);
    // Create ghost element
    ghostEl = document.createElement('div');
    ghostEl.className = 'tile-ghost';
    ghostEl.textContent = name;
    document.body.appendChild(ghostEl);
  }
  if (touchMoved && ghostEl) {
    e.preventDefault();
    ghostEl.style.left = (touch.clientX - 30) + 'px';
    ghostEl.style.top = (touch.clientY - 30) + 'px';
    // Show highlight
    let gw, gh;
    if (touchData.source === 'grid') {
      gw = touchData.placement.gw; gh = touchData.placement.gh;
    } else {
      [gw, gh] = tileSize(touchData.tile);
    }
    showHighlight(touch.clientX, touch.clientY, gw, gh);
  }
}

function onTouchEnd(e) {
  hideHighlight();
  if (ghostEl) { ghostEl.remove(); ghostEl = null; }
  if (!touchData) return;

  if (!touchMoved) {
    if (touchData.source === 'grid') {
      console.log(`[touch] TAP (no drag) on "${touchData.placement.tile.name}" — rotating`);
      e.preventDefault(); // suppress synthetic click
      rotatePlacement(touchData.placement);
    }
    touchData = null;
    return;
  }

  const touch = e.changedTouches[0];
  const cx = touch.clientX, cy = touch.clientY;
  const container = document.getElementById('grid-container');
  const stagingEl = document.getElementById('staging');
  const gridRect = container.getBoundingClientRect();
  const stagingRect = stagingEl.getBoundingClientRect();

  const inGrid = cx >= gridRect.left && cx <= gridRect.right && cy >= gridRect.top && cy <= gridRect.bottom;
  const inStaging = cx >= stagingRect.left && cx <= stagingRect.right && cy >= stagingRect.top && cy <= stagingRect.bottom;
  const tileName = touchData.source === 'grid' ? touchData.placement.tile.name : touchData.tile.name;
  console.log(`[touch] END for "${tileName}" at client(${cx},${cy}) → ${inGrid ? 'grid' : inStaging ? 'staging' : 'outside'}`);

  if (inGrid) {
    // Reuse handleDrop by setting dragData
    dragData = touchData.source === 'grid'
      ? { source: 'grid', placement: touchData.placement }
      : { source: 'staging', tile: touchData.tile };
    handleDrop(cx, cy);
  } else if (inStaging) {
    if (touchData.source === 'grid') {
      console.log(`[touch] MOVED "${touchData.placement.tile.name}" from grid to staging`);
      toStaging(touchData.placement);
      render();
    }
  }

  touchData = null;
  touchMoved = false;
}

document.addEventListener('touchmove', onTouchMove, { passive: false });
document.addEventListener('touchend', onTouchEnd);

// === GRID SIZE CHANGE ===
function setGridSize(value) {
  const [r, c] = value.split('x').map(Number);
  ROWS = r; COLS = c;
  updateGridSize();
  generateRandom();
}

// === CLEAR ===
function clearAll() {
  for (const p of placements) staging.push(p.tile);
  placements = [];
  render();
}

// === LOCK ===
function blockAll() {
  placements.forEach(p => p.tile.locked = true);
  render();
}
function unlockAll() {
  placements.forEach(p => p.tile.locked = false);
  render();
}

// === SAVE / LOAD via URL ===
function saveToUrl() {
  // Format: grid=RxC&t=id,gx,gy,gw,gh,rot;id,gx,gy,gw,gh,rot;...
  const grid = `${ROWS}x${COLS}`;
  const t = placements.map(p =>
    `${p.tile.id},${p.gx},${p.gy},${p.gw},${p.gh},${p.tile.rot}`
  ).join(';');
  const params = new URLSearchParams({ grid, t });
  const url = `${location.origin}${location.pathname}?${params}`;
  // Copy to clipboard
  navigator.clipboard.writeText(url).then(() => {
    alert('URL copiata negli appunti!');
  }).catch(() => {
    prompt('Copia questa URL:', url);
  });
}

function loadFromUrl() {
  const params = new URLSearchParams(location.search);
  if (!params.has('t')) return false;

  // Grid size
  const grid = params.get('grid') || '3x3';
  const [r, c] = grid.split('x').map(Number);
  ROWS = r; COLS = c;
  updateGridSize();
  document.getElementById('grid-size').value = grid;

  // Tiles
  const allTiles = createAllTiles();
  const tileMap = {};
  allTiles.forEach(t => tileMap[t.id] = t);

  const entries = params.get('t').split(';');
  placements = [];
  staging = [];
  for (const entry of entries) {
    const [id, gx, gy, gw, gh, rot] = entry.split(',');
    const tile = tileMap[id];
    if (!tile) continue;
    tile.rot = parseInt(rot) || 0;
    tile.locked = false;
    if (isHalf(tile)) tile._orient = parseInt(gw) === 1 ? 'h' : 'v';
    placements.push({ tile, gx:+gx, gy:+gy, gw:+gw, gh:+gh });
  }
  render();
  return true;
}

// === ADJACENCY HELPERS ===
// Collect all grid cells occupied by a placement
function placementCells(p) {
  const cells = [];
  for (let y = p.gy; y < p.gy + p.gh; y++)
    for (let x = p.gx; x < p.gx + p.gw; x++)
      cells.push([x, y]);
  return cells;
}

// Check if two placements share an edge on the internal grid
function areAdjacent(a, b) {
  const setB = new Set(placementCells(b).map(([x,y]) => `${x},${y}`));
  return placementCells(a).some(([x, y]) =>
    setB.has(`${x+1},${y}`) || setB.has(`${x-1},${y}`) ||
    setB.has(`${x},${y+1}`) || setB.has(`${x},${y-1}`)
  );
}

// Count adjacent pairs by type in a layout
function countAdjacentPairs(layout) {
  const halves = layout.filter(p => isHalf(p.tile));
  const counts = { pp: 0, pe: 0, ee: 0 };
  for (let i = 0; i < halves.length; i++) {
    for (let j = i + 1; j < halves.length; j++) {
      if (!areAdjacent(halves[i], halves[j])) continue;
      const a = halves[i].tile.type, b = halves[j].tile.type;
      if (a === T.HALF_PYLON && b === T.HALF_PYLON) counts.pp++;
      else if (a === T.HALF_EMPTY && b === T.HALF_EMPTY) counts.ee++;
      else counts.pe++;
    }
  }
  return counts;
}

// === ADJACENCY STATS ===
function runAdjacencyStats(N = 1000) {
  const totals = { maps: 0, pp: 0, pe: 0, ee: 0 };

  for (let n = 0; n < N; n++) {
    const layout = tryGenerateLayout();
    if (!layout) continue;
    totals.maps++;
    const pairs = countAdjacentPairs(layout);
    totals.pp += pairs.pp;
    totals.pe += pairs.pe;
    totals.ee += pairs.ee;
  }

  const totalPairs = totals.pp + totals.pe + totals.ee;
  console.log(`\n=== ADJACENCY STATS (${totals.maps} valid maps) ===`);
  console.log(`Pylon ↔ Pylon:           ${totals.pp}  (${(totals.pp/totals.maps*100).toFixed(1)}% of maps)`);
  console.log(`Pylon ↔ Half-Empty:      ${totals.pe}  (${(totals.pe/totals.maps*100).toFixed(1)}% of maps)`);
  console.log(`Half-Empty ↔ Half-Empty: ${totals.ee}  (${(totals.ee/totals.maps*100).toFixed(1)}% of maps)`);
  console.log(`---`);
  console.log(`Among all adjacent half-tile pairs (${totalPairs}):`);
  console.log(`  Pylon↔Pylon:  ${(totals.pp/totalPairs*100).toFixed(1)}%`);
  console.log(`  Pylon↔Empty:  ${(totals.pe/totalPairs*100).toFixed(1)}%`);
  console.log(`  Empty↔Empty:  ${(totals.ee/totalPairs*100).toFixed(1)}%`);
  console.log(`\nExpected if purely random: Pylon↔Pylon ~6.7%, Pylon↔Empty ~53.3%, Empty↔Empty ~40%`);
  return totals;
}

// === INIT ===
if (!loadFromUrl()) generateRandom();
setupGridDrop();
setupStagingDrop();
