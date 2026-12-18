// enemy.js：猫ミーム敵AI（怒る黒猫・はぁ？猫・説教猫）＋バナナの皮スリップ連鎖吹き飛び

let enemies = [];

// ステージ区間ごとの敵配置（序盤控えめ → 中盤1怒り猫 → 中盤2説教弾幕 → 終盤軍団）
const ENEMY_SPAWNS = [
  // 序盤 (0-14列)
  { type: "angry", col: 11.5, row: 7 },
  { type: "huh", col: 13.5, row: 3.4 },

  // 中盤1 (15-29列)
  { type: "angry", col: 17.5, row: 7 },
  { type: "huh", col: 21.5, row: 3.3 },
  { type: "angry", col: 25.0, row: 3.0 },
  { type: "lecture", col: 27.5, row: 7 },

  // 中盤2 (30-44列)：下段の説教弾幕＆空中のはぁ？猫
  { type: "lecture", col: 32.5, row: 7 },
  { type: "huh", col: 35.5, row: 3.2 },
  { type: "angry", col: 37.5, row: 7 },
  { type: "lecture", col: 41.5, row: 7 },
  { type: "huh", col: 43.2, row: 3.0 },

  // 終盤 (45-60列)：クライマックス軍団
  { type: "angry", col: 48.0, row: 7 },
  { type: "huh", col: 51.0, row: 3.2 },
  { type: "lecture", col: 54.0, row: 7 },
  { type: "angry", col: 56.5, row: 7 },
  { type: "huh", col: 58.2, row: 3.6 }
];

function createEnemy(spec) {
  const isHuh = spec.type === "huh";
  const isLecture = spec.type === "lecture";
  const assetKey = isHuh
    ? "enemy_huh"
    : isLecture
    ? "enemy_lecture"
    : "enemy_angry";

  const stickerClass = isHuh
    ? "enemy-huh-sticker"
    : isLecture
    ? "enemy-lecture-sticker"
    : "enemy-angry-sticker";

  const w = 34;
  const h = 34;
  const x = spec.col * TILE;
  const y = spec.row * TILE + (TILE - h);

  return {
    type: spec.type,
    assetKey: assetKey,
    x: x,
    y: y,
    baseY: y,
    w: w,
    h: h,
    drawW: isHuh ? 44 : 46,
    drawH: isHuh ? 44 : 46,
    vx: isHuh ? -78 : isLecture ? -45 : -68,
    vy: 0,
    facing: -1,
    hp: isLecture ? 3 : 2,
    time: Math.random() * 6,
    shootTimer: randRange(1.1, 2.4),
    vibrate: 0,
    hurtFlash: 0,
    // バナナの皮スリップ吹き飛び状態
    slipping: false,
    slipTimer: 0,
    rot: 0,
    spinSpeed: 0,
    alive: true,
    animId: Animator.create(assetKey, stickerClass)
  };
}

function resetEnemies() {
  for (const e of enemies) {
    Animator.remove(e.animId);
  }
  enemies = [];
  for (const spec of ENEMY_SPAWNS) {
    enemies.push(createEnemy(spec));
  }
}

function triggerEnemySlip(enemy, dirSign, chainDepth) {
  if (enemy.slipping) return;
  enemy.slipping = true;
  enemy.slipTimer = 1.15;
  enemy.vx = (dirSign || 1) * 380;
  enemy.vy = -280;
  enemy.spinSpeed = (dirSign || 1) * 20;

  const comboNow = registerCombo();
  const pts = 150 * comboNow;
  addScore(pts);
  AudioFX.bananaSlipHit();
  FX.addShake(5 + Math.min(4, comboNow), 0.16);
  FX.addHitstop(0.045);
  FX.burst(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, "#ffe033", 14, 220);

  const label = chainDepth > 0
    ? "連鎖スリップ x" + comboNow + "!! +" + pts
    : "SLIP!! +" + pts;
  FX.addPopup(enemy.x + enemy.w / 2, enemy.y - 10, label, "#ffe033", chainDepth > 0 ? 15 : 13);

  if (comboNow >= 2) {
    FX.triggerHappyCutin("HAPPY x" + comboNow + "!!");
  }
}

function updateEnemies(dt) {
  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;

  for (const e of enemies) {
    if (!e.alive) continue;
    e.time += dt;
    if (e.hurtFlash > 0) e.hurtFlash = Math.max(0, e.hurtFlash - dt);

    // スリップ吹き飛び中の挙動（他キャラを巻き込んで連鎖コンボ！）
    if (e.slipping) {
      e.slipTimer -= dt;
      e.vy += 820 * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.rot += e.spinSpeed * dt;

      // 他の生きている敵を巻き込むビリヤード連鎖
      for (const other of enemies) {
        if (other === e || !other.alive || other.slipping) continue;
        if (aabb(e, other)) {
          triggerEnemySlip(other, Math.sign(e.vx) || 1, 1);
        }
      }

      if (e.slipTimer <= 0 || e.y > WORLD_H + 80 || e.x < -80 || e.x > WORLD_W + 80) {
        e.alive = false;
        Animator.remove(e.animId);
      }
      continue;
    }

    // 画面から遠すぎる敵はAIを省エネ待機
    const distToPlayer = Math.abs(pcx - (e.x + e.w / 2));
    if (distToPlayer > 540) continue;

    if (e.type === "huh") {
      // 波打ちながら横移動＋照準狙い「？」弾
      e.x += e.vx * dt;
      if (e.x < 40 || e.x > WORLD_W - 80 || resolveMapX(e)) {
        e.vx = -e.vx;
      }
      // 一定範囲内を往復
      if (Math.sin(e.time * 0.7) > 0.99 && Math.random() < 0.05) {
        e.vx = -e.vx;
      }
      e.y = clamp(e.baseY + Math.sin(e.time * 3.1) * 34, 48, WORLD_H - 110);
      e.facing = pcx >= e.x + e.w / 2 ? 1 : -1;

      e.shootTimer -= dt;
      if (e.shootTimer <= 0 && distToPlayer < 350) {
        const ang = Math.atan2(pcy - (e.y + e.h / 2), pcx - (e.x + e.w / 2));
        spawnEnemyBullet(e.x + e.w / 2, e.y + e.h / 2, Math.cos(ang) * 168, Math.sin(ang) * 168, "huh");
        e.shootTimer = randRange(2.3, 3.2);
      }
    } else if (e.type === "angry") {
      // 怒る黒猫：近づくと高速振動しながら突進＋怒り弾
      const chase = distToPlayer < 205;
      if (chase) {
        e.vibrate = 3.2;
        const dir = pcx >= e.x + e.w / 2 ? 1 : -1;
        e.vx = lerp(e.vx, dir * 124, 4.5 * dt);
      } else {
        e.vibrate = 0.8;
        if (Math.abs(e.vx) < 40) e.vx = e.facing * 64;
      }
      e.facing = e.vx >= 0 ? 1 : -1;

      e.vy = Math.min(600, e.vy + GRAVITY * dt);
      const oldVx = e.vx;
      e.x += e.vx * dt;
      if (resolveMapX(e)) {
        e.vx = -oldVx;
      }
      e.y += e.vy * dt;
      resolveMapY(e);

      e.shootTimer -= dt;
      if (chase && e.shootTimer <= 0 && distToPlayer < 240) {
        const ang = Math.atan2(pcy - (e.y + e.h / 2), pcx - (e.x + e.w / 2));
        spawnEnemyBullet(e.x + e.w / 2, e.y + e.h / 2, Math.cos(ang) * 185, Math.sin(ang) * 185, "anger");
        e.shootTimer = randRange(2.1, 2.9);
      }
    } else if (e.type === "lecture") {
      // 説教猫：高速振動しながら正論弾を連射
      e.vibrate = 2.0;
      e.facing = pcx >= e.x + e.w / 2 ? 1 : -1;
      e.vy = Math.min(600, e.vy + GRAVITY * dt);
      const oldVx = e.vx;
      e.x += e.vx * dt;
      if (resolveMapX(e)) {
        e.vx = -oldVx;
      }
      e.y += e.vy * dt;
      resolveMapY(e);

      e.shootTimer -= dt;
      if (e.shootTimer <= 0 && distToPlayer < 360) {
        const ang = Math.atan2(pcy - (e.y + e.h / 2), pcx - (e.x + e.w / 2));
        spawnEnemyBullet(e.x + e.w / 2, e.y + e.h / 2, Math.cos(ang) * 160, Math.sin(ang) * 160, "lecture");
        e.shootTimer = randRange(1.9, 2.7);
      }
    }

    // 同じ地上の敵同士が重なりすぎないようソフト分離（ステッカー枠の接触も防止）
    if (e.type !== "huh") {
      for (const other of enemies) {
        if (other === e || !other.alive || other.slipping || other.type === "huh") continue;
        const dx = e.x - other.x;
        const dy = Math.abs(e.y - other.y);
        if (dy < 28 && Math.abs(dx) < 52) {
          e.x += (dx >= 0 ? 1 : -1) * 58 * dt;
          resolveMapX(e);
        }
      }
    }

    // プレイヤー弾との当たり判定
    for (const pb of playerBullets) {
      if (pb.life <= 0) continue;
      if (circleRectHit(pb.x, pb.y, pb.r, e)) {
        if (pb.type === "banana") {
          triggerEnemySlip(e, Math.sign(pb.vx) || player.facing, 0);
          if (pb.pierce > 0) {
            pb.pierce -= 1;
          } else {
            pb.life = 0;
          }
          break;
        } else {
          pb.life = 0;
          e.hp -= 1;
          e.hurtFlash = 0.14;
          AudioFX.enemyHit();
          FX.burst(pb.x, pb.y, "#38e8ff", 6, 120);
          if (e.hp <= 0) {
            e.alive = false;
            Animator.remove(e.animId);
            const comboNow = registerCombo();
            const pts = 100 * comboNow;
            addScore(pts);
            FX.burst(e.x + e.w / 2, e.y + e.h / 2, "#ff4fa3", 12, 180);
            FX.addPopup(e.x + e.w / 2, e.y - 8, "撃破! +" + pts, "#ffffff", 13);
            if (comboNow >= 3) {
              FX.triggerHappyCutin("COMBO x" + comboNow + "!!");
            }
            break;
          }
        }
      }
    }

    // プレイヤーとの直接接触（上から踏んだら小バウンス撃破／横からはダメージ）
    if (e.alive && !e.slipping && aabb(player, e)) {
      const playerBottomPrev = player.y + player.h - player.vy * dt;
      if (player.vy > 0 && playerBottomPrev <= e.y + e.h * 0.55) {
        // 踏みつけ撃破！
        player.vy = -JUMP_SPEED * 0.72;
        player.jumpsLeft = MAX_JUMPS;
        triggerEnemySlip(e, player.facing, 0);
      } else if (player.hitTimer <= 0) {
        const hurtP = { x: player.x + 6, y: player.y + 6, w: player.w - 12, h: player.h - 10 };
        const hurtE = { x: e.x + 5, y: e.y + 5, w: e.w - 10, h: e.h - 8 };
        if (aabb(hurtP, hurtE)) {
          damagePlayer(pcx >= e.x + e.w / 2 ? 1 : -1);
        }
      }
    }
  }

  enemies = enemies.filter((e) => e.alive);
}

function drawEnemies(timeSec) {
  const shake = FX.getShakeOffset();
  for (const e of enemies) {
    if (!e.alive) continue;
    const ecx = e.x + e.w / 2;
    const ecy = e.y + e.h / 2;
    const sx = ecx - camera.x;

    // 高速振動オフセット
    const vibX = !e.slipping && e.vibrate > 0 ? (Math.sin(timeSec * 55 + e.time) * e.vibrate) : 0;

    // 画面内ならGIF上端よりしっかり上にラベルを表示（被り防止）
    if (sx > -40 && sx < canvas.width + 40 && !e.slipping) {
      const labelY = ecy - e.drawH / 2 - 10;
      if (e.type === "lecture") {
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.beginPath();
        ctx.roundRect(sx - 26, labelY - 10, 52, 14, 4);
        ctx.fill();
        ctx.fillStyle = "#e9d5ff";
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("説教中...", sx, labelY);
        ctx.textAlign = "left";
      } else if (e.type === "huh") {
        ctx.fillStyle = "#ffe033";
        ctx.font = "900 11px sans-serif";
        ctx.textAlign = "center";
        ctx.strokeStyle = "#1e1b4b";
        ctx.lineWidth = 3;
        ctx.strokeText("はぁ？", sx, labelY);
        ctx.fillText("はぁ？", sx, labelY);
        ctx.textAlign = "left";
      }
    }

    const synced = Animator.sync(e.animId, {
      cameraX: camera.x,
      shakeX: shake.x,
      shakeY: shake.y,
      cx: ecx + vibX,
      cy: ecy - 3,
      w: e.drawW,
      h: e.drawH,
      facing: e.facing,
      rot: e.rot,
      hurtFlash: e.hurtFlash > 0,
      slipSpin: e.slipping,
      zIndex: e.slipping ? 9 : 6,
      visible: true
    });

    if (!synced && sx > -60 && sx < canvas.width + 60) {
      Animator.drawAnimatedFallback(
        ctx,
        e.assetKey,
        sx + vibX,
        ecy - 3,
        e.drawW,
        e.drawH,
        e.facing,
        e.rot,
        timeSec
      );
    }
  }
}
