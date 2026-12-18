// src/bullet.js：通常弾（連射・敵弾相殺）＆強化弾（サイズ2倍・貫通・吹き飛ばし）＆敵弾

import * as THREE from "three";
import { CONFIG } from "./config.js";
import { audio } from "./audio.js";

export class BulletManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.playerBullets = [];
    this.enemyBullets = [];

    this.normalGeo = new THREE.SphereGeometry(CONFIG.BULLET.NORMAL_RADIUS, 10, 10);
    this.powerGeo = new THREE.SphereGeometry(CONFIG.BULLET.POWER_RADIUS, 14, 14);
    this.powerRingGeo = new THREE.TorusGeometry(CONFIG.BULLET.POWER_RADIUS + 0.12, 0.045, 8, 18);
    this.enemyGeo = new THREE.SphereGeometry(CONFIG.BULLET.ENEMY_BULLET_RADIUS, 10, 10);

    this.normalMat = new THREE.MeshStandardMaterial({
      color: CONFIG.COLORS.BULLET_NORMAL,
      emissive: CONFIG.COLORS.BULLET_NORMAL,
      emissiveIntensity: 0.75,
      roughness: 0.2
    });
    this.powerMat = new THREE.MeshStandardMaterial({
      color: CONFIG.COLORS.BULLET_POWER,
      emissive: 0xfacc15,
      emissiveIntensity: 0.95,
      roughness: 0.15
    });
    this.enemyMat = new THREE.MeshStandardMaterial({
      color: CONFIG.COLORS.BULLET_ENEMY,
      emissive: 0xff2a55,
      emissiveIntensity: 0.8,
      roughness: 0.2
    });
  }

  reset() {
    for (const b of this.playerBullets) this.group.remove(b.mesh);
    for (const eb of this.enemyBullets) this.group.remove(eb.mesh);
    this.playerBullets = [];
    this.enemyBullets = [];
  }

  spawnPlayerBullet(x, y, angle, powered) {
    const speed = powered ? CONFIG.BULLET.POWER_SPEED : CONFIG.BULLET.NORMAL_SPEED;
    let mesh;
    if (powered) {
      mesh = new THREE.Group();
      mesh.add(new THREE.Mesh(this.powerGeo, this.powerMat));
      mesh.add(new THREE.Mesh(this.powerRingGeo, this.powerMat));
    } else {
      mesh = new THREE.Mesh(this.normalGeo, this.normalMat);
    }
    mesh.position.set(x, y, 0);
    this.group.add(mesh);

    this.playerBullets.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: powered ? CONFIG.BULLET.POWER_RADIUS : CONFIG.BULLET.NORMAL_RADIUS,
      powered,
      pierce: powered ? CONFIG.BULLET.POWER_PIERCE : 0,
      life: powered ? CONFIG.BULLET.POWER_LIFE : CONFIG.BULLET.NORMAL_LIFE,
      mesh
    });
  }

  spawnEnemyBullet(x, y, vx, vy) {
    const mesh = new THREE.Mesh(this.enemyGeo, this.enemyMat);
    mesh.position.set(x, y, 0);
    this.group.add(mesh);

    this.enemyBullets.push({
      x,
      y,
      vx,
      vy,
      r: CONFIG.BULLET.ENEMY_BULLET_RADIUS,
      life: CONFIG.BULLET.ENEMY_BULLET_LIFE,
      mesh
    });
  }

  update(dt, stage, player, fx, callbacks) {
    // プレイヤー弾更新
    for (const b of this.playerBullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      b.mesh.position.set(b.x, b.y, 0);
      if (b.powered) {
        b.mesh.rotation.z += 14 * dt;
        b.mesh.rotation.x += 10 * dt;
      }
      if (stage.isSolidAtWorld(b.x, b.y)) {
        b.life = 0;
        fx.burst(b.x, b.y, 0, b.powered ? CONFIG.COLORS.BULLET_POWER : CONFIG.COLORS.BULLET_NORMAL, 5, 5.0, 0.1);
      }
    }

    // 敵弾更新
    for (const eb of this.enemyBullets) {
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      eb.life -= dt;
      eb.mesh.position.set(eb.x, eb.y, 0);
      if (stage.isSolidAtWorld(eb.x, eb.y)) {
        eb.life = 0;
        fx.burst(eb.x, eb.y, 0, CONFIG.COLORS.BULLET_ENEMY, 4, 4.5, 0.1);
      }
    }

    // プレイヤー弾 × 敵弾 の打ち消し判定
    for (const pb of this.playerBullets) {
      if (pb.life <= 0) continue;
      for (const eb of this.enemyBullets) {
        if (eb.life <= 0) continue;
        const rSum = pb.r + eb.r + 0.14;
        const dx = pb.x - eb.x;
        const dy = pb.y - eb.y;
        if (dx * dx + dy * dy <= rSum * rSum) {
          eb.life = 0;
          if (!pb.powered) pb.life = 0;
          callbacks.onScore(CONFIG.SCORE.BULLET_CANCEL);
          audio.cancelBullet();
          fx.burst(eb.x, eb.y, 0, 0x38bdf8, 7, 6.0, 0.12);
        }
      }
    }

    // 敵弾 × プレイヤー 当たり判定
    if (player.hitTimer <= 0) {
      const px = player.x + player.w * 0.5;
      const py = player.y + player.h * 0.5;
      for (const eb of this.enemyBullets) {
        if (eb.life <= 0) continue;
        const dx = eb.x - px;
        const dy = eb.y - py;
        const r = eb.r + 0.3;
        if (dx * dx + dy * dy <= r * r) {
          eb.life = 0;
          player.takeDamage(eb.x < px ? 1 : -1, fx, callbacks.onPlayerDamaged);
          break;
        }
      }
    }

    // 寿命切れメッシュの確実な破棄
    for (let i = this.playerBullets.length - 1; i >= 0; i--) {
      if (this.playerBullets[i].life <= 0) {
        this.group.remove(this.playerBullets[i].mesh);
        this.playerBullets.splice(i, 1);
      }
    }
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      if (this.enemyBullets[i].life <= 0) {
        this.group.remove(this.enemyBullets[i].mesh);
        this.enemyBullets.splice(i, 1);
      }
    }
  }

  getActiveCount() {
    return this.playerBullets.length + this.enemyBullets.length;
  }
}
