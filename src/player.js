// src/player.js：プレイヤー物理、コヨーテタイム、ジャンプバッファ、2段ジャンプ、ターザン・スイング

import * as THREE from "three";
import { CONFIG } from "./config.js";
import { audio } from "./audio.js";

export class Player {
  constructor(scene) {
    this.scene = scene;
    this.w = CONFIG.PLAYER.WIDTH;
    this.h = CONFIG.PLAYER.HEIGHT;

    this.x = CONFIG.PLAYER.START_X;
    this.y = CONFIG.PLAYER.START_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;

    this.onGround = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpsLeft = CONFIG.PLAYER.MAX_JUMPS;

    this.hp = CONFIG.PLAYER.MAX_HP;
    this.hitTimer = 0;
    this.fireCooldown = 0;

    // ターザン・スイング状態
    this.swinging = false;
    this.anchor = null;
    this.bestAnchor = null;
    this.ropeLen = 4.0;
    this.releaseGraceTimer = 0;

    // Squash & Stretch
    this.scaleX = 1;
    this.scaleY = 1;
    this.visualRotZ = 0;

    this.buildMesh();
    this.buildWireMesh();
  }

  buildMesh() {
    this.root = new THREE.Group();

    // 黄色い縦長カプセル／ボックス（バナナキャット枠）
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: CONFIG.COLORS.PLAYER_NORMAL,
      emissive: CONFIG.COLORS.PLAYER_NORMAL,
      emissiveIntensity: 0.12,
      roughness: 0.35,
      metalness: 0.1
    });
    const bodyGeo = new THREE.CapsuleGeometry(0.29, 0.34, 8, 16);
    this.bodyMesh = new THREE.Mesh(bodyGeo, this.bodyMat);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.root.add(this.bodyMesh);

    // 頭頂部の小さなバナナヘタ
    const tipMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.7 })
    );
    tipMesh.position.set(0, 0.48, 0);
    this.root.add(tipMesh);

    // 顔の白い目ボックス（+X 方向が正面）
    const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });

    const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.14), eyeWhiteMat);
    leftEye.position.set(0.24, 0.12, 0.12);
    this.root.add(leftEye);

    const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.14), eyeWhiteMat);
    rightEye.position.set(0.24, 0.12, -0.12);
    this.root.add(rightEye);

    const leftPupil = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.06), pupilMat);
    leftPupil.position.set(0.29, 0.12, 0.12);
    this.root.add(leftPupil);

    const rightPupil = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.06), pupilMat);
    rightPupil.position.set(0.29, 0.12, -0.12);
    this.root.add(rightPupil);

    // 強化速度オーラリング
    this.powerAura = new THREE.Mesh(
      new THREE.TorusGeometry(0.6, 0.045, 8, 24),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.9
      })
    );
    this.powerAura.visible = false;
    this.root.add(this.powerAura);

    this.scene.add(this.root);
  }

  buildWireMesh() {
    this.wireMat = new THREE.MeshStandardMaterial({
      color: CONFIG.COLORS.WIRE_NORMAL,
      emissive: CONFIG.COLORS.WIRE_NORMAL,
      emissiveIntensity: 0.65,
      roughness: 0.25
    });
    this.wireMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8), this.wireMat);
    this.wireMesh.visible = false;
    this.scene.add(this.wireMesh);

    // 吸着候補があるときの薄いガイドライン（今クリックすれば繋がる直感的な視覚フィードバック）
    this.guideMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.26
    });
    this.guideMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 6), this.guideMat);
    this.guideMesh.visible = false;
    this.scene.add(this.guideMesh);
  }

  reset() {
    this.x = CONFIG.PLAYER.START_X;
    this.y = CONFIG.PLAYER.START_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.onGround = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpsLeft = CONFIG.PLAYER.MAX_JUMPS;
    this.hp = CONFIG.PLAYER.MAX_HP;
    this.hitTimer = 0;
    this.fireCooldown = 0;
    this.swinging = false;
    this.anchor = null;
    this.bestAnchor = null;
    this.ropeLen = 4.0;
    this.releaseGraceTimer = 0;
    this.scaleX = 1;
    this.scaleY = 1;
    this.visualRotZ = 0;
    this.root.visible = true;
    this.wireMesh.visible = false;
    this.guideMesh.visible = false;
    this.syncMesh(0);
  }

  getCenter() {
    return { x: this.x + this.w * 0.5, y: this.y + this.h * 0.5 };
  }

  getSpeed() {
    return Math.hypot(this.vx, this.vy);
  }

  isPowerShotReady() {
    return this.getSpeed() >= CONFIG.BULLET.POWER_SPEED_THRESHOLD || this.releaseGraceTimer > 0;
  }

  queueJump() {
    this.jumpBufferTimer = CONFIG.PLAYER.JUMP_BUFFER_TIME;
  }

  findBestAnchor(anchors, aimWorld) {
    const c = this.getCenter();
    let best = null;
    let bestScore = Infinity;

    for (const a of anchors) {
      const dPlayer = Math.hypot(a.x - c.x, a.y - c.y);
      if (dPlayer > CONFIG.SWING.ATTACH_RANGE || dPlayer < 0.8) continue;
      // プレイヤーより下にありすぎる支点は避ける
      if (a.y < c.y - 1.2) continue;

      const dMouse = Math.hypot(a.x - aimWorld.x, a.y - aimWorld.y);
      // 進行方向寄り＆マウスに近い支点を優先
      const dirBonus = (a.x - c.x) * this.facing >= -0.5 ? -1.4 : 1.0;
      const score = dPlayer * 0.55 + dMouse * 0.55 + dirBonus;
      if (score < bestScore) {
        bestScore = score;
        best = a;
      }
    }
    return best;
  }

  attachSwing(anchors, aimWorld, fx) {
    if (this.swinging) return false;
    const anchor = this.findBestAnchor(anchors, aimWorld);
    if (!anchor) return false;

    const c = this.getCenter();
    const d = Math.hypot(c.x - anchor.x, c.y - anchor.y);
    this.swinging = true;
    this.anchor = anchor;
    this.ropeLen = Math.max(CONFIG.SWING.MIN_ROPE_LEN, Math.min(CONFIG.SWING.MAX_ROPE_LEN, d));
    this.onGround = false;
    this.jumpsLeft = Math.max(this.jumpsLeft, 1);

    // 静止状態から繋いでも気持ちよく振れ始める初速補助
    if (Math.abs(this.vx) < 3.5) {
      this.vx += (anchor.x >= c.x ? 1 : -1) * 3.4;
    }
    this.scaleX = 0.84;
    this.scaleY = 1.2;
    audio.wireAttach();
    fx.burst(anchor.x, anchor.y, 0, CONFIG.COLORS.ANCHOR_ACTIVE, 8, 6.0, 0.12);
    return true;
  }

  releaseSwing(fromJump = false) {
    if (!this.swinging) return;
    this.swinging = false;
    this.anchor = null;

    // 速度ベクトルを維持しつつ上向き補正 (+2.2) で気持ちよく宙へ飛び出す
    this.vy += CONFIG.SWING.RELEASE_VY_BOOST + (fromJump ? 3.2 : 0);
    this.vx *= CONFIG.SWING.RELEASE_VX_MULT;
    this.jumpsLeft = Math.max(this.jumpsLeft, 1);

    if (this.getSpeed() >= CONFIG.BULLET.POWER_SPEED_THRESHOLD * 0.85) {
      this.releaseGraceTimer = CONFIG.SWING.RELEASE_POWER_GRACE;
    }

    this.scaleX = 0.82;
    this.scaleY = 1.24;
    audio.wireRelease();
  }

  executeJump(fx) {
    if (this.swinging) {
      this.releaseSwing(true);
      this.jumpBufferTimer = 0;
      audio.jump(true);
      fx.burst(this.x + this.w * 0.5, this.y, 0, 0xfacc15, 7, 5.5, 0.12);
      return true;
    }

    // 1段目ジャンプ（地上またはコヨーテタイム内）
    if (this.onGround || this.coyoteTimer > 0) {
      this.vy = CONFIG.PLAYER.JUMP_SPEED;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.jumpsLeft = CONFIG.PLAYER.MAX_JUMPS - 1;
      this.scaleX = 0.78;
      this.scaleY = 1.28;
      audio.jump(false);
      fx.burst(this.x + this.w * 0.5, this.y, 0, 0xffffff, 6, 4.5, 0.11);
      return true;
    }

    // 2段目ジャンプ
    if (this.jumpsLeft > 0) {
      this.vy = CONFIG.PLAYER.DOUBLE_JUMP_SPEED;
      this.jumpsLeft -= 1;
      this.jumpBufferTimer = 0;
      this.scaleX = 0.76;
      this.scaleY = 1.3;
      audio.jump(true);
      fx.burst(this.x + this.w * 0.5, this.y, 0, 0x38bdf8, 9, 5.5, 0.12);
      return true;
    }

    return false;
  }

  takeDamage(knockDir, fx, onDamaged) {
    if (this.hitTimer > 0) return false;
    this.hp = Math.max(0, this.hp - 1);
    this.hitTimer = CONFIG.PLAYER.HIT_INVULN_TIME;
    this.swinging = false;
    this.anchor = null;
    this.vx = (knockDir || -this.facing) * 6.5;
    this.vy = 6.8;
    this.scaleX = 1.32;
    this.scaleY = 0.72;
    audio.damage();
    fx.addShake(0.32, 0.25);
    fx.addHitstop(0.05);
    fx.burst(this.x + this.w * 0.5, this.y + this.h * 0.5, 0, 0xf43f5e, 14, 8.0, 0.15);
    if (onDamaged) onDamaged();
    return true;
  }

  update(dt, input, stage, aimWorld, fx, onFallDamage) {
    if (this.hitTimer > 0) this.hitTimer = Math.max(0, this.hitTimer - dt);
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.releaseGraceTimer > 0) this.releaseGraceTimer = Math.max(0, this.releaseGraceTimer - dt);

    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (moveDir !== 0) this.facing = moveDir;

    this.bestAnchor = this.findBestAnchor(stage.anchors, aimWorld);

    // ワイヤー接続／解放
    if (input.swingHold && !this.swinging) {
      this.attachSwing(stage.anchors, aimWorld, fx);
    } else if (!input.swingHold && this.swinging) {
      this.releaseSwing(false);
    }

    // ジャンプバッファ処理
    if (this.jumpBufferTimer > 0) {
      if (this.swinging || this.onGround || this.coyoteTimer > 0 || this.jumpsLeft > 0) {
        this.executeJump(fx);
      }
    }

    if (this.swinging && this.anchor) {
      // ターザン・スイング物理（半径ベクトルへの速度射影によるロープ拘束）
      this.vy -= CONFIG.SWING.SWING_GRAVITY * dt;

      const c = this.getCenter();
      const rx = c.x - this.anchor.x;
      const ry = c.y - this.anchor.y;
      const dist = Math.hypot(rx, ry) || 0.001;
      const nx = rx / dist;
      const ny = ry / dist;

      // 接線ベクトル（真下で nx=0, ny=-1 のとき tx=+1, ty=0 が右向き）
      const tx = -ny;
      const ty = nx;

      // ブランコを漕ぐ加速
      if (moveDir !== 0) {
        const sign = tx >= 0 ? 1 : -1;
        this.vx += moveDir * tx * sign * CONFIG.SWING.PUMP_ACCEL * dt + moveDir * 3.5 * dt;
        this.vy += moveDir * ty * sign * CONFIG.SWING.PUMP_ACCEL * dt;
      }

      // 少しだけ巻き上げて地面擦りを防止
      if (this.ropeLen > CONFIG.SWING.MIN_ROPE_LEN + 0.7) {
        this.ropeLen = Math.max(CONFIG.SWING.MIN_ROPE_LEN + 0.7, this.ropeLen - CONFIG.SWING.AUTO_REEL_SPEED * dt);
      }

      const damp = Math.max(0, 1 - CONFIG.SWING.AIR_DAMPING * dt);
      this.vx *= damp;
      this.vy *= damp;

      this.x += this.vx * dt;
      stage.resolveX(this);
      this.y += this.vy * dt;
      stage.resolveY(this);

      // ロープ距離拘束＋外向き速度成分の射影除去
      const nc = this.getCenter();
      const dx = nc.x - this.anchor.x;
      const dy = nc.y - this.anchor.y;
      const curDist = Math.hypot(dx, dy) || 0.001;

      if (curDist > this.ropeLen) {
        const ux = dx / curDist;
        const uy = dy / curDist;
        this.x = this.anchor.x + ux * this.ropeLen - this.w * 0.5;
        this.y = this.anchor.y + uy * this.ropeLen - this.h * 0.5;

        const radialVel = this.vx * ux + this.vy * uy;
        if (radialVel > 0) {
          this.vx -= radialVel * ux;
          this.vy -= radialVel * uy;
        }
        stage.resolveX(this);
        stage.resolveY(this);
      }

      this.visualRotZ = Math.max(-0.5, Math.min(0.5, this.vx * 0.04));
    } else {
      // 通常の地上・空中移動
      const targetVx = moveDir * CONFIG.PLAYER.MOVE_SPEED;
      if (this.onGround) {
        const accel = moveDir !== 0 ? CONFIG.PLAYER.GROUND_ACCEL : CONFIG.PLAYER.GROUND_DECEL;
        const diff = targetVx - this.vx;
        const step = accel * dt;
        this.vx += Math.max(-step, Math.min(step, diff));
      } else {
        if (moveDir !== 0) {
          // スイング解放後の高速慣性を殺さない
          if (Math.sign(targetVx) === Math.sign(this.vx) && Math.abs(this.vx) > CONFIG.PLAYER.MOVE_SPEED) {
            this.vx += (targetVx - this.vx) * 1.2 * dt;
          } else {
            const diff = targetVx - this.vx;
            const step = CONFIG.PLAYER.AIR_ACCEL * dt;
            this.vx += Math.max(-step, Math.min(step, diff));
          }
        } else {
          this.vx *= Math.max(0, 1 - CONFIG.PLAYER.AIR_DRAG * dt);
        }
      }

      // 非対称重力（下降時は1.6倍重く）
      const grav = this.vy < 0 ? CONFIG.PLAYER.GRAVITY_UP * CONFIG.PLAYER.GRAVITY_DOWN_MULT : CONFIG.PLAYER.GRAVITY_UP;
      this.vy = Math.max(-CONFIG.PLAYER.MAX_FALL_SPEED, this.vy - grav * dt);

      this.x += this.vx * dt;
      this.x = Math.max(0.05, Math.min(stage.anchors ? 60 - this.w - 0.05 : 59, this.x));
      stage.resolveX(this);

      const wasOnGround = this.onGround;
      this.y += this.vy * dt;
      // 天井クランプ
      if (this.y + this.h > 9.4) {
        this.y = 9.4 - this.h;
        if (this.vy > 0) this.vy = 0;
      }

      const landed = stage.resolveY(this);
      this.onGround = landed;

      if (landed) {
        this.jumpsLeft = CONFIG.PLAYER.MAX_JUMPS;
        this.coyoteTimer = CONFIG.PLAYER.COYOTE_TIME;
        if (!wasOnGround) {
          this.scaleX = 1.25;
          this.scaleY = 0.76;
          // 着地瞬間のジャンプバッファ即発動
          if (this.jumpBufferTimer > 0) {
            this.executeJump(fx);
          }
        }
      } else if (wasOnGround) {
        this.coyoteTimer = CONFIG.PLAYER.COYOTE_TIME;
      }

      this.visualRotZ += (Math.max(-0.22, Math.min(0.22, -this.vx * 0.015)) - this.visualRotZ) * Math.min(1, 12 * dt);
    }

    // 危険地帯へ落下した場合：ダメージ1＋直前の安全チェックポイントへ即復帰
    if (this.y < CONFIG.PLAYER.FALL_RESET_Y) {
      const cp = stage.getSafeCheckpoint(this.x);
      this.hp = Math.max(0, this.hp - 1);
      this.hitTimer = CONFIG.PLAYER.HIT_INVULN_TIME;
      this.swinging = false;
      this.anchor = null;
      this.x = cp.x;
      this.y = cp.y;
      this.vx = 0;
      this.vy = 0;
      this.jumpsLeft = CONFIG.PLAYER.MAX_JUMPS;
      audio.damage();
      fx.addShake(0.35, 0.25);
      fx.burst(this.x + this.w * 0.5, this.y + 0.5, 0, 0xf43f5e, 12, 7.0, 0.14);
      fx.showToast("FALL RECOVERY! -1 HP", "#f43f5e");
      if (onFallDamage) onFallDamage();
    }

    // Squash & Stretch 復元
    const sRate = Math.min(1, 12 * dt);
    this.scaleX += (1 - this.scaleX) * sRate;
    this.scaleY += (1 - this.scaleY) * sRate;
  }

  syncMesh(timeSec) {
    const c = this.getCenter();
    this.root.position.set(c.x, c.y, 0);
    this.root.scale.set(this.scaleX, this.scaleY, 1);
    this.root.rotation.z = this.visualRotZ;

    // 向きに合わせて Y 回転（右=0, 左=Math.PI）
    const targetRotY = this.facing >= 0 ? 0 : Math.PI;
    this.root.rotation.y += (targetRotY - this.root.rotation.y) * 0.35;

    // ダメージ点滅
    const blinkHide = this.hitTimer > 0 && Math.floor(this.hitTimer * 18) % 2 === 0;
    this.root.visible = !blinkHide;

    // 強化弾可能速度に達したら明るい黄色へ変化＆オーラ表示
    const powered = this.isPowerShotReady();
    this.bodyMat.color.setHex(powered ? CONFIG.COLORS.PLAYER_POWER : CONFIG.COLORS.PLAYER_NORMAL);
    this.bodyMat.emissiveIntensity = powered ? 0.55 : 0.12;
    this.powerAura.visible = powered;
    if (powered) {
      this.powerAura.rotation.z = timeSec * 5;
      this.powerAura.scale.setScalar(1 + Math.sin(timeSec * 14) * 0.08);
    }

    // 3Dワイヤー更新
    if (this.swinging && this.anchor) {
      this.wireMesh.visible = true;
      this.guideMesh.visible = false;
      const dx = this.anchor.x - c.x;
      const dy = this.anchor.y - c.y;
      const len = Math.hypot(dx, dy) || 0.01;
      this.wireMesh.position.set((c.x + this.anchor.x) * 0.5, (c.y + this.anchor.y) * 0.5, 0);
      this.wireMesh.scale.set(1, len, 1);
      this.wireMesh.rotation.z = Math.atan2(dy, dx) - Math.PI * 0.5;
      const wCol = powered ? CONFIG.COLORS.WIRE_POWER : CONFIG.COLORS.WIRE_NORMAL;
      this.wireMat.color.setHex(wCol);
      this.wireMat.emissive.setHex(wCol);
    } else {
      this.wireMesh.visible = false;
      // 吸着可能支点があるときは薄いガイドラインを表示
      if (this.bestAnchor) {
        this.guideMesh.visible = true;
        const dx = this.bestAnchor.x - c.x;
        const dy = this.bestAnchor.y - c.y;
        const len = Math.hypot(dx, dy) || 0.01;
        this.guideMesh.position.set((c.x + this.bestAnchor.x) * 0.5, (c.y + this.bestAnchor.y) * 0.5, -0.05);
        this.guideMesh.scale.set(1, len, 1);
        this.guideMesh.rotation.z = Math.atan2(dy, dx) - Math.PI * 0.5;
      } else {
        this.guideMesh.visible = false;
      }
    }
  }
}
