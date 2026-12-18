// player.js：バナナキャットの移動・2段ジャンプ・ターザンスイング物理・攻撃・GIF同期

const GRAVITY = 1280;
const FALL_GRAVITY_RATE = 1.25;
const MOVE_SPEED = 245;
const JUMP_SPEED = 475;
const MAX_JUMPS = 2;
const MAX_HP = 5;
const HIT_TIME = 1.2;

const SWING_ATTACH_RANGE = 260;
const SWING_MIN_LEN = 52;
const SWING_MAX_LEN = 205;
const SWING_PUMP_ACCEL = 620;
const BANANA_SPEED_THRESHOLD = 190;

const mouse = {
  sx: 420,
  sy: 160,
  worldX: 420,
  worldY: 160,
  leftDown: false,
  rightDown: false
};

const keys = {};

const player = {
  x: 68,
  y: 230,
  w: 30,
  h: 34,
  drawW: 48,
  drawH: 50,
  vx: 0,
  vy: 0,
  facing: 1,
  onGround: false,
  coyoteTimer: 0,
  jumpsLeft: MAX_JUMPS,
  hp: MAX_HP,
  hitTimer: 0,
  aim: 0,
  fireCooldown: 0,
  // スイング関連
  swinging: false,
  anchor: null,
  ropeLen: 120,
  swingBoostTimer: 0,
  whooshCooldown: 0,
  bestAnchor: null,
  // 見た目アニメーション
  squashX: 1,
  squashY: 1,
  rot: 0,
  animId: null
};

function resetPlayer() {
  player.x = 68;
  player.y = 230;
  player.vx = 0;
  player.vy = 0;
  player.facing = 1;
  player.onGround = false;
  player.coyoteTimer = 0;
  player.jumpsLeft = MAX_JUMPS;
  player.hp = MAX_HP;
  player.hitTimer = 0;
  player.aim = 0;
  player.fireCooldown = 0;
  player.swinging = false;
  player.anchor = null;
  player.ropeLen = 120;
  player.swingBoostTimer = 0;
  player.whooshCooldown = 0;
  player.bestAnchor = null;
  player.squashX = 1;
  player.squashY = 1;
  player.rot = 0;

  if (player.animId !== null) {
    Animator.remove(player.animId);
  }
  player.animId = Animator.create("player_banana", "player-sticker");
}

function updateMouseWorld() {
  mouse.worldX = mouse.sx + camera.x;
  mouse.worldY = mouse.sy;
}

function findBestAnchor() {
  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  let best = null;
  let bestScore = Infinity;

  for (const a of SWING_ANCHORS) {
    const dPlayer = dist(pcx, pcy, a.x, a.y);
    if (dPlayer > SWING_ATTACH_RANGE || dPlayer < 26) continue;
    // 基本的にプレイヤーより上〜ほぼ同じ高さの支点を優先
    if (a.y > pcy + 40) continue;

    const dMouse = dist(mouse.worldX, mouse.worldY, a.x, a.y);
    // 前方にある支点とマウスに近い支点を優遇
    const forwardBonus = (a.x >= pcx - 20) ? -32 : 20;
    const scoreVal = dPlayer * 0.7 + dMouse * 0.5 + forwardBonus;
    if (scoreVal < bestScore) {
      bestScore = scoreVal;
      best = a;
    }
  }
  return best;
}

function tryAttachSwing() {
  if (player.swinging) return;
  const anchor = findBestAnchor();
  if (!anchor) return;

  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  player.swinging = true;
  player.anchor = anchor;
  player.ropeLen = clamp(dist(pcx, pcy, anchor.x, anchor.y), SWING_MIN_LEN, SWING_MAX_LEN);
  player.onGround = false;
  player.jumpsLeft = Math.max(player.jumpsLeft, 1);

  // 接続時に進行方向へわずかな初速補助
  if (Math.abs(player.vx) < 120) {
    player.vx += (anchor.x >= pcx ? 1 : -1) * 95;
  }
  player.squashX = 0.85;
  player.squashY = 1.2;
  AudioFX.wireShoot();
  FX.burst(anchor.x, anchor.y, "#ffe033", 8, 130);
}

function releaseSwing(fromJump) {
  if (!player.swinging) return;
  player.swinging = false;
  player.anchor = null;
  player.swingBoostTimer = 0.55;
  player.jumpsLeft = Math.max(player.jumpsLeft, 1);

  // 気持ちよく飛べる上向き＆前方ブースト
  if (fromJump) {
    player.vy = Math.min(player.vy - 130, -340);
  } else {
    player.vy = Math.min(player.vy - 95, -245);
  }
  if (Math.abs(player.vx) > 90) {
    player.vx *= 1.12;
  }
  player.squashX = 0.84;
  player.squashY = 1.22;
  AudioFX.swingWhoosh();
}

function tryPlayerJump() {
  if (player.swinging) {
    releaseSwing(true);
    AudioFX.jump(true);
    FX.burst(player.x + player.w / 2, player.y + player.h, "#ffe033", 7, 120);
    return;
  }

  if (player.onGround || player.coyoteTimer > 0) {
    player.vy = -JUMP_SPEED;
    player.onGround = false;
    player.coyoteTimer = 0;
    player.jumpsLeft = MAX_JUMPS - 1;
    player.squashX = 0.8;
    player.squashY = 1.26;
    AudioFX.jump(false);
    FX.burst(player.x + player.w / 2, player.y + player.h, "#ffffff", 6, 100);
  } else if (player.jumpsLeft > 0) {
    player.vy = -JUMP_SPEED * 0.94;
    player.jumpsLeft -= 1;
    player.squashX = 0.78;
    player.squashY = 1.28;
    AudioFX.jump(true);
    FX.burst(player.x + player.w / 2, player.y + player.h, "#38e8ff", 9, 140);
  }
}

function isBananaPowerReady() {
  const spd = Math.hypot(player.vx, player.vy);
  return (player.swinging || player.swingBoostTimer > 0) && spd >= BANANA_SPEED_THRESHOLD;
}

function tryPlayerFire() {
  if (player.fireCooldown > 0) return;

  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  const isBanana = isBananaPowerReady();

  spawnPlayerBullet(pcx + Math.cos(player.aim) * 14, pcy + Math.sin(player.aim) * 14, player.aim, isBanana);
  player.fireCooldown = isBanana ? 0.28 : 0.16;
  player.squashX = 1.18;
  player.squashY = 0.86;

  if (isBanana) {
    AudioFX.bananaShoot();
    FX.burst(pcx, pcy, "#ffe033", 10, 160);
    FX.addPopup(pcx, player.y - 12, "🍌 SUPER PEEL!!", "#ffe033", 13);
  } else {
    AudioFX.tearShoot();
  }
}

function damagePlayer(knockDir) {
  if (player.hitTimer > 0) return;
  player.hp -= 1;
  player.hitTimer = HIT_TIME;
  player.swinging = false;
  player.anchor = null;
  player.vx = (knockDir || -player.facing) * 210;
  player.vy = -260;
  player.squashX = 1.3;
  player.squashY = 0.75;
  resetCombo();
  AudioFX.damage();
  FX.addShake(7, 0.28);
  FX.addHitstop(0.055);
  FX.burst(player.x + player.w / 2, player.y + player.h / 2, "#ff4fa3", 14, 210);
  FX.addPopup(player.x + player.w / 2, player.y - 10, "ｳﾜｧｧﾝ!!", "#ff4fa3", 15);
}

function updatePlayer(dt) {
  updateMouseWorld();

  if (player.hitTimer > 0) player.hitTimer = Math.max(0, player.hitTimer - dt);
  if (player.fireCooldown > 0) player.fireCooldown = Math.max(0, player.fireCooldown - dt);
  if (player.swingBoostTimer > 0) player.swingBoostTimer = Math.max(0, player.swingBoostTimer - dt);
  if (player.whooshCooldown > 0) player.whooshCooldown = Math.max(0, player.whooshCooldown - dt);
  if (player.coyoteTimer > 0) player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);

  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  player.aim = Math.atan2(mouse.worldY - pcy, mouse.worldX - pcx);

  const moveLeft = !!(keys["ArrowLeft"] || keys["KeyA"]);
  const moveRight = !!(keys["ArrowRight"] || keys["KeyD"]);
  const holdSwing = !!(mouse.leftDown || keys["KeyW"] || keys["ShiftLeft"] || keys["ShiftRight"]);
  const holdFire = !!(mouse.rightDown || keys["Space"]);

  player.bestAnchor = findBestAnchor();

  if (holdSwing && !player.swinging) {
    tryAttachSwing();
  } else if (!holdSwing && player.swinging) {
    releaseSwing(false);
  }

  if (holdFire) {
    tryPlayerFire();
  }

  if (player.swinging && player.anchor) {
    // ターザン・スイング振り子物理
    player.vy += GRAVITY * 0.92 * dt;

    // 支点からプレイヤーへのベクトル
    const curX = player.x + player.w / 2;
    const curY = player.y + player.h / 2;
    const rx = curX - player.anchor.x;
    const ry = curY - player.anchor.y;
    const rLen = Math.hypot(rx, ry) || 1;
    const nx = rx / rLen;
    const ny = ry / rLen;

    // 接線方向（右振り子方向）
    const tx = -ny;
    const ty = nx;

    // 左右入力でブランコを漕ぐ
    if (moveRight) {
      player.vx += (tx >= 0 ? tx : -tx) * SWING_PUMP_ACCEL * dt + 140 * dt;
      player.facing = 1;
    }
    if (moveLeft) {
      player.vx -= (tx >= 0 ? tx : -tx) * SWING_PUMP_ACCEL * dt + 140 * dt;
      player.facing = -1;
    }

    // 少しだけロープを巻き上げて地面擦りを防止
    if (player.ropeLen > 78) {
      player.ropeLen = Math.max(78, player.ropeLen - 26 * dt);
    }

    // 空気抵抗（極小）
    player.vx *= 1 - 0.12 * dt;
    player.vy *= 1 - 0.12 * dt;

    player.x += player.vx * dt;
    resolveMapX(player);
    player.y += player.vy * dt;
    resolveMapY(player);

    // ロープ制約解決
    const ncx = player.x + player.w / 2;
    const ncy = player.y + player.h / 2;
    const dx = ncx - player.anchor.x;
    const dy = ncy - player.anchor.y;
    const curDist = Math.hypot(dx, dy) || 1;

    if (curDist > player.ropeLen) {
      const ux = dx / curDist;
      const uy = dy / curDist;
      player.x = player.anchor.x + ux * player.ropeLen - player.w / 2;
      player.y = player.anchor.y + uy * player.ropeLen - player.h / 2;

      // 外向きの速度成分を打ち消して円弧運動にする
      const radialSpeed = player.vx * ux + player.vy * uy;
      if (radialSpeed > 0) {
        player.vx -= radialSpeed * ux;
        player.vy -= radialSpeed * uy;
      }

      // 制約後に壁めり込みがあれば軽く押し戻す
      resolveMapX(player);
      resolveMapY(player);
    }

    // 回転演出＆風切り音
    player.rot = clamp(-player.vx * 0.0014, -0.5, 0.5);
    if (Math.hypot(player.vx, player.vy) > 310 && player.whooshCooldown <= 0) {
      AudioFX.swingWhoosh();
      player.whooshCooldown = 0.42;
      FX.burst(player.x + player.w / 2, player.y + player.h / 2, "#ffe033", 3, 70);
    }
  } else {
    // 通常の地上・空中移動
    const accel = player.onGround ? 1850 : 1250;
    const targetVx = (moveRight ? MOVE_SPEED : 0) - (moveLeft ? MOVE_SPEED : 0);

    if (moveRight) player.facing = 1;
    if (moveLeft) player.facing = -1;

    if (targetVx !== 0) {
      // スイング直後の高速移動時は速度を殺さない
      if (Math.sign(targetVx) === Math.sign(player.vx) && Math.abs(player.vx) > MOVE_SPEED) {
        player.vx = lerp(player.vx, targetVx, 1.5 * dt);
      } else {
        const diff = targetVx - player.vx;
        const step = accel * dt;
        player.vx += clamp(diff, -step, step);
      }
    } else {
      const drag = player.onGround ? 14 : 2.2;
      player.vx *= Math.max(0, 1 - drag * dt);
      if (Math.abs(player.vx) < 4) player.vx = 0;
    }

    const g = player.vy > 0 ? GRAVITY * FALL_GRAVITY_RATE : GRAVITY;
    player.vy = Math.min(720, player.vy + g * dt);

    player.x += player.vx * dt;
    player.x = clamp(player.x, 0, WORLD_W - player.w);
    resolveMapX(player);

    const wasGround = player.onGround;
    player.y += player.vy * dt;
    if (player.y < 4) {
      player.y = 4;
      if (player.vy < 0) player.vy = 0;
    }
    const landed = resolveMapY(player);
    player.onGround = landed;

    if (landed) {
      player.jumpsLeft = MAX_JUMPS;
      player.coyoteTimer = 0.1;
      if (!wasGround) {
        player.squashX = 1.24;
        player.squashY = 0.78;
      }
    } else if (wasGround) {
      player.coyoteTimer = 0.1;
    }

    player.rot = lerp(player.rot, clamp(player.vx * 0.0005, -0.18, 0.18), 10 * dt);
  }

  // スクワッシュ復元
  player.squashX = lerp(player.squashX, 1, 12 * dt);
  player.squashY = lerp(player.squashY, 1, 12 * dt);
}

function drawPlayer(timeSec) {
  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  const screenX = pcx - camera.x;

  // ターザンワイヤー描画
  if (player.swinging && player.anchor) {
    const ax = player.anchor.x - camera.x;
    const ay = player.anchor.y;
    ctx.save();
    // 外側ライン
    ctx.strokeStyle = "#1e1b4b";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(screenX, pcy);
    ctx.stroke();

    // 内側バナナイエローロープ
    ctx.strokeStyle = isBananaPowerReady() ? "#ff4fa3" : "#ffe033";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(screenX, pcy);
    ctx.stroke();
    ctx.restore();
  }

  // 強化バナナの皮スタンバイオーラ
  if (isBananaPowerReady()) {
    ctx.save();
    ctx.strokeStyle = "#ffe033";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(screenX, pcy, 26 + Math.sin(timeSec * 16) * 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 影（足元の接地感）
  if (player.onGround) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
    ctx.beginPath();
    ctx.ellipse(screenX, player.y + player.h, 16, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // GIFオーバーレイ同期（読み込み失敗時は動くフォールバック）
  const shake = FX.getShakeOffset();
  const hurtFlash = player.hitTimer > 0 && Math.floor(player.hitTimer * 16) % 2 === 0;
  const synced = Animator.sync(player.animId, {
    cameraX: camera.x,
    shakeX: shake.x,
    shakeY: shake.y,
    cx: pcx,
    cy: pcy - 5,
    w: player.drawW,
    h: player.drawH,
    facing: player.facing,
    squashX: player.squashX,
    squashY: player.squashY,
    rot: player.rot,
    alpha: hurtFlash ? 0.55 : 1,
    hurtFlash: hurtFlash,
    zIndex: 8,
    visible: true
  });

  if (!synced) {
    Animator.drawAnimatedFallback(
      ctx,
      "player_banana",
      screenX,
      pcy - 4,
      player.drawW,
      player.drawH,
      player.facing,
      player.rot,
      timeSec
    );
  }
}

function drawAimReticle(timeSec) {
  ctx.save();
  ctx.translate(mouse.sx, mouse.sy);
  const powered = isBananaPowerReady();
  ctx.strokeStyle = powered ? "#ffe033" : "#38e8ff";
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.arc(0, 0, powered ? 13 : 10, 0, Math.PI * 2);
  ctx.stroke();

  ctx.rotate(timeSec * 2.5);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(powered ? 16 : 13, 0);
    ctx.stroke();
  }
  ctx.restore();
}
