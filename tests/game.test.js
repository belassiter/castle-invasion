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
    playAlert: rec('alert'),
    playPlayerHurt: rec('hurt'),
    playTreasure: rec('treasure'),
    playPotion: rec('potion'),
    playVictory: rec('victory'),
    playGameOver: rec('gameover'),
  };
}

test('player moves smoothly and slides along walls without clipping inside', () => {
  const audio = createAudioStub();
  const game = createGame(audio, () => {}, () => {});
  game.startNewGame(101);

  const startY = game.state.player.y;
  game.setKey('KeyW', true);
  game.update(0.2);
  assert.ok(game.state.player.y < startY);
  game.setKey('KeyW', false);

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
  assert.equal(game.state.levelHistory[1].levelNumber, 2);
  assert.equal(game.state.levelHistory[1].status, 'fallen');
});
