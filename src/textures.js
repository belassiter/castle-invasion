import { LEVEL_THEMES } from './themes.js';

const SIZE = 32;

function makeCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function drawStoneBase(ctx, theme) {
  ctx.fillStyle = theme.stoneBase;
  ctx.fillRect(0, 0, SIZE, SIZE);

  const b = theme.bricks;
  const bricks = [
    [0, 0, 15, 7, b[0]],
    [16, 0, 16, 7, b[1]],
    [0, 8, 7, 7, b[2]],
    [8, 8, 15, 7, b[3]],
    [24, 8, 8, 7, b[4]],
    [0, 16, 15, 7, b[1]],
    [16, 16, 16, 7, b[3]],
    [0, 24, 9, 8, b[0]],
    [10, 24, 14, 8, b[4]],
    [25, 24, 7, 8, b[2]],
  ];

  for (const [x, y, w, h, color] of bricks) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = theme.brickHighlight;
    ctx.fillRect(x, y, w, 1);
    ctx.fillStyle = theme.brickShadow;
    ctx.fillRect(x, y + h - 1, w, 1);
  }
}

function createWallTexturesForTheme(theme, doorCanvas) {
  // 1: Stone wall
  const stone = makeCanvas();
  drawStoneBase(stone.ctx, theme);

  // 2: Stone wall with royal banner
  const banner = makeCanvas();
  drawStoneBase(banner.ctx, theme);
  banner.ctx.fillStyle = '#5c4022';
  banner.ctx.fillRect(7, 4, 18, 2);
  banner.ctx.fillStyle = '#8b1e1e';
  banner.ctx.fillRect(9, 6, 14, 18);
  banner.ctx.fillRect(11, 24, 10, 3);
  banner.ctx.fillRect(13, 27, 6, 2);
  banner.ctx.fillStyle = '#e5b94c';
  banner.ctx.fillRect(9, 6, 14, 1);
  banner.ctx.fillRect(14, 10, 4, 2);
  banner.ctx.fillRect(13, 12, 6, 4);
  banner.ctx.fillRect(15, 16, 2, 5);

  // 3: Stone wall with lit torch
  const torch = makeCanvas();
  drawStoneBase(torch.ctx, theme);
  torch.ctx.fillStyle = '#2b2928';
  torch.ctx.fillRect(14, 14, 4, 10);
  torch.ctx.fillRect(12, 13, 8, 2);
  torch.ctx.fillStyle = '#d96b27';
  torch.ctx.fillRect(13, 8, 6, 5);
  torch.ctx.fillStyle = '#f6c744';
  torch.ctx.fillRect(14, 6, 4, 6);
  torch.ctx.fillStyle = '#fff5bd';
  torch.ctx.fillRect(15, 8, 2, 3);

  // 5: Iron portcullis exit gate
  const exit = makeCanvas();
  drawStoneBase(exit.ctx, theme);
  exit.ctx.fillStyle = '#182428';
  exit.ctx.fillRect(4, 4, 24, 28);
  exit.ctx.fillStyle = '#4ad1c5';
  exit.ctx.fillRect(6, 6, 20, 2);
  exit.ctx.fillStyle = '#6c7a82';
  for (let x = 6; x <= 24; x += 4) {
    exit.ctx.fillRect(x, 6, 2, 26);
  }
  exit.ctx.fillRect(4, 14, 24, 2);
  exit.ctx.fillRect(4, 24, 24, 2);

  return {
    1: stone.canvas,
    2: banner.canvas,
    3: torch.canvas,
    4: doorCanvas,
    5: exit.canvas,
  };
}

function createWallTextures() {
  // 4: Oak wooden door (shared across themes)
  const door = makeCanvas();
  door.ctx.fillStyle = '#4f321c';
  door.ctx.fillRect(0, 0, SIZE, SIZE);
  for (let x = 2; x < SIZE; x += 5) {
    door.ctx.fillStyle = '#6b4426';
    door.ctx.fillRect(x, 1, 3, SIZE - 2);
  }
  door.ctx.fillStyle = '#2d2d30';
  door.ctx.fillRect(0, 5, SIZE, 3);
  door.ctx.fillRect(0, 23, SIZE, 3);
  door.ctx.fillStyle = '#d4aa42';
  door.ctx.fillRect(25, 15, 3, 3);
  door.ctx.fillStyle = '#2a1a0e';
  door.ctx.strokeRect(0.5, 0.5, SIZE - 1, SIZE - 1);

  return LEVEL_THEMES.map((theme) => createWallTexturesForTheme(theme, door.canvas));
}

function drawGuardSprite(variant) {
  const { canvas, ctx } = makeCanvas();
  if (variant === 'dead') {
    ctx.fillStyle = '#751c1c';
    ctx.fillRect(6, 23, 20, 6);
    ctx.fillStyle = '#8b959e';
    ctx.fillRect(8, 22, 6, 5);
    ctx.fillStyle = '#d9b08c';
    ctx.fillRect(10, 24, 4, 3);
    ctx.fillStyle = '#3c2a1e';
    ctx.fillRect(22, 24, 4, 5);
    return canvas;
  }

  // Helmet & head
  ctx.fillStyle = '#8d97a1';
  ctx.fillRect(11, 3, 10, 6);
  ctx.fillStyle = '#626b73';
  ctx.fillRect(10, 6, 12, 2);
  ctx.fillStyle = '#d9b08c';
  ctx.fillRect(12, 8, 8, 5);
  ctx.fillStyle = variant === 'alert' || variant === 'attack' ? '#ff4438' : '#221b18';
  ctx.fillRect(13, 9, 2, 2);
  ctx.fillRect(17, 9, 2, 2);

  // Tunic & armor
  ctx.fillStyle = '#992626';
  ctx.fillRect(10, 13, 12, 10);
  ctx.fillStyle = '#7d868f';
  ctx.fillRect(11, 13, 10, 3);
  ctx.fillStyle = '#e5b94c';
  ctx.fillRect(10, 19, 12, 2);

  // Legs
  ctx.fillStyle = '#3c2e26';
  ctx.fillRect(11, 23, 4, 7);
  ctx.fillRect(17, 23, 4, 7);

  // Halberd / Sword
  ctx.fillStyle = '#d2dae0';
  if (variant === 'attack') {
    ctx.fillRect(22, 13, 8, 3);
    ctx.fillStyle = '#f7f7f7';
    ctx.fillRect(26, 12, 4, 2);
  } else {
    ctx.fillRect(23, 6, 2, 19);
    ctx.fillStyle = '#cfd7de';
    ctx.fillRect(22, 4, 4, 4);
  }

  return canvas;
}

function drawMonsterSprite(variant) {
  const { canvas, ctx } = makeCanvas();
  if (variant === 'dead') {
    ctx.fillStyle = '#2d5232';
    ctx.fillRect(5, 22, 22, 7);
    ctx.fillStyle = '#4e7844';
    ctx.fillRect(9, 21, 10, 5);
    ctx.fillStyle = '#d6c89e';
    ctx.fillRect(10, 23, 2, 2);
    return canvas;
  }

  // Horns & goblin/orc head
  ctx.fillStyle = '#d6c89e';
  ctx.fillRect(9, 3, 3, 4);
  ctx.fillRect(20, 3, 3, 4);
  ctx.fillStyle = '#4b7a40';
  ctx.fillRect(10, 6, 12, 8);
  ctx.fillStyle = '#ff3838';
  ctx.fillRect(12, 8, 2, 2);
  ctx.fillRect(18, 8, 2, 2);
  ctx.fillStyle = '#efe5c8';
  ctx.fillRect(13, 12, 2, 2);
  ctx.fillRect(17, 12, 2, 2);

  // Muscular torso
  ctx.fillStyle = '#3a6332';
  ctx.fillRect(8, 14, 16, 10);
  ctx.fillStyle = '#5a3a26';
  ctx.fillRect(9, 20, 14, 3);

  // Claws
  ctx.fillStyle = '#4b7a40';
  if (variant === 'attack') {
    ctx.fillRect(4, 11, 5, 4);
    ctx.fillRect(23, 11, 5, 4);
    ctx.fillStyle = '#f0ebd8';
    ctx.fillRect(3, 10, 2, 3);
    ctx.fillRect(27, 10, 2, 3);
  } else {
    ctx.fillRect(6, 15, 3, 7);
    ctx.fillRect(23, 15, 3, 7);
  }

  // Legs
  ctx.fillStyle = '#2c4a26';
  ctx.fillRect(10, 24, 4, 6);
  ctx.fillRect(18, 24, 4, 6);

  return canvas;
}

function drawTreasureSprite() {
  const { canvas, ctx } = makeCanvas();
  // Pedestal / chest base
  ctx.fillStyle = '#6e421f';
  ctx.fillRect(8, 20, 16, 9);
  ctx.fillStyle = '#d4aa42';
  ctx.fillRect(8, 20, 16, 2);
  ctx.fillRect(15, 22, 2, 4);

  // Royal Crown
  ctx.fillStyle = '#f2c94c';
  ctx.fillRect(9, 13, 14, 6);
  ctx.fillRect(9, 9, 3, 4);
  ctx.fillRect(14, 7, 4, 6);
  ctx.fillRect(20, 9, 3, 4);
  ctx.fillStyle = '#fff3b0';
  ctx.fillRect(15, 8, 2, 3);
  ctx.fillStyle = '#d93838';
  ctx.fillRect(15, 14, 2, 2);
  ctx.fillStyle = '#38a3d9';
  ctx.fillRect(11, 15, 2, 2);
  ctx.fillRect(19, 15, 2, 2);
  return canvas;
}

function drawPotionSprite() {
  const { canvas, ctx } = makeCanvas();
  ctx.fillStyle = '#9c7849';
  ctx.fillRect(14, 10, 4, 3);
  ctx.fillStyle = '#b9d6e0';
  ctx.fillRect(13, 13, 6, 3);
  ctx.fillRect(10, 16, 12, 11);
  ctx.fillStyle = '#cf2e2e';
  ctx.fillRect(11, 18, 10, 8);
  ctx.fillStyle = '#ff7b7b';
  ctx.fillRect(12, 19, 3, 4);
  return canvas;
}

/**
 * Generates all procedural 32x32 wall and sprite textures.
 */
export function createTextures() {
  const wallThemes = createWallTextures();
  return {
    walls: wallThemes[0],
    wallThemes,
    sprites: {
      guard_idle: drawGuardSprite('idle'),
      guard_alert: drawGuardSprite('alert'),
      guard_attack: drawGuardSprite('attack'),
      guard_dead: drawGuardSprite('dead'),
      monster_idle: drawMonsterSprite('idle'),
      monster_attack: drawMonsterSprite('attack'),
      monster_dead: drawMonsterSprite('dead'),
      treasure: drawTreasureSprite(),
      potion: drawPotionSprite(),
    },
  };
}

