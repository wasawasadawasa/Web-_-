// animator.js：GIFオーバーレイ要素の生成・カメラ座標＆スケール同期・破棄・動くフォールバック管理

const Animator = (() => {
  const layer = document.getElementById("gif-layer");
  const canvasEl = document.getElementById("game-canvas");

  const ASSET_PATHS = {
    player_banana: "assets/player_banana.gif",
    enemy_angry: "assets/enemy_angry.gif",
    enemy_huh: "assets/enemy_huh.gif",
    enemy_lecture: "assets/enemy_lecture.gif",
    fx_happy: "assets/fx_happy.gif"
  };

  // 素材ごとのロード状態 ("loading" | "ok" | "fail")
  const assetStatus = {};
  const sprites = new Map();
  let nextId = 1;

  // 事前チェック（読み込み失敗時に自動で動くフォールバックへ切替）
  function preloadAll() {
    Object.keys(ASSET_PATHS).forEach((key) => {
      assetStatus[key] = "loading";
      const probe = new Image();
      probe.onload = () => {
        assetStatus[key] = probe.naturalWidth > 0 ? "ok" : "fail";
      };
      probe.onerror = () => {
        assetStatus[key] = "fail";
      };
      probe.src = ASSET_PATHS[key];
    });
  }

  preloadAll();

  function create(assetKey, extraClass) {
    const id = nextId++;
    const img = document.createElement("img");
    img.className = "gif-sprite" + (extraClass ? " " + extraClass : "");
    img.alt = assetKey;
    img.draggable = false;
    img.style.display = "none";

    const entry = {
      id: id,
      assetKey: assetKey,
      el: img,
      failed: assetStatus[assetKey] === "fail"
    };

    img.onerror = () => {
      entry.failed = true;
      assetStatus[assetKey] = "fail";
      img.style.display = "none";
    };
    img.onload = () => {
      if (img.naturalWidth > 0) {
        entry.failed = false;
        assetStatus[assetKey] = "ok";
      } else {
        entry.failed = true;
      }
    };

    img.src = ASSET_PATHS[assetKey] || "";
    if (layer) {
      layer.appendChild(img);
    }
    sprites.set(id, entry);
    return id;
  }

  function remove(id) {
    const entry = sprites.get(id);
    if (!entry) return;
    if (entry.el && entry.el.parentNode) {
      entry.el.parentNode.removeChild(entry.el);
    }
    sprites.delete(id);
  }

  function clearAll() {
    for (const entry of sprites.values()) {
      if (entry.el && entry.el.parentNode) {
        entry.el.parentNode.removeChild(entry.el);
      }
    }
    sprites.clear();
  }

  function hideAll() {
    for (const entry of sprites.values()) {
      entry.el.style.display = "none";
    }
  }

  function hideWorldSprites(exceptId) {
    for (const entry of sprites.values()) {
      if (entry.id !== exceptId) {
        entry.el.style.display = "none";
      }
    }
  }

  function getScale() {
    const cw = canvasEl.clientWidth || canvasEl.width;
    const ch = canvasEl.clientHeight || canvasEl.height;
    return {
      sx: cw / canvasEl.width,
      sy: ch / canvasEl.height,
      cw: cw,
      ch: ch
    };
  }

  // ワールド座標またはスクリーン座標でGIF要素を同期。
  // 戻り値: true = GIF要素で表示成功, false = フォールバックCanvas描画が必要
  function sync(id, opts) {
    const entry = sprites.get(id);
    if (!entry) return false;
    if (entry.failed || assetStatus[entry.assetKey] === "fail") {
      entry.el.style.display = "none";
      return false;
    }

    const visible = opts.visible !== false;
    if (!visible) {
      entry.el.style.display = "none";
      return true;
    }

    const { sx, sy, cw, ch } = getScale();
    const camX = opts.screenSpace ? 0 : (opts.cameraX || 0);
    const shakeX = opts.screenSpace ? 0 : (opts.shakeX || 0);
    const shakeY = opts.screenSpace ? 0 : (opts.shakeY || 0);
    const screenCx = (opts.cx - camX + shakeX) * sx;
    const screenCy = (opts.cy + shakeY) * sy;
    const drawW = opts.w * sx;
    const drawH = opts.h * sy;

    // 画面外カリング
    if (
      screenCx + drawW < -24 ||
      screenCx - drawW > cw + 24 ||
      screenCy + drawH < -24 ||
      screenCy - drawH > ch + 24
    ) {
      entry.el.style.display = "none";
      return true;
    }

    const facing = opts.facing !== undefined ? opts.facing : 1;
    const squashX = opts.squashX !== undefined ? opts.squashX : 1;
    const squashY = opts.squashY !== undefined ? opts.squashY : 1;
    const rot = opts.rot || 0;
    const alpha = opts.alpha !== undefined ? opts.alpha : 1;

    const el = entry.el;
    el.style.display = "block";
    el.style.width = drawW.toFixed(2) + "px";
    el.style.height = drawH.toFixed(2) + "px";
    el.style.opacity = String(alpha);
    el.style.zIndex = String(opts.zIndex || 5);
    el.style.transform =
      "translate3d(" +
      (screenCx - drawW / 2).toFixed(2) + "px, " +
      (screenCy - drawH / 2).toFixed(2) + "px, 0) " +
      "rotate(" + rot.toFixed(3) + "rad) " +
      "scale(" + (facing * squashX).toFixed(3) + ", " + squashY.toFixed(3) + ")";

    el.classList.toggle("hurt-flash", !!opts.hurtFlash);
    el.classList.toggle("slip-spin", !!opts.slipSpin);
    return true;
  }

  // 読み込み失敗時用：複数フレーム高速切替する動く猫ミームフォールバック描画（静止画にしない）
  function drawAnimatedFallback(ctx, assetKey, cx, cy, w, h, facing, rot, timeSec) {
    const frame = Math.floor(timeSec * 12) % 4;
    const bounce = (frame === 1 || frame === 3) ? -3 : 0;
    const tilt = (frame - 1.5) * 0.06;

    ctx.save();
    ctx.translate(cx, cy + bounce);
    ctx.rotate((rot || 0) + tilt);
    ctx.scale(facing || 1, 1);

    if (assetKey === "player_banana") {
      // バナナ着ぐるみ＋泣き猫アニメ
      ctx.fillStyle = "#ffe033";
      ctx.strokeStyle = "#9a6700";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.38, h * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 猫の顔窓
      ctx.fillStyle = "#f4f6fb";
      ctx.beginPath();
      ctx.arc(0, -h * 0.04, w * 0.24, 0, Math.PI * 2);
      ctx.fill();

      // 涙の噴射アニメ（フレーム切替）
      ctx.fillStyle = "#38e8ff";
      const tearLen = 7 + (frame % 2) * 5;
      ctx.fillRect(-w * 0.16, -2, 4, tearLen);
      ctx.fillRect(w * 0.08, -2, 4, tearLen);

      // 目と口
      ctx.fillStyle = "#1a1a2e";
      ctx.fillRect(-6, -6, 3, 4);
      ctx.fillRect(3, -6, 3, 4);
      ctx.fillStyle = "#ff5c8a";
      ctx.beginPath();
      ctx.arc(0, 3, frame % 2 === 0 ? 4 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (assetKey === "enemy_angry" || assetKey === "enemy_lecture") {
      const shake = (frame % 2 === 0 ? -2 : 2);
      ctx.translate(shake, 0);
      ctx.fillStyle = assetKey === "enemy_angry" ? "#262837" : "#4b5563";
      ctx.beginPath();
      ctx.arc(0, 2, w * 0.36, 0, Math.PI * 2);
      ctx.fill();
      // 三角耳
      ctx.beginPath();
      ctx.moveTo(-w * 0.3, -h * 0.18);
      ctx.lineTo(-w * 0.18, -h * 0.45);
      ctx.lineTo(-w * 0.04, -h * 0.24);
      ctx.moveTo(w * 0.3, -h * 0.18);
      ctx.lineTo(w * 0.18, -h * 0.45);
      ctx.lineTo(w * 0.04, -h * 0.24);
      ctx.fill();
      // 怒り目
      ctx.fillStyle = "#ffe033";
      ctx.fillRect(-8, -4, 5, 4);
      ctx.fillRect(3, -4, 5, 4);
      // 叫ぶ口
      ctx.fillStyle = "#ff3b5c";
      ctx.beginPath();
      ctx.ellipse(0, 7, 6, frame % 2 === 0 ? 5 : 2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (assetKey === "enemy_huh") {
      ctx.fillStyle = "#d9c5a0";
      ctx.beginPath();
      ctx.ellipse(0, 2, w * 0.38, h * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#111";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(frame % 2 === 0 ? "はぁ？" : "HUH?", 0, -h * 0.36);
      ctx.beginPath();
      ctx.arc(-6, -2, 3, 0, Math.PI * 2);
      ctx.arc(6, -2, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (assetKey === "fx_happy") {
      ctx.fillStyle = "#fff1c1";
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ff4fa3";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("HAPPY!!", 0, 4);
    }

    ctx.restore();
  }

  return {
    create,
    remove,
    clearAll,
    hideAll,
    hideWorldSprites,
    sync,
    drawAnimatedFallback,
    getStatus() {
      return Object.assign({}, assetStatus);
    },
    getActiveCount() {
      return sprites.size;
    }
  };
})();
