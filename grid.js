// === DATA MODEL ===

const TILE_TYPES = {
  FULL: 'full',
  HALF_PYLON: 'half-pylon',
  HALF_EMPTY: 'half-empty',
  EMPTY: 'empty',
};

// All tiles in the game
function createAllTiles() {
  return [
    { id: 'arena',    type: TILE_TYPES.FULL, name: 'Arena',   rotation: 0 },
    { id: 'mercato',  type: TILE_TYPES.FULL, name: 'Mercato', rotation: 0 },
    { id: 'tempio',   type: TILE_TYPES.FULL, name: 'Tempio',  rotation: 0 },
    { id: 'vasche',   type: TILE_TYPES.FULL, name: 'Vasche',  rotation: 0 },
    { id: 'tunnel',   type: TILE_TYPES.FULL, name: 'Tunnel',  rotation: 0 },
    { id: 'pylon-a',  type: TILE_TYPES.HALF_PYLON, name: 'Pilone ½A', rotation: 0 },
    { id: 'pylon-b',  type: TILE_TYPES.HALF_PYLON, name: 'Pilone ½B', rotation: 0 },
    { id: 'half-e1',  type: TILE_TYPES.HALF_EMPTY, name: 'Vuota ½1', rotation: 0 },
    { id: 'half-e2',  type: TILE_TYPES.HALF_EMPTY, name: 'Vuota ½2', rotation: 0 },
    { id: 'half-e3',  type: TILE_TYPES.HALF_EMPTY, name: 'Vuota ½3', rotation: 0 },
    { id: 'half-e4',  type: TILE_TYPES.HALF_EMPTY, name: 'Vuota ½4', rotation: 0 },
    { id: 'empty',    type: TILE_TYPES.EMPTY, name: 'Vuota',  rotation: 0 },
  ];
}

// A half tile's cut side depends on rotation:
// rotation 0   -> cut on RIGHT  (tile occupies LEFT half)
// rotation 90  -> cut on BOTTOM (tile occupies TOP half)
// rotation 180 -> cut on LEFT   (tile occupies RIGHT half)
// rotation 270 -> cut on TOP    (tile occupies BOTTOM half)
function getCutSide(rotation) {
  const sides = ['right', 'bottom', 'left', 'top'];
  return sides[(rotation / 90) % 4];
}

function getOccupiedSide(rotation) {
  const sides = ['left', 'top', 'right', 'bottom'];
  return sides[(rotation / 90) % 4];
}

// === GRID STATE ===
// grid[row][col] = array of tile objects in that cell
// A full/empty tile -> 1 element. Two halves -> 2 elements.
let grid = [];
let staging = [];

function createEmptyGrid() {
  const g = [];
  for (let r = 0; r < 3; r++) {
    g[r] = [];
    for (let c = 0; c < 3; c++) {
      g[r][c] = [];
    }
  }
  return g;
}

// === TILE HELPERS ===

function isFull(tile) {
  return tile.type === TILE_TYPES.FULL || tile.type === TILE_TYPES.HALF_PYLON;
}

function isHalf(tile) {
  return tile.type === TILE_TYPES.HALF_PYLON || tile.type === TILE_TYPES.HALF_EMPTY;
}

function isEmpty(tile) {
  return tile.type === TILE_TYPES.EMPTY;
}

function randomRotation() {
  return [0, 90, 180, 270][Math.floor(Math.random() * 4)];
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// === VALIDATION ===

// Check: no more than 2 consecutive "full" tiles in any row or column
// "full" = FULL type or HALF_PYLON type
function cellCountsAsFull(row, col) {
  const tiles = grid[row][col];
  if (tiles.length === 0) return false;
  if (tiles.length === 1 && tiles[0].type === TILE_TYPES.FULL) return true;
  // A cell with half-pylon tiles counts as full
  return tiles.some(t => t.type === TILE_TYPES.HALF_PYLON);
}

function validateNoThreeConsecutive() {
  // Check rows
  for (let r = 0; r < 3; r++) {
    let count = 0;
    for (let c = 0; c < 3; c++) {
      count = cellCountsAsFull(r, c) ? count + 1 : 0;
      if (count > 2) return false;
    }
  }
  // Check columns
  for (let c = 0; c < 3; c++) {
    let count = 0;
    for (let r = 0; r < 3; r++) {
      count = cellCountsAsFull(r, c) ? count + 1 : 0;
      if (count > 2) return false;
    }
  }
  return true;
}

// Check that half tiles in a cell have compatible orientations
// Two halves in same cell must occupy opposite sides
function validateCellHalves(row, col) {
  const tiles = grid[row][col];
  if (tiles.length !== 2) return true;
  if (!isHalf(tiles[0]) || !isHalf(tiles[1])) return false;
  const side0 = getOccupiedSide(tiles[0].rotation);
  const side1 = getOccupiedSide(tiles[1].rotation);
  const opposites = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };
  return opposites[side0] === side1;
}

// === PLACEHOLDER: more functions coming next ===

// Kick off
function generateRandom() {
  for (let attempt = 0; attempt < 200; attempt++) {
    grid = createEmptyGrid();
    staging = [];
    const tiles = createAllTiles();
    tiles.forEach(t => t.rotation = randomRotation());

    if (tryPlaceRandom(tiles)) {
      render();
      return;
    }
  }
  // Fallback: place without constraint check
  grid = createEmptyGrid();
  staging = [];
  const tiles = createAllTiles();
  tiles.forEach(t => t.rotation = randomRotation());
  tryPlaceRandom(tiles, true);
  render();
}

// Split tiles into placement units:
// - Each full/empty tile is 1 unit occupying 1 cell
// - Halves are paired into units of 2, occupying 1 cell each pair
function buildPlacementUnits(tiles) {
  const fulls = shuffle(tiles.filter(t => !isHalf(t)));
  const halves = shuffle(tiles.filter(t => isHalf(t)));
  const units = [];

  for (const t of fulls) {
    units.push({ kind: 'single', tiles: [t] });
  }
  // Pair halves: each pair fills one cell
  for (let i = 0; i < halves.length; i += 2) {
    const pair = [halves[i]];
    if (halves[i + 1]) pair.push(halves[i + 1]);
    units.push({ kind: 'halfpair', tiles: pair });
  }
  return shuffle(units);
}

// Assign compatible rotations to a half-pair so they fill one cell
function assignHalfPairRotations(pair) {
  // Pick a random axis: horizontal split (left/right) or vertical (top/bottom)
  const horizontal = Math.random() < 0.5;
  if (horizontal) {
    pair[0].rotation = 0;    // occupies left
    if (pair[1]) pair[1].rotation = 180; // occupies right
  } else {
    pair[0].rotation = 90;   // occupies top
    if (pair[1]) pair[1].rotation = 270; // occupies bottom
  }
}

function tryPlaceRandom(tiles, skipValidation) {
  const units = buildPlacementUnits(tiles);
  const cells = shuffle([
    [0,0],[0,1],[0,2],
    [1,0],[1,1],[1,2],
    [2,0],[2,1],[2,2],
  ]);

  if (units.length > cells.length) return false;

  for (let i = 0; i < units.length; i++) {
    const unit = units[i];
    const [r, c] = cells[i];

    if (unit.kind === 'halfpair') {
      assignHalfPairRotations(unit.tiles);
    } else {
      unit.tiles[0].rotation = randomRotation();
    }

    grid[r][c] = [...unit.tiles];
  }

  if (skipValidation) return true;
  return validateNoThreeConsecutive();
}

// === DRAG & DROP STATE ===
let draggedTile = null;
let dragSource = null; // { type: 'grid', row, col } or { type: 'staging', index }
let longPressTimer = null;
let isDragging = false;

// === RENDER ===

function render() {
  renderGrid();
  renderStaging();
}

function renderGrid() {
  const container = document.getElementById('grid-container');
  container.innerHTML = '';
  const size = container.clientWidth;
  const cellSize = size / 3;

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const cellEl = document.createElement('div');
      cellEl.className = 'cell';
      cellEl.style.left = (c * cellSize) + 'px';
      cellEl.style.top = (r * cellSize) + 'px';
      cellEl.style.width = cellSize + 'px';
      cellEl.style.height = cellSize + 'px';
      cellEl.dataset.row = r;
      cellEl.dataset.col = c;

      // Drop target
      cellEl.addEventListener('dragover', onDragOver);
      cellEl.addEventListener('drop', (e) => onDropGrid(e, r, c));

      const tiles = grid[r][c];
      if (tiles.length === 1 && !isHalf(tiles[0])) {
        cellEl.appendChild(createTileEl(tiles[0], cellSize, cellSize, 'grid', r, c));
      } else if (tiles.length >= 1) {
        for (const t of tiles) {
          cellEl.appendChild(createHalfTileEl(t, cellSize, r, c));
        }
      }
      container.appendChild(cellEl);
    }
  }
}

function makeDraggable(el, tile, sourceType, row, col, index) {
  el.draggable = true;
  el.addEventListener('dragstart', (e) => {
    isDragging = true;
    draggedTile = tile;
    dragSource = sourceType === 'grid'
      ? { type: 'grid', row, col }
      : { type: 'staging', index };
    el.style.opacity = '0.4';
    e.dataTransfer.effectAllowed = 'move';
  });
  el.addEventListener('dragend', () => {
    isDragging = false;
    el.style.opacity = '1';
    draggedTile = null;
    dragSource = null;
  });
}

function createTileEl(tile, w, h, sourceType, row, col, index) {
  const el = document.createElement('div');
  el.className = 'tile ' + tile.type;
  el.style.width = w + 'px';
  el.style.height = h + 'px';
  el.textContent = tile.name;
  el.dataset.tileId = tile.id;

  makeDraggable(el, tile, sourceType, row, col, index);
  el.addEventListener('click', (e) => {
    if (!isDragging) rotateTile(tile);
  });
  return el;
}

function createHalfTileEl(tile, cellSize, row, col) {
  const el = document.createElement('div');
  el.className = 'tile ' + tile.type;
  el.dataset.tileId = tile.id;
  el.textContent = tile.name;

  const side = getOccupiedSide(tile.rotation);
  el.style.position = 'absolute';

  if (side === 'left' || side === 'right') {
    el.style.width = (cellSize / 2) + 'px';
    el.style.height = cellSize + 'px';
    el.style[side === 'left' ? 'left' : 'right'] = '0';
    el.style.top = '0';
  } else {
    el.style.width = cellSize + 'px';
    el.style.height = (cellSize / 2) + 'px';
    el.style[side === 'top' ? 'top' : 'bottom'] = '0';
    el.style.left = '0';
  }

  makeDraggable(el, tile, 'grid', row, col);
  el.addEventListener('click', (e) => {
    if (!isDragging) rotateTile(tile);
  });
  return el;
}

function rotateTile(tile) {
  tile.rotation = (tile.rotation + 90) % 360;
  render();
}

// === DROP HANDLERS ===

function onDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
}

function onDropGrid(e, targetRow, targetCol) {
  e.preventDefault();
  if (!draggedTile || !dragSource) return;

  const tile = draggedTile;
  const src = dragSource;

  // Remove tile from source
  removeTileFromSource(tile, src);

  // What's currently in the target cell?
  const targetTiles = grid[targetRow][targetCol];

  // If dropping a full tile onto a cell that has tiles, send them to staging
  if (!isHalf(tile)) {
    for (const t of targetTiles) staging.push(t);
    grid[targetRow][targetCol] = [tile];
  } else {
    // Half tile: try to fit into cell
    // If cell has a full tile, move it to staging, place half
    if (targetTiles.length === 1 && !isHalf(targetTiles[0])) {
      staging.push(targetTiles[0]);
      grid[targetRow][targetCol] = [tile];
    } else if (targetTiles.length === 0) {
      grid[targetRow][targetCol] = [tile];
    } else if (targetTiles.length === 1 && isHalf(targetTiles[0])) {
      // Check compatible orientation
      const existing = targetTiles[0];
      const opp = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };
      const existingSide = getOccupiedSide(existing.rotation);
      const needed = opp[existingSide];
      // Auto-rotate the dropped half to fit
      const rotForSide = { left: 0, top: 90, right: 180, bottom: 270 };
      tile.rotation = rotForSide[needed];
      grid[targetRow][targetCol] = [existing, tile];
    } else {
      // Cell full with 2 halves — swap one to staging
      staging.push(targetTiles.pop());
      const existing = targetTiles[0];
      const opp = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };
      const existingSide = getOccupiedSide(existing.rotation);
      const rotForSide = { left: 0, top: 90, right: 180, bottom: 270 };
      tile.rotation = rotForSide[opp[existingSide]];
      grid[targetRow][targetCol] = [existing, tile];
    }
  }

  draggedTile = null;
  dragSource = null;
  render();
}

function removeTileFromSource(tile, src) {
  if (src.type === 'grid') {
    const cell = grid[src.row][src.col];
    const idx = cell.findIndex(t => t.id === tile.id);
    if (idx !== -1) cell.splice(idx, 1);
  } else {
    const idx = staging.findIndex(t => t.id === tile.id);
    if (idx !== -1) staging.splice(idx, 1);
  }
}

// === STAGING DROP ===

function renderStaging() {
  const el = document.getElementById('staging');
  el.innerHTML = '';
  el.addEventListener('dragover', onDragOver);
  el.addEventListener('drop', onDropStaging);
  for (let i = 0; i < staging.length; i++) {
    const t = staging[i];
    el.appendChild(createTileEl(t, 60, 60, 'staging', null, null, i));
  }
}

function onDropStaging(e) {
  e.preventDefault();
  if (!draggedTile || !dragSource) return;
  removeTileFromSource(draggedTile, dragSource);
  staging.push(draggedTile);
  draggedTile = null;
  dragSource = null;
  render();
}

// Init on load
generateRandom();
