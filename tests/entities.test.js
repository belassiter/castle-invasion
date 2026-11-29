import test from 'node:test';
import assert from 'node:assert/strict';
import { attackInFront, updateEntities } from '../src/entities.js';
import { createLevel } from '../src/map.js';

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

function makeTestState() {
  const level = createLevel({ seed: 101 });
  return {
    phase: 'playing',
    level,
    player: {
      x: level.playerStart.x,
      y: level.playerStart.y,
      angle: -Math.PI / 2,
      hp: 100,
      maxHp: 100,
    },
    hasTreasure: false,
    kills: 0,
    flashColor: 'damage',
    flashTimer: 0,
  };
}

test('guard spots player in line of sight and returns to patrol after losing sight', () => {
  const state = makeTestState();
  const audio = createAudioStub();
  const toasts = [];
  const guard = state.level.entities.find((e) => e.kind === 'guard' && e.role !== 'vault_guard');
  assert.ok(guard);

  // Place guard right inside entrance hall facing player
  guard.x = state.player.x;
  guard.y = state.player.y - 1.5;

  updateEntities(state, 0.05, audio, (msg) => toasts.push(msg));
  assert.equal(guard.state, 'chase');
  assert.equal(guard.alerted, true);
  assert.ok(audio.calls.includes('guardAlert'));
  assert.ok(toasts.some((m) => m.includes('guard spotted you')));

  const monster = state.level.entities.find((e) => e.kind === 'monster');
  assert.ok(monster);
  monster.x = state.player.x + 0.8;
  monster.y = state.player.y - 1.5;
  updateEntities(state, 0.05, audio, (msg) => toasts.push(msg));
  assert.ok(audio.calls.includes('monsterAlert'));

  // Move guard far outside entrance hall behind walls and advance > 4 seconds
  guard.x = 1.5;
  guard.y = 1.5;
  updateEntities(state, 4.2, audio, (msg) => toasts.push(msg));
  assert.equal(guard.state, 'patrol');
  assert.equal(guard.alerted, false);
});

test('vault_guard holds its post blocking the vault door when patrolling', () => {
  const state = makeTestState();
  const audio = createAudioStub();
  const vaultGuard = state.level.entities.find((e) => e.kind === 'guard' && e.role === 'vault_guard');
  assert.ok(vaultGuard);

  const startX = vaultGuard.x;
  const startY = vaultGuard.y;
  updateEntities(state, 1.0, audio, () => {});
  assert.equal(vaultGuard.x, startX);
  assert.equal(vaultGuard.y, startY);
});

test('attackInFront hits living enemy in front cone and ignores enemy behind player', () => {
  const state = makeTestState();
  const audio = createAudioStub();
  const toasts = [];

  state.level.entities = state.level.entities.filter((e) => e.kind === 'guard').slice(0, 1);
  const guard = state.level.entities[0];
  guard.x = state.player.x;
  guard.y = state.player.y - 1.0; // 1.0 tile north
  guard.hp = 70;

  assert.equal(attackInFront(state, audio, (m) => toasts.push(m)), true);
  assert.equal(guard.hp, 35);
  assert.ok(audio.calls.includes('hit'));

  // Place guard behind player (south)
  guard.x = state.player.x;
  guard.y = state.player.y + 0.8;
  assert.equal(attackInFront(state, audio, (m) => toasts.push(m)), false);

  // Place back in front and finish off
  guard.x = state.player.x;
  guard.y = state.player.y - 1.0;
  assert.equal(attackInFront(state, audio, (m) => toasts.push(m)), true);
  assert.equal(guard.state, 'dead');
  assert.equal(state.kills, 1);
});

test('treasure and potion auto-pickups update state and player HP', () => {
  const state = makeTestState();
  const audio = createAudioStub();
  const toasts = [];

  const treasure = state.level.entities.find((e) => e.kind === 'treasure');
  const potion = state.level.entities.find((e) => e.kind === 'potion');

  state.player.hp = 50;
  state.player.x = potion.x;
  state.player.y = potion.y;
  updateEntities(state, 0.016, audio, (m) => toasts.push(m));
  assert.equal(potion.collected, true);
  assert.equal(state.player.hp, 85);
  assert.ok(audio.calls.includes('potion'));

  state.player.x = treasure.x;
  state.player.y = treasure.y;
  const beforeEnemies = state.level.entities.filter(
    (e) => (e.kind === 'guard' || e.kind === 'monster') && e.state !== 'dead'
  ).length;

  updateEntities(state, 0.016, audio, (m) => toasts.push(m));
  assert.equal(treasure.collected, true);
  assert.equal(state.hasTreasure, true);
  assert.equal(state.ambushSpawned, true);
  assert.ok(audio.calls.includes('treasure'));

  const ambushEnemies = state.level.entities.filter((e) => e.role === 'ambush');
  const expectedRandom = Math.max(1, Math.floor(state.level.initialEnemyCount / 2));
  assert.equal(ambushEnemies.length, expectedRandom + 1);
  assert.ok(ambushEnemies.every((e) => e.state === 'patrol'));

  const entranceRoom = state.level.rooms.find((r) => r.id === state.level.entranceRoomId);
  const vaultRoom = state.level.rooms.find((r) => r.id === state.level.vaultRoomId);
  assert.ok(
    ambushEnemies.some(
      (e) =>
        e.x >= entranceRoom.x &&
        e.x < entranceRoom.x + entranceRoom.w &&
        e.y >= entranceRoom.y &&
        e.y < entranceRoom.y + entranceRoom.h
    )
  );
  assert.equal(
    ambushEnemies.some(
      (e) =>
        e.x >= vaultRoom.x &&
        e.x < vaultRoom.x + vaultRoom.w &&
        e.y >= vaultRoom.y &&
        e.y < vaultRoom.y + vaultRoom.h
    ),
    false
  );
  assert.ok(
    state.level.entities.filter((e) => e.kind === 'guard' || e.kind === 'monster').length >
      beforeEnemies
  );
});

test('living enemies block passing through each other and through the player, while dead enemies do not', () => {
  const state = makeTestState();
  const audio = createAudioStub();
  const guards = state.level.entities.filter((e) => e.kind === 'guard');
  assert.ok(guards.length >= 2);
  state.level.entities = guards.slice(0, 2);

  const entrance = state.level.rooms.find((r) => r.id === state.level.entranceRoomId);
  assert.ok(entrance && entrance.w >= 4);
  const rowY = entrance.y + 1.5;
  state.player.x = entrance.x + entrance.w - 0.5;
  state.player.y = rowY;

  const [g1, g2] = state.level.entities;
  g1.role = 'patrol';
  g2.role = 'patrol';
  g1.x = entrance.x + 0.5;
  g1.y = rowY;
  g1.dirX = 1;
  g1.dirY = 0;
  g1.state = 'chase';

  // g2 sits directly between g1 and player, blocking g1 from passing through g2
  g2.x = entrance.x + 1.15;
  g2.y = rowY;
  g2.state = 'chase';

  for (let i = 0; i < 10; i++) {
    updateEntities(state, 0.05, audio, () => {});
  }
  const sep = Math.hypot(g1.x - g2.x, g1.y - g2.y);
  assert.ok(sep >= 0.45, `expected living enemies to stay separated, got ${sep}`);

  // Once g2 is dead, g1 can move past g2 toward the player
  g2.state = 'dead';
  const beforeX = g1.x;
  for (let i = 0; i < 6; i++) {
    updateEntities(state, 0.05, audio, () => {});
  }
  assert.ok(g1.x > beforeX);
});
