// 波打ちながら横に進む敵

const WAVE_ENEMY_SIZE = 28;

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
    ctx.fillStyle = "#a855f7";
    ctx.beginPath();
    ctx.arc(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, enemy.w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(enemy.x + 7, enemy.y + 9, 4, 5);
    ctx.fillRect(enemy.x + 17, enemy.y + 9, 4, 5);
    ctx.restore();
  }
}
