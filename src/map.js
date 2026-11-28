import {
  TILE_BANNER,
  TILE_DOOR,
  TILE_EMPTY,
  TILE_EXIT,
  TILE_STONE,
  TILE_TORCH,
  generateCastle,
} from './generator.js';

export {
  TILE_EMPTY,
  TILE_STONE,
  TILE_BANNER,
  TILE_TORCH,
  TILE_DOOR,
  TILE_EXIT,
};

/**
 * Builds a procedurally generated castle level from an optional seed/dimension config.
 */
export function createLevel(options = {}) {
  return generateCastle(options);
}

export function getTile(level, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= level.width || ty >= level.height) {
    return TILE_STONE;
  }
  return level.grid[ty][tx];
}

export function getDoor(level, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return level.doors.get(`${tx},${ty}`) ?? null;
}

export function isSolidForMovement(level, x, y) {
  const tile = getTile(level, x, y);
  if (tile === TILE_EMPTY) return false;
  if (tile === TILE_DOOR) {
    const door = getDoor(level, x, y);
    return !door || door.openAmount < 0.75;
  }
  return true;
}

export function hasLineOfSight(level, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.05) return true;

  const stepSize = 0.15;
  const steps = Math.ceil(dist / stepSize);
  const sx = dx / steps;
  const sy = dy / steps;

  for (let i = 1; i < steps; i++) {
    const cx = x1 + sx * i;
    const cy = y1 + sy * i;
    const tile = getTile(level, cx, cy);
    if (tile === TILE_EMPTY) continue;
    if (tile === TILE_DOOR) {
      const door = getDoor(level, cx, cy);
      if (door && door.openAmount >= 0.6) continue;
    }
    return false;
  }
  return true;
}

/**
 * Reveals minimap fog-of-war around the player's current position using line of sight.
 */
export function revealAroundPlayer(level, px, py, radius = 5.0) {
  if (!level.explored) return;
  const rCeil = Math.ceil(radius);
  const cx = Math.floor(px);
  const cy = Math.floor(py);

  for (let dy = -rCeil; dy <= rCeil; dy++) {
    for (let dx = -rCeil; dx <= rCeil; dx++) {
      const tx = cx + dx;
      const ty = cy + dy;
      if (tx < 0 || ty < 0 || tx >= level.width || ty >= level.height) continue;

      const dist = Math.hypot(tx + 0.5 - px, ty + 0.5 - py);
      if (dist > radius) continue;

      const tile = level.grid[ty][tx];
      if (tile !== TILE_EMPTY && tile !== TILE_DOOR) continue;

      if (!hasLineOfSight(level, px, py, tx + 0.5, ty + 0.5)) continue;

      level.explored[ty * level.width + tx] = 1;

      // Also reveal adjacent wall/door/exit boundary tiles around visible floors
      for (let wy = -1; wy <= 1; wy++) {
        for (let wx = -1; wx <= 1; wx++) {
          const nx = tx + wx;
          const ny = ty + wy;
          if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) continue;
          const neighborTile = level.grid[ny][nx];
          if (neighborTile !== TILE_EMPTY) {
            level.explored[ny * level.width + nx] = 1;
          }
        }
      }
    }
  }
}
