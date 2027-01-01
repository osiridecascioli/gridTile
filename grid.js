// === CONSTANTS ===
const BOARD = 3; // 3x3 tile-units
const G = 6;     // 6x6 internal grid (each tile-unit = 2 cells)

const T = {
  FULL: 'full',
  HALF_PYLON: 'half-pylon',
  HALF_EMPTY: 'half-empty',
  EMPTY: 'empty',
};

function createAllTiles() {
  return [
    { id:'arena',   type:T.FULL,       name:'Arena',      rot:0 },
    { id:'mercato', type:T.FULL,       name:'Mercato',    rot:0 },
    { id:'tempio',  type:T.FULL,       name:'Tempio',     rot:0 },
    { id:'vasche',  type:T.FULL,       name:'Vasche',     rot:0 },
    { id:'tunnel',  type:T.FULL,       name:'Tunnel',     rot:0 },
    { id:'pylon-a', type:T.HALF_PYLON, name:'Pilone ½A',  rot:0 },
    { id:'pylon-b', type:T.HALF_PYLON, name:'Pilone ½B',  rot:0 },
    { id:'half-e1', type:T.HALF_EMPTY, name:'Vuota ½1',   rot:0 },
    { id:'half-e2', type:T.HALF_EMPTY, name:'Vuota ½2',   rot:0 },
    { id:'half-e3', type:T.HALF_EMPTY, name:'Vuota ½3',   rot:0 },
    { id:'half-e4', type:T.HALF_EMPTY, name:'Vuota ½4',   rot:0 },
    { id:'empty',   type:T.EMPTY,      name:'Vuota',      rot:0 },
  ];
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
  if (tile.type === T.FULL || tile.type === T.EMPTY) return [2, 2];
  // half: randomly vertical or horizontal cut
  return tile._orient === 'h' ? [1, 2] : [2, 1];
}

// === IMAGE LOADING ===
// Tracks which tile IDs have images available
const tileImages = {};
const ALL_IDS = ['arena','mercato','tempio','vasche','tunnel',
  'pylon-a','pylon-b','half-e1','half-e2','half-e3','half-e4','empty'];

function preloadImages() {
  for (const id of ALL_IDS) {
    const img = new Image();
    img.onload = () => { tileImages[id] = true; render(); };
    img.onerror = () => { tileImages[id] = false; };
    img.src = `img/${id}.jpg`;
  }
}

function isHalf(tile) {
  return tile.type === T.HALF_PYLON || tile.type === T.HALF_EMPTY;
}

function countsFull(tile) {
  return tile.type === T.FULL || tile.type === T.HALF_PYLON;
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
  return Array.from({length:G}, () => Array(G).fill(null));
}

function canPlace(grid, gx, gy, gw, gh) {
  if (gx+gw > G || gy+gh > G) return false;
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
// No 3 consecutive full tiles in any row or column.
// Build coarse 3x3 grid, then check lines.
function validateLines(plcs) {
  const coarse = Array.from({length:3}, ()=>Array(3).fill(false));
  for (const p of plcs) {
    if (!countsFull(p.tile)) continue;
    const cx1 = Math.floor(p.gx / 2);
    const cy1 = Math.floor(p.gy / 2);
    const cx2 = Math.floor((p.gx + p.gw - 1) / 2);
    const cy2 = Math.floor((p.gy + p.gh - 1) / 2);
    for (let cy=cy1; cy<=cy2; cy++)
      for (let cx=cx1; cx<=cx2; cx++)
        if (cy<3 && cx<3) coarse[cy][cx] = true;
  }
  // Check rows: no 3 consecutive
  for (let r=0; r<3; r++)
    if (coarse[r][0] && coarse[r][1] && coarse[r][2]) return false;
  // Check columns: no 3 consecutive
  for (let c=0; c<3; c++)
    if (coarse[0][c] && coarse[1][c] && coarse[2][c]) return false;
  return true;
}

// === GENERATION (backtracking) ===
// Strategy: find first empty cell, try fitting each remaining tile there.
// Much faster than trying all positions for each tile.

function generateRandom() {
  console.time('generateRandom');
  for (let attempt = 0; attempt < 100; attempt++) {
    const t0 = performance.now();
    const tiles = shuffle(createAllTiles());
    tiles.forEach(t => {
      t.rot = randomRot();
      t.locked = false;
      if (isHalf(t)) t._orient = Math.random()<0.5 ? 'h' : 'v';
    });
    const grid = emptyGrid();
    const result = [];
    const used = new Set();
    const filled = fillNext(grid, tiles, result, used);
    const valid = filled && validateLines(result);
    const ms = (performance.now() - t0).toFixed(1);
    console.log(`Attempt ${attempt}: filled=${filled} valid=${valid} tiles=${result.length} (${ms}ms)`);
    if (valid) {
      placements = result;
      staging = [];
      console.timeEnd('generateRandom');
      console.log('Placements:', placements.map(p => `${p.tile.name}@${p.gx},${p.gy} ${p.gw}x${p.gh}`));
      render();
      return;
    }
  }
  console.warn('FALLBACK: no valid layout in 100 attempts');
  const tiles = shuffle(createAllTiles());
  tiles.forEach(t => {
    t.rot = randomRot();
    if (isHalf(t)) t._orient = Math.random()<0.5 ? 'h' : 'v';
  });
  const grid = emptyGrid(), result = [], used = new Set();
  fillNext(grid, tiles, result, used);
  placements = result; staging = [];
  console.timeEnd('generateRandom');
  render();
}

function firstEmpty(grid) {
  for (let y=0; y<G; y++)
    for (let x=0; x<G; x++)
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
  const px = c.clientWidth;
  const unit = px / G; // pixels per grid cell

  for (const p of placements) {
    const el = document.createElement('div');
    el.className = 'tile ' + p.tile.type + (p.tile.locked ? ' locked' : '');
    el.style.position = 'absolute';
    el.style.left = (p.gx * unit) + 'px';
    el.style.top = (p.gy * unit) + 'px';
    el.style.width = (p.gw * unit - 2) + 'px';
    el.style.height = (p.gh * unit - 2) + 'px';
    el.dataset.tileId = p.tile.id;
    el.draggable = !p.tile.locked;

    // Tile image (if available) or name label
    const imgSrc = `img/${p.tile.id}.jpg`;
    if (tileImages[p.tile.id]) {
      const img = document.createElement('img');
      img.className = 'tile-img';
      img.src = imgSrc;
      img.style.transform = `rotate(${p.tile.rot}deg)`;
      el.appendChild(img);
    } else {
      const label = document.createElement('span');
      label.textContent = p.tile.name;
      el.appendChild(label);
    }

    // Lock checkbox
    const lockWrap = document.createElement('label');
    lockWrap.className = 'lock-wrap';
    lockWrap.addEventListener('click', e => e.stopPropagation());
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!p.tile.locked;
    cb.addEventListener('change', () => { p.tile.locked = cb.checked; render(); });
    lockWrap.appendChild(cb);
    lockWrap.appendChild(document.createTextNode('🔒'));
    el.appendChild(lockWrap);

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
      el.addEventListener('dragend', () => { el.style.opacity = '1'; });
      el.addEventListener('touchstart', (e) => onTouchStart(e, 'grid', p), { passive: true });
    }
    c.appendChild(el);
  }
}

function renderStaging() {
  const el = document.getElementById('staging');
  el.innerHTML = '';
  for (const t of staging) {
    const d = document.createElement('div');
    d.className = 'tile ' + t.type;
    d.style.width = '60px';
    d.style.height = isHalf(t) ? '30px' : '60px';
    if (tileImages[t.id]) {
      const img = document.createElement('img');
      img.className = 'tile-img';
      img.src = `img/${t.id}.jpg`;
      img.style.transform = `rotate(${t.rot}deg)`;
      d.appendChild(img);
    } else {
      d.textContent = t.name;
    }
    d.draggable = true;
    d.addEventListener('dragstart', (e) => onDragStartStaging(e, t));
    d.addEventListener('dragend', () => { d.style.opacity = '1'; });
    d.addEventListener('touchstart', (e) => onTouchStart(e, 'staging', t), { passive: true });
    el.appendChild(d);
  }
}

// === INTERACTION ===
let dragData = null; // { source: 'grid'|'staging', tileId, placement }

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
  const unit = container.clientWidth / G;
  let gx = Math.round(px_x / unit);
  let gy = Math.round(px_y / unit);
  gx = Math.max(0, Math.min(G - gw, gx));
  gy = Math.max(0, Math.min(G - gh, gy));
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
}

function onDragStartStaging(e, tile) {
  dragData = { source: 'staging', tileId: tile.id, tile };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', tile.id);
  e.target.style.opacity = '0.4';
}

function handleDrop(clientX, clientY) {
  if (!dragData) return;
  const container = document.getElementById('grid-container');
  const rect = container.getBoundingClientRect();
  const px_x = clientX - rect.left;
  const px_y = clientY - rect.top;
  const unit = container.clientWidth / G;

  // Find which tile we're dropping onto
  const gxMouse = px_x / unit;
  const gyMouse = px_y / unit;
  const fromPlacement = dragData.source === 'grid' ? dragData.placement : null;
  const target = placements.find(p =>
    p !== fromPlacement &&
    gxMouse >= p.gx && gxMouse < p.gx + p.gw &&
    gyMouse >= p.gy && gyMouse < p.gy + p.gh
  );

  // Can't drop onto a locked tile
  if (target && target.tile.locked) { dragData = null; return; }

  // Helper: check if any overlapping tile is locked (cancel if so)
  function hasLockedOverlap(gx, gy, gw, gh, exclude) {
    return overlapping(gx, gy, gw, gh, exclude).some(p => p.tile.locked);
  }

  if (dragData.source === 'grid' && target) {
    const src = fromPlacement;
    const sameSize = src.gw === target.gw && src.gh === target.gh;
    if (sameSize) {
      // Same size: clean swap
      const tmpX = src.gx, tmpY = src.gy;
      src.gx = target.gx; src.gy = target.gy;
      target.gx = tmpX; target.gy = tmpY;
      console.log(`Swap: ${src.tile.name} ↔ ${target.tile.name}`);
    } else {
      // Different size: check if any locked tile would be displaced
      if (hasLockedOverlap(target.gx, target.gy, src.gw, src.gh, src)) {
        console.log('Cancel: would displace locked tile');
        dragData = null; return;
      }
      const destX = target.gx, destY = target.gy;
      const srcIdx = placements.indexOf(src);
      placements.splice(srcIdx, 1);
      const victims = overlapping(destX, destY, src.gw, src.gh, null);
      for (const v of victims) toStaging(v);
      src.gx = destX; src.gy = destY;
      placements.push(src);
      console.log(`Move: ${src.tile.name} → ${destX},${destY} (displaced ${victims.length} tiles)`);
    }
  } else if (dragData.source === 'grid' && !target) {
    const [gx, gy] = snapToGrid(px_x, px_y, fromPlacement.gw, fromPlacement.gh);
    if (hasLockedOverlap(gx, gy, fromPlacement.gw, fromPlacement.gh, fromPlacement)) {
      console.log('Cancel: would displace locked tile');
      dragData = null; return;
    }
    const srcIdx = placements.indexOf(fromPlacement);
    placements.splice(srcIdx, 1);
    const victims = overlapping(gx, gy, fromPlacement.gw, fromPlacement.gh, null);
    for (const v of victims) toStaging(v);
    fromPlacement.gx = gx; fromPlacement.gy = gy;
    placements.push(fromPlacement);
  } else if (dragData.source === 'staging') {
    const tile = dragData.tile;
    const [gw, gh] = tileSize(tile);
    let gx, gy;
    if (target) {
      gx = target.gx; gy = target.gy;
    } else {
      [gx, gy] = snapToGrid(px_x, px_y, gw, gh);
    }
    if (hasLockedOverlap(gx, gy, gw, gh, null)) {
      console.log('Cancel: would displace locked tile');
      dragData = null; return;
    }
    const idx = staging.indexOf(tile);
    if (idx !== -1) staging.splice(idx, 1);
    const victims = overlapping(gx, gy, gw, gh, null);
    for (const v of victims) toStaging(v);
    placements.push({ tile, gx, gy, gw, gh });
  }

  dragData = null;
  render();
}

function setupGridDrop() {
  const container = document.getElementById('grid-container');
  container.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
  container.addEventListener('drop', e => {
    e.preventDefault();
    handleDrop(e.clientX, e.clientY);
  });
}

function setupStagingDrop() {
  const el = document.getElementById('staging');
  el.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
  el.addEventListener('drop', e => {
    e.preventDefault();
    if (!dragData || dragData.source !== 'grid') return;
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
  } else {
    touchData.tile = pOrTile;
    touchData.tileId = pOrTile.id;
  }
}

function onTouchMove(e) {
  if (!touchData) return;
  const touch = e.touches[0];
  const dx = touch.clientX - touchData.startX;
  const dy = touch.clientY - touchData.startY;
  if (!touchMoved && Math.abs(dx) + Math.abs(dy) > 10) {
    touchMoved = true;
    // Create ghost element
    ghostEl = document.createElement('div');
    ghostEl.className = 'tile-ghost';
    ghostEl.textContent = touchData.source === 'grid' ? touchData.placement.tile.name : touchData.tile.name;
    document.body.appendChild(ghostEl);
  }
  if (touchMoved && ghostEl) {
    e.preventDefault();
    ghostEl.style.left = (touch.clientX - 30) + 'px';
    ghostEl.style.top = (touch.clientY - 30) + 'px';
  }
}

function onTouchEnd(e) {
  if (ghostEl) { ghostEl.remove(); ghostEl = null; }
  if (!touchData) return;

  if (!touchMoved) {
    if (touchData.source === 'grid') rotatePlacement(touchData.placement);
    touchData = null;
    return;
  }

  const touch = e.changedTouches[0];
  const cx = touch.clientX, cy = touch.clientY;
  const container = document.getElementById('grid-container');
  const stagingEl = document.getElementById('staging');
  const gridRect = container.getBoundingClientRect();
  const stagingRect = stagingEl.getBoundingClientRect();

  if (cx >= gridRect.left && cx <= gridRect.right && cy >= gridRect.top && cy <= gridRect.bottom) {
    // Reuse handleDrop by setting dragData
    dragData = touchData.source === 'grid'
      ? { source: 'grid', placement: touchData.placement }
      : { source: 'staging', tile: touchData.tile };
    handleDrop(cx, cy);
  } else if (cx >= stagingRect.left && cx <= stagingRect.right && cy >= stagingRect.top && cy <= stagingRect.bottom) {
    if (touchData.source === 'grid') {
      toStaging(touchData.placement);
      render();
    }
  }

  touchData = null;
  touchMoved = false;
}

document.addEventListener('touchmove', onTouchMove, { passive: false });
document.addEventListener('touchend', onTouchEnd);

// === LOCK ===
function blockAll() {
  placements.forEach(p => p.tile.locked = true);
  render();
}
function unlockAll() {
  placements.forEach(p => p.tile.locked = false);
  render();
}

// === INIT ===
preloadImages();
generateRandom();
setupGridDrop();
setupStagingDrop();
