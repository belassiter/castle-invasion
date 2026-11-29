import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { TILE_EMPTY, getTile } from '../src/map.js';

function createAudioStub() {
  const calls = [];
  const rec = (name) => () => calls.push(name);
  return {
    calls,
    playSwordSwing: rec('swing'),
    playHit: rec('hit'),
    playDoor: rec('door'),
    playFootstep: rec('footstep'),
    playGuardAlert: rec('guardAlert'),
    playMonsterAlert: rec('monsterAlert'),
    playAlert: rec('alert'),
    playPlayerHurt: rec('hurt'),
    playTreasure: rec('treasure'),
    playPotion: rec('potion'),
    playVictory: rec('victory'),
    playGameOver: rec('gameover'),
  };
}

test('player moves smoothly, plays footsteps, slides along walls, and is blocked by living enemies', () => {
  const audio = createAudioStub();
  const game = createGame(audio, () => {}, () => {});
  game.startNewGame(101);

  const startY = game.state.player.y;
  game.setKey('KeyW', true);
  for (let i = 0; i < 6; i++) {
    game.update(0.08);
  }
  assert.ok(game.state.player.y < startY);
  assert.ok(audio.calls.includes('footstep'));
  game.setKey('KeyW', false);

  // Living enemy blocks player from walking through it
  const guard = game.state.level.entities.find((e) => e.kind === 'guard');
  assert.ok(guard);
  guard.x = game.state.player.x;
  guard.y = game.state.player.y - 0.6;
  const blockedStartY = game.state.player.y;
  game.setKey('KeyW', true);
  game.update(0.15);
  assert.ok(Math.hypot(game.state.player.x - guard.x, game.state.player.y - guard.y) >= 0.45);
  assert.ok(game.state.player.y >= blockedStartY - 0.15);
  game.setKey('KeyW', false);
  guard.state = 'dead';

  // Position player against the south wall inside the entrance hall and push diagonally
  const exit = game.state.level.exitPos;
  game.state.player.x = exit.x - 1.0;
  game.state.player.y = exit.y - 0.3;
  game.state.player.angle = Math.PI / 2; // facing south wall
  game.setGamepadAxes({ forward: 1, strafe: -1, turn: 0 });
  game.update(0.2);
  assert.ok(game.state.player.y <= exit.y - 0.24);
  assert.ok(game.state.player.x > exit.x - 1.0);
});

test('interact opens doors and unlocks exit gate only with Royal Crown', () => {
  const audio = createAudioStub();
  const toasts = [];
  const phases = [];
  const game = createGame(audio, (m) => toasts.push(m), (p) => phases.push(p));
  game.startNewGame(101);

  // Find a door with an empty tile right next to it and face the door
  const door = game.state.level.doors.values().next().value;
  assert.ok(door);
  const dirs = [
    [0, 1, -Math.PI / 2],
    [0, -1, Math.PI / 2],
    [1, 0, Math.PI],
    [-1, 0, 0],
  ];
  const approach = dirs.find(([dx, dy]) => getTile(game.state.level, door.x + dx, door.y + dy) === TILE_EMPTY);
  assert.ok(approach);

  game.state.player.x = door.x + approach[0] + 0.5;
  game.state.player.y = door.y + approach[1] + 0.5;
  game.state.player.angle = approach[2];
  game.interact();
  assert.equal(door.state, 'opening');
  assert.ok(audio.calls.includes('door'));

  // Stand in front of exit gate facing south without treasure
  const exit = game.state.level.exitPos;
  game.state.player.x = exit.x + 0.5;
  game.state.player.y = exit.y - 0.7;
  game.state.player.angle = Math.PI / 2;
  game.interact();
  assert.equal(game.state.phase, 'playing');
  assert.ok(toasts.some((m) => m.includes('locked')));

  // With Royal Crown, exit triggers level complete ('victory')
  game.state.hasTreasure = true;
  game.interact();
  assert.equal(game.state.phase, 'victory');
  assert.ok(phases.includes('victory'));
  assert.ok(audio.calls.includes('victory'));
  assert.equal(game.state.levelHistory.length, 1);
  assert.equal(game.state.levelHistory[0].status, 'cleared');

  // Advancing to Level 2 full-heals HP, scales dimensions to 24..32, and derives seed
  game.state.player.hp = 40;
  game.startNextLevel();
  assert.equal(game.state.phase, 'playing');
  assert.equal(game.state.levelNumber, 2);
  assert.equal(game.state.player.hp, 100);
  assert.equal(game.state.hasTreasure, false);
  assert.ok(game.state.level.width >= 24 && game.state.level.width <= 32);
  assert.ok(game.state.level.height >= 24 && game.state.level.height <= 32);
});

test('player transitions to gameover when HP reaches 0 and records run level history', () => {
  const audio = createAudioStub();
  const phases = [];
  const game = createGame(audio, () => {}, (p) => phases.push(p));
  game.startNewGame('run-seed');

  game.state.hasTreasure = true;
  const exit = game.state.level.exitPos;
  game.state.player.x = exit.x + 0.5;
  game.state.player.y = exit.y - 0.7;
  game.state.player.angle = Math.PI / 2;
  game.interact(); // clear Level 1

  game.startNextLevel(); // advance to Level 2
  game.state.player.hp = 0;
  game.update(0.016);
  assert.equal(game.state.phase, 'gameover');
  assert.ok(phases.includes('gameover'));
  assert.ok(audio.calls.includes('gameover'));
  assert.equal(game.state.levelHistory.length, 2);
  assert.equal(game.state.levelHistory[0].levelNumber, 1);
  assert.equal(game.state.levelHistory[0].status, 'cleared');
  assert.ok(game.state.levelHistory[0].achievements.some((a) => a.symbol === '☮'));
  assert.equal(game.state.levelHistory[1].levelNumber, 2);
  assert.equal(game.state.levelHistory[1].status, 'fallen');
  assert.equal(game.state.levelHistory[1].achievements.length, 0);
});

test('all-enemies-defeated skull achievement requires defeating initial and spawned enemies', () => {
  const audio = createAudioStub();
  const game = createGame(audio, () => {}, () => {});
  game.startNewGame('skull-seed');

  const treasure = game.state.level.entities.find((e) => e.kind === 'treasure');
  game.state.player.x = treasure.x;
  game.state.player.y = treasure.y;
  game.update(0.016); // picks up treasure & spawns ambush enemies
  assert.equal(game.state.hasTreasure, true);
  assert.equal(game.state.ambushSpawned, true);

  // Leave 1 enemy alive -> no skull achievement
  const enemies = game.state.level.entities.filter(
    (e) => e.kind === 'guard' || e.kind === 'monster'
  );
  for (let i = 0; i < enemies.length - 1; i++) {
    enemies[i].state = 'dead';
  }
  game.state.kills = enemies.length - 1;

  const exit = game.state.level.exitPos;
  game.state.player.x = exit.x + 0.5;
  game.state.player.y = exit.y - 0.7;
  game.state.player.angle = Math.PI / 2;
  game.interact();
  assert.equal(game.state.lastAchievements.some((a) => a.symbol === '💀'), false);

  // Now defeat every enemy (including ambush) on Level 2 -> earns skull achievement
  game.startNextLevel();
  const t2 = game.state.level.entities.find((e) => e.kind === 'treasure');
  game.state.player.x = t2.x;
  game.state.player.y = t2.y;
  game.update(0.016);

  const l2Enemies = game.state.level.entities.filter(
    (e) => e.kind === 'guard' || e.kind === 'monster'
  );
  for (const e of l2Enemies) {
    e.state = 'dead';
  }
  game.state.kills = l2Enemies.length;

  const exit2 = game.state.level.exitPos;
  game.state.player.x = exit2.x + 0.5;
  game.state.player.y = exit2.y - 0.7;
  game.state.player.angle = Math.PI / 2;
  game.interact();
  assert.ok(game.state.lastAchievements.some((a) => a.symbol === '💀'));
  assert.ok(game.state.levelHistory[1].achievements.some((a) => a.symbol === '💀'));
});
