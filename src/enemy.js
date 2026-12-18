// src/enemy.js：敵AI（地上パトロール・波打ち浮遊・固定砲台）＋強化弾スリップ連鎖吹き飛び

import * as THREE from "three";
import { CONFIG } from "./config.js";
import { audio } from "./audio.js";

function aabbHit(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// 区間ごとの敵配置（序盤控えめ → 中盤1地上＆浮遊 → 中盤2砲台＆浮遊 → 終盤混成）
const ENEMY_SPECS = [
  // 序盤 (0〜14列)
  { type: "ground", x: 11.2, y: 1.0 },

  // 中盤1 (15〜29列)
  { type: "ground", x: 16.0, y: 1.0 },
  { type: "float", x: 21.0, y: 4.8 },
  { type: "ground", x: 24.0, y: 5.0 },
  { type: "turret", x: 31.05, y: 1.0 },

  // 中盤2 (30〜44列)：ターザン区間の上空浮遊敵＆安全島砲台
  { type: "float", x: 34.5, y: 4.5 },
  { type: "turret", x: 36.6, y: 1.0 },
  { type: "float", x: 40.5, y: 4.9 },

  // 終盤 (45〜56列)：見せ場の連続スイング＆壁越え防衛
  { type: "ground", x: 43.5, y: 1.0 },
  { type: "turret", x: 46.5, y: 4.0 },
  { type: "float", x: 50.0, y: 5.1 },
  { type: "ground", x: 49.5, y: 1.0 },
  { type: "turret", x: 53.0, y: 4.0 }
];

export class EnemyManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.enemies = [];

    // 共有ジオメトリ＆共有マテリアル（リトライ時のGPUメモリ増殖を完全防止）
    this.groundGeo = new THREE.BoxGeometry(0.82, 0.82, 0.82);
    this.floatGeo = new THREE.OctahedronGeometry(0.46);
    this.turretGeo = new THREE.BoxGeometry(0.86, 0.86, 0.86);
    this.barrelGeo = new THREE.CylinderGeometry(0.14, 0.17, 0.85, 12);
    this.visorGeo = new THREE.BoxGeometry(0.62, 0.22, 0.14);
    this.coreGeo = new THREE.SphereGeometry(0.11, 10, 10);
    this.muzzleGeo = new THREE.TorusGeometry(0.15, 0.045, 8, 16);
    this.eyeGeo = new THREE.BoxGeometry(0.14, 0.14, 0.12);
    this.browGeo = new THREE.BoxGeometry(0.24, 0.06, 0.14);
    this.ringGeo = new THREE.TorusGeometry(0.62, 0.04, 8, 20);

    this.whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    this.darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
    this.floatRingMat = new THREE.MeshStandardMaterial({ color: 0xe9d5ff, emissive: 0xc084fc, emissiveIntensity: 0.5 });
    this.redGlowMat = new THREE.MeshStandardMaterial({ color: 0xff2a55, emissive: 0xff2a55, emissiveIntensity: 0.92 });
  }

  disposeEnemy(e) {
    this.group.remove(e.mesh);
    if (e.mat) e.mat.dispose();
  }

  reset() {
    for (const e of this.enemies) {
      this.disposeEnemy(e);
    }
    this.enemies = [];
    for (const spec of ENEMY_SPECS) {
      this.enemies.push(this.createEnemy(spec));
    }
  }

  createEnemy(spec) {
    const root = new THREE.Group();
    let mainMat;
    let barrel = null;
    let ring = null;

    if (spec.type === "ground") {
      // 敵1（地上型）：赤い箱＋怒り眉パーツ
      mainMat = new THREE.MeshStandardMaterial({
        color: CONFIG.COLORS.ENEMY_GROUND,
        emissive: 0x9f1239,
        emissiveIntensity: 0.2,
        roughness: 0.4
      });
      const box = new THREE.Mesh(this.groundGeo, mainMat);
      box.castShadow = true;
      box.receiveShadow = true;
      root.add(box);

      const eyeL = new THREE.Mesh(this.eyeGeo, this.whiteMat);
      eyeL.position.set(-0.18, 0.06, 0.4);
      const eyeR = new THREE.Mesh(this.eyeGeo, this.whiteMat);
      eyeR.position.set(0.18, 0.06, 0.4);
      root.add(eyeL, eyeR);

      // 怒り眉パーツ
      const browL = new THREE.Mesh(this.browGeo, this.darkMat);
      browL.position.set(-0.18, 0.22, 0.42);
      browL.rotation.z = -0.35;
      const browR = new THREE.Mesh(this.browGeo, this.darkMat);
      browR.position.set(0.18, 0.22, 0.42);
      browR.rotation.z = 0.35;
      root.add(browL, browR);
    } else if (spec.type === "float") {
      // 敵2（浮遊型）：紫の八面体＋回転リング
      mainMat = new THREE.MeshStandardMaterial({
        color: CONFIG.COLORS.ENEMY_FLOAT,
        emissive: 0x7e22ce,
        emissiveIntensity: 0.35,
        roughness: 0.3
      });
      const oct = new THREE.Mesh(this.floatGeo, mainMat);
      oct.castShadow = true;
      root.add(oct);

      ring = new THREE.Mesh(this.ringGeo, this.floatRingMat);
      root.add(ring);
    } else {
      // 敵3（砲台型）：オレンジのボックス＋バイザー＋目立つ太め砲身＆赤発光マズル
      mainMat = new THREE.MeshStandardMaterial({
        color: CONFIG.COLORS.ENEMY_TURRET,
        emissive: 0xc2410c,
        emissiveIntensity: 0.28,
        roughness: 0.38
      });
      const box = new THREE.Mesh(this.turretGeo, mainMat);
      box.castShadow = true;
      box.receiveShadow = true;
      root.add(box);

      const visor = new THREE.Mesh(this.visorGeo, this.darkMat);
      visor.position.set(0, 0.12, 0.42);
      root.add(visor);

      const coreGlow = new THREE.Mesh(this.coreGeo, this.redGlowMat);
      coreGlow.position.set(0, 0.12, 0.48);
      root.add(coreGlow);

      barrel = new THREE.Group();
      barrel.position.set(0, 0.02, 0.12);
      const cyl = new THREE.Mesh(this.barrelGeo, this.darkMat);
      cyl.rotation.z = -Math.PI * 0.5;
      cyl.position.x = 0.56;
      barrel.add(cyl);

      const muzzle = new THREE.Mesh(this.muzzleGeo, this.redGlowMat);
      muzzle.rotation.y = Math.PI * 0.5;
      muzzle.position.x = 0.98;
      barrel.add(muzzle);
      root.add(barrel);
    }

    const w = 0.82;
    const h = 0.82;
    root.position.set(spec.x + w * 0.5, spec.y + h * 0.5, 0);
    this.group.add(root);

    return {
      type: spec.type,
      x: spec.x,
      y: spec.y,
      baseY: spec.y,
      w,
      h,
      vx: spec.type === "float" ? -CONFIG.ENEMY.FLOAT_SPEED : spec.type === "ground" ? -CONFIG.ENEMY.GROUND_SPEED : 0,
      vy: 0,
      hp:
        spec.type === "turret"
          ? CONFIG.ENEMY.TURRET_HP
          : spec.type === "float"
          ? CONFIG.ENEMY.FLOAT_HP
          : CONFIG.ENEMY.GROUND_HP,
      time: Math.random() * 6,
      shootTimer: 0.9 + Math.random() * 1.1,
      hurtTimer: 0,
      slipping: false,
      slipTimer: 0,
      alive: true,
      mesh: root,
      mat: mainMat,
      barrel,
      ring
    };
  }

  triggerSlip(enemy, dirSign, fx, callbacks, isChain = false) {
    if (!enemy.alive || enemy.slipping) return;
    enemy.slipping = true;
    enemy.slipTimer = CONFIG.ENEMY.SLIP_LIFE;
    enemy.vx = (dirSign || 1) * CONFIG.ENEMY.SLIP_VX;
    enemy.vy = CONFIG.ENEMY.SLIP_VY;

    const combo = callbacks.onCombo();
    const pts = CONFIG.SCORE.SLIP_KILL * combo;
    callbacks.onScore(pts);
    audio.defeat(isChain || combo >= 2);
    fx.addShake(0.18 + Math.min(0.18, combo * 0.04), 0.14);
    fx.addHitstop(0.038);
    fx.burst(enemy.x + enemy.w * 0.5, enemy.y + enemy.h * 0.5, 0, 0xfacc15, 14, 9.5, 0.16);
    fx.showToast(isChain ? `CHAIN x${combo}!! +${pts}` : `BLAST!! +${pts}`, "#facc15");
  }

  update(dt, player, stage, bullets, fx, callbacks) {
    const pc = player.getCenter();

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) continue;

      e.time += dt;
      if (e.hurtTimer > 0) e.hurtTimer = Math.max(0, e.hurtTimer - dt);

      // スリップ高速回転吹き飛び状態（他敵を巻き込んで連鎖撃破！）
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
          if (aabbHit(e, other)) {
            this.triggerSlip(other, Math.sign(e.vx) || 1, fx, callbacks, true);
          }
        }

        if (e.slipTimer <= 0 || e.y < -4) {
          e.alive = false;
          this.disposeEnemy(e);
        }
        continue;
      }

      const ecx = e.x + e.w * 0.5;
      const ecy = e.y + e.h * 0.5;
      const distX = Math.abs(pc.x - ecx);

      if (distX <= CONFIG.ENEMY.ACTIVE_RANGE) {
        if (e.type === "ground") {
          // 地上パトロール：壁・足場の端で折り返す
          const oldVx = e.vx;
          e.x += e.vx * dt;
          if (stage.resolveX(e)) {
            e.vx = -oldVx;
          } else {
            // 前方の足元に床がなければ折り返す
            const probeX = e.vx > 0 ? e.x + e.w + 0.1 : e.x - 0.1;
            const probeY = e.y - 0.15;
            if (!stage.isSolidAtWorld(probeX, probeY)) {
              e.vx = -oldVx;
            }
          }
          e.vy = Math.max(-18, e.vy - CONFIG.PLAYER.GRAVITY_UP * dt);
          e.y += e.vy * dt;
          stage.resolveY(e);
        } else if (e.type === "float") {
          // 波打ち浮遊移動
          const oldVx = e.vx;
          e.x += e.vx * dt;
          if (e.x < 1 || e.x > 58 || stage.resolveX(e)) {
            e.vx = -oldVx;
          }
          e.y = e.baseY + Math.sin(e.time * CONFIG.ENEMY.FLOAT_FREQ) * CONFIG.ENEMY.FLOAT_AMP;
        } else if (e.type === "turret") {
          // 砲台型：プレイヤーを狙って赤い球弾を発射
          const ang = Math.atan2(pc.y - ecy, pc.x - ecx);
          if (e.barrel) e.barrel.rotation.z = ang;

          e.shootTimer -= dt;
          if (e.shootTimer <= 0 && distX < CONFIG.ENEMY.TURRET_RANGE) {
            bullets.spawnEnemyBullet(
              ecx + Math.cos(ang) * 0.55,
              ecy + Math.sin(ang) * 0.55,
              Math.cos(ang) * CONFIG.BULLET.ENEMY_BULLET_SPEED,
              Math.sin(ang) * CONFIG.BULLET.ENEMY_BULLET_SPEED
            );
            e.shootTimer = CONFIG.ENEMY.TURRET_SHOOT_INTERVAL;
          }
        }
      }

      // プレイヤー弾との当たり判定
      for (const pb of bullets.playerBullets) {
        if (pb.life <= 0) continue;
        const hitBox = { x: e.x - pb.r, y: e.y - pb.r, w: e.w + pb.r * 2, h: e.h + pb.r * 2 };
        if (pb.x >= hitBox.x && pb.x <= hitBox.x + hitBox.w && pb.y >= hitBox.y && pb.y <= hitBox.y + hitBox.h) {
          if (pb.powered) {
            this.triggerSlip(e, Math.sign(pb.vx) || player.facing, fx, callbacks, false);
            if (pb.pierce > 0) {
              pb.pierce -= 1;
            } else {
              pb.life = 0;
            }
            break;
          } else {
            pb.life = 0;
            e.hp -= 1;
            e.hurtTimer = 0.12;
            audio.hit();
            fx.burst(pb.x, pb.y, 0, CONFIG.COLORS.BULLET_NORMAL, 6, 6.0, 0.12);
            if (e.hp <= 0) {
              e.alive = false;
              this.disposeEnemy(e);
              const combo = callbacks.onCombo();
              const pts = CONFIG.SCORE.ENEMY_KILL * combo;
              callbacks.onScore(pts);
              audio.defeat(combo >= 2);
              fx.burst(ecx, ecy, 0, e.mat.color.getHex(), 12, 8.0, 0.15);
              if (combo >= 2) fx.showToast(`COMBO x${combo} +${pts}`, "#38bdf8");
              break;
            }
          }
        }
      }

      if (!e.alive || e.slipping) continue;

      // プレイヤーとの直接接触（上から踏めばバウンス撃破、横・下からはダメージ）
      if (aabbHit(player, e)) {
        const prevBottom = player.y - player.vy * dt;
        if (player.vy < 0 && prevBottom >= e.y + e.h * 0.45) {
          player.vy = CONFIG.PLAYER.JUMP_SPEED * 0.78;
          player.jumpsLeft = CONFIG.PLAYER.MAX_JUMPS;
          this.triggerSlip(e, player.facing, fx, callbacks, false);
        } else if (player.hitTimer <= 0) {
          const hurtP = { x: player.x + 0.1, y: player.y + 0.08, w: player.w - 0.2, h: player.h - 0.16 };
          const hurtE = { x: e.x + 0.1, y: e.y + 0.08, w: e.w - 0.2, h: e.h - 0.16 };
          if (aabbHit(hurtP, hurtE)) {
            player.takeDamage(pc.x >= ecx ? 1 : -1, fx, callbacks.onPlayerDamaged);
          }
        }
      }

      // 3D メッシュ同期
      e.mesh.position.set(e.x + e.w * 0.5, e.y + e.h * 0.5, 0);
      if (e.type === "float") {
        e.mesh.rotation.y = e.time * 2.2;
        if (e.ring) e.ring.rotation.x = e.time * 3.0;
      }
      e.mat.emissiveIntensity = e.hurtTimer > 0 ? 1.2 : e.type === "float" ? 0.35 : 0.2;
    }

    this.enemies = this.enemies.filter((e) => e.alive);
  }

  getActiveCount() {
    return this.enemies.length;
  }
}
