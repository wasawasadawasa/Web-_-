// stage.js：課題11-A準拠の64×9横スクロールマップ、カメラ追従、スイング支点、多層パララックス背景

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const TILE = 40;

// 64列 × 9行の横スクロールステージ（どの行も64文字）
// 序盤(0-14): 練習 / 中盤1(15-29): 壁越え＆怒り猫 / 中盤2(30-44): 連続スイング＆説教弾幕 / 終盤(45-63): クライマックス＆ゴール
//          0         1         2         3         4         5         6
//          0123456789012345678901234567890123456789012345678901234567890123
const map = [
  "................................................................",
  "................................................................",
  "................................................................",
  "................................................................",
  "........................###...........###..........###..........",
  ".............###......##...##..................##.......##......",
  "........##.........##........##....###...............##.........",
  "......####........###........###..#####.......###...####.....G..",
  "################################################################"
];

const MAP_ROWS = map.length;
const MAP_COLS = map[0].length;
const WORLD_W = MAP_COLS * TILE;
const WORLD_H = MAP_ROWS * TILE;

// 空中スイング支点（区間ごとに気持ちよく繋がる配置）
const SWING_ANCHORS = [
  // 序盤：最初のワイヤー練習（2個）
  { x: 9.5 * TILE, y: 2.3 * TILE, label: "HOLD!" },
  { x: 14.0 * TILE, y: 2.0 * TILE },
  // 中盤1：壁越え＆怒り猫突破（3個）
  { x: 19.5 * TILE, y: 1.9 * TILE },
  { x: 24.5 * TILE, y: 1.7 * TILE },
  { x: 29.0 * TILE, y: 2.0 * TILE },
  // 中盤2：連続ターザンアスレチック（5個連続）
  { x: 33.2 * TILE, y: 1.8 * TILE },
  { x: 37.0 * TILE, y: 1.6 * TILE },
  { x: 40.8 * TILE, y: 1.8 * TILE },
  { x: 44.5 * TILE, y: 1.7 * TILE },
  // 終盤：クライマックス連続スイング＆ゴールダイブ（4個）
  { x: 48.8 * TILE, y: 1.8 * TILE },
  { x: 53.0 * TILE, y: 1.6 * TILE },
  { x: 57.2 * TILE, y: 1.8 * TILE },
  { x: 60.2 * TILE, y: 2.1 * TILE }
];

// 背景のネットミーム風看板データ
const MEME_SIGNS = [
  { x: 240, y: 185, w: 120, h: 46, bg: "#ff4fa3", fg: "#fff9db", title: "BANANA", sub: "24H CRYING" },
  { x: 620, y: 165, w: 128, h: 48, bg: "#38bdf8", fg: "#0f172a", title: "HUH? CAFE", sub: "OPEN NOW" },
  { x: 1030, y: 175, w: 132, h: 48, bg: "#ffe033", fg: "#1e1b4b", title: "HAPPY CAT", sub: "100% MEME" },
  { x: 1460, y: 160, w: 136, h: 50, bg: "#a855f7", fg: "#ffffff", title: "MEOW ZONE", sub: "SWING ONLY" },
  { x: 1900, y: 170, w: 130, h: 48, bg: "#fb7185", fg: "#fffbeb", title: "GOAL AHEAD", sub: "GO GO GO!!" }
];

// カメラ状態
const camera = {
  x: 0,
  targetX: 0
};

function resetCamera() {
  camera.x = 0;
  camera.targetX = 0;
}

function updateCamera(dt, target) {
  const speedAhead = clamp(target.vx * 0.34, -55, 115);
  const lookAhead = speedAhead + (target.facing > 0 ? 42 : -22);
  camera.targetX = clamp(target.x - canvas.width * 0.34 + lookAhead, 0, WORLD_W - canvas.width);
  const smooth = 1 - Math.exp(-9.0 * dt);
  camera.x = lerp(camera.x, camera.targetX, smooth);
  camera.x = clamp(camera.x, 0, WORLD_W - canvas.width);
}

function getTile(col, row) {
  if (row < 0 || row >= MAP_ROWS || col < 0 || col >= MAP_COLS) {
    return "#";
  }
  return map[row][col];
}

function isSolidTile(col, row) {
  if (row < 0) return false;
  if (row >= MAP_ROWS || col < 0 || col >= MAP_COLS) return true;
  return map[row][col] === "#";
}

function findGoalRect() {
  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      if (map[r][c] === "G") {
        return { x: c * TILE, y: r * TILE, w: TILE, h: TILE };
      }
    }
  }
  return { x: (MAP_COLS - 3) * TILE, y: (MAP_ROWS - 2) * TILE, w: TILE, h: TILE };
}

const GOAL_RECT = findGoalRect();

function resolveMapX(entity) {
  const topRow = Math.floor((entity.y + 2) / TILE);
  const bottomRow = Math.floor((entity.y + entity.h - 2) / TILE);

  if (entity.vx > 0) {
    const rightCol = Math.floor((entity.x + entity.w) / TILE);
    for (let r = topRow; r <= bottomRow; r++) {
      if (isSolidTile(rightCol, r)) {
        entity.x = rightCol * TILE - entity.w;
        entity.vx = 0;
        return true;
      }
    }
  } else if (entity.vx < 0) {
    const leftCol = Math.floor(entity.x / TILE);
    for (let r = topRow; r <= bottomRow; r++) {
      if (isSolidTile(leftCol, r)) {
        entity.x = (leftCol + 1) * TILE;
        entity.vx = 0;
        return true;
      }
    }
  }
  return false;
}

function resolveMapY(entity) {
  const leftCol = Math.floor((entity.x + 3) / TILE);
  const rightCol = Math.floor((entity.x + entity.w - 3) / TILE);
  let landed = false;

  if (entity.vy >= 0) {
    const bottomRow = Math.floor((entity.y + entity.h) / TILE);
    for (let c = leftCol; c <= rightCol; c++) {
      if (isSolidTile(c, bottomRow)) {
        entity.y = bottomRow * TILE - entity.h;
        entity.vy = 0;
        landed = true;
        break;
      }
    }
  } else {
    const topRow = Math.floor(entity.y / TILE);
    for (let c = leftCol; c <= rightCol; c++) {
      if (isSolidTile(c, topRow)) {
        entity.y = (topRow + 1) * TILE;
        entity.vy = 0;
        break;
      }
    }
  }
  return landed;
}

function drawParallaxBackground(timeSec) {
  // 1. ポップな夕暮れ〜サイバー青空グラデーション
  const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, "#1d2b64");
  sky.addColorStop(0.45, "#3b4fa3");
  sky.addColorStop(0.82, "#7f67c4");
  sky.addColorStop(1, "#ff99ac");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 大きな太陽（パララックス極小）
  const sunX = 520 - camera.x * 0.04;
  const sunY = 82;
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 54);
  sunGrad.addColorStop(0, "#fff8b8");
  sunGrad.addColorStop(0.55, "rgba(255, 224, 51, 0.8)");
  sunGrad.addColorStop(1, "rgba(255, 79, 163, 0)");
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 54, 0, Math.PI * 2);
  ctx.fill();

  // 2. ゆっくり流れる雲（パララックス 0.16、HUD下に配置してコントラスト確保）
  ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
  for (let i = 0; i < 10; i++) {
    const base = i * 190 + timeSec * (8 + (i % 3) * 3);
    const cx = ((base - camera.x * 0.16) % (canvas.width + 220) + (canvas.width + 220)) % (canvas.width + 220) - 110;
    const cy = 58 + (i % 4) * 26;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.arc(cx + 18, cy - 6, 22, 0, Math.PI * 2);
    ctx.arc(cx + 38, cy, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. 遠景の都市シルエット（パララックス 0.25）
  const farOffset = camera.x * 0.25;
  ctx.fillStyle = "rgba(24, 24, 62, 0.55)";
  for (let i = 0; i < 24; i++) {
    const bx = i * 95 - (farOffset % 95) - 95;
    const seed = Math.floor(farOffset / 95) + i;
    const bh = 70 + ((seed * 53) & 63);
    const bw = 58 + ((seed * 17) & 23);
    ctx.fillRect(bx, canvas.height - 40 - bh, bw, bh);

    // ビルの窓
    ctx.fillStyle = "rgba(255, 232, 128, 0.28)";
    for (let wy = canvas.height - 40 - bh + 10; wy < canvas.height - 52; wy += 14) {
      for (let wx = bx + 8; wx < bx + bw - 10; wx += 14) {
        if (((wx + wy + seed) % 3) !== 0) {
          ctx.fillRect(wx, wy, 6, 6);
        }
      }
    }
    ctx.fillStyle = "rgba(24, 24, 62, 0.55)";
  }

  // 4. 中景のネットミーム看板（パララックス 0.52）
  for (const sign of MEME_SIGNS) {
    const sx = sign.x - camera.x * 0.52;
    if (sx + sign.w < -20 || sx > canvas.width + 20) continue;

    // 支柱
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(sx + 16, sign.y + sign.h, 6, canvas.height - sign.y);
    ctx.fillRect(sx + sign.w - 22, sign.y + sign.h, 6, canvas.height - sign.y);

    // 看板本体
    ctx.fillStyle = sign.bg;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sx, sign.y, sign.w, sign.h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = sign.fg;
    ctx.textAlign = "center";
    ctx.font = "900 13px sans-serif";
    ctx.fillText(sign.title, sx + sign.w / 2, sign.y + 21);
    ctx.font = "bold 9px monospace";
    ctx.fillText(sign.sub, sx + sign.w / 2, sign.y + 36);
  }
  ctx.textAlign = "left";
}

function drawTileBlock(c, r, sx, sy) {
  const hasTopBlock = isSolidTile(c, r - 1);

  // ブロック本体（温かいクリーム〜レンガ調）
  ctx.fillStyle = hasTopBlock ? "#3d335c" : "#4f4078";
  ctx.fillRect(sx, sy, TILE, TILE);

  // 内側のレンガ模様
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.fillRect(sx + 2, sy + 2, TILE - 4, TILE / 2 - 2);
  ctx.strokeStyle = "rgba(18, 13, 38, 0.45)";
  ctx.lineWidth = 1;
  ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);

  // レンガ目地
  ctx.beginPath();
  ctx.moveTo(sx, sy + TILE / 2);
  ctx.lineTo(sx + TILE, sy + TILE / 2);
  ctx.moveTo(sx + TILE / 2, sy);
  ctx.lineTo(sx + TILE / 2, sy + TILE / 2);
  ctx.moveTo(sx + TILE / 4, sy + TILE / 2);
  ctx.lineTo(sx + TILE / 4, sy + TILE);
  ctx.stroke();

  // 上にブロックがない場合はポップな芝生＆バナナイエロー縁取り
  if (!hasTopBlock) {
    ctx.fillStyle = "#4ade80";
    ctx.fillRect(sx, sy, TILE, 8);
    ctx.fillStyle = "#bbf7d0";
    ctx.fillRect(sx + 2, sy + 1, TILE - 4, 2);
    ctx.fillStyle = "#16a34a";
    ctx.fillRect(sx, sy + 8, TILE, 3);
  }
}

function drawGoal(sx, sy, timeSec) {
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 6);
  const cx = sx + TILE / 2;
  const bottom = sy + TILE;

  // 輝くオーラ
  const aura = ctx.createRadialGradient(cx, sy + 6, 4, cx, sy + 6, 44 + pulse * 8);
  aura.addColorStop(0, "rgba(255, 232, 92, 0.9)");
  aura.addColorStop(0.5, "rgba(255, 79, 163, 0.4)");
  aura.addColorStop(1, "rgba(255, 79, 163, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, sy + 6, 44 + pulse * 8, 0, Math.PI * 2);
  ctx.fill();

  // 台座
  ctx.fillStyle = "#ffe033";
  ctx.fillRect(sx + 4, bottom - 8, TILE - 8, 8);
  ctx.strokeStyle = "#9a6700";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(sx + 4, bottom - 8, TILE - 8, 8);

  // ポール
  ctx.fillStyle = "#fffbeb";
  ctx.fillRect(cx - 2, sy - 46, 5, 80);

  // 先端の星
  ctx.fillStyle = "#ffe033";
  ctx.beginPath();
  ctx.arc(cx + 0.5, sy - 48, 7 + pulse * 1.5, 0, Math.PI * 2);
  ctx.fill();

  // たなびくフラッグ
  const wave = Math.sin(timeSec * 8) * 3;
  ctx.fillStyle = "#ff4fa3";
  ctx.beginPath();
  ctx.moveTo(cx + 3, sy - 42);
  ctx.quadraticCurveTo(cx + 22, sy - 42 + wave, cx + 40, sy - 35 - wave);
  ctx.lineTo(cx + 40, sy - 16 - wave);
  ctx.quadraticCurveTo(cx + 22, sy - 20 + wave, cx + 3, sy - 20);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#ffe033";
  ctx.lineWidth = 2;
  ctx.stroke();

  // GOAL ラベル
  ctx.fillStyle = "#ffe033";
  ctx.font = "900 12px sans-serif";
  ctx.textAlign = "center";
  ctx.strokeStyle = "#1e1b4b";
  ctx.lineWidth = 3;
  ctx.strokeText("GOAL!", cx, sy - 58);
  ctx.fillText("GOAL!", cx, sy - 58);
  ctx.textAlign = "left";
}

function drawSwingAnchors(timeSec, bestAnchor, activeAnchor) {
  for (const a of SWING_ANCHORS) {
    const sx = a.x - camera.x;
    if (sx < -40 || sx > canvas.width + 40) continue;
    const sy = a.y;

    const isActive = activeAnchor === a;
    const isBest = bestAnchor === a;

    // 天井からの細い吊り線
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, sy - 8);
    ctx.stroke();

    // 吸着可能ターゲットリング
    if (isBest || isActive) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(timeSec * (isActive ? 5 : 2.6));
      ctx.strokeStyle = isActive ? "#ffe033" : "#38e8ff";
      ctx.lineWidth = isActive ? 3 : 2.2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, isActive ? 17 : 15 + Math.sin(timeSec * 8) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      if (isBest && !isActive) {
        ctx.fillStyle = "rgba(15, 18, 38, 0.88)";
        ctx.beginPath();
        ctx.roundRect(sx - 23, sy - 31, 46, 13, 5);
        ctx.fill();
        ctx.strokeStyle = "#38e8ff";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "#38e8ff";
        ctx.font = "900 9px monospace";
        ctx.textAlign = "center";
        ctx.fillText("SWING!", sx, sy - 21);
        ctx.textAlign = "left";
      }
    }

    // 支点フック本体（光るバナナリング）
    ctx.fillStyle = isActive ? "#ff4fa3" : "#ffe033";
    ctx.strokeStyle = "#1e1b4b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(sx - 2, sy - 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStage(timeSec, bestAnchor, activeAnchor) {
  drawParallaxBackground(timeSec);

  // 可視範囲のタイルだけ描画
  const startCol = Math.max(0, Math.floor(camera.x / TILE) - 1);
  const endCol = Math.min(MAP_COLS - 1, Math.ceil((camera.x + canvas.width) / TILE) + 1);

  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const ch = map[r][c];
      const sx = Math.round(c * TILE - camera.x);
      const sy = r * TILE;
      if (ch === "#") {
        drawTileBlock(c, r, sx, sy);
      } else if (ch === "G") {
        drawGoal(sx, sy, timeSec);
      }
    }
  }

  drawSwingAnchors(timeSec, bestAnchor, activeAnchor);
}
