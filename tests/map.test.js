import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TILE_DOOR,
  TILE_EMPTY,
  TILE_EXIT,
  TILE_STONE,
  createLevel,
  getDoor,
  getTile,
  hasLineOfSight,
  isSolidForMovement,
  revealAroundPlayer,
} from '../src/map.js';

test('createLevel builds a procedural level with doors, playerStart, and entities', () => {
  const level = createLevel({ levelNumber: 1, seed: 101 });
  assert.ok(level.width >= 16 && level.width <= 24);
  assert.ok(level.height >= 16 && level.height <= 24);
  assert.equal(getTile(level, 0, 0), TILE_STONE);
  assert.equal(getTile(level, level.exitPos.x, level.exitPos.y), TILE_EXIT);
  assert.equal(getTile(level, level.playerStart.x, level.playerStart.y), TILE_EMPTY);

  const firstDoor = level.doors.values().next().value;
  assert.ok(firstDoor);
  assert.equal(getTile(level, firstDoor.x, firstDoor.y), TILE_DOOR);

  const kinds = new Set(level.entities.map((e) => e.kind));
  assert.ok(kinds.has('guard'));
  assert.ok(kinds.has('monster'));
  assert.ok(kinds.has('treasure'));
  assert.ok(kinds.has('potion'));
});

test('isSolidForMovement blocks walls and closed doors, allows open doors', () => {
  const level = createLevel({ seed: 101 });
  assert.equal(isSolidForMovement(level, 0.5, 0.5), true);
  assert.equal(isSolidForMovement(level, level.playerStart.x, level.playerStart.y), false);
  assert.equal(isSolidForMovement(level, -1, 5), true);

  const door = level.doors.values().next().value;
  assert.ok(door);
  door.openAmount = 0.5;
  assert.equal(isSolidForMovement(level, door.x + 0.5, door.y + 0.5), true);

  door.openAmount = 0.8;
  assert.equal(isSolidForMovement(level, door.x + 0.5, door.y + 0.5), false);
});

test('hasLineOfSight respects closed vs open doors', () => {
  const level = createLevel({ seed: 101 });
  const door = level.doors.values().next().value;
  assert.ok(door);

  // Determine orientation of the door (horizontal vs vertical corridor)
  const horiz = getTile(level, door.x, door.y - 1) === TILE_EMPTY && getTile(level, door.x, door.y + 1) === TILE_EMPTY;
  const p1 = horiz ? [door.x + 0.5, door.y - 0.5] : [door.x - 0.5, door.y + 0.5];
  const p2 = horiz ? [door.x + 0.5, door.y + 1.5] : [door.x + 1.5, door.y + 0.5];

  door.openAmount = 0.2;
  assert.equal(hasLineOfSight(level, p1[0], p1[1], p2[0], p2[1]), false);

  door.openAmount = 0.65;
  assert.equal(hasLineOfSight(level, p1[0], p1[1], p2[0], p2[1]), true);
});

test('revealAroundPlayer discovers nearby tiles and walls for minimap fog of war', () => {
  const level = createLevel({ seed: 101 });
  assert.equal(level.explored.reduce((sum, v) => sum + v, 0), 0);

  revealAroundPlayer(level, level.playerStart.x, level.playerStart.y, 4.5);

  const px = Math.floor(level.playerStart.x);
  const py = Math.floor(level.playerStart.y);
  assert.equal(level.explored[py * level.width + px], 1);
  assert.equal(level.explored[level.exitPos.y * level.width + level.exitPos.x], 1);
  // Distant corner remains unexplored
  assert.equal(level.explored[0], 0);
});
