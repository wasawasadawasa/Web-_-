// fx.js：パーティクル、ヒットストップ、画面揺れ、ポップアップ文字、ハッピー猫カットイン、紙吹雪

const FX = (() => {
  let particles = [];
  let popups = [];
  let confetti = [];
  let shakeTimer = 0;
  let shakeMag = 0;
  let hitstopTimer = 0;

  let happyTimer = 0;
  let happyText = "";
  let happyAnimId = null;

  function reset() {
    particles = [];
    popups = [];
    confetti = [];
    shakeTimer = 0;
    shakeMag = 0;
    hitstopTimer = 0;
    happyTimer = 0;
    happyText = "";
    if (happyAnimId !== null) {
      Animator.remove(happyAnimId);
      happyAnimId = null;
    }
    happyAnimId = Animator.create("fx_happy", "happy-cutin");
  }

  function addShake(mag, dur) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTimer = Math.max(shakeTimer, dur);
  }

  function addHitstop(dur) {
    hitstopTimer = Math.max(hitstopTimer, dur);
  }

  function consumeHitstop(dt) {
    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - dt);
      return true;
    }
    return false;
  }

  function getShakeOffset() {
    if (shakeTimer <= 0) return { x: 0, y: 0 };
    return {
      x: (Math.random() - 0.5) * 2 * shakeMag,
      y: (Math.random() - 0.5) * 2 * shakeMag
    };
  }

  function burst(x, y, color, count, speedMax) {
    const n = count || 10;
    const sp = speedMax || 180;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randRange(sp * 0.25, sp);
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: randRange(3, 6.5),
        color: color,
        life: randRange(0.28, 0.62),
        maxLife: 0.62,
        gravity: 420
      });
    }
  }

  function addPopup(x, y, text, color, size) {
    popups.push({
      x: x,
      y: y,
      vy: -58,
      text: text,
      color: color || "#ffe033",
      size: size || 14,
      life: 0.85,
      maxLife: 0.85
    });
  }

  function triggerHappyCutin(label) {
    happyTimer = 1.65;
    happyText = label || "HAPPY HAPPY!!";
    AudioFX.happyCat();
  }

  function spawnConfetti() {
    confetti = [];
    const colors = ["#ffe033", "#ff4fa3", "#38e8ff", "#4ade80", "#ffffff", "#fb923c"];
    for (let i = 0; i < 65; i++) {
      confetti.push({
        x: Math.random() * canvas.width,
        y: randRange(-canvas.height, 0),
        vx: randRange(-40, 40),
        vy: randRange(70, 150),
        rot: randRange(0, Math.PI * 2),
        vrot: randRange(-6, 6),
        w: randRange(5, 10),
        h: randRange(4, 7),
        color: colors[i % colors.length]
      });
    }
  }

  function update(dt, isClear) {
    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - dt);
      if (shakeTimer <= 0) shakeMag = 0;
    }

    if (happyTimer > 0) {
      happyTimer = Math.max(0, happyTimer - dt);
    }

    for (const p of particles) {
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    particles = particles.filter((p) => p.life > 0);

    for (const pop of popups) {
      pop.y += pop.vy * dt;
      pop.life -= dt;
    }
    popups = popups.filter((pop) => pop.life > 0);

    if (isClear) {
      for (const c of confetti) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.vrot * dt;
        if (c.y > canvas.height + 16) {
          c.y = -12;
          c.x = Math.random() * canvas.width;
        }
      }
    }
  }

  function drawWorld() {
    ctx.save();
    for (const p of particles) {
      const sx = p.x - camera.x;
      if (sx < -20 || sx > canvas.width + 20) continue;
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(sx - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }

    ctx.textAlign = "center";
    for (const pop of popups) {
      const sx = pop.x - camera.x;
      if (sx < -80 || sx > canvas.width + 80) continue;
      const t = 1 - pop.life / pop.maxLife;
      const scale = t < 0.2 ? easeOutBack(t / 0.2) : 1;
      ctx.save();
      ctx.translate(sx, pop.y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = clamp(pop.life / 0.35, 0, 1);
      ctx.font = "900 " + pop.size + "px sans-serif";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0b0d1f";
      ctx.lineWidth = 4.8;
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawOverlay(timeSec, isClear) {
    // 紙吹雪（クリア時）
    if (isClear) {
      ctx.save();
      for (const c of confetti) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }
      ctx.restore();
    }

    // ハッピー猫カットイン（コンボ時またはクリア時）
    const showHappy = happyTimer > 0 || isClear;
    if (showHappy) {
      const slideIn = isClear ? 1 : easeOutBack(clamp((1.65 - happyTimer) / 0.25, 0, 1));
      const cx = canvas.width - 56 + (1 - slideIn) * 90;
      const cy = canvas.height - 62;
      const bounce = Math.sin(timeSec * 18) * 3;

      const synced = Animator.sync(happyAnimId, {
        screenSpace: true,
        cx: cx,
        cy: cy + bounce,
        w: 72,
        h: 72,
        zIndex: 12,
        visible: true
      });
      if (!synced) {
        Animator.drawAnimatedFallback(ctx, "fx_happy", cx, cy + bounce, 68, 68, 1, 0, timeSec);
      }

      // カットインラベル
      ctx.save();
      ctx.textAlign = "center";
      ctx.font = "900 12px sans-serif";
      ctx.strokeStyle = "#1e1b4b";
      ctx.lineWidth = 3;
      const msg = isClear ? "HAPPY CLEAR!!" : happyText;
      ctx.strokeText(msg, cx, cy - 42);
      ctx.fillStyle = "#ffe033";
      ctx.fillText(msg, cx, cy - 42);
      ctx.restore();
    } else if (happyAnimId !== null) {
      Animator.sync(happyAnimId, { visible: false });
    }
  }

  return {
    reset,
    addShake,
    addHitstop,
    consumeHitstop,
    getShakeOffset,
    getHappyAnimId() {
      return happyAnimId;
    },
    burst,
    addPopup,
    triggerHappyCutin,
    spawnConfetti,
    update,
    drawWorld,
    drawOverlay
  };
})();
