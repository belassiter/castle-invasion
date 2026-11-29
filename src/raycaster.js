import {
  TILE_DOOR,
  TILE_EMPTY,
  TILE_EXIT,
  getDoor,
  getTile,
  hasLineOfSight,
} from './map.js';
import { getLevelTheme, getLevelThemeIndex } from './themes.js';

const TEX_SIZE = 32;
const FOV_PLANE = 0.66;

function isWallSolidTile(tile) {
  return tile !== TILE_EMPTY && tile !== TILE_DOOR;
}

function getDoorOrientationHorizontal(level, tx, ty) {
  const left = getTile(level, tx - 1, ty);
  const right = getTile(level, tx + 1, ty);
  return isWallSolidTile(left) || isWallSolidTile(right);
}

function drawSword(ctx, width, height, player, attackTimer) {
  const bobX = Math.sin(player.bobPhase) * 6 * player.moveIntensity;
  const bobY = Math.abs(Math.cos(player.bobPhase)) * 7 * player.moveIntensity;

  let swingProgress = 0;
  if (attackTimer > 0) {
    swingProgress = 1 - attackTimer / 0.3;
  }

  const slashArc = Math.sin(swingProgress * Math.PI);
  const baseX = width * 0.68 + bobX - slashArc * 95;
  const baseY = height - 8 + bobY - slashArc * 38;
  const tilt = -0.22 - slashArc * 0.95;

  ctx.save();
  ctx.translate(baseX, baseY);
  ctx.rotate(tilt);

  // Blade
  ctx.fillStyle = '#9aa4ad';
  ctx.fillRect(-5, -108, 10, 82);
  ctx.fillStyle = '#d8e2eb';
  ctx.fillRect(-3, -106, 4, 78);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-5, -108);
  ctx.lineTo(0, -124);
  ctx.lineTo(5, -108);
  ctx.closePath();
  ctx.fill();

  // Crossguard
  ctx.fillStyle = '#d4aa42';
  ctx.fillRect(-18, -26, 36, 7);
  ctx.fillStyle = '#f6d676';
  ctx.fillRect(-16, -25, 32, 2);

  // Grip & pommel
  ctx.fillStyle = '#5c361e';
  ctx.fillRect(-4, -19, 8, 22);
  ctx.fillStyle = '#d4aa42';
  ctx.fillRect(-6, 2, 12, 7);

  ctx.restore();
}

function drawCrownIcon(ctx, minimapOriginX, minimapOriginY) {
  const size = 24;
  const gap = 6;
  const boxX = minimapOriginX - 2 - gap - (size + 4);
  const boxY = minimapOriginY - 2;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 9, 10, 0.8)';
  ctx.fillRect(boxX, boxY, size + 4, size + 4);
  ctx.strokeStyle = 'rgba(229, 185, 76, 0.85)';
  ctx.strokeRect(boxX - 0.5, boxY - 0.5, size + 5, size + 5);

  const cx = boxX + 2;
  const cy = boxY + 2;

  // Pixel-art Royal Crown centered inside the 24x24 area
  ctx.fillStyle = '#f2c94c';
  ctx.fillRect(cx + 4, cy + 12, 16, 7);
  ctx.fillRect(cx + 4, cy + 7, 3, 5);
  ctx.fillRect(cx + 10, cy + 5, 4, 7);
  ctx.fillRect(cx + 17, cy + 7, 3, 5);

  ctx.fillStyle = '#fff3b0';
  ctx.fillRect(cx + 11, cy + 6, 2, 4);
  ctx.fillRect(cx + 5, cy + 8, 1, 3);
  ctx.fillRect(cx + 18, cy + 8, 1, 3);

  ctx.fillStyle = '#d4aa42';
  ctx.fillRect(cx + 4, cy + 17, 16, 2);

  ctx.fillStyle = '#d93838';
  ctx.fillRect(cx + 11, cy + 13, 2, 3);
  ctx.fillStyle = '#38a3d9';
  ctx.fillRect(cx + 6, cy + 14, 2, 2);
  ctx.fillRect(cx + 16, cy + 14, 2, 2);
  ctx.restore();
}

function drawMinimap(ctx, width, state) {
  const { level, player, hasTreasure } = state;
  const viewTiles = 21;
  const halfView = Math.floor(viewTiles / 2);
  const scale = 4;
  const mapW = viewTiles * scale;
  const mapH = viewTiles * scale;
  const originX = width - mapW - 10;
  const originY = 10;

  const centerTileX = Math.floor(player.x);
  const centerTileY = Math.floor(player.y);
  const startX = centerTileX - halfView;
  const startY = centerTileY - halfView;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 9, 10, 0.8)';
  ctx.fillRect(originX - 2, originY - 2, mapW + 4, mapH + 4);
  ctx.strokeStyle = 'rgba(229, 185, 76, 0.45)';
  ctx.strokeRect(originX - 2.5, originY - 2.5, mapW + 5, mapH + 5);

  for (let vy = 0; vy < viewTiles; vy++) {
    const ty = startY + vy;
    if (ty < 0 || ty >= level.height) continue;
    for (let vx = 0; vx < viewTiles; vx++) {
      const tx = startX + vx;
      if (tx < 0 || tx >= level.width) continue;

      if (level.explored && level.explored[ty * level.width + tx] !== 1) {
        continue;
      }

      const tile = level.grid[ty][tx];
      if (tile === TILE_EMPTY) {
        ctx.fillStyle = '#25201c';
      } else if (tile === TILE_DOOR) {
        const door = getDoor(level, tx, ty);
        ctx.fillStyle = door && door.openAmount > 0.7 ? '#4a3d31' : '#a86f38';
      } else if (tile === TILE_EXIT) {
        ctx.fillStyle = hasTreasure ? '#5eead4' : '#388e88';
      } else {
        ctx.fillStyle = '#736c65';
      }
      ctx.fillRect(originX + vx * scale, originY + vy * scale, scale, scale);
    }
  }

  for (const entity of level.entities) {
    if (entity.collected || entity.state === 'dead') continue;
    const etx = Math.floor(entity.x);
    const ety = Math.floor(entity.y);
    if (etx < startX || ety < startY || etx >= startX + viewTiles || ety >= startY + viewTiles) {
      continue;
    }
    if (level.explored && level.explored[ety * level.width + etx] !== 1) {
      continue;
    }

    if (entity.kind === 'guard' || entity.kind === 'monster') {
      const dist = Math.hypot(entity.x - player.x, entity.y - player.y);
      if (dist > 7.5 && !entity.alerted) continue;
      if (!entity.alerted && !hasLineOfSight(level, player.x, player.y, entity.x, entity.y)) {
        continue;
      }
    }

    const ex = originX + (entity.x - startX) * scale;
    const ey = originY + (entity.y - startY) * scale;
    if (entity.kind === 'treasure') {
      ctx.fillStyle = '#f2c94c';
      ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
    } else if (entity.kind === 'potion') {
      ctx.fillStyle = '#e74c3c';
      ctx.fillRect(ex - 1, ey - 1, 2, 2);
    } else if (entity.kind === 'guard') {
      ctx.fillStyle = '#ff5733';
      ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
    } else if (entity.kind === 'monster') {
      ctx.fillStyle = '#63d471';
      ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
    }
  }

  const px = originX + (player.x - startX) * scale;
  const py = originY + (player.y - startY) * scale;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px + Math.cos(player.angle) * 6, py + Math.sin(player.angle) * 6);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
  ctx.restore();

  if (hasTreasure) {
    drawCrownIcon(ctx, originX, originY);
  }
}

function getSpriteTexture(entity, textures) {
  const { sprites } = textures;
  if (entity.kind === 'treasure') return sprites.treasure;
  if (entity.kind === 'potion') return sprites.potion;

  if (entity.kind === 'guard') {
    if (entity.state === 'dead') return sprites.guard_dead;
    if (entity.attackAnimTimer > 0) return sprites.guard_attack;
    if (entity.state === 'chase') return sprites.guard_alert;
    return sprites.guard_idle;
  }

  if (entity.state === 'dead') return sprites.monster_dead;
  if (entity.attackAnimTimer > 0) return sprites.monster_attack;
  return sprites.monster_idle;
}

/**
 * Renders the first-person raycasted 3D view, sprites, sword, flashes, and minimap.
 */
export function renderFrame(ctx, state, textures) {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const halfH = height / 2;
  ctx.imageSmoothingEnabled = false;

  const { level, player } = state;
  const levelNum = state.levelNumber ?? level.levelNumber ?? 1;
  const theme = getLevelTheme(levelNum);
  const wallSet = textures.wallThemes?.[getLevelThemeIndex(levelNum)] ?? textures.walls;
  const maxRaySteps = Math.max(96, level.width + level.height + 16);

  // Ceiling & Floor gradients
  const ceilGrad = ctx.createLinearGradient(0, 0, 0, halfH);
  ceilGrad.addColorStop(0, theme.ceilingTop);
  ceilGrad.addColorStop(1, theme.ceilingBottom);
  ctx.fillStyle = ceilGrad;
  ctx.fillRect(0, 0, width, halfH);

  const floorGrad = ctx.createLinearGradient(0, halfH, 0, height);
  floorGrad.addColorStop(0, theme.floorTop);
  floorGrad.addColorStop(1, theme.floorBottom);
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, halfH, width, halfH);
  const dirX = Math.cos(player.angle);
  const dirY = Math.sin(player.angle);
  const planeX = -dirY * FOV_PLANE;
  const planeY = dirX * FOV_PLANE;

  const zBuffer = new Float32Array(width);

  // Wall & Door DDA Raycasting
  for (let x = 0; x < width; x++) {
    const cameraX = (2 * x) / width - 1;
    const rayDirX = dirX + planeX * cameraX;
    const rayDirY = dirY + planeY * cameraX;

    let mapX = Math.floor(player.x);
    let mapY = Math.floor(player.y);

    const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
    const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);

    let stepX = 1;
    let stepY = 1;
    let sideDistX = 0;
    let sideDistY = 0;

    if (rayDirX < 0) {
      stepX = -1;
      sideDistX = (player.x - mapX) * deltaDistX;
    } else {
      stepX = 1;
      sideDistX = (mapX + 1.0 - player.x) * deltaDistX;
    }

    if (rayDirY < 0) {
      stepY = -1;
      sideDistY = (player.y - mapY) * deltaDistY;
    } else {
      stepY = 1;
      sideDistY = (mapY + 1.0 - player.y) * deltaDistY;
    }

    let hitTile = 1;
    let side = 0;
    let perpWallDist = 12;
    let texX = 0;
    let hit = false;

    for (let step = 0; step < maxRaySteps; step++) {
      if (sideDistX < sideDistY) {
        sideDistX += deltaDistX;
        mapX += stepX;
        side = 0;
      } else {
        sideDistY += deltaDistY;
        mapY += stepY;
        side = 1;
      }

      if (mapX < 0 || mapY < 0 || mapX >= level.width || mapY >= level.height) {
        hitTile = 1;
        perpWallDist = side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY;
        hit = true;
        break;
      }

      const tile = level.grid[mapY][mapX];
      if (tile === TILE_EMPTY) continue;

      if (tile === TILE_DOOR) {
        const door = getDoor(level, mapX, mapY);
        const openAmount = door ? door.openAmount : 0;
        const horizontal = getDoorOrientationHorizontal(level, mapX, mapY);

        if (horizontal) {
          if (Math.abs(rayDirY) > 1e-6) {
            const t = (mapY + 0.5 - player.y) / rayDirY;
            const hitX = player.x + t * rayDirX;
            if (t > 0.05 && hitX >= mapX && hitX < mapX + 1) {
              const u = hitX - mapX;
              if (u >= openAmount) {
                hit = true;
                hitTile = TILE_DOOR;
                side = 1;
                perpWallDist = t;
                texX = Math.floor((u - openAmount) * TEX_SIZE);
                break;
              }
            }
          }
        } else if (Math.abs(rayDirX) > 1e-6) {
          const t = (mapX + 0.5 - player.x) / rayDirX;
          const hitY = player.y + t * rayDirY;
          if (t > 0.05 && hitY >= mapY && hitY < mapY + 1) {
            const u = hitY - mapY;
            if (u >= openAmount) {
              hit = true;
              hitTile = TILE_DOOR;
              side = 0;
              perpWallDist = t;
              texX = Math.floor((u - openAmount) * TEX_SIZE);
              break;
            }
          }
        }
        continue;
      }

      hit = true;
      hitTile = tile;
      perpWallDist = side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY;

      let wallX = side === 0 ? player.y + perpWallDist * rayDirY : player.x + perpWallDist * rayDirX;
      wallX -= Math.floor(wallX);
      texX = Math.floor(wallX * TEX_SIZE);
      if ((side === 0 && rayDirX > 0) || (side === 1 && rayDirY < 0)) {
        texX = TEX_SIZE - texX - 1;
      }
      break;
    }

    if (!hit) {
      zBuffer[x] = 30;
      continue;
    }

    const safeDist = Math.max(0.1, perpWallDist);
    zBuffer[x] = safeDist;

    const lineHeight = Math.floor(height / safeDist);
    const drawStart = Math.floor(-lineHeight / 2 + halfH);
    const wallTex = wallSet[hitTile] ?? wallSet[1];
    const clampedTexX = Math.max(0, Math.min(TEX_SIZE - 1, texX));

    ctx.drawImage(wallTex, clampedTexX, 0, 1, TEX_SIZE, x, drawStart, 1, lineHeight);

    const sideShade = side === 1 ? 0.24 : 0;
    const fogAlpha = Math.min(0.82, sideShade + Math.max(0, (safeDist - 1.5) / 11));
    if (fogAlpha > 0.02) {
      ctx.fillStyle = `rgba(10, 8, 12, ${fogAlpha.toFixed(3)})`;
      ctx.fillRect(x, drawStart, 1, lineHeight);
    }
  }

  // Sprite Rendering (back to front)
  const visibleSprites = level.entities
    .filter((entity) => !entity.collected)
    .map((entity) => ({
      entity,
      distSq: (player.x - entity.x) ** 2 + (player.y - entity.y) ** 2,
    }))
    .sort((a, b) => b.distSq - a.distSq);

  const invDet = 1.0 / (planeX * dirY - dirX * planeY);

  for (const { entity } of visibleSprites) {
    const spriteX = entity.x - player.x;
    const spriteY = entity.y - player.y;

    const transformX = invDet * (dirY * spriteX - dirX * spriteY);
    const transformY = invDet * (-planeY * spriteX + planeX * spriteY);

    if (transformY <= 0.15) continue;

    const spriteScreenX = Math.floor((width / 2) * (1 + transformX / transformY));
    const spriteSize = Math.abs(Math.floor(height / transformY));
    const drawStartY = Math.floor(-spriteSize / 2 + halfH);
    const drawStartX = Math.floor(spriteScreenX - spriteSize / 2);
    const drawEndX = Math.floor(spriteScreenX + spriteSize / 2);

    const tex = getSpriteTexture(entity, textures);
    const fogAlpha = Math.min(0.8, Math.max(0, (transformY - 1.5) / 11));

    const startCol = Math.max(0, drawStartX);
    const endCol = Math.min(width - 1, drawEndX);

    for (let stripe = startCol; stripe <= endCol; stripe++) {
      if (transformY >= zBuffer[stripe]) continue;

      const u = Math.floor(((stripe - drawStartX) * TEX_SIZE) / Math.max(1, spriteSize));
      const clampedU = Math.max(0, Math.min(TEX_SIZE - 1, u));

      ctx.drawImage(tex, clampedU, 0, 1, TEX_SIZE, stripe, drawStartY, 1, spriteSize);

      if (entity.hitFlashTimer > 0) {
        ctx.fillStyle = 'rgba(255, 80, 70, 0.55)';
        ctx.fillRect(stripe, drawStartY, 1, spriteSize);
      } else if (fogAlpha > 0.05) {
        ctx.fillStyle = `rgba(10, 8, 12, ${(fogAlpha * 0.65).toFixed(3)})`;
        ctx.fillRect(stripe, drawStartY, 1, spriteSize);
      }
    }

    // Mini HP bar for damaged living enemies if center column is unoccluded
    if (
      (entity.kind === 'guard' || entity.kind === 'monster') &&
      entity.state !== 'dead' &&
      entity.hp < entity.maxHp &&
      spriteScreenX >= 0 &&
      spriteScreenX < width &&
      transformY < zBuffer[spriteScreenX]
    ) {
      const barW = Math.max(12, Math.min(36, Math.floor(spriteSize * 0.55)));
      const barX = Math.floor(spriteScreenX - barW / 2);
      const barY = Math.max(4, drawStartY - 6);
      ctx.fillStyle = '#1d1414';
      ctx.fillRect(barX, barY, barW, 4);
      ctx.fillStyle = '#e74c3c';
      ctx.fillRect(barX, barY, Math.floor((barW * entity.hp) / entity.maxHp), 4);
    }
  }

  // First-person sword
  drawSword(ctx, width, height, player, state.attackAnimTimer);

  // Subtle screen flash overlay
  if (state.flashTimer > 0) {
    const alpha = Math.min(0.42, state.flashTimer * 1.4);
    if (state.flashColor === 'damage') {
      ctx.fillStyle = `rgba(200, 30, 30, ${alpha.toFixed(3)})`;
    } else if (state.flashColor === 'gold') {
      ctx.fillStyle = `rgba(240, 195, 65, ${alpha.toFixed(3)})`;
    } else {
      ctx.fillStyle = `rgba(65, 200, 110, ${alpha.toFixed(3)})`;
    }
    ctx.fillRect(0, 0, width, height);
  }

  // Minimap
  drawMinimap(ctx, width, state);
}

