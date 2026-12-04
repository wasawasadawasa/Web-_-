// 波打ちながら横に進む敵

const WAVE_ENEMY_SIZE = 34;

const waveEnemyImg = new Image();
waveEnemyImg.src = "enemy_float.png";

function createWaveEnemy(x, baseY, vx, amp, freq) {
  return {
    x: x,
    baseY: baseY,
    y: baseY,
    w: WAVE_ENEMY_SIZE,
    h: WAVE_ENEMY_SIZE,
    vx: vx,
    time: 0,
    amp: amp,
    freq: freq
  };
}

let waveEnemies = [];

function resetWaveEnemies() {
  waveEnemies = [];
  waveEnemies.push(createWaveEnemy(140, 140, 110, 40, 3.2));
  waveEnemies.push(createWaveEnemy(480, 180, -130, 35, 4.0));
}

function updateWaveEnemies(dt) {
  for (const enemy of waveEnemies) {
    enemy.x = enemy.x + enemy.vx * dt;
    if (enemy.x < 0) {
      enemy.x = 0;
      enemy.vx = -enemy.vx;
    }
    if (enemy.x + enemy.w > canvas.width) {
      enemy.x = canvas.width - enemy.w;
      enemy.vx = -enemy.vx;
    }
    enemy.time = enemy.time + dt;
    enemy.y = enemy.baseY + Math.sin(enemy.time * enemy.freq) * enemy.amp;
  }
}

function collideWithWaveEnemies() {
  if (player.hitTimer > 0 || player.stompInvuln > 0) {
    return;
  }
  for (const enemy of waveEnemies) {
    if (aabb(player, enemy)) {
      player.hp = player.hp - 1;
      player.hitTimer = HIT_TIME;
      return;
    }
  }
}

function drawWaveEnemies() {
  for (const enemy of waveEnemies) {
    ctx.save();
    const dx = Math.round(enemy.x);
    const dy = Math.round(enemy.y);
    if (waveEnemyImg.complete && waveEnemyImg.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.translate(dx + Math.round(enemy.w / 2), dy + Math.round(enemy.h / 2));
      ctx.scale(enemy.vx < 0 ? -1 : 1, 1);
      ctx.drawImage(waveEnemyImg, -Math.round(enemy.w / 2), -Math.round(enemy.h / 2), enemy.w, enemy.h);
    } else {
      ctx.fillStyle = "#a855f7";
      ctx.fillRect(dx, dy, enemy.w, enemy.h);
    }
    ctx.restore();
  }
}
