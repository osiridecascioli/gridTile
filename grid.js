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
function generate() {
  const tiles = shuffle(createAllTiles());
  // Assign random orientation to halves
  tiles.forEach(t => {
    if (isHalf(t)) t._orient = Math.random()<0.5 ? 'h' : 'v';
  });

  const grid = emptyGrid();
  const result = [];

  if (backtrack(grid, tiles, 0, result)) {
    if (validateClusters(result)) {
      placements = result;
      staging = [];
      return true;
    }
  }
  return false;
}

function backtrack(grid, tiles, idx, result) {
  if (idx >= tiles.length) return true;
  const tile = tiles[idx];
  const [gw, gh] = tileSize(tile);

  // Try all positions, shuffled
  const positions = [];
  for (let gy=0; gy<G; gy++)
    for (let gx=0; gx<G; gx++)
      positions.push([gx,gy]);
  const shuf = shuffle(positions);

  for (const [gx,gy] of shuf) {
    if (canPlace(grid, gx, gy, gw, gh)) {
      doPlace(grid, gx, gy, gw, gh, tile.id);
      result.push({ tile, gx, gy, gw, gh });
      if (backtrack(grid, tiles, idx+1, result)) return true;
      result.pop();
      undoPlace(grid, gx, gy, gw, gh);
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
  tiles.forEach(t => { if(isHalf(t)) t._orient=Math.random()<0.5?'h':'v'; });
  const grid=emptyGrid(), result=[];
  backtrack(grid,tiles,0,result);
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
    el.textContent = p.tile.name;
    el.dataset.tileId = p.tile.id;
    el.draggable = true;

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
  if (!isHalf(p.tile)) return; // full tiles are square, no visible rotation
  // Swap orientation: h <-> v means swap gw/gh
  const oldW = p.gw, oldH = p.gh;
  p.gw = oldH; p.gh = oldW;
  p.tile._orient = p.tile._orient === 'h' ? 'v' : 'h';
  render();
}

function onDragStart(e, p) {
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', p.tile.id);
}

// Drag/drop will be expanded next

// === INIT ===
generateRandom();
