// bullet.js：プレイヤーの投擲物（涙のしずく / 強化バナナの皮）と敵弾（怒りマーク / ？ / 正論弾）

let playerBullets = [];
let enemyBullets = [];

const LECTURE_WORDS = ["正論", "それ感想", "ちゃんと寝ろ", "論破"];

function resetBullets() {
  playerBullets = [];
  enemyBullets = [];
}

function spawnPlayerBullet(x, y, angle, isBanana) {
  const speed = isBanana ? 460 : 560;
  playerBullets.push({
    x: x,
    y: y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed - (isBanana ? 45 : 0),
    r: isBanana ? 13 : 6,
    type: isBanana ? "banana" : "tear",
    rot: angle,
    life: isBanana ? 1.8 : 1.0,
    pierce: isBanana ? 2 : 0
  });
}

function spawnEnemyBullet(x, y, vx, vy, type) {
  const label =
    type === "huh"
      ? "？"
      : type === "lecture"
      ? LECTURE_WORDS[randInt(0, LECTURE_WORDS.length - 1)]
      : "💢";
  enemyBullets.push({
    x: x,
    y: y,
    vx: vx,
    vy: vy,
    r: type === "lecture" ? 11 : 8,
    type: type,
    label: label,
    life: 2.6
  });
}

function updateBullets(dt) {
  // プレイヤー弾更新
  for (const b of playerBullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.type === "banana") {
      b.vy += 320 * dt;
      b.rot += 15 * dt;
    } else {
      b.rot = Math.atan2(b.vy, b.vx);
    }
    b.life -= dt;

    // ブロック衝突
    const col = Math.floor(b.x / TILE);
    const row = Math.floor(b.y / TILE);
    if (isSolidTile(col, row)) {
      b.life = 0;
      FX.burst(b.x, b.y, b.type === "banana" ? "#ffe033" : "#38e8ff", 5, 110);
    }
  }

  // 敵弾更新
  for (const eb of enemyBullets) {
    eb.x += eb.vx * dt;
    eb.y += eb.vy * dt;
    eb.life -= dt;

    const col = Math.floor(eb.x / TILE);
    const row = Math.floor(eb.y / TILE);
    if (isSolidTile(col, row)) {
      eb.life = 0;
      FX.burst(eb.x, eb.y, "#ff4fa3", 4, 90);
    }
  }

  // プレイヤー弾 × 敵弾 の相殺判定（広めにして気持ちよく打ち消せる）
  for (const pb of playerBullets) {
    if (pb.life <= 0) continue;
    for (const eb of enemyBullets) {
      if (eb.life <= 0) continue;
      if (circleHit(pb.x, pb.y, pb.r + 6, eb.x, eb.y, eb.r + 6)) {
        eb.life = 0;
        if (pb.type === "tear") {
          pb.life = 0;
        }
        addScore(30);
        AudioFX.cancelBullet();
        FX.burst(eb.x, eb.y, "#38e8ff", 7, 130);
        FX.addPopup(eb.x, eb.y - 14, "打ち消し +30", "#38e8ff", 11);
      }
    }
  }

  // 敵弾 × プレイヤー の当たり判定
  if (player.hitTimer <= 0) {
    const hurtBox = {
      x: player.x + 4,
      y: player.y + 4,
      w: player.w - 8,
      h: player.h - 6
    };
    for (const eb of enemyBullets) {
      if (eb.life <= 0) continue;
      if (circleRectHit(eb.x, eb.y, eb.r - 2, hurtBox)) {
        eb.life = 0;
        damagePlayer(eb.x < player.x + player.w / 2 ? 1 : -1);
        break;
      }
    }
  }

  playerBullets = playerBullets.filter((b) => b.life > 0);
  enemyBullets = enemyBullets.filter((b) => b.life > 0);
}

function drawBananaPeel(sx, sy, rot) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(rot);

  // 光彩
  ctx.fillStyle = "rgba(255, 224, 51, 0.35)";
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.fill();

  // デカいバナナの皮本体
  ctx.fillStyle = "#ffe033";
  ctx.strokeStyle = "#854d0e";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-12, 4);
  ctx.quadraticCurveTo(-2, -14, 12, 3);
  ctx.quadraticCurveTo(2, -1, -12, 4);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-8, 7);
  ctx.quadraticCurveTo(0, -10, 8, 8);
  ctx.quadraticCurveTo(0, 2, -8, 7);
  ctx.fill();
  ctx.stroke();

  // ヘタ
  ctx.fillStyle = "#713f12";
  ctx.fillRect(-2, -11, 4, 5);
  ctx.restore();
}

function drawBullets() {
  // プレイヤー弾描画
  for (const b of playerBullets) {
    const sx = b.x - camera.x;
    if (sx < -30 || sx > canvas.width + 30) continue;

    if (b.type === "banana") {
      drawBananaPeel(sx, b.y, b.rot);
    } else {
      ctx.save();
      ctx.translate(sx, b.y);
      ctx.rotate(b.rot);
      ctx.fillStyle = "#38e8ff";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.quadraticCurveTo(-2, -6, -7, 0);
      ctx.quadraticCurveTo(-2, 6, 8, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // 敵弾描画
  for (const eb of enemyBullets) {
    const sx = eb.x - camera.x;
    if (sx < -40 || sx > canvas.width + 40) continue;

    ctx.save();
    if (eb.type === "lecture") {
      // 正論吹き出し弾
      ctx.fillStyle = "#fff1f2";
      ctx.strokeStyle = "#e11d48";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx - 22, eb.y - 10, 44, 20, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#9f1239";
      ctx.font = "900 10px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(eb.label, sx, eb.y + 4);
    } else if (eb.type === "huh") {
      // 「？」弾
      ctx.fillStyle = "#facc15";
      ctx.strokeStyle = "#1e1b4b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, eb.y, eb.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#1e1b4b";
      ctx.font = "900 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("?", sx, eb.y + 4);
    } else {
      // 怒りマーク弾
      ctx.fillStyle = "#ff2a55";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, eb.y, eb.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", sx, eb.y + 4);
    }
    ctx.restore();
  }
}
