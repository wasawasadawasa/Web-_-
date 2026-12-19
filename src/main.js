// src/main.js：ライブ背景タイトル・4ステージ進行＆選択・ビート同期・動的FOVカメラ・ランク評価・メインループ

import * as THREE from "three";
import { CONFIG } from "./config.js";
import { audio } from "./audio.js";
import { LEVELS } from "./levels.js";
import { Stage } from "./stage.js";
import { GimmickManager } from "./gimmicks.js";
import { Player } from "./player.js";
import { EnemyManager } from "./enemy.js";
import { BulletManager } from "./bullet.js";
import { BossCore } from "./boss.js";
import { FXManager } from "./fx.js";

// DOM 参照
const mountEl = document.getElementById("canvas-mount");
const stagePillEl = document.getElementById("stage-pill");
const hpBarEl = document.getElementById("hp-bar");
const dashPillEl = document.getElementById("dash-pill");
const powerBadgeEl = document.getElementById("power-badge");
const progressWrapEl = document.getElementById("progress-wrap");
const stageNameHudEl = document.getElementById("stage-name-hud");
const progressTextEl = document.getElementById("progress-text");
const bpmTextEl = document.getElementById("bpm-text");
const progressFillEl = document.getElementById("progress-fill");
const progressDotEl = document.getElementById("progress-dot");
const bossBarWrapEl = document.getElementById("boss-bar-wrap");
const bossPhaseTextEl = document.getElementById("boss-phase-text");
const bossHpFillEl = document.getElementById("boss-hp-fill");
const scoreTextEl = document.getElementById("score-text");
const comboTextEl = document.getElementById("combo-text");
const volSlider = document.getElementById("vol-slider");
const muteBtn = document.getElementById("mute-btn");
const toastLayerEl = document.getElementById("toast-layer");
const storyBannerEl = document.getElementById("story-banner");

const modalBackdrop = document.getElementById("modal-backdrop");
const modalBadge = document.getElementById("modal-badge");
const modalTitle = document.getElementById("modal-title");
const modalStory = document.getElementById("modal-story");
const stageSelectEl = document.getElementById("stage-select");
const stageButtons = Array.from(document.querySelectorAll(".stage-btn"));
const resultBoxEl = document.getElementById("result-box");
const rankBadgeEl = document.getElementById("rank-badge");
const resultMetricsEl = document.getElementById("result-metrics");
const modalPrimaryBtn = document.getElementById("modal-primary-btn");
const modalSecondaryBtn = document.getElementById("modal-secondary-btn");

// Three.js セットアップ
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CONFIG.CAMERA.BASE_FOV, 16 / 9, 0.1, 120);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
mountEl.appendChild(renderer.domElement);

// ライティング（ビート＆ボスフェーズに連動）
const hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 0.95);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.35);
dirLight.position.set(12, 18, 12);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 1024;
dirLight.shadow.mapSize.height = 1024;
dirLight.shadow.camera.near = 2;
dirLight.shadow.camera.far = 50;
dirLight.shadow.camera.left = -18;
dirLight.shadow.camera.right = 18;
dirLight.shadow.camera.top = 18;
dirLight.shadow.camera.bottom = -8;
dirLight.shadow.bias = -0.0006;
scene.add(dirLight);
scene.add(dirLight.target);

// Z=0 照準リング
const aimGroup = new THREE.Group();
const aimMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
aimGroup.add(
  new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 24), aimMat),
  new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), aimMat)
);
scene.add(aimGroup);

// モジュールインスタンス
const stage = new Stage(scene);
const gimmicks = new GimmickManager(scene);
const fx = new FXManager(scene, toastLayerEl);
const bullets = new BulletManager(scene);
const player = new Player(scene);
const enemies = new EnemyManager(scene);
const boss = new BossCore(scene);

// 状態変数
let gameState = "title"; // "title" | "play" | "pause" | "clear" | "gameover"
let currentStageIdx = 0;
let score = 0;
let combo = 0;
let comboTimer = 0;
let playTime = 0;
let kills = 0;
let hitsTaken = 0;
let globalTime = 0;
let storyTimer = 0;

let activeCheckpoint = { x: 2.5, y: 1.0 };
let camX = 8;
let camY = 6;
let currentFov = CONFIG.CAMERA.BASE_FOV;

// 入力
const input = { left: false, right: false, up: false, down: false, swingHold: false, fireHold: false };
const mouseNdc = new THREE.Vector2(0.2, 0);
const raycaster = new THREE.Raycaster();
const planeZ0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const aimWorld = new THREE.Vector3(6, 4, 0);

function resize() {
  const w = mountEl.clientWidth || 960;
  const h = mountEl.clientHeight || 540;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener("resize", resize);
if (typeof ResizeObserver !== "undefined") {
  new ResizeObserver(() => resize()).observe(mountEl);
}
resize();

function updateAimWorld() {
  raycaster.setFromCamera(mouseNdc, camera);
  raycaster.ray.intersectPlane(planeZ0, aimWorld);
}

function showStoryBanner(text) {
  storyBannerEl.textContent = text;
  storyBannerEl.classList.add("show");
  storyTimer = 3.2;
}

function loadStage(stageIdx, keepCheckpoint = false) {
  currentStageIdx = Math.max(0, Math.min(LEVELS.length - 1, stageIdx));
  const level = LEVELS[currentStageIdx];

  // CSSアクセントカラーをステージテーマと同期
  document.documentElement.style.setProperty("--accent", "#" + level.theme.accent.toString(16).padStart(6, "0"));
  hemiLight.color.setHex(level.theme.lightColor);

  stage.load(level);
  gimmicks.load(level);
  fx.reset();
  bullets.reset();
  enemies.load(level.enemies, currentStageIdx);

  if (level.isBoss && level.bossPos) {
    boss.spawn(level.bossPos);
    // ボスHPバーのリセット遅延をゼロにする
    bossHpFillEl.style.transition = "none";
    bossHpFillEl.style.width = "100%";
    void bossHpFillEl.offsetWidth;
    bossHpFillEl.style.transition = "width 0.08s linear";
  } else {
    boss.clear();
  }

  if (!keepCheckpoint) {
    activeCheckpoint = { x: level.start.x, y: level.start.y };
    score = 0;
    playTime = 0;
    kills = 0;
    hitsTaken = 0;
  }

  combo = 0;
  comboTimer = 0;
  input.left = input.right = input.up = input.down = input.swingHold = input.fireHold = false;
  player.reset(activeCheckpoint.x, activeCheckpoint.y, true);

  camX = Math.max(8, player.x + 2);
  camY = Math.max(4.5, player.y + 2);
  currentFov = CONFIG.CAMERA.BASE_FOV;

  // UI更新
  stagePillEl.textContent = level.code;
  stageNameHudEl.textContent = level.name;
  bpmTextEl.textContent = level.bpm + " BPM";
  progressWrapEl.classList.toggle("hidden", !!level.isBoss);
  bossBarWrapEl.classList.toggle("hidden", !level.isBoss);

  stageButtons.forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.stage) === currentStageIdx);
  });

  audio.setIntensity(1.0);
  updateHUD();
}

function startMission(stageIdx = currentStageIdx, fromCheckpoint = false) {
  audio.unlock();
  loadStage(stageIdx, fromCheckpoint);
  audio.startMusic(LEVELS[currentStageIdx].trackIndex);
  gameState = "play";
  updateModal();
  if (!fromCheckpoint) {
    showStoryBanner(LEVELS[currentStageIdx].story);
  }
}

function computeRank() {
  const level = LEVELS[currentStageIdx];
  let pts = 100;
  pts -= hitsTaken * 18;
  if (playTime > level.parTime) pts -= Math.min(35, (playTime - level.parTime) * 1.2);
  pts += Math.min(20, kills * 2);
  if (pts >= 88) return { rank: "S", grad: "linear-gradient(135deg, #fde047, #f59e0b)" };
  if (pts >= 68) return { rank: "A", grad: "linear-gradient(135deg, #38bdf8, #2563eb)" };
  if (pts >= 45) return { rank: "B", grad: "linear-gradient(135deg, #4ade80, #16a34a)" };
  return { rank: "C", grad: "linear-gradient(135deg, #cbd5e1, #64748b)" };
}

function updateModal() {
  if (gameState === "play") {
    modalBackdrop.classList.remove("visible");
    return;
  }

  const level = LEVELS[currentStageIdx];
  modalBackdrop.classList.add("visible");

  if (gameState === "title") {
    modalBadge.textContent = "SYNTH-SYNC 2.5D CYBER ACTION";
    modalTitle.textContent = "NEON WIRE // CORE-0";
    modalStory.textContent = "コアを奪われたネオン都市。最上層のメインフレーム「CORE-0」まで駆け上がれ。";
    stageSelectEl.classList.remove("hidden");
    resultBoxEl.classList.add("hidden");
    modalPrimaryBtn.textContent = `START ${level.code} (Enter)`;
    modalSecondaryBtn.classList.add("hidden");
  } else if (gameState === "pause") {
    modalBadge.textContent = "PAUSED";
    modalTitle.textContent = level.name;
    modalStory.textContent = "P で再開 ／ R でチェックポイント復帰 ／ 下ボタンでステージ選択へ戻れます。";
    stageSelectEl.classList.add("hidden");
    resultBoxEl.classList.add("hidden");
    modalPrimaryBtn.textContent = "RESUME (P)";
    modalSecondaryBtn.textContent = "TITLE / STAGE SELECT";
    modalSecondaryBtn.classList.remove("hidden");
  } else if (gameState === "clear") {
    const { rank, grad } = computeRank();
    const hasNext = currentStageIdx < LEVELS.length - 1;
    modalBadge.textContent = hasNext ? `${level.code} CLEAR!!` : "ALL STAGES COMPLETE!!";
    modalTitle.textContent = hasNext ? `${level.name} 突破！` : "🏆 CORE-0 撃破！都市解放！";
    modalStory.textContent = hasNext
      ? `次のエリア「${LEVELS[currentStageIdx + 1].name}」へのゲートが開かれた。`
      : "ネオン都市のコアは奪還された。全ステージ S ランクを目指そう！";
    stageSelectEl.classList.add("hidden");
    resultBoxEl.classList.remove("hidden");
    rankBadgeEl.textContent = rank;
    rankBadgeEl.style.background = grad;
    resultMetricsEl.innerHTML =
      `SCORE : <b>${score.toLocaleString()}</b><br>` +
      `TIME  : <b>${playTime.toFixed(1)}s</b> (目安 ${level.parTime}s)<br>` +
      `KILLS : <b>${kills}</b>  /  DAMAGE : <b>${hitsTaken}</b>`;
    modalPrimaryBtn.textContent = hasNext ? `NEXT: ${LEVELS[currentStageIdx + 1].code} (Enter)` : "PLAY AGAIN (Enter)";
    modalSecondaryBtn.textContent = "STAGE SELECT";
    modalSecondaryBtn.classList.remove("hidden");
  } else if (gameState === "gameover") {
    modalBadge.textContent = "SIGNAL LOST";
    modalTitle.textContent = "SYSTEM CRITICAL";
    modalStory.textContent = "チェックポイントから瞬時に再挑戦できます（R キーで即リトライ）。";
    stageSelectEl.classList.add("hidden");
    resultBoxEl.classList.add("hidden");
    modalPrimaryBtn.textContent = "RETRY FROM CHECKPOINT (Enter / R)";
    modalSecondaryBtn.textContent = "STAGE SELECT";
    modalSecondaryBtn.classList.remove("hidden");
  }
}

function updateHUD() {
  let hearts = "";
  for (let i = 0; i < CONFIG.PLAYER.MAX_HP; i++) {
    hearts += `<span class="${i < player.hp ? "heart-on" : "heart-off"}">♥</span>`;
  }
  hpBarEl.innerHTML = hearts;

  const dashReady = player.dashCooldown <= 0;
  dashPillEl.textContent = dashReady ? "⚡ DASH" : `DASH ${player.dashCooldown.toFixed(1)}`;
  dashPillEl.className = "hud-pill " + (dashReady ? "dash-ready" : "dash-cd");

  const powered = player.isPowerShotReady();
  const spdStr = player.getSpeed().toFixed(1);
  powerBadgeEl.textContent = powered ? `⚡ POWER · ${spdStr}u/s` : `NORMAL · ${spdStr}u/s`;
  powerBadgeEl.className = "hud-pill " + (powered ? "power-charged" : "power-normal");

  if (boss.active) {
    const hpPct = Math.max(0, (boss.hp / boss.maxHp) * 100);
    bossHpFillEl.style.width = `${hpPct}%`;
    bossPhaseTextEl.textContent = `PHASE ${boss.phase}`;
  } else if (stage.goalPos) {
    const startX = LEVELS[currentStageIdx].start.x;
    const ratio = Math.max(0, Math.min(1, (player.x - startX) / Math.max(1, stage.goalPos.x - startX)));
    const pct = Math.round(ratio * 100);
    progressTextEl.textContent = `${pct}%`;
    progressFillEl.style.width = `${pct}%`;
    progressDotEl.style.left = `${pct}%`;
  }

  scoreTextEl.textContent = `SCORE ${score.toLocaleString()}`;
  if (combo >= 2) {
    comboTextEl.textContent = `COMBO x${combo}`;
    comboTextEl.className = "combo-hot";
  } else {
    comboTextEl.textContent = `TIME ${playTime.toFixed(1)}s`;
    comboTextEl.className = "";
  }
}

function syncAudioUI() {
  const m = audio.isMuted();
  muteBtn.textContent = m ? "🔇 OFF" : "🔊 ON";
  muteBtn.classList.toggle("muted", m);
  volSlider.value = String(Math.round(audio.getVolume() * 100));
}

function firePlayerShot() {
  if (player.fireCooldown > 0) return;
  const c = player.getCenter();
  const ang = Math.atan2(aimWorld.y - c.y, aimWorld.x - c.x);
  const powered = player.isPowerShotReady();

  bullets.spawnPlayerBullet(c.x + Math.cos(ang) * 0.5, c.y + Math.sin(ang) * 0.5, ang, powered);
  player.fireCooldown = powered ? CONFIG.BULLET.POWER_COOLDOWN : CONFIG.BULLET.FIRE_COOLDOWN;
  player.scaleX = 1.18;
  player.scaleY = 0.86;

  stage.completeTutorial("shoot", fx, callbacks.onScore, audio);

  if (powered) {
    audio.shootPower();
    fx.burst(c.x, c.y, 0, 0xfacc15, 8, 6.5, 0.13);
  } else {
    audio.shootNormal();
  }
}

const callbacks = {
  onScore(pts) {
    score += pts;
  },
  onCombo() {
    combo += 1;
    comboTimer = CONFIG.SCORE.COMBO_TIMEOUT;
    return combo;
  },
  onEnemyKill() {
    kills += 1;
  },
  onPlayerDamaged() {
    hitsTaken += 1;
    combo = 0;
    comboTimer = 0;
  },
  onCheckpoint(x, y) {
    activeCheckpoint = { x, y };
  },
  onAction(actionName) {
    stage.completeTutorial(actionName, fx, callbacks.onScore, audio);
  },
  onHazardHit() {
    if (gameState !== "play") return;
    hitsTaken += 1;
    combo = 0;
    comboTimer = 0;
    player.hp = Math.max(0, player.hp - 1);
    audio.damage();
    fx.addShake(0.32, 0.25);
    if (player.hp > 0) {
      player.reset(activeCheckpoint.x, activeCheckpoint.y, false);
      player.hitTimer = CONFIG.PLAYER.HIT_INVULN_TIME;
      fx.spawnWaveRing(player.x + 0.35, player.y + 0.45, 0x22d3ee, 0.3, 2.0, 0.3);
      fx.showToast("RECOVERED AT CHECKPOINT (-1 HP)", "#fb7185");
    }
  },
  onBossDefeated() {
    score += CONFIG.SCORE.BOSS_CLEAR;
    gameState = "clear";
    audio.clear();
    updateHUD();
    updateModal();
  }
};

// ===== イベント登録（起動時1回のみ） =====
muteBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio.toggleMute();
  syncAudioUI();
  muteBtn.blur();
});
muteBtn.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
});

volSlider.addEventListener("pointerdown", (e) => e.stopPropagation());
volSlider.addEventListener("input", (e) => {
  e.stopPropagation();
  audio.unlock();
  audio.setVolume(Number(volSlider.value) / 100);
  syncAudioUI();
});

stageButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const idx = Number(btn.dataset.stage);
    loadStage(idx, false);
    updateModal();
    btn.blur();
  });
});

modalPrimaryBtn.addEventListener("click", () => {
  audio.setPauseDucking(false);
  if (gameState === "pause") {
    gameState = "play";
    updateModal();
  } else if (gameState === "clear") {
    const nextIdx = currentStageIdx < LEVELS.length - 1 ? currentStageIdx + 1 : 0;
    startMission(nextIdx, false);
  } else if (gameState === "gameover") {
    startMission(currentStageIdx, !LEVELS[currentStageIdx].isBoss);
  } else {
    startMission(currentStageIdx, false);
  }
  modalPrimaryBtn.blur();
});

modalSecondaryBtn.addEventListener("click", () => {
  audio.stopMusic();
  gameState = "title";
  loadStage(currentStageIdx, false);
  updateModal();
  modalSecondaryBtn.blur();
});

renderer.domElement.addEventListener("pointermove", (e) => {
  const rect = renderer.domElement.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  updateAimWorld();
});

renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());

renderer.domElement.addEventListener("pointerdown", (e) => {
  audio.unlock();
  const rect = renderer.domElement.getBoundingClientRect();
  mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  updateAimWorld();

  if (gameState !== "play") return;
  if (e.button === 0) {
    input.swingHold = true;
    player.queueSwingClick();
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    player.tryAttachSwing(stage.anchors, aimWorld, moveDir, fx, callbacks.onAction);
  } else if (e.button === 2) {
    input.fireHold = true;
    firePlayerShot();
  }
});

window.addEventListener("pointerup", (e) => {
  if (e.button === 0) input.swingHold = false;
  if (e.button === 2) input.fireHold = false;
});

window.addEventListener("blur", () => {
  input.left = input.right = input.up = input.down = input.swingHold = input.fireHold = false;
});

window.addEventListener("keydown", (e) => {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
    e.preventDefault();
  }
  audio.unlock();

  if (e.code === "KeyM" && !e.repeat) {
    audio.toggleMute();
    syncAudioUI();
    return;
  }

  if (e.code === "Enter" && !e.repeat) {
    if (gameState === "title") {
      startMission(currentStageIdx, false);
      return;
    }
    if (gameState === "gameover") {
      startMission(currentStageIdx, true);
      return;
    }
    if (gameState === "clear") {
      const nextIdx = currentStageIdx < LEVELS.length - 1 ? currentStageIdx + 1 : 0;
      startMission(nextIdx, false);
      return;
    }
  }

  if (e.code === "KeyP" && !e.repeat) {
    if (gameState === "play") {
      gameState = "pause";
      audio.setPauseDucking(true);
      updateModal();
    } else if (gameState === "pause") {
      gameState = "play";
      audio.setPauseDucking(false);
      updateModal();
    }
    return;
  }

  if (e.code === "KeyR" && !e.repeat && gameState !== "title") {
    // ボス戦または Shift+R はフルリセット、通常ステージの R はチェックポイント即復帰
    const fromCp = !e.shiftKey && !LEVELS[currentStageIdx].isBoss;
    audio.setPauseDucking(false);
    startMission(currentStageIdx, fromCp);
    return;
  }

  if (e.code === "KeyA" || e.code === "ArrowLeft") input.left = true;
  if (e.code === "KeyD" || e.code === "ArrowRight") input.right = true;
  if (e.code === "KeyW" || e.code === "ArrowUp") input.up = true;
  if (e.code === "KeyS" || e.code === "ArrowDown") input.down = true;
  if (e.code === "KeyF" || e.code === "KeyJ") input.fireHold = true;

  if (gameState === "play" && !e.repeat) {
    if (e.code === "Space" || e.code === "KeyW" || e.code === "ArrowUp") {
      player.queueJump();
    }
    if (e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyE") {
      player.tryDash(input, aimWorld, fx, callbacks.onAction);
    }
    if (e.code === "KeyF" || e.code === "KeyJ") {
      firePlayerShot();
    }
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "KeyA" || e.code === "ArrowLeft") input.left = false;
  if (e.code === "KeyD" || e.code === "ArrowRight") input.right = false;
  if (e.code === "KeyW" || e.code === "ArrowUp") input.up = false;
  if (e.code === "KeyS" || e.code === "ArrowDown") input.down = false;
  if (e.code === "KeyF" || e.code === "KeyJ") input.fireHold = false;
});

function updateCamera(dt, beatState) {
  const halfH = Math.tan((currentFov * Math.PI) / 360) * CONFIG.CAMERA.Z_DIST;
  const halfW = halfH * camera.aspect;
  const minX = Math.min(stage.worldW * 0.5, Math.max(7.0, halfW - 0.5));
  const maxX = Math.max(minX, stage.worldW - minX);

  if (gameState === "title") {
    // タイトル画面：ライブ背景を優雅にパンするカメラ
    const span = Math.max(2, maxX - minX);
    camX = minX + (0.5 - 0.5 * Math.cos(globalTime * 0.18)) * span;
    camY = stage.worldH * 0.48 + Math.sin(globalTime * 0.4) * 0.8;
    currentFov = CONFIG.CAMERA.BASE_FOV;
  } else {
    const level = LEVELS[currentStageIdx];
    const targetX = level.isBoss
      ? stage.worldW * 0.5 + (player.x - stage.worldW * 0.5) * 0.25
      : Math.max(
          minX,
          Math.min(
            maxX,
            player.x +
              Math.max(-CONFIG.CAMERA.LOOK_AHEAD_MAX_X, Math.min(CONFIG.CAMERA.LOOK_AHEAD_MAX_X, player.vx * CONFIG.CAMERA.LOOK_AHEAD_X)) +
              player.facing * CONFIG.CAMERA.FACING_OFFSET
          )
        );

    const fallAhead = player.vy < -7 ? CONFIG.CAMERA.LOOK_AHEAD_Y_FALL : 0;
    const targetY = level.isBoss
      ? 6.6 + (player.y - 5.0) * 0.22
      : Math.max(4.4, Math.min(stage.worldH - 2.2, player.y + 1.8 + fallAhead));

    camX += (targetX - camX) * (1 - Math.exp(-CONFIG.CAMERA.SMOOTH_X * dt));
    camY += (targetY - camY) * (1 - Math.exp(-CONFIG.CAMERA.SMOOTH_Y * dt));

    // 速度＆ダッシュに応じたダイナミックFOV拡大（疾走感を大幅増幅）
    const speedExtra = Math.max(0, (player.getSpeed() - 8.5) * 0.65);
    const targetFov = Math.min(
      CONFIG.CAMERA.MAX_FOV,
      CONFIG.CAMERA.BASE_FOV + speedExtra + fx.fovKick + beatState.beatPulse * 0.7
    );
    currentFov += (targetFov - currentFov) * (1 - Math.exp(-9.0 * dt));
  }

  camera.fov = currentFov;
  camera.updateProjectionMatrix();

  const shake = fx.getShakeOffset();
  camera.position.set(camX + shake.x, camY + shake.y, CONFIG.CAMERA.Z_DIST);
  camera.lookAt(camX + shake.x * 0.4, camY - 0.35 + shake.y * 0.4, 0);

  // ライト＆シャドウ追従＋ボスフェーズ3の色温度演出
  dirLight.position.set(camX + 8, camY + 14, 12);
  dirLight.target.position.set(camX, camY - 2, 0);
  if (boss.active && boss.phase === 3) {
    dirLight.intensity = 1.35 + beatState.beatPulse * 0.9;
    dirLight.color.setHex(beatState.barBeat % 2 === 0 ? 0xffffff : 0xfda4af);
  } else {
    dirLight.intensity = 1.25 + beatState.beatPulse * 0.25;
    dirLight.color.setHex(0xffffff);
  }
}

function update(realDt) {
  globalTime += realDt;
  const beatState = audio.getBeatState();

  if (storyTimer > 0) {
    storyTimer -= realDt;
    if (storyTimer <= 0) storyBannerEl.classList.remove("show");
  }

  if (gameState !== "play") {
    fx.update(realDt);
    stage.updateVisuals(globalTime, beatState, null, null, null);
    player.lockedAnchor = null;
    player.syncMesh(globalTime);
    aimGroup.visible = false;
    updateCamera(realDt, beatState);
    return;
  }

  const timeScale = fx.getTimeScale(realDt);
  const dt = realDt * timeScale;

  if (dt <= 0) {
    fx.update(realDt);
    updateCamera(realDt, beatState);
    return;
  }

  playTime += dt;
  if (comboTimer > 0) {
    comboTimer = Math.max(0, comboTimer - dt);
    if (comboTimer <= 0) combo = 0;
  }

  updateAimWorld();
  if (input.fireHold) firePlayerShot();

  gimmicks.update(dt, globalTime, beatState, player, fx, callbacks);
  player.update(dt, input, stage, gimmicks, aimWorld, fx, callbacks);
  bullets.update(dt, stage, player, fx, callbacks);
  enemies.update(dt, player, stage, bullets, fx, callbacks);
  if (boss.active) {
    boss.update(dt, beatState, player, bullets, enemies, fx, callbacks);
  }
  fx.update(realDt);

  updateCamera(realDt, beatState);
  updateAimWorld();

  // 通常ステージのゴール到達判定
  if (!boss.active && stage.goalRect) {
    const gr = stage.goalRect;
    if (
      player.x < gr.x + gr.w &&
      player.x + player.w > gr.x &&
      player.y < gr.y + gr.h &&
      player.y + player.h > gr.y
    ) {
      score += CONFIG.SCORE.STAGE_CLEAR;
      gameState = "clear";
      player.swinging = false;
      player.anchor = null;
      audio.clear();
      fx.spawnConfetti(stage.goalPos.x, stage.goalPos.y);
      updateHUD();
      updateModal();
      return;
    }
  }

  // ゲームオーバー判定
  if (player.hp <= 0) {
    gameState = "gameover";
    player.swinging = false;
    player.anchor = null;
    audio.gameover();
    updateHUD();
    updateModal();
    return;
  }

  // ビジュアル同期
  stage.updateVisuals(globalTime, beatState, player.lockedAnchor, player.anchor, aimWorld);
  player.syncMesh(globalTime);

  aimGroup.visible = true;
  aimGroup.position.set(aimWorld.x, aimWorld.y, 0.18);
  aimGroup.rotation.z = globalTime * 3.2;
  const powered = player.isPowerShotReady();
  aimMat.color.setHex(powered ? 0xfde047 : 0x22d3ee);
  aimGroup.scale.setScalar(powered ? 1.28 : 1.0);

  updateHUD();
}

// 起動初期化
syncAudioUI();
loadStage(0, false);
updateModal();

let lastNow = performance.now();
function loop(now) {
  const realDt = Math.min((now - lastNow) / 1000, CONFIG.MAX_DT);
  lastNow = now;
  update(realDt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
