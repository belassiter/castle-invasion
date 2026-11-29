import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TILE_BANNER,
  TILE_DOOR,
  TILE_EMPTY,
  TILE_EXIT,
  TILE_STONE,
  TILE_TORCH,
  generateCastle,
} from '../src/generator.js';
import { getLevelTheme, getLevelThemeIndex } from '../src/themes.js';

function isWallTile(t) {
  return t === TILE_STONE || t === TILE_BANNER || t === TILE_TORCH || t === TILE_EXIT;
}

function bfsReachable(level) {
  const { width, height, grid, playerStart } = level;
  const dist = new Int32Array(width * height).fill(-1);
  const sx = Math.floor(playerStart.x);
  const sy = Math.floor(playerStart.y);
  dist[sy * width + sx] = 0;
  const q = [[sx, sy]];
  let head = 0;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (head < q.length) {
    const [x, y] = q[head++];
    const d = dist[y * width + x];
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const idx = ny * width + nx;
      if (dist[idx] !== -1) continue;
      const t = grid[ny][nx];
      if (t !== TILE_EMPTY && t !== TILE_DOOR) continue;
      dist[idx] = d + 1;
      q.push([nx, ny]);
    }
  }
  return dist;
}

function getRoomIdAt(rooms, x, y) {
  for (const r of rooms) {
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) {
      return r.id;
    }
  }
  return -1;
}

test('getLevelTheme cycles Gray -> Tan -> Red -> Blue -> Gold -> Gray', () => {
  assert.equal(getLevelTheme(1).name, 'Gray');
  assert.equal(getLevelTheme(2).name, 'Tan');
  assert.equal(getLevelTheme(3).name, 'Red');
  assert.equal(getLevelTheme(4).name, 'Blue');
  assert.equal(getLevelTheme(5).name, 'Gold');
  assert.equal(getLevelTheme(6).name, 'Gray');
  assert.equal(getLevelThemeIndex(6), 0);
});

test('generateCastle scales side ranges by levelNumber and is deterministic', () => {
  const l1a = generateCastle({ levelNumber: 1, seed: 'castle-alpha' });
  const l1b = generateCastle({ levelNumber: 1, seed: 'castle-alpha' });
  assert.deepEqual(l1a.grid, l1b.grid);
  assert.ok(l1a.width >= 16 && l1a.width <= 24);
  assert.ok(l1a.height >= 16 && l1a.height <= 24);

  const l2 = generateCastle({ levelNumber: 2, seed: 'castle-2' });
  assert.ok(l2.width >= 24 && l2.width <= 32);
  assert.ok(l2.height >= 24 && l2.height <= 32);

  const l3 = generateCastle({ levelNumber: 3, seed: 'castle-3' });
  assert.ok(l3.width >= 32 && l3.width <= 40);
  assert.ok(l3.height >= 32 && l3.height <= 40);

  const l4 = generateCastle({ levelNumber: 4, seed: 'castle-4' });
  assert.ok(l4.width >= 40 && l4.width <= 48);
  assert.ok(l4.height >= 40 && l4.height <= 48);
});

test('generateCastle satisfies room/atrium/door, vault guard, and reachability invariants across levels and seeds', () => {
  const cases = [
    [1, 1], [1, 7], [1, 42], [1, 99], [1, 256], [1, 'crown'], [1, 'small'], [1, 'oak'], [1, 'torch'], [1, 'stealth'],
    [2, 10], [2, 20], [2, 30], [2, 'tan-keep'], [2, 'knight'],
    [3, 100], [3, 200], [3, 'crimson'], [3, 'vault'], [3, 'xbox'],
    [4, 500], [4, 777], [4, 'frost'], [5, 888], [5, 'gilded'],
  ];

  for (const [levelNumber, seed] of cases) {
    const level = generateCastle({ levelNumber, seed });
    const minSide = 8 + 8 * levelNumber;
    const maxSide = 16 + 8 * levelNumber;

    assert.ok(level.width >= minSide && level.width <= maxSide, `L${levelNumber} width ${level.width}`);
    assert.ok(level.height >= minSide && level.height <= maxSide, `L${levelNumber} height ${level.height}`);

    assert.ok(level.rooms.length >= 3, `too few rooms for L${levelNumber} ${seed}`);
    assert.ok(level.rooms.some((r) => r.kind === 'atrium'), `missing atrium for L${levelNumber} ${seed}`);
    assert.ok(level.rooms.some((r) => r.kind === 'vault'), `missing vault for L${levelNumber} ${seed}`);
    assert.equal(level.grid[level.exitPos.y][level.exitPos.x], TILE_EXIT);

    const dist = bfsReachable(level);
    for (const room of level.rooms) {
      let roomReachable = false;
      for (let y = room.y; y < room.y + room.h && !roomReachable; y++) {
        for (let x = room.x; x < room.x + room.w; x++) {
          if (level.grid[y][x] === TILE_EMPTY && dist[y * level.width + x] >= 0) {
            roomReachable = true;
            break;
          }
        }
      }
      assert.ok(roomReachable, `room ${room.id} unreachable`);
      let doorCount = 0;
      for (let x = room.x; x < room.x + room.w; x++) {
        if (level.doors.has(`${x},${room.y - 1}`)) doorCount++;
        if (level.doors.has(`${x},${room.y + room.h}`)) doorCount++;
      }
      for (let y = room.y; y < room.y + room.h; y++) {
        if (level.doors.has(`${room.x - 1},${y}`)) doorCount++;
        if (level.doors.has(`${room.x + room.w},${y}`)) doorCount++;
      }
      assert.ok(doorCount >= 1, `room ${room.id} (${room.kind}) has no doors`);
    }

    const seenAdjacentPairs = new Set();
    for (const door of level.doors.values()) {
      // Strict doorframe: solid walls left/right & empty front/back (or rotated)
      const horizFrame =
        isWallTile(level.grid[door.y][door.x - 1]) &&
        isWallTile(level.grid[door.y][door.x + 1]) &&
        level.grid[door.y - 1][door.x] === TILE_EMPTY &&
        level.grid[door.y + 1][door.x] === TILE_EMPTY;
      const vertFrame =
        isWallTile(level.grid[door.y - 1][door.x]) &&
        isWallTile(level.grid[door.y + 1][door.x]) &&
        level.grid[door.y][door.x - 1] === TILE_EMPTY &&
        level.grid[door.y][door.x + 1] === TILE_EMPTY;
      assert.ok(horizFrame || vertFrame, `invalid doorframe at ${door.x},${door.y} for L${levelNumber} ${seed}`);

      // No orthogonally or diagonally adjacent doors (prevents offset double-doors)
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          assert.notEqual(
            level.grid[door.y + dy][door.x + dx],
            TILE_DOOR,
            `adjacent/offset door near ${door.x},${door.y} for L${levelNumber} ${seed}`
          );
        }
      }

      const adjRooms = new Set();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rid = getRoomIdAt(level.rooms, door.x + dx, door.y + dy);
        if (rid >= 0) adjRooms.add(rid);
      }
      if (adjRooms.size === 2) {
        const [r1, r2] = [...adjRooms].sort((a, b) => a - b);
        const key = `${r1},${r2}`;
        assert.equal(seenAdjacentPairs.has(key), false, `duplicate door between rooms ${key}`);
        seenAdjacentPairs.add(key);
      }
    }

    if (level.hallwayWing) {
      assert.ok(level.hallwayWing.sideACount >= 2 && level.hallwayWing.sideBCount >= 2);
      assert.ok(level.hallwayWing.doorCount >= 4 && level.hallwayWing.doorCount <= 10);
    }

    for (const door of level.doors.values()) {
      assert.ok(dist[door.y * level.width + door.x] >= 0, `inaccessible door at ${door.x},${door.y}`);
    }
    for (const entity of level.entities) {
      const ex = Math.floor(entity.x);
      const ey = Math.floor(entity.y);
      assert.ok(dist[ey * level.width + ex] >= 0, `inaccessible entity ${entity.kind} at ${ex},${ey}`);
    }

    const treasure = level.entities.find((e) => e.kind === 'treasure');
    assert.ok(treasure);
    const tDist = dist[Math.floor(treasure.y) * level.width + Math.floor(treasure.x)];
    assert.ok(tDist >= 5, `treasure too close (${tDist})`);

    assert.ok(level.vaultDoor, `missing vaultDoor for L${levelNumber} ${seed}`);
    const vaultGuard = level.entities.find((e) => e.kind === 'guard' && e.role === 'vault_guard');
    assert.ok(vaultGuard, `missing vault_guard for L${levelNumber} ${seed}`);
    const guardToDoor = Math.hypot(
      vaultGuard.x - (level.vaultDoor.x + 0.5),
      vaultGuard.y - (level.vaultDoor.y + 0.5)
    );
    assert.ok(guardToDoor <= 1.1);
  }
});

test('enemy count increases across higher levels with same seed base', () => {
  const l1 = generateCastle({ levelNumber: 1, seed: 'scale-check' });
  const l3 = generateCastle({ levelNumber: 3, seed: 'scale-check-L3' });
  assert.ok(l1.initialEnemyCount >= 4);
  assert.ok(l3.initialEnemyCount > l1.initialEnemyCount);
});

test('hallwayWing spawns opportunistically across seeds with 4..10 doors', () => {
  let foundWing = false;
  for (let s = 1; s <= 30; s++) {
    const lvl = generateCastle({ levelNumber: 2, seed: `wing-${s}` });
    if (lvl.hallwayWing) {
      foundWing = true;
      assert.ok(lvl.hallwayWing.sideACount >= 2);
      assert.ok(lvl.hallwayWing.sideBCount >= 2);
      assert.ok(lvl.hallwayWing.doorCount >= 4 && lvl.hallwayWing.doorCount <= 10);
    }
  }
  assert.equal(foundWing, true);
});
