import { createAudio } from './audio.js';
import { createGame } from './game.js';
import { createGamepadInput } from './gamepad.js';
import { renderFrame } from './raycaster.js';
import { createTextures } from './textures.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const hpFillEl = document.getElementById('hpFill');
const hpValueEl = document.getElementById('hpValue');
const levelValueEl = document.getElementById('levelValue');
const objectiveTextEl = document.getElementById('objectiveText');
const seedDisplayEl = document.getElementById('seedDisplay');
const killsValueEl = document.getElementById('killsValue');
const muteBtn = document.getElementById('muteBtn');
const toastEl = document.getElementById('toast');
const seedInput = document.getElementById('seedInput');

const startOverlay = document.getElementById('startOverlay');
const victoryOverlay = document.getElementById('victoryOverlay');
const gameOverOverlay = document.getElementById('gameOverOverlay');
const victoryTitleEl = document.getElementById('victoryTitle');
const gameOverTitleEl = document.getElementById('gameOverTitle');
const victoryStatsEl = document.getElementById('victoryStats');
const gameOverStatsEl = document.getElementById('gameOverStats');
const achievementBadgesEl = document.getElementById('achievementBadges');

const startBtn = document.getElementById('startBtn');
const playAgainBtn = document.getElementById('playAgainBtn');
const tryAgainBtn = document.getElementById('tryAgainBtn');

const textures = createTextures();
const audio = createAudio();
const gamepad = createGamepadInput();
let toastTimeout = null;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('visible');
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toastEl.classList.remove('visible');
  }, 2600);
}

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function updateOverlays(phase, state) {
  startOverlay.classList.toggle('visible', phase === 'menu');
  victoryOverlay.classList.toggle('visible', phase === 'victory');
  gameOverOverlay.classList.toggle('visible', phase === 'gameover');

  if (phase === 'victory') {
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock?.();
    }
    victoryTitleEl.textContent = `LEVEL ${state.levelNumber} COMPLETE!`;
    victoryStatsEl.innerHTML =
      `Time: <strong>${formatTime(state.elapsedTime)}</strong><br>` +
      `Defenders Defeated: <strong>${state.kills}</strong><br>` +
      `Castle Seed: <strong>${state.level.seed}</strong>`;
    if (state.lastAchievements.length > 0) {
      achievementBadgesEl.innerHTML = state.lastAchievements
        .map((a) => `<span class="badge">${a.symbol} ${a.label}</span>`)
        .join('');
      achievementBadgesEl.classList.remove('hidden');
    } else {
      achievementBadgesEl.innerHTML = '';
      achievementBadgesEl.classList.add('hidden');
    }
  } else if (phase === 'gameover') {
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock?.();
    }
    gameOverTitleEl.textContent = `FALLEN ON LEVEL ${state.levelNumber}`;
    const totalTime = state.levelHistory.reduce((sum, entry) => sum + entry.elapsedTime, 0);
    const totalKills = state.levelHistory.reduce((sum, entry) => sum + entry.kills, 0);
    const rowsHtml = state.levelHistory
      .map((entry) => {
        const statusLabel = entry.status === 'cleared' ? 'Cleared' : 'Fallen';
        const rowCls = entry.status === 'fallen' ? 'run-summary-row fallen' : 'run-summary-row';
        const symbols = (entry.achievements ?? []).map((a) => a.symbol).join('');
        const titles = (entry.achievements ?? []).map((a) => a.label).join(' | ');
        return (
          `<div class="${rowCls}">` +
          `<span>Lvl ${entry.levelNumber}</span>` +
          `<span class="run-summary-meta">` +
          `<span>${statusLabel} · ${formatTime(entry.elapsedTime)} · ${entry.kills} kills</span>` +
          `<span class="run-summary-ach" title="${titles}">${symbols}</span>` +
          `</span>` +
          `</div>`
        );
      })
      .join('');
    gameOverStatsEl.innerHTML =
      rowsHtml +
      `<div class="run-summary-total">` +
      `Run Total: ${formatTime(totalTime)} · ${totalKills} defeated · Base Seed ${state.baseSeed ?? state.level.seed}` +
      `</div>`;
  }
}

const game = createGame(audio, showToast, (phase) => {
  updateOverlays(phase, game.state);
});

function updateHud() {
  const { player, hasTreasure, kills, level, levelNumber, phase } = game.state;
  const pct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
  hpFillEl.style.width = `${pct}%`;
  hpValueEl.textContent = `${Math.ceil(player.hp)}/${player.maxHp}`;
  levelValueEl.textContent = `LVL ${levelNumber}`;
  killsValueEl.textContent = String(kills);
  seedDisplayEl.textContent = phase === 'menu' ? '' : `#${level.seed}`;

  if (hasTreasure) {
    objectiveTextEl.textContent = 'Escape to the Gate!';
    objectiveTextEl.classList.add('escape');
  } else {
    objectiveTextEl.textContent = 'Find the Royal Crown';
    objectiveTextEl.classList.remove('escape');
  }
}

function toggleMute() {
  const next = !audio.isMuted();
  audio.setMuted(next);
  muteBtn.textContent = next ? 'Sound: OFF' : 'Sound: ON';
}

muteBtn.addEventListener('click', toggleMute);

function beginRun(useCustomSeed = false) {
  const rawSeed = useCustomSeed ? seedInput?.value.trim() : '';
  game.startNewGame(rawSeed || undefined);
  updateHud();
}

function advanceLevel() {
  game.startNextLevel();
  updateHud();
}

startBtn.addEventListener('click', () => beginRun(true));
playAgainBtn.addEventListener('click', advanceLevel);
tryAgainBtn.addEventListener('click', () => beginRun(false));

canvas.addEventListener('click', () => {
  if (game.state.phase !== 'playing') return;
  game.triggerAttack();
  if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
    try {
      canvas.requestPointerLock();
    } catch {
      // Optional pointer lock; keyboard turning always works.
    }
  }
});

document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas && game.state.phase === 'playing') {
    game.addMouseDelta(e.movementX);
  }
});

window.addEventListener('keydown', (e) => {
  if (document.activeElement === seedInput) {
    if (e.code === 'Enter') {
      e.preventDefault();
      beginRun(true);
    }
    return;
  }

  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }

  game.setKey(e.code, true);

  if (e.repeat) return;

  if (e.code === 'KeyE' || e.code === 'Space') {
    game.interact();
  } else if (e.code === 'KeyF') {
    game.triggerAttack();
  } else if (e.code === 'KeyM') {
    toggleMute();
  }
});

window.addEventListener('keyup', (e) => {
  game.setKey(e.code, false);
});

window.addEventListener('blur', () => {
  game.resetInputs();
});

window.addEventListener('gamepadconnected', () => {
  showToast('Controller connected!');
});

window.addEventListener('gamepaddisconnected', () => {
  game.setGamepadAxes({ forward: 0, strafe: 0, turn: 0 });
  showToast('Controller disconnected');
});

let lastTime = performance.now();

function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  const pad = gamepad.poll();
  if (pad.mutePressed) {
    toggleMute();
  }

  if (game.state.phase !== 'playing') {
    game.setGamepadAxes({ forward: 0, strafe: 0, turn: 0 });
    if (pad.confirmPressed) {
      if (game.state.phase === 'victory') {
        advanceLevel();
      } else {
        beginRun(game.state.phase === 'menu');
      }
    }
  } else {
    game.setGamepadAxes({
      forward: pad.forward,
      strafe: pad.strafe,
      turn: pad.turn,
    });
    if (pad.interactPressed) {
      game.interact();
    }
    if (pad.attackPressed) {
      game.triggerAttack();
    }
  }

  game.update(dt);
  renderFrame(ctx, game.state, textures);
  updateHud();

  requestAnimationFrame(loop);
}

updateHud();
requestAnimationFrame(loop);

