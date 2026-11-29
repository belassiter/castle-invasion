import { createRng } from './generator.js';
import { TILE_EMPTY, hasLineOfSight, isSolidForMovement } from './map.js';

const ENEMY_RADIUS = 0.26;
const PLAYER_ENEMY_MIN_DIST = 0.52;
const ENEMY_ENEMY_MIN_DIST = 0.54;

function isLivingActor(entity) {
  return (entity.kind === 'guard' || entity.kind === 'monster') && entity.state !== 'dead';
}

function isPointInRoom(room, tx, ty) {
  return Boolean(room && tx >= room.x && tx < room.x + room.w && ty >= room.y && ty < room.y + room.h);
}

function getNextEntityId(entities) {
  let maxId = 0;
  for (const e of entities) {
    if (e.id > maxId) maxId = e.id;
  }
  return maxId + 1;
}

/**
 * Spawns post-treasure reinforcements: half of initial enemies randomly across the
 * castle (excluding the vault room) plus 1 patrolling guard in the entrance hall.
 */
export function spawnTreasureAmbush(state) {
  if (state.ambushSpawned) return 0;
  state.ambushSpawned = true;

  const { level, player } = state;
  const rng = createRng(`${level.seed}-ambush`);
  const entranceRoom = level.rooms?.find((r) => r.id === level.entranceRoomId) ?? null;
  const vaultRoom = level.rooms?.find((r) => r.id === level.vaultRoomId) ?? null;

  const occupied = new Set();
  for (const e of level.entities) {
    if (!e.collected && e.state !== 'dead') {
      occupied.add(`${Math.floor(e.x)},${Math.floor(e.y)}`);
    }
  }
  occupied.add(`${Math.floor(player.x)},${Math.floor(player.y)}`);

  let nextId = getNextEntityId(level.entities);
  let spawned = 0;

  function addAmbushEnemy(tx, ty, kind) {
    occupied.add(`${tx},${ty}`);
    const [dx, dy] = rng.pick([
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]);
    const hp = kind === 'monster' ? 85 : 70;
    level.entities.push({
      id: nextId++,
      kind,
      role: 'ambush',
      x: tx + 0.5,
      y: ty + 0.5,
      dirX: dx,
      dirY: dy,
      hp,
      maxHp: hp,
      state: 'patrol',
      attackCooldown: 0,
      attackAnimTimer: 0,
      hitFlashTimer: 0,
      lostSightTimer: 0,
      alerted: false,
      collected: false,
    });
    spawned++;
  }

  // 1. Always spawn 1 guard inside the initial Entrance Hall
  if (entranceRoom) {
    const entranceTiles = [];
    for (let y = entranceRoom.y; y < entranceRoom.y + entranceRoom.h; y++) {
      for (let x = entranceRoom.x; x < entranceRoom.x + entranceRoom.w; x++) {
        if (level.grid[y][x] !== TILE_EMPTY) continue;
        if (occupied.has(`${x},${y}`)) continue;
        entranceTiles.push({
          x,
          y,
          dist: Math.hypot(x + 0.5 - player.x, y + 0.5 - player.y),
        });
      }
    }
    if (entranceTiles.length > 0) {
      const farEnough = entranceTiles.filter((t) => t.dist >= 2);
      const chosen = rng.pick(farEnough.length > 0 ? farEnough : entranceTiles);
      addAmbushEnemy(chosen.x, chosen.y, 'guard');
    }
  }

  // 2. Spawn half of initial enemies randomly outside the vault room
  const randomCount = Math.max(1, Math.floor((level.initialEnemyCount ?? 4) / 2));
  const pool = [];
  for (let y = 1; y < level.height - 1; y++) {
    for (let x = 1; x < level.width - 1; x++) {
      if (level.grid[y][x] !== TILE_EMPTY) continue;
      if (isPointInRoom(vaultRoom, x, y)) continue;
      if (isPointInRoom(entranceRoom, x, y)) continue;
      if (occupied.has(`${x},${y}`)) continue;
      const dist = Math.hypot(x + 0.5 - player.x, y + 0.5 - player.y);
      if (dist < 4.0) continue;
      pool.push({ x, y });
    }
  }

  // Fallback if map is very tight: allow closer non-vault tiles
  if (pool.length < randomCount) {
    for (let y = 1; y < level.height - 1; y++) {
      for (let x = 1; x < level.width - 1; x++) {
        if (level.grid[y][x] !== TILE_EMPTY) continue;
        if (isPointInRoom(vaultRoom, x, y)) continue;
        if (occupied.has(`${x},${y}`)) continue;
        if (!pool.some((p) => p.x === x && p.y === y)) {
          pool.push({ x, y });
        }
      }
    }
  }

  const shuffled = rng.shuffle(pool);
  for (let i = 0; i < randomCount && i < shuffled.length; i++) {
    const spot = shuffled[i];
    const kind = i % 2 === 1 ? 'monster' : 'guard';
    addAmbushEnemy(spot.x, spot.y, kind);
  }

  return spawned;
}

function canEnemyOccupy(level, entity, x, y, player = null) {
  const offsets = [
    [-ENEMY_RADIUS, -ENEMY_RADIUS],
    [ENEMY_RADIUS, -ENEMY_RADIUS],
    [-ENEMY_RADIUS, ENEMY_RADIUS],
    [ENEMY_RADIUS, ENEMY_RADIUS],
  ];
  for (const [ox, oy] of offsets) {
    if (isSolidForMovement(level, x + ox, y + oy)) {
      return false;
    }
  }

  if (player) {
    const oldDist = Math.hypot(entity.x - player.x, entity.y - player.y);
    const newDist = Math.hypot(x - player.x, y - player.y);
    if (newDist < PLAYER_ENEMY_MIN_DIST && newDist < oldDist) {
      return false;
    }
  }

  for (const other of level.entities) {
    if (other === entity || other.collected || !isLivingActor(other)) continue;
    const oldDist = Math.hypot(entity.x - other.x, entity.y - other.y);
    const newDist = Math.hypot(x - other.x, y - other.y);
    if (newDist < ENEMY_ENEMY_MIN_DIST && newDist < oldDist) {
      return false;
    }
  }

  return true;
}

function moveWithSlide(level, entity, dx, dy, player = null) {
  if (canEnemyOccupy(level, entity, entity.x + dx, entity.y, player)) {
    entity.x += dx;
  }
  if (canEnemyOccupy(level, entity, entity.x, entity.y + dy, player)) {
    entity.y += dy;
  }
}

function pickNewPatrolDirection(level, entity, player = null) {
  const candidates = [
    [entity.dirX, entity.dirY],
    [-entity.dirY, entity.dirX],
    [entity.dirY, -entity.dirX],
    [-entity.dirX, -entity.dirY],
  ];
  for (const [cx, cy] of candidates) {
    if (cx === 0 && cy === 0) continue;
    if (canEnemyOccupy(level, entity, entity.x + cx * 0.45, entity.y + cy * 0.45, player)) {
      entity.dirX = cx;
      entity.dirY = cy;
      return;
    }
  }
  entity.dirX = -entity.dirX;
  entity.dirY = -entity.dirY;
}

/**
 * Updates guards, monsters, and pickups for one frame.
 */
export function updateEntities(state, dt, audio, showToast) {
  const { level, player } = state;

  for (const entity of level.entities) {
    if (entity.collected) continue;

    if (entity.kind === 'treasure') {
      const dist = Math.hypot(player.x - entity.x, player.y - entity.y);
      if (dist < 0.75) {
        entity.collected = true;
        state.hasTreasure = true;
        state.flashColor = 'gold';
        state.flashTimer = 0.35;
        spawnTreasureAmbush(state);
        audio.playTreasure();
        showToast('Royal Crown stolen! Guards have entered the castle — escape to the Gate!');
      }
      continue;
    }

    if (entity.kind === 'potion') {
      const dist = Math.hypot(player.x - entity.x, player.y - entity.y);
      if (dist < 0.75 && player.hp < player.maxHp) {
        entity.collected = true;
        player.hp = Math.min(player.maxHp, player.hp + 35);
        state.flashColor = 'heal';
        state.flashTimer = 0.25;
        audio.playPotion();
        showToast('Drank health potion (+35 HP)');
      }
      continue;
    }

    if (entity.state === 'dead') continue;

    if (entity.attackCooldown > 0) entity.attackCooldown = Math.max(0, entity.attackCooldown - dt);
    if (entity.attackAnimTimer > 0) entity.attackAnimTimer = Math.max(0, entity.attackAnimTimer - dt);
    if (entity.hitFlashTimer > 0) entity.hitFlashTimer = Math.max(0, entity.hitFlashTimer - dt);

    const dx = player.x - entity.x;
    const dy = player.y - entity.y;
    const dist = Math.hypot(dx, dy);

    const sightRange = entity.kind === 'guard' ? 6.5 : 5.5;
    const canSeePlayer =
      dist <= sightRange && hasLineOfSight(level, entity.x, entity.y, player.x, player.y);

    if (canSeePlayer) {
      if (entity.state === 'patrol' && !entity.alerted) {
        entity.alerted = true;
        if (entity.kind === 'monster') {
          if (audio.playMonsterAlert) audio.playMonsterAlert();
          else audio.playAlert?.();
          showToast('A castle monster spotted you!');
        } else {
          if (audio.playGuardAlert) audio.playGuardAlert();
          else audio.playAlert?.();
          showToast('A guard spotted you!');
        }
      }
      entity.state = 'chase';
      entity.lostSightTimer = 0;
    } else if (entity.state === 'chase') {
      entity.lostSightTimer += dt;
      if (entity.lostSightTimer > 4.0) {
        entity.state = 'patrol';
        entity.alerted = false;
      }
    }

    if (entity.state === 'patrol') {
      if (entity.role === 'vault_guard' && entity.homeX !== undefined && entity.homeY !== undefined) {
        const homeDx = entity.homeX - entity.x;
        const homeDy = entity.homeY - entity.y;
        const homeDist = Math.hypot(homeDx, homeDy);
        if (homeDist > 0.15) {
          const returnSpeed = 1.4;
          moveWithSlide(level, entity, (homeDx / homeDist) * returnSpeed * dt, (homeDy / homeDist) * returnSpeed * dt, player);
        }
      } else {
        const speed = entity.kind === 'guard' ? 1.15 : 0.75;
        const stepX = entity.dirX * speed * dt;
        const stepY = entity.dirY * speed * dt;
        if (canEnemyOccupy(level, entity, entity.x + stepX, entity.y + stepY, player)) {
          entity.x += stepX;
          entity.y += stepY;
        } else {
          pickNewPatrolDirection(level, entity, player);
        }
      }
    } else if (entity.state === 'chase') {
      const attackRange = entity.kind === 'guard' ? 1.2 : 1.15;
      if (dist <= attackRange && canSeePlayer) {
        if (entity.attackCooldown <= 0) {
          const damage = entity.kind === 'guard' ? 12 : 16;
          entity.attackCooldown = entity.kind === 'guard' ? 1.1 : 0.95;
          entity.attackAnimTimer = 0.28;
          player.hp = Math.max(0, player.hp - damage);
          state.flashColor = 'damage';
          state.flashTimer = 0.22;
          audio.playPlayerHurt();
        }
      } else if (dist > 0.65) {
        const chaseSpeed = entity.kind === 'guard' ? 1.85 : 2.15;
        const nx = dx / dist;
        const ny = dy / dist;
        moveWithSlide(level, entity, nx * chaseSpeed * dt, ny * chaseSpeed * dt, player);
      }
    }
  }
}

/**
 * Performs a melee sword strike against the closest living enemy in front of the player.
 */
export function attackInFront(state, audio, showToast) {
  const { level, player } = state;
  const maxRange = 1.7;
  const maxCosAngle = Math.cos((28 * Math.PI) / 180);
  const dirX = Math.cos(player.angle);
  const dirY = Math.sin(player.angle);

  let bestTarget = null;
  let bestDist = Infinity;

  for (const entity of level.entities) {
    if (entity.kind !== 'guard' && entity.kind !== 'monster') continue;
    if (entity.state === 'dead') continue;

    const dx = entity.x - player.x;
    const dy = entity.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRange || dist < 0.01) continue;

    const dot = (dx * dirX + dy * dirY) / dist;
    if (dot < maxCosAngle) continue;

    if (!hasLineOfSight(level, player.x, player.y, entity.x, entity.y)) continue;

    if (dist < bestDist) {
      bestDist = dist;
      bestTarget = entity;
    }
  }

  if (!bestTarget) return false;

  bestTarget.hp -= 35;
  bestTarget.hitFlashTimer = 0.16;
  bestTarget.state = 'chase';
  bestTarget.alerted = true;
  bestTarget.lostSightTimer = 0;

  // Small knockback away from the player
  const kbDist = Math.max(0.01, bestDist);
  const kbX = ((bestTarget.x - player.x) / kbDist) * 0.25;
  const kbY = ((bestTarget.y - player.y) / kbDist) * 0.25;
  moveWithSlide(level, bestTarget, kbX, kbY, player);

  audio.playHit();

  if (bestTarget.hp <= 0) {
    bestTarget.hp = 0;
    bestTarget.state = 'dead';
    state.kills += 1;
    showToast(bestTarget.kind === 'guard' ? 'Guard defeated!' : 'Monster slain!');
  }

  return true;
}

