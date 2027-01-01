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
// After full placement, check no cluster of >2 "full" tiles.
// Work on coarse 3x3: a coarse cell is full if ANY full-counting tile overlaps it.
function validateClusters(plcs) {
  const coarse = Array.from({length:3}, ()=>Array(3).fill(false));
  for (const p of plcs) {
    if (!countsFull(p.tile)) continue;
    // Which coarse cells does this piece overlap?
    const cx1 = Math.floor(p.gx / 2);
    const cy1 = Math.floor(p.gy / 2);
    const cx2 = Math.floor((p.gx + p.gw - 1) / 2);
    const cy2 = Math.floor((p.gy + p.gh - 1) / 2);
    for (let cy=cy1; cy<=cy2; cy++)
      for (let cx=cx1; cx<=cx2; cx++)
        coarse[cy][cx] = true;
  }
  // Flood fill — no component > 2
  const vis = Array.from({length:3}, ()=>Array(3).fill(false));
  const dirs = [[0,1],[0,-1],[1,0],[-1,0]];
  function fill(r,c) {
    if (r<0||r>2||c<0||c>2||vis[r][c]||!coarse[r][c]) return 0;
    vis[r][c]=true;
    let s=1;
    for (const [dr,dc] of dirs) s+=fill(r+dr,c+dc);
    return s;
  }
  for (let r=0;r<3;r++)
    for (let c=0;c<3;c++)
      if (!vis[r][c]&&coarse[r][c]&&fill(r,c)>2) return false;
  return true;
}

// === GENERATION (backtracking) ===
// Strategy: find first empty cell, try fitting each remaining tile there.
// Much faster than trying all positions for each tile.

function generate() {
  const tiles = shuffle(createAllTiles());
  tiles.forEach(t => {
    t.rot = randomRot();
    if (isHalf(t)) t._orient = Math.random()<0.5 ? 'h' : 'v';
  });

  const grid = emptyGrid();
  const result = [];
  const used = new Set();

  if (fillNext(grid, tiles, result, used)) {
    if (validateClusters(result)) {
      placements = result;
      staging = [];
      return true;
    }
  }
  return false;
}

// Find first empty cell (top-left scan)
function firstEmpty(grid) {
  for (let y=0; y<G; y++)
    for (let x=0; x<G; x++)
      if (grid[y][x] === null) return [x, y];
  return null;
}

function fillNext(grid, tiles, result, used) {
  const empty = firstEmpty(grid);
  if (!empty) return true; // board full
  const [ex, ey] = empty;

  // Try each unused tile at this position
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

    // For halves, also try the other orientation
    if (isHalf(tile)) {
      const origOrient = tile._orient;
      tile._orient = origOrient === 'h' ? 'v' : 'h';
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
      tile._orient = origOrient; // restore
    }
  }
  return false;
}

function generateRandom() {
  for (let i=0; i<50; i++) {
    if (generate()) { render(); return; }
  }
  // fallback: generate without cluster check
  const tiles = shuffle(createAllTiles());
  tiles.forEach(t => {
    t.rot = randomRot();
    if(isHalf(t)) t._orient=Math.random()<0.5?'h':'v';
  });
  const grid=emptyGrid(), result=[], used=new Set();
  fillNext(grid,tiles,result,used);
  placements=result; staging=[];
  render();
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
    el.className = 'tile ' + p.tile.type;
    el.style.position = 'absolute';
    el.style.left = (p.gx * unit) + 'px';
    el.style.top = (p.gy * unit) + 'px';
    el.style.width = (p.gw * unit - 2) + 'px';
    el.style.height = (p.gh * unit - 2) + 'px';
    el.dataset.tileId = p.tile.id;
    el.draggable = true;

    // Name label
    const label = document.createElement('span');
    label.textContent = p.tile.name;
    el.appendChild(label);

    // Dot indicator for orientation (all tiles except empty)
    if (p.tile.type !== T.EMPTY) {
      const dot = document.createElement('span');
      dot.className = 'rot-dot';
      dot.style.cssText = dotStyle(p.tile.rot);
      el.appendChild(dot);
    }

    el.addEventListener('click', () => rotatePlacement(p));
    el.addEventListener('dragstart', (e) => onDragStart(e, p));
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
    d.textContent = t.name;
    el.appendChild(d);
  }
}

// === INTERACTION ===
function rotatePlacement(p) {
  // Rotate 90° clockwise
  p.tile.rot = (p.tile.rot + 90) % 360;

  // Half tiles also swap shape
  if (isHalf(p.tile)) {
    const oldW = p.gw, oldH = p.gh;
    p.gw = oldH; p.gh = oldW;
    p.tile._orient = p.tile._orient === 'h' ? 'v' : 'h';
  }
  render();
}

function onDragStart(e, p) {
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', p.tile.id);
}

// Drag/drop will be expanded next

// === INIT ===
generateRandom();
