// src/player.js：ストレスゼロの賢いロックオン・ワイヤー物理・Ghostrunner風空中ダッシュ・残像

import * as THREE from "three";
import { CONFIG } from "./config.js";
import { audio } from "./audio.js";

export class Player {
  constructor(scene) {
    this.scene = scene;
    this.w = CONFIG.PLAYER.WIDTH;
    this.h = CONFIG.PLAYER.HEIGHT;

    this.x = 2.5;
    this.y = 1.0;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;

    this.onGround = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpsLeft = CONFIG.PLAYER.MAX_JUMPS;
    this.standingPlatform = null;

    this.hp = CONFIG.PLAYER.MAX_HP;
    this.hitTimer = 0;
    this.fireCooldown = 0;

    // 空中ダッシュ
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashVx = 0;
    this.dashVy = 0;
    this.ghostAccum = 0;
    this.trailAccum = 0;

    // 賢いワイヤー＆ロックオン状態
    this.swinging = false;
    this.anchor = null;
    this.lockedAnchor = null;
    this.lastReleasedAnchor = null;
    this.recentAnchorTimer = 0;
    this.swingBufferTimer = 0;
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

    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 0.16,
      roughness: 0.3,
      metalness: 0.15
    });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.29, 0.34, 8, 16), this.bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    this.root.add(body);

    // バイザー風ゴーグル（サイバーランナー感を演出）
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.85,
      roughness: 0.15
    });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.42), visorMat);
    visor.position.set(0.22, 0.14, 0);
    this.root.add(visor);

    // 頭頂アクセント
    const crest = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.12, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
    );
    crest.position.set(0, 0.48, 0);
    this.root.add(crest);

    // 高速強化状態オーラ
    this.powerAura = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.045, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.95 })
    );
    this.powerAura.visible = false;
    this.root.add(this.powerAura);

    this.scene.add(this.root);
  }

  buildWireMesh() {
    this.wireMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.8
    });
    this.wireMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 1, 8), this.wireMat);
    this.wireMesh.visible = false;
    this.scene.add(this.wireMesh);

    this.guideMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.3
    });
    this.guideMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 6), this.guideMat);
    this.guideMesh.visible = false;
    this.scene.add(this.guideMesh);
  }

  reset(startX = 2.5, startY = 1.0, fullHp = true) {
    this.x = startX;
    this.y = startY;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.onGround = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpsLeft = CONFIG.PLAYER.MAX_JUMPS;
    this.standingPlatform = null;
    if (fullHp) this.hp = CONFIG.PLAYER.MAX_HP;
    this.hitTimer = 0;
    this.fireCooldown = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.ghostAccum = 0;
    this.trailAccum = 0;
    this.swinging = false;
    this.anchor = null;
    this.lockedAnchor = null;
    this.lastReleasedAnchor = null;
    this.recentAnchorTimer = 0;
    this.swingBufferTimer = 0;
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

  isInvulnerable() {
    return this.hitTimer > 0 || this.dashTimer > 0;
  }

  isPowerShotReady() {
    return (
      this.getSpeed() >= CONFIG.BULLET.POWER_SPEED_THRESHOLD ||
      this.releaseGraceTimer > 0 ||
      this.dashTimer > 0
    );
  }

  queueJump() {
    this.jumpBufferTimer = CONFIG.PLAYER.JUMP_BUFFER_TIME;
  }

  queueSwingClick() {
    this.swingBufferTimer = CONFIG.SWING.CLICK_BUFFER_TIME;
  }

  // ===== 最重要：重み付けスコアによるストレスゼロの賢いロックオン =====
  findBestAnchor(anchors, aimWorld, moveDir) {
    const c = this.getCenter();
    const prefDir = moveDir !== 0 ? moveDir : this.facing;
    let best = null;
    let bestScore = Infinity;
    let fallbackRecent = null;

    for (const a of anchors) {
      const dPlayer = Math.hypot(a.x - c.x, a.y - c.y);
      if (dPlayer < CONFIG.SWING.MIN_ATTACH_DIST || dPlayer > CONFIG.SWING.ATTACH_RANGE) continue;
      if (a.y < c.y - 0.8) continue;

      // 解放直後 0.25s 以内の直前支点は、他に候補があれば確実に除外（連打誤爆を完全根絶）
      if (this.recentAnchorTimer > 0 && a === this.lastReleasedAnchor) {
        fallbackRecent = a;
        continue;
      }

      const dMouse = Math.hypot(a.x - aimWorld.x, a.y - aimWorld.y);
      const dx = a.x - c.x;
      const dy = a.y - c.y;

      const dirTerm = dx * prefDir >= -0.4 ? CONFIG.SWING.BONUS_FORWARD : CONFIG.SWING.PENALTY_BACKWARD;
      const heightTerm = dy >= 0.5 ? CONFIG.SWING.BONUS_ABOVE : dy < -0.3 ? CONFIG.SWING.PENALTY_BELOW : 0;

      const score =
        dMouse * CONFIG.SWING.WEIGHT_MOUSE +
        dPlayer * CONFIG.SWING.WEIGHT_PLAYER +
        dirTerm +
        heightTerm;

      if (score < bestScore) {
        bestScore = score;
        best = a;
      }
    }
    return best || fallbackRecent;
  }

  tryAttachSwing(anchors, aimWorld, moveDir, fx, onAction) {
    if (this.swinging) return false;
    const anchor = this.findBestAnchor(anchors, aimWorld, moveDir);
    if (!anchor) return false;

    const c = this.getCenter();
    const d = Math.hypot(c.x - anchor.x, c.y - anchor.y);
    this.swinging = true;
    this.dashTimer = 0;
    this.anchor = anchor;
    this.swingBufferTimer = 0;
    this.ropeLen = Math.max(CONFIG.SWING.MIN_ROPE_LEN, Math.min(CONFIG.SWING.MAX_ROPE_LEN, d));
    this.onGround = false;
    this.standingPlatform = null;
    this.jumpsLeft = Math.max(this.jumpsLeft, 1);

    if (Math.abs(this.vx) < 4.0) {
      this.vx += (anchor.x >= c.x ? 1 : -1) * 4.2;
    }
    this.scaleX = 0.84;
    this.scaleY = 1.22;
    audio.wireAttach();
    fx.spawnWaveRing(anchor.x, anchor.y, 0xfacc15, 0.35, 1.8, 0.24);
    fx.burst(anchor.x, anchor.y, 0, 0xfacc15, 8, 6.5, 0.12);
    if (onAction) onAction("swing");
    return true;
  }

  releaseSwing(fromJump = false) {
    if (!this.swinging) return;
    this.lastReleasedAnchor = this.anchor;
    this.recentAnchorTimer = CONFIG.SWING.RECENT_ANCHOR_COOLDOWN;
    this.swinging = false;
    this.anchor = null;

    this.vy += CONFIG.SWING.RELEASE_VY_BOOST + (fromJump ? 3.2 : 0);
    this.vx *= CONFIG.SWING.RELEASE_VX_MULT;
    this.jumpsLeft = Math.max(this.jumpsLeft, 1);
    this.releaseGraceTimer = CONFIG.SWING.RELEASE_POWER_GRACE;

    this.scaleX = 0.82;
    this.scaleY = 1.24;
    audio.wireRelease();
  }

  tryDash(input, aimWorld, fx, onAction) {
    if (this.dashCooldown > 0 || this.dashTimer > 0) return false;

    // 入力方向優先、無入力なら照準方向へダッシュ
    let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let dy = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    if (dx === 0 && dy === 0) {
      const c = this.getCenter();
      dx = aimWorld.x - c.x;
      dy = (aimWorld.y - c.y) * 0.65;
    }
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;

    if (this.swinging) this.releaseSwing(false);

    this.dashTimer = CONFIG.DASH.DURATION;
    this.dashCooldown = CONFIG.DASH.COOLDOWN;
    this.dashVx = dx * CONFIG.DASH.SPEED;
    this.dashVy = Math.max(-6, Math.min(12, dy * CONFIG.DASH.SPEED));
    this.vx = this.dashVx;
    this.vy = this.dashVy;
    this.facing = dx >= 0 ? 1 : -1;
    this.releaseGraceTimer = Math.max(this.releaseGraceTimer, 0.5);
    this.onGround = false;
    this.standingPlatform = null;
    this.scaleX = 1.32;
    this.scaleY = 0.74;

    audio.dash();
    fx.addFovKick(CONFIG.DASH.FOV_BOOST);
    fx.addHitstop(CONFIG.DASH.HITSTOP);
    fx.addShake(0.14, 0.12);
    const c = this.getCenter();
    fx.spawnWaveRing(c.x, c.y, 0x22d3ee, 0.4, 2.2, 0.25);
    fx.burst(c.x, c.y, 0, 0x22d3ee, 10, 8.0, 0.13);
    if (onAction) onAction("dash");
    return true;
  }

  executeJump(fx, onAction) {
    if (this.swinging) {
      this.releaseSwing(true);
      this.jumpBufferTimer = 0;
      audio.jump(true);
      fx.burst(this.x + this.w * 0.5, this.y, 0, 0xfacc15, 7, 5.5, 0.12);
      if (onAction) onAction("jump");
      return true;
    }
    if (this.onGround || this.coyoteTimer > 0) {
      this.vy = CONFIG.PLAYER.JUMP_SPEED;
      this.onGround = false;
      this.standingPlatform = null;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.jumpsLeft = CONFIG.PLAYER.MAX_JUMPS - 1;
      this.scaleX = 0.78;
      this.scaleY = 1.28;
      audio.jump(false);
      fx.burst(this.x + this.w * 0.5, this.y, 0, 0xffffff, 6, 4.5, 0.11);
      if (onAction) onAction("jump");
      return true;
    }
    if (this.jumpsLeft > 0) {
      this.vy = CONFIG.PLAYER.DOUBLE_JUMP_SPEED;
      this.jumpsLeft -= 1;
      this.jumpBufferTimer = 0;
      this.scaleX = 0.76;
      this.scaleY = 1.3;
      audio.jump(true);
      fx.spawnWaveRing(this.x + this.w * 0.5, this.y, 0x22d3ee, 0.3, 1.4, 0.22);
      fx.burst(this.x + this.w * 0.5, this.y, 0, 0x22d3ee, 9, 5.5, 0.12);
      if (onAction) onAction("jump");
      return true;
    }
    return false;
  }

  takeDamage(knockDir, fx, onDamaged) {
    if (this.isInvulnerable()) return false;
    this.hp = Math.max(0, this.hp - 1);
    this.hitTimer = CONFIG.PLAYER.HIT_INVULN_TIME;
    this.swinging = false;
    this.anchor = null;
    this.dashTimer = 0;
    this.vx = (knockDir || -this.facing) * 6.8;
    this.vy = 6.8;
    this.scaleX = 1.32;
    this.scaleY = 0.72;
    audio.damage();
    fx.addShake(0.32, 0.24);
    fx.addHitstop(0.05);
    fx.burst(this.x + this.w * 0.5, this.y + this.h * 0.5, 0, 0xf43f5e, 14, 8.5, 0.15);
    if (onDamaged) onDamaged();
    return true;
  }

  update(dt, input, stage, gimmicks, aimWorld, fx, callbacks) {
    if (this.hitTimer > 0) this.hitTimer = Math.max(0, this.hitTimer - dt);
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.releaseGraceTimer > 0) this.releaseGraceTimer = Math.max(0, this.releaseGraceTimer - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.recentAnchorTimer > 0) this.recentAnchorTimer = Math.max(0, this.recentAnchorTimer - dt);
    if (this.swingBufferTimer > 0) this.swingBufferTimer = Math.max(0, this.swingBufferTimer - dt);

    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (moveDir !== 0) {
      this.facing = moveDir;
      if (callbacks.onAction) callbacks.onAction("move");
    }

    // 乗っている動く足場への自然追従
    if (this.onGround && this.standingPlatform && this.standingPlatform.type === "movingPlatform") {
      const p = this.standingPlatform;
      this.x += p.x - p.prevX;
      this.y += p.y - p.prevY;
    }

    // 唯一のロックオン支点を毎フレーム計算
    this.lockedAnchor = this.findBestAnchor(stage.anchors, aimWorld, moveDir);

    // クリック先行入力バッファ または 長押しでワイヤー接続
    if ((input.swingHold || this.swingBufferTimer > 0) && !this.swinging) {
      this.tryAttachSwing(stage.anchors, aimWorld, moveDir, fx, callbacks.onAction);
    } else if (!input.swingHold && this.swinging) {
      this.releaseSwing(false);
    }

    if (this.jumpBufferTimer > 0) {
      if (this.swinging || this.onGround || this.coyoteTimer > 0 || this.jumpsLeft > 0) {
        this.executeJump(fx, callbacks.onAction);
      }
    }

    const dynPlatforms = gimmicks.getSolidPlatforms();

    if (this.dashTimer > 0) {
      // 空中ダッシュ中（重力無視・高速直線移動・残像生成）
      this.dashTimer -= dt;
      this.vx = this.dashVx;
      this.vy = this.dashVy;
      this.x += this.vx * dt;
      this.x = Math.max(0.05, Math.min(stage.worldW - this.w - 0.05, this.x));
      stage.resolveX(this);
      this.y += this.vy * dt;
      stage.resolveY(this, dynPlatforms);

      this.ghostAccum += dt;
      if (this.ghostAccum >= CONFIG.DASH.GHOST_INTERVAL) {
        this.ghostAccum = 0;
        const c = this.getCenter();
        fx.spawnGhost(c.x, c.y, this.visualRotZ, 0x22d3ee);
      }
      if (this.dashTimer <= 0) {
        this.vx *= CONFIG.DASH.END_VELOCITY_KEEP;
        this.vy *= CONFIG.DASH.END_VELOCITY_KEEP;
      }
    } else if (this.swinging && this.anchor) {
      // ロープ拘束による振り子物理
      this.vy -= CONFIG.SWING.SWING_GRAVITY * dt;

      const c = this.getCenter();
      const rx = c.x - this.anchor.x;
      const ry = c.y - this.anchor.y;
      const d = Math.hypot(rx, ry) || 0.001;
      const nx = rx / d;
      const ny = ry / d;
      const tx = -ny;
      const ty = nx;

      if (moveDir !== 0) {
        const sign = tx >= 0 ? 1 : -1;
        this.vx += moveDir * tx * sign * CONFIG.SWING.PUMP_ACCEL * dt + moveDir * 3.8 * dt;
        this.vy += moveDir * ty * sign * CONFIG.SWING.PUMP_ACCEL * dt;
      }

      if (this.ropeLen > CONFIG.SWING.MIN_ROPE_LEN + 0.6) {
        this.ropeLen = Math.max(CONFIG.SWING.MIN_ROPE_LEN + 0.6, this.ropeLen - CONFIG.SWING.AUTO_REEL_SPEED * dt);
      }

      const damp = Math.max(0, 1 - CONFIG.SWING.AIR_DAMPING * dt);
      this.vx *= damp;
      this.vy *= damp;

      this.x += this.vx * dt;
      stage.resolveX(this);
      this.y += this.vy * dt;
      stage.resolveY(this, dynPlatforms);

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
        stage.resolveY(this, dynPlatforms);
      }
      this.visualRotZ = Math.max(-0.5, Math.min(0.5, this.vx * 0.04));
    } else {
      // 通常地上・空中物理
      const targetVx = moveDir * CONFIG.PLAYER.MOVE_SPEED;
      if (this.onGround) {
        const accel = moveDir !== 0 ? CONFIG.PLAYER.GROUND_ACCEL : CONFIG.PLAYER.GROUND_DECEL;
        const step = accel * dt;
        this.vx += Math.max(-step, Math.min(step, targetVx - this.vx));
      } else {
        if (moveDir !== 0) {
          if (Math.sign(targetVx) === Math.sign(this.vx) && Math.abs(this.vx) > CONFIG.PLAYER.MOVE_SPEED) {
            this.vx += (targetVx - this.vx) * 1.1 * dt;
          } else {
            const step = CONFIG.PLAYER.AIR_ACCEL * dt;
            this.vx += Math.max(-step, Math.min(step, targetVx - this.vx));
          }
        } else {
          this.vx *= Math.max(0, 1 - CONFIG.PLAYER.AIR_DRAG * dt);
        }
      }

      const grav =
        this.vy < 0 ? CONFIG.PLAYER.GRAVITY_UP * CONFIG.PLAYER.GRAVITY_DOWN_MULT : CONFIG.PLAYER.GRAVITY_UP;
      this.vy = Math.max(-CONFIG.PLAYER.MAX_FALL_SPEED, this.vy - grav * dt);

      this.x += this.vx * dt;
      this.x = Math.max(0.05, Math.min(stage.worldW - this.w - 0.05, this.x));
      stage.resolveX(this);

      const wasGround = this.onGround;
      this.standingPlatform = null;
      this.y += this.vy * dt;
      if (this.y + this.h > stage.worldH + 1.5) {
        this.y = stage.worldH + 1.5 - this.h;
        if (this.vy > 0) this.vy = 0;
      }

      const landed = stage.resolveY(this, dynPlatforms, (plat) => {
        this.standingPlatform = plat;
        if (plat.type === "crumblePlatform") {
          gimmicks.triggerCrumble(plat);
        }
      });
      this.onGround = landed;

      if (landed) {
        this.jumpsLeft = CONFIG.PLAYER.MAX_JUMPS;
        this.coyoteTimer = CONFIG.PLAYER.COYOTE_TIME;
        if (!wasGround) {
          this.scaleX = 1.24;
          this.scaleY = 0.78;
          if (this.jumpBufferTimer > 0) {
            this.executeJump(fx, callbacks.onAction);
          }
        }
      } else if (wasGround) {
        this.coyoteTimer = CONFIG.PLAYER.COYOTE_TIME;
      }

      this.visualRotZ += (Math.max(-0.22, Math.min(0.22, -this.vx * 0.015)) - this.visualRotZ) * Math.min(1, 12 * dt);
    }

    // 高速移動時の光トレイル演出
    if (this.getSpeed() >= CONFIG.BULLET.POWER_SPEED_THRESHOLD && this.dashTimer <= 0) {
      this.trailAccum += dt;
      if (this.trailAccum >= 0.055) {
        this.trailAccum = 0;
        const c = this.getCenter();
        fx.spawnGhost(c.x, c.y, this.visualRotZ, 0xfacc15);
      }
    }

    // 奈落落下チェック
    if (this.y < -2.4) {
      callbacks.onHazardHit();
    }

    const sr = Math.min(1, 12 * dt);
    this.scaleX += (1 - this.scaleX) * sr;
    this.scaleY += (1 - this.scaleY) * sr;
  }

  syncMesh(timeSec) {
    const c = this.getCenter();
    this.root.position.set(c.x, c.y, 0);
    this.root.scale.set(this.scaleX, this.scaleY, 1);
    this.root.rotation.z = this.visualRotZ;
    const targetRotY = this.facing >= 0 ? 0 : Math.PI;
    this.root.rotation.y += (targetRotY - this.root.rotation.y) * 0.35;

    const blinkHide = this.hitTimer > 0 && Math.floor(this.hitTimer * 18) % 2 === 0;
    this.root.visible = !blinkHide;

    const powered = this.isPowerShotReady();
    const isDash = this.dashTimer > 0;
    const col = isDash ? 0x22d3ee : powered ? 0xfef08a : 0xfacc15;
    this.bodyMat.color.setHex(col);
    this.bodyMat.emissive.setHex(col);
    this.bodyMat.emissiveIntensity = isDash ? 0.9 : powered ? 0.6 : 0.16;

    this.powerAura.visible = powered || isDash;
    if (this.powerAura.visible) {
      this.powerAura.rotation.z = timeSec * 6;
      this.powerAura.scale.setScalar(1 + Math.sin(timeSec * 14) * 0.08);
    }

    // 3D ワイヤー＆ロックオンガイド
    if (this.swinging && this.anchor) {
      this.wireMesh.visible = true;
      this.guideMesh.visible = false;
      const dx = this.anchor.x - c.x;
      const dy = this.anchor.y - c.y;
      const len = Math.hypot(dx, dy) || 0.01;
      this.wireMesh.position.set((c.x + this.anchor.x) * 0.5, (c.y + this.anchor.y) * 0.5, 0);
      this.wireMesh.scale.set(1, len, 1);
      this.wireMesh.rotation.z = Math.atan2(dy, dx) - Math.PI * 0.5;
      const wCol = powered ? 0xfde047 : 0x22d3ee;
      this.wireMat.color.setHex(wCol);
      this.wireMat.emissive.setHex(wCol);
    } else {
      this.wireMesh.visible = false;
      if (this.lockedAnchor) {
        this.guideMesh.visible = true;
        const dx = this.lockedAnchor.x - c.x;
        const dy = this.lockedAnchor.y - c.y;
        const len = Math.hypot(dx, dy) || 0.01;
        this.guideMesh.position.set((c.x + this.lockedAnchor.x) * 0.5, (c.y + this.lockedAnchor.y) * 0.5, -0.05);
        this.guideMesh.scale.set(1, len, 1);
        this.guideMesh.rotation.z = Math.atan2(dy, dx) - Math.PI * 0.5;
      } else {
        this.guideMesh.visible = false;
      }
    }
  }
}
