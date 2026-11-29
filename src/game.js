import { attackInFront, updateEntities } from './entities.js';
import {
  TILE_EXIT,
  createLevel,
  getTile,
  isSolidForMovement,
  revealAroundPlayer,
} from './map.js';
import { getLevelTheme } from './themes.js';

const PLAYER_RADIUS = 0.25;
const PLAYER_ENEMY_MIN_DIST = 0.52;
const MOVE_SPEED = 3.2;
const TURN_SPEED = 2.4;

function deriveLevelSeed(baseSeed, levelNumber) {
  return levelNumber <= 1 ? baseSeed : `${baseSeed}-L${levelNumber}`;
}

function computeLevelAchievements(state) {
  const achievements = [];
  if (state.kills === 0) {
    achievements.push({
      id: 'ghost',
      symbol: '☮',
      label: 'GHOST THIEF — Zero Kills!',
    });
  }

  const remainingEnemies = state.level.entities.filter(
    (e) => (e.kind === 'guard' || e.kind === 'monster') && e.state !== 'dead'
  ).length;
  if (remainingEnemies === 0) {
    achievements.push({
      id: 'vanquisher',
      symbol: '💀',
      label: 'CASTLE CLEARED — All Enemies Defeated!',
    });
  }
  return achievements;
}

/**
 * Creates and manages the core Castle Invasion game state and mechanics.
 */
export function createGame(audio, showToast, onPhaseChange) {
  const keys = new Set();
  let mouseDeltaX = 0;
  let gamepadAxes = { forward: 0, strafe: 0, turn: 0 };

  const state = {
    phase: 'menu', // 'menu' | 'playing' | 'victory' | 'gameover'
    levelNumber: 1,
    baseSeed: null,
    level: createLevel({ levelNumber: 1 }),
    player: {
      x: 8.5,
      y: 13.5,
      angle: -Math.PI / 2,
      hp: 100,
      maxHp: 100,
      bobPhase: 0,
      moveIntensity: 0,
    },
    hasTreasure: false,
    ambushSpawned: false,
    kills: 0,
    elapsedTime: 0,
    levelHistory: [],
    lastAchievements: [],
    attackCooldown: 0,
    attackAnimTimer: 0,
    flashColor: 'damage',
    flashTimer: 0,
  };
  let lastStepIndex = 0;

  function setupLevel(levelNumber, seedOption) {
    state.levelNumber = levelNumber;
    const options = { levelNumber };
    if (seedOption !== undefined && seedOption !== null && seedOption !== '') {
      options.seed = seedOption;
    }
    state.level = createLevel(options);
    state.player = {
      x: state.level.playerStart.x,
      y: state.level.playerStart.y,
      angle: state.level.playerStart.angle,
      hp: 100,
      maxHp: 100,
      bobPhase: 0,
      moveIntensity: 0,
    };
    state.hasTreasure = false;
    state.ambushSpawned = false;
    state.kills = 0;
    state.elapsedTime = 0;
    state.lastAchievements = [];
    state.attackCooldown = 0;
    state.attackAnimTimer = 0;
    state.flashTimer = 0;
    mouseDeltaX = 0;
    lastStepIndex = 0;
    revealAroundPlayer(state.level, state.player.x, state.player.y);
  }

  function startNewGame(seed) {
    state.levelHistory = [];
    const customSeed = seed !== undefined && seed !== null && seed !== '' ? seed : undefined;
    setupLevel(1, customSeed);
    state.baseSeed = customSeed ?? state.level.seed;
    state.phase = 'playing';
    onPhaseChange('playing');
    const theme = getLevelTheme(1);
    showToast(`Level 1 — ${theme.name} Keep`);
  }

  function startNextLevel() {
    const nextLevel = state.levelNumber + 1;
    const levelSeed = deriveLevelSeed(state.baseSeed ?? state.level.seed, nextLevel);
    setupLevel(nextLevel, levelSeed);
    state.phase = 'playing';
    onPhaseChange('playing');
    const theme = getLevelTheme(nextLevel);
    showToast(`Level ${nextLevel} — ${theme.name} Keep`);
  }

  function canPlayerOccupy(x, y, prevX = state.player.x, prevY = state.player.y) {
    const offsets = [
      [-PLAYER_RADIUS, -PLAYER_RADIUS],
      [PLAYER_RADIUS, -PLAYER_RADIUS],
      [-PLAYER_RADIUS, PLAYER_RADIUS],
      [PLAYER_RADIUS, PLAYER_RADIUS],
    ];
    for (const [ox, oy] of offsets) {
      if (isSolidForMovement(state.level, x + ox, y + oy)) {
        return false;
      }
    }

    for (const entity of state.level.entities) {
      if (entity.collected || entity.state === 'dead') continue;
      if (entity.kind !== 'guard' && entity.kind !== 'monster') continue;
      const oldDist = Math.hypot(prevX - entity.x, prevY - entity.y);
      const newDist = Math.hypot(x - entity.x, y - entity.y);
      if (newDist < PLAYER_ENEMY_MIN_DIST && newDist < oldDist) {
        return false;
      }
    }
    return true;
  }

  function isCellClearOfActors(tx, ty) {
    if (Math.floor(state.player.x) === tx && Math.floor(state.player.y) === ty) {
      return false;
    }
    for (const entity of state.level.entities) {
      if (entity.collected || entity.state === 'dead') continue;
      if (Math.floor(entity.x) === tx && Math.floor(entity.y) === ty) {
        return false;
      }
    }
    return true;
  }

  function updateDoors(dt) {
    const speed = 1.8;
    for (const door of state.level.doors.values()) {
      if (door.state === 'opening') {
        door.openAmount = Math.min(1, door.openAmount + speed * dt);
        if (door.openAmount >= 1) {
          door.state = 'open';
          door.timer = 6.0;
        }
      } else if (door.state === 'open') {
        door.timer -= dt;
        if (door.timer <= 0) {
          if (isCellClearOfActors(door.x, door.y)) {
            door.state = 'closing';
          } else {
            door.timer = 1.0;
          }
        }
      } else if (door.state === 'closing') {
        if (!isCellClearOfActors(door.x, door.y)) {
          door.state = 'opening';
          continue;
        }
        door.openAmount = Math.max(0, door.openAmount - speed * dt);
        if (door.openAmount <= 0) {
          door.state = 'closed';
        }
      }
    }
  }

  function interact() {
    if (state.phase !== 'playing') return;

    const dirX = Math.cos(state.player.angle);
    const dirY = Math.sin(state.player.angle);

    // Check tiles directly in front (up to 1.4 tiles) for a door or the exit gate
    for (const dist of [0.85, 1.35]) {
      const cx = state.player.x + dirX * dist;
      const cy = state.player.y + dirY * dist;
      const tx = Math.floor(cx);
      const ty = Math.floor(cy);

      const door = state.level.doors.get(`${tx},${ty}`);
      if (door) {
        if (door.state === 'closed' || door.state === 'closing') {
          door.state = 'opening';
        } else if (isCellClearOfActors(door.x, door.y)) {
          door.state = 'closing';
        }
        audio.playDoor();
        return;
      }

      if (getTile(state.level, tx, ty) === TILE_EXIT) {
        if (state.hasTreasure) {
          const achievements = computeLevelAchievements(state);
          state.lastAchievements = achievements;
          state.levelHistory.push({
            levelNumber: state.levelNumber,
            status: 'cleared',
            elapsedTime: state.elapsedTime,
            kills: state.kills,
            seed: state.level.seed,
            achievements,
          });
          state.phase = 'victory';
          audio.playVictory();
          onPhaseChange('victory');
        } else {
          showToast('The Exit Gate is locked until you steal the Royal Crown!');
        }
        return;
      }
    }
  }

  function triggerAttack() {
    if (state.phase !== 'playing') return;
    if (state.attackCooldown > 0) return;

    state.attackCooldown = 0.38;
    state.attackAnimTimer = 0.3;
    audio.playSwordSwing();
    attackInFront(state, audio, showToast);
  }

  function update(dt) {
    if (state.phase !== 'playing') return;

    state.elapsedTime += dt;
    if (state.attackCooldown > 0) state.attackCooldown = Math.max(0, state.attackCooldown - dt);
    if (state.attackAnimTimer > 0) state.attackAnimTimer = Math.max(0, state.attackAnimTimer - dt);
    if (state.flashTimer > 0) state.flashTimer = Math.max(0, state.flashTimer - dt);

    // Rotation
    let kbTurn = 0;
    if (keys.has('ArrowLeft')) kbTurn -= 1;
    if (keys.has('ArrowRight')) kbTurn += 1;
    const turn = Math.max(-1, Math.min(1, kbTurn + gamepadAxes.turn));
    state.player.angle += turn * TURN_SPEED * dt + mouseDeltaX * 0.0028;
    mouseDeltaX = 0;

    // Movement & Strafing
    let kbForward = 0;
    let kbStrafe = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) kbForward += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) kbForward -= 1;
    if (keys.has('KeyA')) kbStrafe -= 1;
    if (keys.has('KeyD')) kbStrafe += 1;

    const forward = Math.max(-1, Math.min(1, kbForward + gamepadAxes.forward));
    const strafe = Math.max(-1, Math.min(1, kbStrafe + gamepadAxes.strafe));

    const dirX = Math.cos(state.player.angle);
    const dirY = Math.sin(state.player.angle);
    const rightX = -dirY;
    const rightY = dirX;

    let moveX = dirX * forward + rightX * strafe;
    let moveY = dirY * forward + rightY * strafe;
    const moveMag = Math.hypot(moveX, moveY);

    if (moveMag > 0.001) {
      const scale = moveMag > 1 ? 1 / moveMag : 1;
      moveX = moveX * scale * MOVE_SPEED * dt;
      moveY = moveY * scale * MOVE_SPEED * dt;

      const prevX = state.player.x;
      const prevY = state.player.y;
      if (canPlayerOccupy(state.player.x + moveX, state.player.y, prevX, prevY)) {
        state.player.x += moveX;
      }
      if (canPlayerOccupy(state.player.x, state.player.y + moveY, state.player.x, prevY)) {
        state.player.y += moveY;
      }

      const movedDist = Math.hypot(state.player.x - prevX, state.player.y - prevY);
      if (movedDist > 0.0005) {
        state.player.bobPhase += dt * 10 * Math.min(1, moveMag);
        state.player.moveIntensity = Math.min(1, state.player.moveIntensity + dt * 8);
        const stepIdx = Math.floor(state.player.bobPhase / Math.PI);
        if (stepIdx !== lastStepIndex) {
          lastStepIndex = stepIdx;
          audio.playFootstep?.(stepIdx);
        }
      } else {
        state.player.moveIntensity = Math.max(0, state.player.moveIntensity - dt * 8);
      }
    } else {
      state.player.moveIntensity = Math.max(0, state.player.moveIntensity - dt * 8);
    }

    updateDoors(dt);
    revealAroundPlayer(state.level, state.player.x, state.player.y);
    updateEntities(state, dt, audio, showToast);

    if (state.player.hp <= 0) {
      state.lastAchievements = [];
      state.levelHistory.push({
        levelNumber: state.levelNumber,
        status: 'fallen',
        elapsedTime: state.elapsedTime,
        kills: state.kills,
        seed: state.level.seed,
        achievements: [],
      });
      state.phase = 'gameover';
      audio.playGameOver();
      onPhaseChange('gameover');
    }
  }

  return {
    state,
    startNewGame,
    startNextLevel,
    update,
    interact,
    triggerAttack,
    setKey(code, pressed) {
      if (pressed) keys.add(code);
      else keys.delete(code);
    },
    addMouseDelta(dx) {
      mouseDeltaX += dx;
    },
    setGamepadAxes(axes) {
      gamepadAxes.forward = axes.forward ?? 0;
      gamepadAxes.strafe = axes.strafe ?? 0;
      gamepadAxes.turn = axes.turn ?? 0;
    },
    resetInputs() {
      keys.clear();
      mouseDeltaX = 0;
      gamepadAxes = { forward: 0, strafe: 0, turn: 0 };
    },
  };
}

