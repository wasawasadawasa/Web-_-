// src/enemy.js：5種の個性派敵AI（パトロール・ウェーブ・スナイパー予兆線・シールド・チャージャー）＋連鎖スリップ

import * as THREE from "three";
import { CONFIG } from "./config.js";
import { audio } from "./audio.js";

function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export class EnemyManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.enemies = [];

    // 共有ジオメトリ＆共有マテリアル（リトライ時のGPUリークゼロ）
    this.boxGeo = new THREE.BoxGeometry(0.82, 0.82, 0.82);
    this.waveGeo = new THREE.OctahedronGeometry(0.46);
    this.waveRingGeo = new THREE.TorusGeometry(0.62, 0.04, 8, 20);
    this.barrelGeo = new THREE.CylinderGeometry(0.12, 0.16, 0.85, 10);
    this.muzzleGeo = new THREE.TorusGeometry(0.15, 0.045, 8, 16);
    this.shieldGeo = new THREE.BoxGeometry(0.18, 1.05, 0.96);
    this.hornGeo = new THREE.ConeGeometry(0.18, 0.5, 4);
    this.eyeGeo = new THREE.BoxGeometry(0.14, 0.14, 0.12);
    this.browGeo = new THREE.BoxGeometry(0.24, 0.06, 0.14);

    this.whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    this.darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
    this.redGlowMat = new THREE.MeshStandardMaterial({ color: 0xff2a55, emissive: 0xff2a55, emissiveIntensity: 0.95 });
    this.waveRingMat = new THREE.MeshStandardMaterial({ color: 0xe9d5ff, emissive: 0xc084fc, emissiveIntensity: 0.55 });
    this.shieldMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.82
    });
  }

  disposeEnemy(e) {
    this.group.remove(e.mesh);
    if (e.mat) e.mat.dispose();
    if (e.laserLine) {
      this.group.remove(e.laserLine);
      e.laserLine.geometry.dispose();
      e.laserLine.material.dispose();
    }
  }

  clear() {
    for (const e of this.enemies) this.disposeEnemy(e);
    this.enemies = [];
  }

  load(specs = [], stageIndex = 0) {
    this.clear();
    this.stageIndex = stageIndex;
    for (const spec of specs) {
      this.enemies.push(this.createEnemy(spec, stageIndex));
    }
  }

  spawnDynamic(spec) {
    this.enemies.push(this.createEnemy(spec, this.stageIndex || 0));
  }

  createEnemy(spec, stageIndex) {
    const root = new THREE.Group();
    const hpBonus = stageIndex >= 2 ? 1 : 0;
    let mainMat;
    let barrel = null;
    let ring = null;
    let shieldMesh = null;
    let laserLine = null;
    let laserAttr = null;

    if (spec.type === "patrol") {
      mainMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.25 });
      const box = new THREE.Mesh(this.boxGeo, mainMat);
      box.castShadow = true;
      root.add(box);
      const eyeL = new THREE.Mesh(this.eyeGeo, this.whiteMat);
      eyeL.position.set(-0.18, 0.06, 0.4);
      const eyeR = new THREE.Mesh(this.eyeGeo, this.whiteMat);
      eyeR.position.set(0.18, 0.06, 0.4);
      const browL = new THREE.Mesh(this.browGeo, this.darkMat);
      browL.position.set(-0.18, 0.22, 0.42);
      browL.rotation.z = -0.35;
      const browR = new THREE.Mesh(this.browGeo, this.darkMat);
      browR.position.set(0.18, 0.22, 0.42);
      browR.rotation.z = 0.35;
      root.add(eyeL, eyeR, browL, browR);
    } else if (spec.type === "wave") {
      mainMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.4 });
      const oct = new THREE.Mesh(this.waveGeo, mainMat);
      oct.castShadow = true;
      ring = new THREE.Mesh(this.waveRingGeo, this.waveRingMat);
      root.add(oct, ring);
    } else if (spec.type === "sniper") {
      mainMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xc2410c, emissiveIntensity: 0.32 });
      const box = new THREE.Mesh(this.boxGeo, mainMat);
      box.castShadow = true;
      root.add(box);

      barrel = new THREE.Group();
      barrel.position.set(0, 0.05, 0.14);
      const cyl = new THREE.Mesh(this.barrelGeo, this.darkMat);
      cyl.rotation.z = -Math.PI * 0.5;
      cyl.position.x = 0.56;
      const muzzle = new THREE.Mesh(this.muzzleGeo, this.redGlowMat);
      muzzle.rotation.y = Math.PI * 0.5;
      muzzle.position.x = 0.98;
      barrel.add(cyl, muzzle);
      root.add(barrel);

      // 0.6秒間の狙撃レーザー予兆線
      const lGeo = new THREE.BufferGeometry();
      laserAttr = new THREE.BufferAttribute(new Float32Array(6), 3);
      lGeo.setAttribute("position", laserAttr);
      const lMat = new THREE.LineBasicMaterial({ color: 0xff2a55, transparent: true, opacity: 0.85 });
      laserLine = new THREE.Line(lGeo, lMat);
      laserLine.visible = false;
      this.group.add(laserLine);
    } else if (spec.type === "shield") {
      mainMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, emissive: 0x2563eb, emissiveIntensity: 0.3 });
      const box = new THREE.Mesh(this.boxGeo, mainMat);
      box.castShadow = true;
      shieldMesh = new THREE.Mesh(this.shieldGeo, this.shieldMat);
      shieldMesh.position.set(-0.55, 0, 0);
      root.add(box, shieldMesh);
    } else {
      // charger（黄色・突進型）
      mainMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.35 });
      const box = new THREE.Mesh(this.boxGeo, mainMat);
      box.castShadow = true;
      const horn = new THREE.Mesh(this.hornGeo, this.redGlowMat);
      horn.rotation.z = Math.PI * 0.5;
      horn.position.set(-0.56, 0, 0);
      root.add(box, horn);
    }

    const w = 0.82;
    const h = 0.82;
    root.position.set(spec.x + w * 0.5, spec.y + h * 0.5, 0);
    this.group.add(root);

    const baseHp = spec.type === "sniper" || spec.type === "shield" ? 2 : 2;
    return {
      type: spec.type,
      x: spec.x,
      y: spec.y,
      baseY: spec.y,
      w,
      h,
      facing: -1,
      vx: spec.type === "wave" ? -CONFIG.ENEMY.WAVE_SPEED : spec.type === "shield" ? -CONFIG.ENEMY.SHIELD_SPEED : spec.type === "patrol" ? -CONFIG.ENEMY.PATROL_SPEED : 0,
      vy: 0,
      hp: baseHp,
      shielded: spec.type === "shield",
      time: Math.random() * 6,
      // スナイパー用
      aimTimer: 0,
      aimAngle: Math.PI,
      shootCooldown: 0.8 + Math.random() * 0.9,
      // チャージャー用
      chargeState: "idle", // "idle" | "telegraph" | "rush" | "cooldown"
      chargeTimer: 0,
      chargeDir: -1,
      hurtTimer: 0,
      slipping: false,
      slipTimer: 0,
      alive: true,
      mesh: root,
      mat: mainMat,
      barrel,
      ring,
      shieldMesh,
      laserLine,
      laserAttr
    };
  }

  triggerSlip(enemy, dirSign, fx, callbacks, isChain = false) {
    if (!enemy.alive || enemy.slipping) return;
    enemy.slipping = true;
    enemy.slipTimer = CONFIG.ENEMY.SLIP_LIFE;
    enemy.vx = (dirSign || 1) * CONFIG.ENEMY.SLIP_VX;
    enemy.vy = CONFIG.ENEMY.SLIP_VY;
    if (enemy.laserLine) enemy.laserLine.visible = false;

    const combo = callbacks.onCombo();
    const pts = CONFIG.SCORE.SLIP_KILL * combo;
    callbacks.onScore(pts);
    callbacks.onEnemyKill();
    audio.defeat(isChain || combo >= 2);
    fx.addShake(CONFIG.CAMERA.SHAKE_KILL_MAG, CONFIG.CAMERA.SHAKE_KILL_DUR);
    fx.addHitstop(0.032);
    fx.burst(enemy.x + enemy.w * 0.5, enemy.y + enemy.h * 0.5, 0, 0xfacc15, 12, 9.0, 0.15);
    if (isChain && combo >= 2) {
      fx.showToast(`CHAIN x${combo}!`, "#facc15");
    }
  }

  update(dt, player, stage, bullets, fx, callbacks) {
    const pc = player.getCenter();

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) continue;

      e.time += dt;
      if (e.hurtTimer > 0) e.hurtTimer = Math.max(0, e.hurtTimer - dt);

      // スリップ吹き飛び＆連鎖
      if (e.slipping) {
        e.slipTimer -= dt;
        e.vy -= CONFIG.ENEMY.SLIP_GRAVITY * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.mesh.position.set(e.x + e.w * 0.5, e.y + e.h * 0.5, 0);
        e.mesh.rotation.x += 18 * dt;
        e.mesh.rotation.y += 16 * dt;
        e.mesh.rotation.z -= Math.sign(e.vx) * 22 * dt;

        for (const other of this.enemies) {
          if (other === e || !other.alive || other.slipping) continue;
          if (aabb(e, other)) {
            this.triggerSlip(other, Math.sign(e.vx) || 1, fx, callbacks, true);
          }
        }
        if (e.slipTimer <= 0 || e.y < -5) {
          e.alive = false;
          this.disposeEnemy(e);
        }
        continue;
      }

      const ecx = e.x + e.w * 0.5;
      const ecy = e.y + e.h * 0.5;
      const distX = Math.abs(pc.x - ecx);
      const distXY = Math.hypot(pc.x - ecx, pc.y - ecy);

      if (distX <= CONFIG.ENEMY.ACTIVE_RANGE) {
        if (e.type === "patrol" || e.type === "shield") {
          const oldVx = e.vx;
          e.x += e.vx * dt;
          if (stage.resolveX(e)) {
            e.vx = -oldVx;
          } else {
            const probeX = e.vx > 0 ? e.x + e.w + 0.1 : e.x - 0.1;
            if (!stage.isSolidAtWorld(probeX, e.y - 0.18)) {
              e.vx = -oldVx;
            }
          }
          e.vy = Math.max(-18, e.vy - CONFIG.PLAYER.GRAVITY_UP * dt);
          e.y += e.vy * dt;
          stage.resolveY(e);

          if (e.type === "shield") {
            // シールド兵はプレイヤー側を向いて盾を構える
            e.facing = pc.x >= ecx ? 1 : -1;
            if (e.shieldMesh) {
              e.shieldMesh.visible = e.shielded;
              e.shieldMesh.position.x = e.facing * 0.56;
            }
          }
        } else if (e.type === "wave") {
          const oldVx = e.vx;
          e.x += e.vx * dt;
          if (e.x < 1 || e.x > stage.worldW - 2 || stage.resolveX(e)) {
            e.vx = -oldVx;
          }
          e.y = e.baseY + Math.sin(e.time * CONFIG.ENEMY.WAVE_FREQ) * CONFIG.ENEMY.WAVE_AMP;
        } else if (e.type === "sniper") {
          const ang = Math.atan2(pc.y - ecy, pc.x - ecx);
          if (e.barrel) e.barrel.rotation.z = ang;

          if (e.aimTimer > 0) {
            e.aimTimer -= dt;
            if (e.laserLine && e.laserAttr) {
              e.laserLine.visible = true;
              const a = e.laserAttr.array;
              a[0] = ecx;
              a[1] = ecy;
              a[2] = 0.1;
              a[3] = ecx + Math.cos(e.aimAngle) * 16;
              a[4] = ecy + Math.sin(e.aimAngle) * 16;
              a[5] = 0.1;
              e.laserAttr.needsUpdate = true;
              e.laserLine.material.opacity = e.aimTimer < 0.18 ? 1.0 : 0.55;
            }
            if (e.aimTimer <= 0) {
              if (e.laserLine) e.laserLine.visible = false;
              bullets.spawnEnemyBullet(
                ecx + Math.cos(e.aimAngle) * 0.65,
                ecy + Math.sin(e.aimAngle) * 0.65,
                Math.cos(e.aimAngle) * CONFIG.BULLET.SNIPER_BULLET_SPEED,
                Math.sin(e.aimAngle) * CONFIG.BULLET.SNIPER_BULLET_SPEED,
                "sniper"
              );
              e.shootCooldown = CONFIG.ENEMY.SNIPER_COOLDOWN;
            }
          } else {
            if (e.laserLine) e.laserLine.visible = false;
            e.shootCooldown -= dt;
            if (e.shootCooldown <= 0 && distXY < CONFIG.ENEMY.SNIPER_RANGE) {
              e.aimTimer = CONFIG.ENEMY.SNIPER_AIM_TIME;
              e.aimAngle = ang;
            }
          }
        } else if (e.type === "charger") {
          e.vy = Math.max(-18, e.vy - CONFIG.PLAYER.GRAVITY_UP * dt);
          if (e.chargeState === "idle") {
            e.facing = pc.x >= ecx ? 1 : -1;
            if (distX < CONFIG.ENEMY.CHARGER_DETECT_RANGE && Math.abs(pc.y - ecy) < 2.2) {
              e.chargeState = "telegraph";
              e.chargeTimer = CONFIG.ENEMY.CHARGER_TELEGRAPH;
              e.chargeDir = e.facing;
            }
          } else if (e.chargeState === "telegraph") {
            e.chargeTimer -= dt;
            e.mesh.position.x = ecx + (Math.random() - 0.5) * 0.16;
            if (e.chargeTimer <= 0) {
              e.chargeState = "rush";
              e.chargeTimer = 0.52;
              e.vx = e.chargeDir * CONFIG.ENEMY.CHARGER_SPEED;
            }
          } else if (e.chargeState === "rush") {
            e.chargeTimer -= dt;
            e.x += e.vx * dt;
            const probeX = e.vx > 0 ? e.x + e.w + 0.15 : e.x - 0.15;
            if (stage.resolveX(e) || !stage.isSolidAtWorld(probeX, e.y - 0.18) || e.chargeTimer <= 0) {
              e.vx = 0;
              e.chargeState = "cooldown";
              e.chargeTimer = CONFIG.ENEMY.CHARGER_COOLDOWN;
            }
          } else {
            e.chargeTimer -= dt;
            if (e.chargeTimer <= 0) e.chargeState = "idle";
          }
          e.y += e.vy * dt;
          stage.resolveY(e);
        }
      } else if (e.laserLine) {
        e.laserLine.visible = false;
      }

      // プレイヤー弾との当たり判定
      for (const pb of bullets.playerBullets) {
        if (pb.life <= 0) continue;
        const hitBox = { x: e.x - pb.r, y: e.y - pb.r, w: e.w + pb.r * 2, h: e.h + pb.r * 2 };
        if (pb.x >= hitBox.x && pb.x <= hitBox.x + hitBox.w && pb.y >= hitBox.y && pb.y <= hitBox.y + hitBox.h) {
          // シールド・ガード正面防御：通常弾は弾くが、強化弾・背後射撃・ダッシュ/スイング体当たりで撃破可能
          const fromFront = (pb.x - ecx) * e.facing > 0;
          if (e.shielded && fromFront && !pb.powered) {
            pb.life = 0;
            audio.shieldBounce();
            fx.burst(pb.x, pb.y, 0, 0x7dd3fc, 6, 7.0, 0.12);
            continue;
          }

          if (pb.powered) {
            if (e.shielded) {
              e.shielded = false;
              callbacks.onScore(CONFIG.SCORE.SHIELD_BREAK);
            }
            this.triggerSlip(e, Math.sign(pb.vx) || player.facing, fx, callbacks, false);
            if (pb.pierce > 0) pb.pierce -= 1;
            else pb.life = 0;
            break;
          } else {
            pb.life = 0;
            e.hp -= 1;
            e.hurtTimer = 0.12;
            audio.hit();
            fx.burst(pb.x, pb.y, 0, 0x38bdf8, 5, 5.5, 0.12);
            if (e.hp <= 0) {
              e.alive = false;
              this.disposeEnemy(e);
              const combo = callbacks.onCombo();
              const pts = CONFIG.SCORE.ENEMY_KILL * combo;
              callbacks.onScore(pts);
              callbacks.onEnemyKill();
              audio.defeat(combo >= 2);
              fx.addShake(CONFIG.CAMERA.SHAKE_KILL_MAG, CONFIG.CAMERA.SHAKE_KILL_DUR);
              fx.burst(ecx, ecy, 0, e.mat.color.getHex(), 10, 7.5, 0.14);
              break;
            }
          }
        }
      }

      if (!e.alive || e.slipping) continue;

      // プレイヤーとの直接接触：ダッシュ体当たり／高速スイング体当たり／上から踏みつけで撃破可能（詰み防止）
      if (aabb(player, e)) {
        const prevBottom = player.y - player.vy * dt;
        const isDashAttack = player.dashTimer > 0;
        const isSwingRam = player.swinging && player.getSpeed() >= 7.5;
        const isStomp = player.vy < 0 && prevBottom >= e.y + e.h * 0.45;

        if (isDashAttack || isSwingRam) {
          if (e.shielded) {
            e.shielded = false;
            callbacks.onScore(CONFIG.SCORE.SHIELD_BREAK);
          }
          this.triggerSlip(e, player.facing, fx, callbacks, false);
        } else if (isStomp) {
          player.vy = CONFIG.PLAYER.JUMP_SPEED * 0.78;
          player.jumpsLeft = CONFIG.PLAYER.MAX_JUMPS;
          if (e.shielded) e.shielded = false;
          this.triggerSlip(e, player.facing, fx, callbacks, false);
        } else if (!player.isInvulnerable()) {
          const hurtP = { x: player.x + 0.1, y: player.y + 0.08, w: player.w - 0.2, h: player.h - 0.16 };
          const hurtE = { x: e.x + 0.1, y: e.y + 0.08, w: e.w - 0.2, h: e.h - 0.16 };
          if (aabb(hurtP, hurtE)) {
            player.takeDamage(pc.x >= ecx ? 1 : -1, fx, callbacks.onPlayerDamaged);
          }
        }
      }

      // 3D メッシュ同期
      if (e.chargeState !== "telegraph") {
        e.mesh.position.set(e.x + e.w * 0.5, e.y + e.h * 0.5, 0);
      }
      if (e.type === "wave") {
        e.mesh.rotation.y = e.time * 2.4;
        if (e.ring) e.ring.rotation.x = e.time * 3.0;
      } else if (e.type === "charger") {
        e.mesh.rotation.y = e.facing < 0 ? 0 : Math.PI;
      }
      e.mat.emissiveIntensity = e.hurtTimer > 0 ? 1.2 : e.chargeState === "telegraph" ? 0.95 : 0.3;
    }

    this.enemies = this.enemies.filter((e) => e.alive);
  }
}
