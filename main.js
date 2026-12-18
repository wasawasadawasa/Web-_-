// main.js：ゲーム状態管理、HUD、進行度バー、入力イベント、メインループ

let gameState = "title"; // "title" | "play" | "pause" | "clear" | "gameover"
let score = 0;
let bestScore = 0;
let combo = 0;
let comboTimer = 0;
let playTime = 0;
let globalTime = 0;

const muteBtn = document.getElementById("mute-btn");

function syncMuteButton() {
  if (!muteBtn) return;
  const muted = AudioFX.isMuted();
  muteBtn.textContent = muted ? "🔇 SOUND OFF" : "🔊 SOUND ON";
  muteBtn.classList.toggle("muted", muted);
}

if (muteBtn) {
  muteBtn.addEventListener("click", () => {
    AudioFX.toggleMute();
    syncMuteButton();
    muteBtn.blur();
  });
}

function addScore(points) {
  score += points;
  if (score > bestScore) bestScore = score;
}

function registerCombo() {
  combo += 1;
  comboTimer = 2.6;
  return combo;
}

function resetCombo() {
  combo = 0;
  comboTimer = 0;
}

function resetGame() {
  // DOM増殖・メモリリークを完全に防ぐため一括破棄してから再生成
  Animator.clearAll();
  FX.reset();
  resetBullets();
  resetPlayer();
  resetEnemies();
  resetCamera();

  score = 0;
  combo = 0;
  comboTimer = 0;
  playTime = 0;
}

function startGame() {
  AudioFX.unlock();
  resetGame();
  gameState = "play";
}

// 座標変換：レスポンシブ表示されている Canvas のクライアント座標 → 論理座標 (640x360)
function updatePointerCoords(e) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  mouse.sx = clamp(((e.clientX - rect.left) / rect.width) * canvas.width, 0, canvas.width);
  mouse.sy = clamp(((e.clientY - rect.top) / rect.height) * canvas.height, 0, canvas.height);
  updateMouseWorld();
}

canvas.addEventListener("pointermove", (e) => {
  updatePointerCoords(e);
});

canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
});

canvas.addEventListener("pointerdown", (e) => {
  AudioFX.unlock();
  updatePointerCoords(e);

  if (gameState === "title" || gameState === "gameover" || gameState === "clear") {
    if (e.button === 0) {
      startGame();
    }
    return;
  }

  if (gameState !== "play") return;

  if (e.button === 0) {
    mouse.leftDown = true;
    tryAttachSwing();
  } else if (e.button === 2) {
    mouse.rightDown = true;
    tryPlayerFire();
  }
});

window.addEventListener("pointerup", (e) => {
  if (e.button === 0) {
    mouse.leftDown = false;
  } else if (e.button === 2) {
    mouse.rightDown = false;
  }
});

window.addEventListener("blur", () => {
  mouse.leftDown = false;
  mouse.rightDown = false;
  for (const k in keys) keys[k] = false;
});

document.addEventListener("keydown", (e) => {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
    e.preventDefault();
  }
  AudioFX.unlock();
  keys[e.code] = true;

  if (e.code === "KeyM" && !e.repeat) {
    AudioFX.toggleMute();
    syncMuteButton();
    return;
  }

  if (e.code === "Enter" && !e.repeat) {
    if (gameState === "title" || gameState === "gameover" || gameState === "clear") {
      startGame();
      return;
    }
  }

  if (e.code === "KeyP" && !e.repeat) {
    if (gameState === "play") {
      gameState = "pause";
    } else if (gameState === "pause") {
      gameState = "play";
    }
    return;
  }

  if (e.code === "KeyR" && !e.repeat) {
    if (gameState === "play" || gameState === "pause" || gameState === "gameover" || gameState === "clear") {
      startGame();
      return;
    }
  }

  if (gameState === "play" && !e.repeat) {
    if (e.code === "ArrowUp" || e.code === "KeyE") {
      tryPlayerJump();
    }
    if (e.code === "KeyW") {
      // 支点が近くにあればワイヤー接続、なければジャンプとして機能させて操作ストレスを軽減
      if (findBestAnchor()) {
        tryAttachSwing();
      } else {
        tryPlayerJump();
      }
    }
    if (e.code === "Space") {
      tryPlayerFire();
    }
  }
});

document.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

function update(dt) {
  globalTime += dt;

  if (gameState === "clear") {
    FX.update(dt, true);
    return;
  }

  if (gameState !== "play") {
    return;
  }

  // ヒットストップ中は演出のみ更新して物理を止める
  if (FX.consumeHitstop(dt)) {
    FX.update(dt, false);
    return;
  }

  playTime += dt;
  if (comboTimer > 0) {
    comboTimer = Math.max(0, comboTimer - dt);
    if (comboTimer <= 0) combo = 0;
  }

  updatePlayer(dt);
  updateCamera(dt, player);
  updateBullets(dt);
  updateEnemies(dt);
  FX.update(dt, false);

  // ゴール ("G") 到達判定
  if (aabb(player, GOAL_RECT)) {
    const timeBonus = Math.max(0, Math.round((60 - playTime) * 20));
    addScore(1000 + timeBonus);
    gameState = "clear";
    player.swinging = false;
    player.anchor = null;
    AudioFX.clearFanfare();
    FX.spawnConfetti();
    FX.triggerHappyCutin("GOAL!! HAPPY!!");
    return;
  }

  // ゲームオーバー判定
  if (player.hp <= 0) {
    gameState = "gameover";
    player.swinging = false;
    player.anchor = null;
    AudioFX.gameOver();
  }
}

function drawHUD() {
  ctx.save();

  // 上部半透明HUDバー（濃いめにして雲や背景に負けない視認性を確保）
  ctx.fillStyle = "rgba(11, 14, 32, 0.92)";
  ctx.fillRect(0, 0, canvas.width, 34);
  ctx.fillStyle = "rgba(255, 224, 51, 0.7)";
  ctx.fillRect(0, 33, canvas.width, 1.5);

  // 左：HPハート表示
  ctx.font = "bold 14px sans-serif";
  for (let i = 0; i < MAX_HP; i++) {
    const hx = 12 + i * 18;
    ctx.fillStyle = i < player.hp ? "#ff4fa3" : "rgba(255, 255, 255, 0.2)";
    ctx.fillText("♥", hx, 22);
  }

  // バナナ強化弾インジケーター
  const ready = isBananaPowerReady();
  ctx.fillStyle = ready ? "#ffe033" : "rgba(255, 255, 255, 0.14)";
  ctx.beginPath();
  ctx.roundRect(106, 7, 86, 20, 10);
  ctx.fill();
  ctx.fillStyle = ready ? "#1e1b4b" : "#94a3b8";
  ctx.font = "900 10px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(ready ? "🍌 PEEL READY!" : "💧 TEAR SHOT", 149, 21);

  // 中央：スタート〜ゴールのミニ進行度バー
  const barX = 208;
  const barY = 12;
  const barW = 200;
  const barH = 10;
  const progress = clamp((player.x - 40) / (GOAL_RECT.x - 40), 0, 1);

  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 5);
  ctx.fill();

  const progGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  progGrad.addColorStop(0, "#38e8ff");
  progGrad.addColorStop(1, "#ffe033");
  ctx.fillStyle = progGrad;
  ctx.beginPath();
  ctx.roundRect(barX, barY, Math.max(8, barW * progress), barH, 5);
  ctx.fill();

  // バー上の現在位置マーカー＆ゴール旗アイコン
  const markerX = barX + barW * progress;
  ctx.fillStyle = "#ffe033";
  ctx.strokeStyle = "#1e1b4b";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(markerX, barY + barH / 2, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ff4fa3";
  ctx.font = "900 9px monospace";
  ctx.textAlign = "left";
  ctx.fillText("START", barX - 2, barY - 2);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffe033";
  ctx.fillText("GOAL " + Math.round(progress * 100) + "%", barX + barW + 2, barY - 2);

  // 右：スコア＆コンボ
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 13px monospace";
  ctx.fillText("SCORE " + score.toLocaleString(), canvas.width - 12, 16);

  ctx.font = "bold 10px monospace";
  if (combo >= 2) {
    ctx.fillStyle = "#ffe033";
    ctx.fillText("🔥 COMBO x" + combo, canvas.width - 12, 29);
  } else {
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("TIME " + playTime.toFixed(1) + "s", canvas.width - 12, 29);
  }

  ctx.restore();
}

function drawCenterPanel(title, lines, accentColor) {
  ctx.save();
  ctx.fillStyle = "rgba(11, 14, 30, 0.82)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const px = 78;
  const py = 62;
  const pw = canvas.width - 156;
  const ph = 236;

  ctx.fillStyle = "rgba(22, 26, 54, 0.96)";
  ctx.strokeStyle = accentColor || "#ffe033";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.font = "900 26px sans-serif";
  ctx.fillStyle = accentColor || "#ffe033";
  ctx.fillText(title, canvas.width / 2, py + 52);

  lines.forEach((line, idx) => {
    ctx.font = idx === lines.length - 1 ? "900 14px sans-serif" : "bold 13px sans-serif";
    ctx.fillStyle = idx === lines.length - 1 ? "#38e8ff" : "#e2e8f0";
    ctx.fillText(line, canvas.width / 2, py + 94 + idx * 28);
  });
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (gameState === "title") {
    Animator.hideAll();
    drawStage(globalTime, null, null);
    drawCenterPanel(
      "🍌 BANANA CAT SWING!!",
      [
        "猫ミーム軍団をかわして64列の横スクロールを駆け抜けろ！",
        "移動: A/D・←/→　｜　ジャンプ: ↑/E（2段ジャンプ可）",
        "ワイヤー: 左クリック長押し / W / Shift　｜　発射: 右クリック / Space",
        "▶ Enter または 画面クリック でスタート！"
      ],
      "#ffe033"
    );
    return;
  }

  const shake = FX.getShakeOffset();
  ctx.save();
  ctx.translate(shake.x, shake.y);

  drawStage(globalTime, player.bestAnchor, player.anchor);
  drawBullets();
  drawEnemies(globalTime);
  drawPlayer(globalTime);
  FX.drawWorld();

  ctx.restore();

  drawHUD();

  if (gameState === "pause") {
    Animator.hideAll();
    drawCenterPanel(
      "⏸ PAUSE",
      [
        "猫ミームたちも休憩中...",
        "P キーでゲーム再開　／　R キーで最初から",
        "▶ P キーでつづける"
      ],
      "#38e8ff"
    );
  } else if (gameState === "clear") {
    Animator.hideWorldSprites(FX.getHappyAnimId());
    drawCenterPanel(
      "🎉 HAPPY CLEAR!! 🎉",
      [
        "バナナキャットは無事にゴールへ到着した！",
        "SCORE: " + score.toLocaleString() + "　｜　CLEAR TIME: " + playTime.toFixed(1) + "s",
        "BEST SCORE: " + bestScore.toLocaleString(),
        "▶ Enter または クリック でもう一度遊ぶ！"
      ],
      "#4ade80"
    );
    FX.drawOverlay(globalTime, true);
  } else if (gameState === "gameover") {
    Animator.hideAll();
    drawCenterPanel(
      "😭 GAME OVER...",
      [
        "バナナキャットは泣き崩れてしまった...",
        "SCORE: " + score.toLocaleString() + "　｜　到達度: " + Math.round(clamp((player.x - 40) / (GOAL_RECT.x - 40), 0, 1) * 100) + "%",
        "ヒント：スイング中の強化バナナの皮で敵を一掃しよう！",
        "▶ Enter または クリック でリトライ"
      ],
      "#ff4fa3"
    );
  } else {
    FX.drawOverlay(globalTime, false);
    drawAimReticle(globalTime);
  }
}

// 起動初期化
syncMuteButton();
resetGame();

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.033);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
