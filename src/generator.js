export const TILE_EMPTY = 0;
export const TILE_STONE = 1;
export const TILE_BANNER = 2;
export const TILE_TORCH = 3;
export const TILE_DOOR = 4;
export const TILE_EXIT = 5;

function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (seed >>> 0) || 1;
  }
  const str = String(seed ?? '');
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

/**
 * Creates a deterministic Mulberry32 PRNG from a numeric or string seed.
 */
export function createRng(seed) {
  const normalizedSeed =
    seed !== undefined && seed !== null && seed !== ''
      ? hashSeed(seed)
      : ((Math.random() * 0xffffffff) >>> 0) || 1;

  let state = normalizedSeed;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    seed: normalizedSeed,
    next,
    int(min, max) {
      return Math.floor(next() * (max - min + 1)) + min;
    },
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    shuffle(arr) {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
  };
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function pairKey(a, b) {
  return a < b ? `${a},${b}` : `${b},${a}`;
}

function resolveDimensions(rng, options) {
  const levelNumber = Math.max(1, Math.floor(Number(options.levelNumber ?? 1) || 1));
  const minSide = 8 + 8 * levelNumber;
  const maxSide = 16 + 8 * levelNumber;

  const width =
    options.width !== undefined
      ? Math.max(16, Math.floor(options.width))
      : rng.int(minSide, maxSide);
  const height =
    options.height !== undefined
      ? Math.max(16, Math.floor(options.height))
      : rng.int(minSide, maxSide);

  return { levelNumber, width, height };
}

function rectsOverlapWithPadding(a, b, pad = 1) {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

function carveRoom(grid, owner, room) {
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      grid[y][x] = TILE_EMPTY;
      owner[y][x] = room.id;
    }
  }
}

function addAtriumPillars(grid, owner, atrium) {
  if (atrium.w >= 7 && atrium.h >= 7) {
    const pxLeft = atrium.x + 2;
    const pxRight = atrium.x + atrium.w - 3;
    const pyTop = atrium.y + 2;
    const pyBottom = atrium.y + atrium.h - 3;
    const pillars = [
      [pxLeft, pyTop],
      [pxRight, pyTop],
      [pxLeft, pyBottom],
      [pxRight, pyBottom],
    ];
    for (const [px, py] of pillars) {
      grid[py][px] = TILE_BANNER;
      owner[py][px] = -1;
    }
    return;
  }

  if (atrium.w >= 5 && atrium.h >= 5) {
    grid[atrium.cy][atrium.cx] = TILE_BANNER;
    owner[atrium.cy][atrium.cx] = -1;
  }
}

function isSolidWallTile(tile) {
  return tile === TILE_STONE || tile === TILE_BANNER || tile === TILE_TORCH || tile === TILE_EXIT;
}

function hasStrictDoorFrame(grid, x, y) {
  const w = grid[0].length;
  const h = grid.length;
  if (x <= 0 || y <= 0 || x >= w - 1 || y >= h - 1) return false;
  const horizDoor =
    isSolidWallTile(grid[y][x - 1]) &&
    isSolidWallTile(grid[y][x + 1]) &&
    grid[y - 1][x] === TILE_EMPTY &&
    grid[y + 1][x] === TILE_EMPTY;
  const vertDoor =
    isSolidWallTile(grid[y - 1][x]) &&
    isSolidWallTile(grid[y + 1][x]) &&
    grid[y][x - 1] === TILE_EMPTY &&
    grid[y][x + 1] === TILE_EMPTY;
  return horizDoor || vertDoor;
}

function hasAdjacentDoorOrExit(grid, x, y) {
  const w = grid[0].length;
  const h = grid.length;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const t = grid[ny][nx];
      if (t === TILE_DOOR || t === TILE_EXIT) return true;
    }
  }
  return false;
}

function isValidDoorFrame(grid, x, y) {
  const w = grid[0].length;
  const h = grid.length;
  if (x <= 0 || y <= 0 || x >= w - 1 || y >= h - 1) return false;
  const horizWalls = isSolidWallTile(grid[y][x - 1]) && isSolidWallTile(grid[y][x + 1]);
  const vertWalls = isSolidWallTile(grid[y - 1][x]) && isSolidWallTile(grid[y + 1][x]);
  return horizWalls || vertWalls;
}

function getAdjacentRoomIds(owner, x, y) {
  const h = owner.length;
  const w = owner[0].length;
  const ids = new Set();
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dy] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < w && ny < h && owner[ny][nx] >= 0) {
      ids.add(owner[ny][nx]);
    }
  }
  return ids;
}

function getRoomDoorCandidates(grid, owner, room, otherRoomId, adjacentDoorPairs) {
  const h = grid.length;
  const w = grid[0].length;
  const candidates = [];

  const perimeter = [];
  for (let x = room.x; x < room.x + room.w; x++) {
    perimeter.push({ x, y: room.y - 1, outX: x, outY: room.y - 2, inX: x, inY: room.y });
    perimeter.push({ x, y: room.y + room.h, outX: x, outY: room.y + room.h + 1, inX: x, inY: room.y + room.h - 1 });
  }
  for (let y = room.y; y < room.y + room.h; y++) {
    perimeter.push({ x: room.x - 1, y, outX: room.x - 2, outY: y, inX: room.x, inY: y });
    perimeter.push({ x: room.x + room.w, y, outX: room.x + room.w + 1, outY: y, inX: room.x + room.w - 1, inY: y });
  }

  for (const c of perimeter) {
    if (c.x <= 0 || c.y <= 0 || c.x >= w - 1 || c.y >= h - 1) continue;
    if (c.outX <= 0 || c.outY <= 0 || c.outX >= w - 1 || c.outY >= h - 1) continue;
    if (grid[c.y][c.x] === TILE_EXIT || grid[c.y][c.x] === TILE_DOOR) continue;
    if (grid[c.inY][c.inX] !== TILE_EMPTY) continue;
    if (hasAdjacentDoorOrExit(grid, c.x, c.y)) continue;

    const isHorizWall = c.y === room.y - 1 || c.y === room.y + room.h;
    if (isHorizWall) {
      if (!isSolidWallTile(grid[c.y][c.x - 1]) || !isSolidWallTile(grid[c.y][c.x + 1])) continue;
    } else if (!isSolidWallTile(grid[c.y - 1][c.x]) || !isSolidWallTile(grid[c.y + 1][c.x])) {
      continue;
    }

    const adj = getAdjacentRoomIds(owner, c.x, c.y);
    let forbidden = false;
    for (const rId of adj) {
      if (rId !== room.id && rId !== otherRoomId) {
        forbidden = true;
        break;
      }
      if (rId !== room.id && adjacentDoorPairs.has(pairKey(room.id, rId))) {
        forbidden = true;
        break;
      }
    }
    if (forbidden) continue;

    const outOwner = owner[c.outY][c.outX];
    if (outOwner >= 0 && outOwner !== otherRoomId) continue;
    if (hasAdjacentDoorOrExit(grid, c.outX, c.outY)) continue;

    const outAdj = getAdjacentRoomIds(owner, c.outX, c.outY);
    let outForbidden = false;
    for (const rId of outAdj) {
      if (rId !== room.id && rId !== otherRoomId) {
        outForbidden = true;
        break;
      }
    }
    if (outForbidden) continue;

    candidates.push(c);
  }

  return candidates;
}

function findCorridorPath(grid, owner, startX, startY, targetX, targetY, roomAId, roomBId) {
  const h = grid.length;
  const w = grid[0].length;
  const total = w * h;
  const dist = new Float64Array(total).fill(Infinity);
  const prev = new Int32Array(total).fill(-1);
  const prevDir = new Int8Array(total).fill(-1);
  const visited = new Uint8Array(total);

  const startIdx = startY * w + startX;
  const targetIdx = targetY * w + targetX;
  dist[startIdx] = 0;

  const queue = [startIdx];
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0) {
    let bestPos = 0;
    for (let i = 1; i < queue.length; i++) {
      if (dist[queue[i]] < dist[queue[bestPos]]) bestPos = i;
    }
    const curr = queue[bestPos];
    queue[bestPos] = queue[queue.length - 1];
    queue.pop();

    if (visited[curr]) continue;
    visited[curr] = 1;
    if (curr === targetIdx) break;

    const cx = curr % w;
    const cy = Math.floor(curr / w);

    for (let d = 0; d < 4; d++) {
      const nx = cx + dirs[d][0];
      const ny = cy + dirs[d][1];
      if (nx <= 0 || ny <= 0 || nx >= w - 1 || ny >= h - 1) continue;

      const nIdx = ny * w + nx;
      if (visited[nIdx]) continue;

      const cellOwner = owner[ny][nx];
      if (nIdx !== targetIdx) {
        if (cellOwner >= 0) continue;
        if (grid[ny][nx] === TILE_DOOR || grid[ny][nx] === TILE_EXIT) continue;
        if (grid[ny][nx] === TILE_STONE && hasAdjacentDoorOrExit(grid, nx, ny)) continue;

        const adj = getAdjacentRoomIds(owner, nx, ny);
        if (adj.size > 0) continue;
      }

      const stepCost = cellOwner === -2 ? 1 : 2.5;
      const turnPenalty = prevDir[curr] !== -1 && prevDir[curr] !== d ? 1.5 : 0;
      const alt = dist[curr] + stepCost + turnPenalty;

      if (alt < dist[nIdx]) {
        dist[nIdx] = alt;
        prev[nIdx] = curr;
        prevDir[nIdx] = d;
        queue.push(nIdx);
      }
    }
  }

  if (prev[targetIdx] === -1 && startIdx !== targetIdx) return null;

  const path = [];
  let cur = targetIdx;
  while (cur !== -1) {
    path.push({ x: cur % w, y: Math.floor(cur / w) });
    if (cur === startIdx) break;
    cur = prev[cur];
  }
  path.reverse();
  return path;
}

function connectTwoRooms(grid, owner, doors, roomA, roomB, adjacentDoorPairs, rng) {
  const key = pairKey(roomA.id, roomB.id);
  if (adjacentDoorPairs.has(key)) return false;

  const candsA = rng.shuffle(getRoomDoorCandidates(grid, owner, roomA, roomB.id, adjacentDoorPairs));
  const candsB = rng.shuffle(getRoomDoorCandidates(grid, owner, roomB, roomA.id, adjacentDoorPairs));

  if (candsA.length === 0 || candsB.length === 0) return false;

  for (const a of candsA) {
    for (const b of candsB) {
      if (a.x === b.x && a.y === b.y && isValidDoorFrame(grid, a.x, a.y)) {
        grid[a.y][a.x] = TILE_DOOR;
        doors.set(`${a.x},${a.y}`, { x: a.x, y: a.y, openAmount: 0, state: 'closed', timer: 0 });
        adjacentDoorPairs.add(key);
        return true;
      }
    }
  }

  const pairs = [];
  for (const a of candsA) {
    for (const b of candsB) {
      if (Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1) continue;
      if (Math.max(Math.abs(a.outX - b.x), Math.abs(a.outY - b.y)) <= 1) continue;
      if (Math.max(Math.abs(b.outX - a.x), Math.abs(b.outY - a.y)) <= 1) continue;
      const d = Math.abs(a.outX - b.outX) + Math.abs(a.outY - b.outY);
      pairs.push({ a, b, d });
    }
  }
  pairs.sort((p, q) => p.d - q.d);

  for (const { a, b } of pairs.slice(0, 50)) {
    if (hasAdjacentDoorOrExit(grid, a.x, a.y) || hasAdjacentDoorOrExit(grid, b.x, b.y)) continue;
    const startOwner = owner[a.outY][a.outX];
    const endOwner = owner[b.outY][b.outX];
    if (startOwner >= 0 || endOwner >= 0) continue;
    if (grid[a.outY][a.outX] === TILE_DOOR || grid[b.outY][b.outX] === TILE_DOOR) continue;
    if (hasAdjacentDoorOrExit(grid, a.outX, a.outY) || hasAdjacentDoorOrExit(grid, b.outX, b.outY)) continue;

    const path = findCorridorPath(grid, owner, a.outX, a.outY, b.outX, b.outY, roomA.id, roomB.id);
    if (!path || path.length === 0) continue;

    for (const step of path) {
      if (owner[step.y][step.x] < 0) {
        grid[step.y][step.x] = TILE_EMPTY;
        owner[step.y][step.x] = -2;
      }
    }

    grid[a.y][a.x] = TILE_DOOR;
    doors.set(`${a.x},${a.y}`, { x: a.x, y: a.y, openAmount: 0, state: 'closed', timer: 0 });

    grid[b.y][b.x] = TILE_DOOR;
    doors.set(`${b.x},${b.y}`, { x: b.x, y: b.y, openAmount: 0, state: 'closed', timer: 0 });

    adjacentDoorPairs.add(key);
    return true;
  }

  return false;
}

function computeTileDistances(grid, startX, startY) {
  const h = grid.length;
  const w = grid[0].length;
  const dist = new Int32Array(w * h).fill(-1);
  const queue = [];

  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  dist[sy * w + sx] = 0;
  queue.push([sx, sy]);

  let head = 0;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (head < queue.length) {
    const [cx, cy] = queue[head++];
    const cd = dist[cy * w + cx];

    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const idx = ny * w + nx;
      if (dist[idx] !== -1) continue;
      const t = grid[ny][nx];
      if (t !== TILE_EMPTY && t !== TILE_DOOR) continue;
      dist[idx] = cd + 1;
      queue.push([nx, ny]);
    }
  }
  return dist;
}

function getDoorsTouchingRoom(doors, room) {
  const found = [];
  const seen = new Set();
  for (let x = room.x; x < room.x + room.w; x++) {
    for (const y of [room.y - 1, room.y + room.h]) {
      const k = `${x},${y}`;
      if (doors.has(k) && !seen.has(k)) {
        seen.add(k);
        found.push(doors.get(k));
      }
    }
  }
  for (let y = room.y; y < room.y + room.h; y++) {
    for (const x of [room.x - 1, room.x + room.w]) {
      const k = `${x},${y}`;
      if (doors.has(k) && !seen.has(k)) {
        seen.add(k);
        found.push(doors.get(k));
      }
    }
  }
  return found;
}

function isRoomReachable(room, grid, tileDist, width) {
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      if (grid[y][x] === TILE_EMPTY && tileDist[y * width + x] >= 0) {
        return true;
      }
    }
  }
  return false;
}

function getRoomDistance(room, grid, tileDist, width) {
  let best = Infinity;
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      if (grid[y][x] === TILE_EMPTY) {
        const d = tileDist[y * width + x];
        if (d >= 0 && d < best) best = d;
      }
    }
  }
  return best === Infinity ? -1 : best;
}

function tryPlaceHallwayWing(grid, owner, doors, rooms, adjacentDoorPairs, rng) {
  const height = grid.length;
  const width = grid[0].length;
  if (width < 20 || height < 20) return null;
  if (rng.next() >= 0.68) return null;

  const horizontal = rng.next() < 0.5;
  const maxDim = horizontal ? width - 4 : height - 4;
  const maxPerSide = Math.min(5, Math.floor((maxDim - 1) / 4));
  if (maxPerSide < 2) return null;

  const preferredPerSide = rng.int(2, maxPerSide);
  const candidatesPerSide = [preferredPerSide];
  if (preferredPerSide > 2) candidatesPerSide.push(2);

  for (const cap of candidatesPerSide) {
    const sideACount = cap === 2 ? 2 : rng.int(2, cap);
    const sideBCount = cap === 2 ? 2 : rng.int(2, cap);
    const slotCount = Math.max(sideACount, sideBCount);
    const spanLen = slotCount * 4 + 1;
    const crossLen = 11; // 1 outer + 3 roomA + 1 doorwall + 1 hall + 1 doorwall + 3 roomB + 1 outer

    const wingW = horizontal ? spanLen : crossLen;
    const wingH = horizontal ? crossLen : spanLen;
    if (wingW > width - 2 || wingH > height - 2) continue;

    for (let attempt = 0; attempt < 50; attempt++) {
      const wx = rng.int(1, width - wingW - 1);
      const wy = rng.int(1, height - wingH - 1);
      const footprint = { x: wx + 1, y: wy + 1, w: wingW - 2, h: wingH - 2 };

      let overlaps = false;
      for (const existing of rooms) {
        if (rectsOverlapWithPadding(footprint, existing, 1)) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      // Carve the 1-tile-wide narrow hallway
      if (horizontal) {
        const hallY = wy + 5;
        for (let x = wx + 1; x < wx + wingW - 1; x++) {
          grid[hallY][x] = TILE_EMPTY;
          owner[hallY][x] = -2;
        }
      } else {
        const hallX = wx + 5;
        for (let y = wy + 1; y < wy + wingH - 1; y++) {
          grid[y][hallX] = TILE_EMPTY;
          owner[y][hallX] = -2;
        }
      }

      const wingRooms = [];
      const addWingSideRoom = (slotIdx, side) => {
        let rx;
        let ry;
        let dx;
        let dy;
        if (horizontal) {
          rx = wx + 1 + slotIdx * 4;
          ry = side === 'A' ? wy + 1 : wy + 7;
          dx = rx + 1;
          dy = side === 'A' ? wy + 4 : wy + 6;
        } else {
          rx = side === 'A' ? wx + 1 : wx + 7;
          ry = wy + 1 + slotIdx * 4;
          dx = side === 'A' ? wx + 4 : wx + 6;
          dy = ry + 1;
        }

        const room = {
          id: rooms.length,
          kind: 'room',
          wingGroup: 1,
          x: rx,
          y: ry,
          w: 3,
          h: 3,
          cx: rx + 1,
          cy: ry + 1,
        };
        rooms.push(room);
        wingRooms.push(room);
        carveRoom(grid, owner, room);

        grid[dy][dx] = TILE_DOOR;
        doors.set(`${dx},${dy}`, { x: dx, y: dy, openAmount: 0, state: 'closed', timer: 0 });
      };

      const slotsA = rng.shuffle(Array.from({ length: slotCount }, (_, i) => i)).slice(0, sideACount).sort((a, b) => a - b);
      const slotsB = rng.shuffle(Array.from({ length: slotCount }, (_, i) => i)).slice(0, sideBCount).sort((a, b) => a - b);

      for (const s of slotsA) addWingSideRoom(s, 'A');
      for (const s of slotsB) addWingSideRoom(s, 'B');

      for (let i = 0; i < wingRooms.length; i++) {
        for (let j = i + 1; j < wingRooms.length; j++) {
          adjacentDoorPairs.add(pairKey(wingRooms[i].id, wingRooms[j].id));
        }
      }

      return {
        orientation: horizontal ? 'horizontal' : 'vertical',
        sideACount,
        sideBCount,
        doorCount: sideACount + sideBCount,
        roomIds: wingRooms.map((r) => r.id),
      };
    }
  }

  return null;
}

function decorateWalls(grid, rng) {
  const h = grid.length;
  const w = grid[0].length;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (grid[y][x] !== TILE_STONE) continue;
      const touchesFloor =
        grid[y - 1][x] === TILE_EMPTY ||
        grid[y + 1][x] === TILE_EMPTY ||
        grid[y][x - 1] === TILE_EMPTY ||
        grid[y][x + 1] === TILE_EMPTY;
      if (!touchesFloor) continue;

      const roll = rng.next();
      if (roll < 0.08) {
        grid[y][x] = TILE_TORCH;
      } else if (roll < 0.14) {
        grid[y][x] = TILE_BANNER;
      }
    }
  }
}

/**
 * Generates a procedural castle level scaled by levelNumber, with rooms, corridors,
 * an atrium, a guarded treasure vault, and fog-of-war tracking.
 */
export function generateCastle(options = {}) {
  const rng = createRng(options.seed);
  const { levelNumber, width, height } = resolveDimensions(rng, options);
  const compact = width < 24 || height < 24;

  const grid = Array.from({ length: height }, () => Array(width).fill(TILE_STONE));
  const owner = Array.from({ length: height }, () => Array(width).fill(-1));
  const doors = new Map();
  const rooms = [];
  const adjacentDoorPairs = new Set();

  // 1. Entrance Hall along the south border
  const entW = compact ? rng.int(4, 5) : rng.int(5, 7);
  const entH = compact ? 3 : rng.int(4, 5);
  const entX = clamp(Math.floor(width / 2 - entW / 2) + rng.int(-1, 1), 1, width - entW - 1);
  const entY = height - 1 - entH;
  const entrance = {
    id: 0,
    kind: 'entrance',
    x: entX,
    y: entY,
    w: entW,
    h: entH,
    cx: Math.floor(entX + entW / 2),
    cy: Math.floor(entY + entH / 2),
  };
  rooms.push(entrance);
  carveRoom(grid, owner, entrance);

  const exitX = entrance.cx;
  const exitY = height - 1;
  grid[exitY][exitX] = TILE_EXIT;
  const playerStart = { x: exitX + 0.5, y: exitY - 1.5, angle: -Math.PI / 2 };

  // 2. Central Atrium
  const atrW = compact ? rng.int(5, 6) : rng.int(7, Math.min(11, Math.floor(width * 0.34)));
  const atrH = compact ? rng.int(5, 6) : rng.int(7, Math.min(11, Math.floor(height * 0.34)));
  const atrX = clamp(Math.floor(width / 2 - atrW / 2) + rng.int(-1, 1), 2, width - atrW - 2);
  const maxAtrY = Math.max(2, entY - atrH - (compact ? 1 : 2));
  const atrY = clamp(Math.floor(height / 2 - atrH / 2) + rng.int(-1, 1), 2, maxAtrY);
  const atrium = {
    id: 1,
    kind: 'atrium',
    x: atrX,
    y: atrY,
    w: atrW,
    h: atrH,
    cx: Math.floor(atrX + atrW / 2),
    cy: Math.floor(atrY + atrH / 2),
  };
  rooms.push(atrium);
  carveRoom(grid, owner, atrium);
  addAtriumPillars(grid, owner, atrium);

  // 2b. Optional narrow 1-tile hallway wing with 2..5 rooms on each side (4..10 doors)
  const hallwayWing = tryPlaceHallwayWing(grid, owner, doors, rooms, adjacentDoorPairs, rng);

  // 3. Additional Castle Rooms
  const targetRooms = clamp(Math.floor((width * height) / (compact ? 48 : 75)), 6, 28);
  const roomPad = compact ? 1 : 2;
  for (let attempt = 0; attempt < 320 && rooms.length < targetRooms; attempt++) {
    const rw = compact ? rng.int(3, 5) : rng.int(4, 7);
    const rh = compact ? rng.int(3, 5) : rng.int(4, 7);
    const rx = rng.int(1, width - rw - 2);
    const ry = rng.int(1, height - rh - 2);
    const candidate = {
      id: rooms.length,
      kind: 'room',
      x: rx,
      y: ry,
      w: rw,
      h: rh,
      cx: Math.floor(rx + rw / 2),
      cy: Math.floor(ry + rh / 2),
    };

    let overlaps = false;
    for (const existing of rooms) {
      if (rectsOverlapWithPadding(candidate, existing, roomPad)) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    rooms.push(candidate);
    carveRoom(grid, owner, candidate);
  }

  // 4. Connect rooms via Minimum Spanning Tree
  const inTree = new Set([0]);
  const mstEdges = [];
  while (inTree.size < rooms.length) {
    const candidateEdges = [];
    for (const u of inTree) {
      for (const v of rooms) {
        if (inTree.has(v.id)) continue;
        const d = Math.hypot(rooms[u].cx - v.cx, rooms[u].cy - v.cy);
        candidateEdges.push({ u, v: v.id, d });
      }
    }
    if (candidateEdges.length === 0) break;
    candidateEdges.sort((a, b) => a.d - b.d);

    let added = false;
    for (const edge of candidateEdges) {
      if (
        connectTwoRooms(
          grid,
          owner,
          doors,
          rooms[edge.u],
          rooms[edge.v],
          adjacentDoorPairs,
          rng
        )
      ) {
        inTree.add(edge.v);
        if (rooms[edge.v].wingGroup) {
          for (const wr of rooms) {
            if (wr.wingGroup === rooms[edge.v].wingGroup) {
              inTree.add(wr.id);
            }
          }
        }
        mstEdges.push([edge.u, edge.v]);
        added = true;
        break;
      }
    }
    if (!added) {
      inTree.add(candidateEdges[0].v);
    }
  }

  // 5. Pick the Vault Room before adding extra loops so Vault stays a single-door chamber
  let tileDist = computeTileDistances(grid, playerStart.x, playerStart.y);
  const roomDistMap = new Map();
  for (const r of rooms) {
    roomDistMap.set(r.id, getRoomDistance(r, grid, tileDist, width));
  }
  const reachableRooms = rooms.filter((r) => {
    const d = roomDistMap.get(r.id) ?? -1;
    return d > 0 && getDoorsTouchingRoom(doors, r).length > 0;
  });

  const nonKeyRooms = reachableRooms.filter((r) => r.kind === 'room' && !r.wingGroup);
  const vaultEligibleRooms =
    nonKeyRooms.length > 0 ? nonKeyRooms : reachableRooms.filter((r) => r.kind === 'room');
  const degree = new Map();
  for (const [u, v] of mstEdges) {
    degree.set(u, (degree.get(u) ?? 0) + 1);
    degree.set(v, (degree.get(v) ?? 0) + 1);
  }

  const maxRoomDist = vaultEligibleRooms.reduce(
    (max, r) => Math.max(max, roomDistMap.get(r.id) ?? 0),
    0
  );
  const minVaultDist = Math.max(5, Math.floor(maxRoomDist * 0.45));
  const maxVaultDist = Math.max(minVaultDist + 2, Math.floor(maxRoomDist * 0.88));

  const leafCandidates = vaultEligibleRooms.filter(
    (r) =>
      (degree.get(r.id) ?? 0) === 1 &&
      roomDistMap.get(r.id) >= minVaultDist &&
      roomDistMap.get(r.id) <= maxVaultDist
  );
  const bandCandidates = vaultEligibleRooms.filter(
    (r) => roomDistMap.get(r.id) >= minVaultDist && roomDistMap.get(r.id) <= maxVaultDist
  );
  const farCandidates = vaultEligibleRooms.filter((r) => roomDistMap.get(r.id) >= minVaultDist);

  let vaultRoom =
    leafCandidates.length > 0
      ? rng.pick(leafCandidates)
      : bandCandidates.length > 0
        ? rng.pick(bandCandidates)
        : farCandidates.length > 0
          ? rng.pick(farCandidates)
          : vaultEligibleRooms.sort((a, b) => roomDistMap.get(b.id) - roomDistMap.get(a.id))[0];

  if (vaultRoom) {
    vaultRoom.kind = 'vault';
  }

  // 6. Add extra loop corridors between non-vault rooms
  const loopCandidates = [];
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      if (rooms[i].kind === 'vault' || rooms[j].kind === 'vault') continue;
      if (adjacentDoorPairs.has(pairKey(i, j))) continue;
      const d = Math.hypot(rooms[i].cx - rooms[j].cx, rooms[i].cy - rooms[j].cy);
      if (d <= 16) loopCandidates.push({ a: rooms[i], b: rooms[j], d });
    }
  }
  loopCandidates.sort((p, q) => p.d - q.d);

  const extraLoopsTarget = Math.max(1, Math.floor(rooms.length * 0.3));
  let loopsAdded = 0;
  for (const { a, b } of loopCandidates) {
    if (loopsAdded >= extraLoopsTarget) break;
    if (connectTwoRooms(grid, owner, doors, a, b, adjacentDoorPairs, rng)) {
      loopsAdded++;
    }
  }

  // 7. Prune invalid doors & unreachable rooms so all remaining rooms are accessible with >= 1 valid door
  for (const [k, door] of doors.entries()) {
    if (!hasStrictDoorFrame(grid, door.x, door.y) || hasAdjacentDoorOrExit(grid, door.x, door.y)) {
      grid[door.y][door.x] = TILE_STONE;
      doors.delete(k);
    }
  }

  let activeRooms = [...rooms];
  let changed = true;
  while (changed) {
    changed = false;
    tileDist = computeTileDistances(grid, playerStart.x, playerStart.y);
    const nextRooms = [];
    for (const r of activeRooms) {
      const reachable = isRoomReachable(r, grid, tileDist, width);
      const roomDoors = getDoorsTouchingRoom(doors, r);
      if (!reachable || roomDoors.length === 0) {
        for (let y = r.y; y < r.y + r.h; y++) {
          for (let x = r.x; x < r.x + r.w; x++) {
            grid[y][x] = TILE_STONE;
            owner[y][x] = -1;
          }
        }
        changed = true;
      } else {
        nextRooms.push(r);
      }
    }
    activeRooms = nextRooms;

    tileDist = computeTileDistances(grid, playerStart.x, playerStart.y);
    for (const [k, door] of doors.entries()) {
      const adjReachable =
        tileDist[door.y * width + door.x] >= 0 &&
        hasStrictDoorFrame(grid, door.x, door.y) &&
        !hasAdjacentDoorOrExit(grid, door.x, door.y) &&
        ((door.y > 0 && tileDist[(door.y - 1) * width + door.x] >= 0) ||
          (door.y < height - 1 && tileDist[(door.y + 1) * width + door.x] >= 0) ||
          (door.x > 0 && tileDist[door.y * width + (door.x - 1)] >= 0) ||
          (door.x < width - 1 && tileDist[door.y * width + (door.x + 1)] >= 0));
      if (!adjReachable) {
        grid[door.y][door.x] = TILE_STONE;
        doors.delete(k);
        changed = true;
      }
    }
  }
  const finalRooms = activeRooms;
  tileDist = computeTileDistances(grid, playerStart.x, playerStart.y);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (grid[y][x] === TILE_EMPTY && tileDist[y * width + x] < 0) {
        grid[y][x] = TILE_STONE;
        owner[y][x] = -1;
      }
    }
  }

  if (!vaultRoom || !finalRooms.includes(vaultRoom)) {
    const candidates = finalRooms
      .filter((r) => r.kind !== 'entrance' && r.kind !== 'atrium')
      .sort(
        (a, b) =>
          getRoomDistance(b, grid, tileDist, width) - getRoomDistance(a, grid, tileDist, width)
      );
    vaultRoom = candidates[0] ?? finalRooms[finalRooms.length - 1];
    if (vaultRoom) vaultRoom.kind = 'vault';
  }

  decorateWalls(grid, rng);

  // 8. Place Treasure, Vault Guard, and scaled initial roaming enemies + potions
  const entities = [];
  let nextId = 1;
  const occupiedTiles = new Set([`${Math.floor(playerStart.x)},${Math.floor(playerStart.y)}`]);

  if (vaultRoom) {
    entities.push({
      id: nextId++,
      kind: 'treasure',
      x: vaultRoom.cx + 0.5,
      y: vaultRoom.cy + 0.5,
      hp: 1,
      maxHp: 1,
      state: 'idle',
      collected: false,
    });
    occupiedTiles.add(`${vaultRoom.cx},${vaultRoom.cy}`);
  }

  let vaultDoor = null;
  if (vaultRoom) {
    const vDoors = getDoorsTouchingRoom(doors, vaultRoom);
    vaultDoor = vDoors[0] ?? null;
    if (vaultDoor) {
      const neighbors = [
        [vaultDoor.x + 1, vaultDoor.y],
        [vaultDoor.x - 1, vaultDoor.y],
        [vaultDoor.x, vaultDoor.y + 1],
        [vaultDoor.x, vaultDoor.y - 1],
      ];
      let guardSpot = neighbors.find(
        ([nx, ny]) =>
          nx > 0 &&
          ny > 0 &&
          nx < width - 1 &&
          ny < height - 1 &&
          grid[ny][nx] === TILE_EMPTY &&
          owner[ny][nx] !== vaultRoom.id &&
          tileDist[ny * width + nx] >= 0
      );
      if (!guardSpot) {
        guardSpot = neighbors.find(
          ([nx, ny]) =>
            nx > 0 &&
            ny > 0 &&
            nx < width - 1 &&
            ny < height - 1 &&
            grid[ny][nx] === TILE_EMPTY &&
            tileDist[ny * width + nx] >= 0
        );
      }

      if (guardSpot) {
        const [gx, gy] = guardSpot;
        occupiedTiles.add(`${gx},${gy}`);
        entities.push({
          id: nextId++,
          kind: 'guard',
          role: 'vault_guard',
          x: gx + 0.5,
          y: gy + 0.5,
          homeX: gx + 0.5,
          homeY: gy + 0.5,
          dirX: Math.sign(playerStart.x - (gx + 0.5)) || 0,
          dirY: Math.sign(playerStart.y - (gy + 0.5)) || 1,
          hp: 75,
          maxHp: 75,
          state: 'patrol',
          attackCooldown: 0,
          attackAnimTimer: 0,
          hitFlashTimer: 0,
          lostSightTimer: 0,
          alerted: false,
          collected: false,
        });
      }
    }
  }

  // Collect safe reachable floor tiles (excluding entrance hall & vault)
  const spawnPool = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] !== TILE_EMPTY) continue;
      if (tileDist[y * width + x] < 5) continue;
      if (owner[y][x] === entrance.id) continue;
      if (vaultRoom && owner[y][x] === vaultRoom.id) continue;
      if (occupiedTiles.has(`${x},${y}`)) continue;
      spawnPool.push({ x, y });
    }
  }

  const shuffledPool = rng.shuffle(spawnPool);
  const roomArea = finalRooms.reduce((sum, r) => sum + r.w * r.h, 0);
  const scaledTarget = Math.max(
    4,
    Math.round(4 * (roomArea / 150) * Math.pow(1.1, levelNumber - 1))
  );
  const initialEnemyCount = Math.min(scaledTarget, shuffledPool.length);
  const monsterCount = initialEnemyCount >= 2 ? Math.max(1, Math.floor(initialEnemyCount * 0.4)) : 0;
  const guardCount = initialEnemyCount - monsterCount;
  const potionCount = clamp(Math.floor(roomArea / 140), 1, 5);

  let poolIdx = 0;
  function takeTile() {
    while (poolIdx < shuffledPool.length) {
      const spot = shuffledPool[poolIdx++];
      const k = `${spot.x},${spot.y}`;
      if (!occupiedTiles.has(k)) {
        occupiedTiles.add(k);
        return spot;
      }
    }
    return null;
  }

  for (let i = 0; i < guardCount; i++) {
    const spot = takeTile();
    if (!spot) break;
    const [dx, dy] = rng.pick([
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]);
    entities.push({
      id: nextId++,
      kind: 'guard',
      role: 'patrol',
      x: spot.x + 0.5,
      y: spot.y + 0.5,
      dirX: dx,
      dirY: dy,
      hp: 70,
      maxHp: 70,
      state: 'patrol',
      attackCooldown: 0,
      attackAnimTimer: 0,
      hitFlashTimer: 0,
      lostSightTimer: 0,
      alerted: false,
      collected: false,
    });
  }

  for (let i = 0; i < monsterCount; i++) {
    const spot = takeTile();
    if (!spot) break;
    const [dx, dy] = rng.pick([
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]);
    entities.push({
      id: nextId++,
      kind: 'monster',
      role: 'patrol',
      x: spot.x + 0.5,
      y: spot.y + 0.5,
      dirX: dx,
      dirY: dy,
      hp: 85,
      maxHp: 85,
      state: 'patrol',
      attackCooldown: 0,
      attackAnimTimer: 0,
      hitFlashTimer: 0,
      lostSightTimer: 0,
      alerted: false,
      collected: false,
    });
  }

  for (let i = 0; i < potionCount; i++) {
    const spot = takeTile();
    if (!spot) break;
    entities.push({
      id: nextId++,
      kind: 'potion',
      x: spot.x + 0.5,
      y: spot.y + 0.5,
      hp: 1,
      maxHp: 1,
      state: 'idle',
      collected: false,
    });
  }

  const survivingWing =
    hallwayWing &&
    hallwayWing.roomIds.every((id) => finalRooms.some((r) => r.id === id))
      ? hallwayWing
      : null;

  return {
    levelNumber,
    seed: rng.seed,
    width,
    height,
    grid,
    doors,
    rooms: finalRooms,
    roomArea,
    initialEnemyCount,
    hallwayWing: survivingWing,
    entranceRoomId: entrance.id,
    atriumId: atrium.id,
    vaultRoomId: vaultRoom ? vaultRoom.id : null,
    vaultDoor,
    exitPos: { x: exitX, y: exitY },
    playerStart,
    entities,
    explored: new Uint8Array(width * height),
  };
}
