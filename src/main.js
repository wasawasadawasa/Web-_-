// src/main.js：ゲーム状態管理、Three.jsレンダリング、Raycaster Z=0照準、カメラ追従、HUD、メインループ

import * as THREE from "three";
import { CONFIG } from "./config.js";
import { audio } from "./audio.js";
import { Stage, WORLD_W } from "./stage.js";
import { Player } from "./player.js";
import { EnemyManager } from "./enemy.js";
import { BulletManager } from "./bullet.js";
import { FXManager } from "./fx.js";

// DOM 要素参照
const mountEl = document.getElementById("canvas-mount");
const hpBarEl = document.getElementById("hp-bar");
const powerBadgeEl = document.getElementById("power-badge");
const progressTextEl = document.getElementById("progress-text");
const progressFillEl = document.getElementById("progress-fill");
const progressDotEl = document.getElementById("progress-dot");
const scoreTextEl = document.getElementById("score-text");
const comboTextEl = document.getElementById("combo-text");
const muteBtn = document.getElementById("mute-btn");
const toastLayerEl = document.getElementById("toast-layer");

const modalBackdrop = document.getElementById("modal-backdrop");
const modalBadge = document.getElementById("modal-badge");
const modalTitle = document.getElementById("modal-title");
const modalSub = document.getElementById("modal-sub");
const modalStats = document.getElementById("modal-stats");
const modalControls = document.getElementById("modal-controls");
const modalActionBtn = document.getElementById("modal-action-btn");

// Three.js セットアップ
const scene = new THREE.Scene();
scene.background = new THREE.Color(CONFIG.COLORS.BG);
scene.fog = new THREE.Fog(CONFIG.COLORS.FOG, 26, 52);

const camera = new THREE.PerspectiveCamera(CONFIG.CAMERA.FOV, 16 / 9, 0.1, 100);
camera.position.set(8, CONFIG.CAMERA.BASE_Y, CONFIG.CAMERA.Z_DIST);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
mountEl.appendChild(renderer.domElement);

// ライティング（DirectionalLight 影あり ＋ HemisphereLight）
const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.95);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.35);
dirLight.position.set(12, 18, 12);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 1024;
dirLight.shadow.mapSize.height = 1024;
dirLight.shadow.camera.near = 2;
dirLight.shadow.camera.far = 45;
dirLight.shadow.camera.left = -16;
dirLight.shadow.camera.right = 16;
dirLight.shadow.camera.top = 14;
dirLight.shadow.camera.bottom = -6;
dirLight.shadow.bias = -0.0006;
scene.add(dirLight);
scene.add(dirLight.target);

// 3D 照準リング（Z=0 平面上でマウス位置を可視化）
const aimGroup = new THREE.Group();
const aimMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
const aimRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 24), aimMat);
const aimDot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), aimMat);
aimGroup.add(aimRing, aimDot);
aimGroup.position.set(6, 3, 0.15);
scene.add(aimGroup);

// ゲームオブジェクト初期化
const stage = new Stage(scene);
const fx = new FXManager(scene, toastLayerEl);
const bullets = new BulletManager(scene);
const player = new Player(scene);
const enemies = new EnemyManager(scene);

// ゲーム状態
let gameState = "title"; // "title" | "play" | "pause" | "clear" | "gameover"
let score = 0;
let bestScore = 0;
let combo = 0;
let comboTimer = 0;
let playTime = 0;
let globalTime = 0;
let camX = 8;
let camY = CONFIG.CAMERA.BASE_Y;

// 入力状態
const input = {
  left: false,
  right: false,
  swingHold: false,
  fireHold: false
};
const mouseNdc = new THREE.Vector2(0.2, 0);
const raycaster = new THREE.Raycaster();
const planeZ0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const aimWorld = new THREE.Vector3(6, 3, 0);

function resize() {
  const w = mountEl.clientWidth || 960;
  const h = mountEl.clientHeight || 540;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener("resize", resize);
resize();

function updateAimWorld() {
  raycaster.setFromCamera(mouseNdc, camera);
  raycaster.ray.intersectPlane(planeZ0, aimWorld);
}

function updateModal() {
  if (gameState === "play") {
    modalBackdrop.classList.remove("visible");
    return;
  }

  modalBackdrop.classList.add("visible");
  const progress = Math.round(
    Math.max(0, Math.min(1, (player.x - CONFIG.PLAYER.START_X) / (stage.goalPos.x - CONFIG.PLAYER.START_X))) * 100
  );

  if (gameState === "title") {
    modalBadge.textContent = "2.5D THREE.JS TARZAN ACTION";
    modalTitle.textContent = "SWING RUNNER 3D";
    modalTitle.style.color = "#facc15";
    modalSub.textContent = "光るリングへワイヤーを繋ぎ、高速スイング強化弾で敵を吹き飛ばしてゴールゲートへ飛び込め！";
    modalStats.textContent = "";
    modalControls.style.display = "block";
    modalActionBtn.textContent = "START GAME (Enter / Click)";
  } else if (gameState === "pause") {
    modalBadge.textContent = "PAUSED";
    modalTitle.textContent = "一時停止中";
    modalTitle.style.color = "#22d3ee";
    modalSub.textContent = "P キーまたは下のボタンで再開します。R キーで最初からやり直せます。";
    modalStats.textContent = `SCORE ${score.toLocaleString()}  |  到達度 ${progress}%`;
    modalControls.style.display = "none";
    modalActionBtn.textContent = "RESUME (P / Click)";
  } else if (gameState === "clear") {
    modalBadge.textContent = "STAGE CLEAR!!";
    modalTitle.textContent = "🎉 GOAL CLEAR!!";
    modalTitle.style.color = "#4ade80";
    modalSub.textContent = "60列の3Dアスレチックを見事突破しました！";
    modalStats.textContent = `SCORE ${score.toLocaleString()}  |  TIME ${playTime.toFixed(1)}s  |  BEST ${bestScore.toLocaleString()}`;
    modalControls.style.display = "none";
    modalActionBtn.textContent = "PLAY AGAIN (Enter / Click)";
  } else if (gameState === "gameover") {
    modalBadge.textContent = "GAME OVER";
    modalTitle.textContent = "HP が 0 になった...";
    modalTitle.style.color = "#f43f5e";
    modalSub.textContent = "スイング中の高速強化弾で敵を連鎖吹き飛ばしすると安全に進めます！";
    modalStats.textContent = `SCORE ${score.toLocaleString()}  |  到達度 ${progress}%`;
    modalControls.style.display = "none";
    modalActionBtn.textContent = "RETRY (Enter / Click)";
  }
}

function updateHUD() {
  // HP ハート
  let hearts = "";
  for (let i = 0; i < CONFIG.PLAYER.MAX_HP; i++) {
    hearts += `<span class="${i < player.hp ? "heart-on" : "heart-off"}">♥</span>`;
  }
  hpBarEl.innerHTML = hearts;

  // 強化弾ステータス
  const powered = player.isPowerShotReady();
  const spd = player.getSpeed().toFixed(1);
  powerBadgeEl.textContent = powered ? `⚡ POWER SHOT (${spd})` : `NORMAL SHOT (${spd})`;
  powerBadgeEl.className = "hud-pill " + (powered ? "power-charged" : "power-normal");

  // 進行度バー
  const ratio = Math.max(
    0,
    Math.min(1, (player.x - CONFIG.PLAYER.START_X) / (stage.goalPos.x - CONFIG.PLAYER.START_X))
  );
  const pct = Math.round(ratio * 100);
  progressTextEl.textContent = `${pct}%`;
  progressFillEl.style.width = `${pct}%`;
  progressDotEl.style.left = `${pct}%`;

  // スコア＆コンボ
  scoreTextEl.textContent = `SCORE ${score.toLocaleString()}`;
  if (combo >= 2) {
    comboTextEl.textContent = `COMBO x${combo}`;
    comboTextEl.className = "combo-hot";
  } else {
    comboTextEl.textContent = `TIME ${playTime.toFixed(1)}s`;
    comboTextEl.className = "";
  }
}

function syncMuteBtn() {
  const m = audio.isMuted();
  muteBtn.textContent = m ? "🔇 OFF" : "🔊 ON";
  muteBtn.classList.toggle("muted", m);
}

function resetGame() {
  score = 0;
  combo = 0;
  comboTimer = 0;
  playTime = 0;
  input.left = false;
  input.right = false;
  input.swingHold = false;
  input.fireHold = false;

  fx.reset();
  bullets.reset();
  player.reset();
  enemies.reset();

  camX = Math.max(8, player.x + 2);
  camY = CONFIG.CAMERA.BASE_Y;
  updateCameraImmediate();
  updateHUD();
}

function startGame() {
  audio.unlock();
  resetGame();
  gameState = "play";
  updateModal();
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

  if (powered) {
    audio.shootPower();
    fx.burst(c.x, c.y, 0, CONFIG.COLORS.BULLET_POWER, 8, 6.5, 0.13);
    fx.showToast("⚡ POWER SHOT!!", "#facc15");
  } else {
    audio.shootNormal();
  }
}

const callbacks = {
  onScore(pts) {
    score += pts;
    if (score > bestScore) bestScore = score;
  },
  onCombo() {
    combo += 1;
    comboTimer = CONFIG.SCORE.COMBO_TIMEOUT;
    return combo;
  },
  onPlayerDamaged() {
    combo = 0;
    comboTimer = 0;
  }
};

// 入力イベント（起動時に1度だけ登録、増殖ゼロ）
muteBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  e.stopPropagation();
  audio.toggleMute();
  syncMuteBtn();
  muteBtn.blur();
});
muteBtn.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  muteBtn.blur();
});

modalActionBtn.addEventListener("click", () => {
  audio.unlock();
  if (gameState === "pause") {
    gameState = "play";
    updateModal();
  } else {
    startGame();
  }
  modalActionBtn.blur();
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
    player.attachSwing(stage.anchors, aimWorld, fx);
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
  input.left = false;
  input.right = false;
  input.swingHold = false;
  input.fireHold = false;
});

window.addEventListener("keydown", (e) => {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
    e.preventDefault();
  }
  audio.unlock();

  if (e.code === "KeyM" && !e.repeat) {
    audio.toggleMute();
    syncMuteBtn();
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
      updateModal();
    } else if (gameState === "pause") {
      gameState = "play";
      updateModal();
    }
    return;
  }

  if (e.code === "KeyR" && !e.repeat) {
    if (gameState !== "title") {
      startGame();
      return;
    }
  }

  if (e.code === "KeyA" || e.code === "ArrowLeft") input.left = true;
  if (e.code === "KeyD" || e.code === "ArrowRight") input.right = true;
  if (e.code === "ShiftLeft" || e.code === "ShiftRight") input.swingHold = true;
  if (e.code === "KeyJ" || e.code === "KeyF") input.fireHold = true;

  if (gameState === "play" && !e.repeat) {
    if (e.code === "Space" || e.code === "KeyW" || e.code === "ArrowUp") {
      player.queueJump();
    }
    if (e.code === "KeyJ" || e.code === "KeyF") {
      firePlayerShot();
    }
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "KeyA" || e.code === "ArrowLeft") input.left = false;
  if (e.code === "KeyD" || e.code === "ArrowRight") input.right = false;
  if (e.code === "ShiftLeft" || e.code === "ShiftRight") input.swingHold = false;
  if (e.code === "KeyJ" || e.code === "KeyF") input.fireHold = false;
});

function getCameraClampBounds() {
  const halfH = Math.tan((CONFIG.CAMERA.FOV * Math.PI) / 360) * CONFIG.CAMERA.Z_DIST;
  const halfW = halfH * camera.aspect;
  const minX = Math.min(WORLD_W * 0.5, Math.max(7.0, halfW - 0.5));
  const maxX = Math.max(minX, WORLD_W - minX);
  return { minX, maxX };
}

function updateCameraImmediate() {
  const { minX, maxX } = getCameraClampBounds();
  camX = Math.max(minX, Math.min(maxX, camX));
  camera.position.set(camX, camY, CONFIG.CAMERA.Z_DIST);
  camera.lookAt(camX, camY - 0.35, 0);
}

function updateCamera(dt) {
  const { minX, maxX } = getCameraClampBounds();
  const velOffset = Math.max(
    -CONFIG.CAMERA.LOOK_AHEAD_MAX,
    Math.min(CONFIG.CAMERA.LOOK_AHEAD_MAX, player.vx * CONFIG.CAMERA.LOOK_AHEAD_FACTOR)
  );
  const targetX = Math.max(
    minX,
    Math.min(maxX, player.x + velOffset + player.facing * CONFIG.CAMERA.FACING_OFFSET)
  );
  const targetY = Math.max(
    CONFIG.CAMERA.MIN_Y,
    Math.min(CONFIG.CAMERA.MAX_Y, player.y * 0.45 + 3.6)
  );

  camX += (targetX - camX) * (1 - Math.exp(-CONFIG.CAMERA.SMOOTH_X * dt));
  camY += (targetY - camY) * (1 - Math.exp(-CONFIG.CAMERA.SMOOTH_Y * dt));

  const shake = fx.getShakeOffset();
  camera.position.set(camX + shake.x, camY + shake.y, CONFIG.CAMERA.Z_DIST);
  camera.lookAt(camX + shake.x * 0.5, camY - 0.35 + shake.y * 0.5, 0);

  // シャドウカメラをプレイヤー周辺に追従させて常にクッキリした影を維持
  dirLight.position.set(camX + 8, 18, 12);
  dirLight.target.position.set(camX, 2, 0);
}

function update(dt) {
  globalTime += dt;

  if (gameState === "clear") {
    fx.update(dt);
    stage.updateVisuals(globalTime, null, null);
    player.syncMesh(globalTime);
    aimGroup.visible = false;
    return;
  }

  if (gameState !== "play") {
    stage.updateVisuals(globalTime, null, null);
    player.bestAnchor = null;
    player.syncMesh(globalTime);
    aimGroup.visible = false;
    return;
  }

  if (fx.consumeHitstop(dt)) {
    fx.update(dt);
    updateCamera(dt);
    return;
  }

  playTime += dt;
  if (comboTimer > 0) {
    comboTimer = Math.max(0, comboTimer - dt);
    if (comboTimer <= 0) combo = 0;
  }

  updateAimWorld();
  if (input.fireHold) {
    firePlayerShot();
  }

  player.update(dt, input, stage, aimWorld, fx, callbacks.onPlayerDamaged);
  bullets.update(dt, stage, player, fx, callbacks);
  enemies.update(dt, player, stage, bullets, fx, callbacks);
  fx.update(dt);

  updateCamera(dt);
  updateAimWorld();

  // ゴール到達判定
  const gr = stage.goalRect;
  if (
    player.x < gr.x + gr.w &&
    player.x + player.w > gr.x &&
    player.y < gr.y + gr.h &&
    player.y + player.h > gr.y
  ) {
    const timeBonus = Math.max(0, Math.round((60 - playTime) * 15));
    callbacks.onScore(CONFIG.SCORE.GOAL_CLEAR + timeBonus);
    gameState = "clear";
    player.swinging = false;
    player.anchor = null;
    audio.clear();
    fx.spawnGoalConfetti(stage.goalPos.x, stage.goalPos.y);
    updateHUD();
    updateModal();
    return;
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

  // 3D 視覚同期
  stage.updateVisuals(globalTime, player.bestAnchor, player.anchor);
  player.syncMesh(globalTime);

  aimGroup.visible = true;
  aimGroup.position.set(aimWorld.x, aimWorld.y, 0.18);
  aimGroup.rotation.z = globalTime * 3.0;
  const powered = player.isPowerShotReady();
  aimMat.color.setHex(powered ? 0xfde047 : 0x22d3ee);
  aimGroup.scale.setScalar(powered ? 1.25 : 1.0);

  updateHUD();
}

// 初期状態セット
syncMuteBtn();
resetGame();
updateModal();

let lastNow = performance.now();
function loop(now) {
  const dt = Math.min((now - lastNow) / 1000, CONFIG.MAX_DT);
  lastNow = now;
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
