// src/bullet.js：通常弾・強化弾（貫通＆シールド破壊）・敵弾（通常・高速スナイパー・追尾ミサイル）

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
    this.powerRingGeo = new THREE.TorusGeometry(CONFIG.BULLET.POWER_RADIUS + 0.14, 0.05, 8, 18);
    this.enemyGeo = new THREE.SphereGeometry(CONFIG.BULLET.ENEMY_BULLET_RADIUS, 10, 10);
    this.sniperGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.9, 8);
    this.homingGeo = new THREE.OctahedronGeometry(0.28);

    this.normalMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x22d3ee, emissiveIntensity: 0.85 });
    this.powerMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.0 });
    this.enemyMat = new THREE.MeshStandardMaterial({ color: 0xff2a55, emissive: 0xff2a55, emissiveIntensity: 0.9 });
    this.sniperMat = new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xf97316, emissiveIntensity: 1.0 });
    this.homingMat = new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xd946ef, emissiveIntensity: 0.95 });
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

  spawnEnemyBullet(x, y, vx, vy, kind = "normal") {
    let mesh;
    if (kind === "sniper") {
      mesh = new THREE.Mesh(this.sniperGeo, this.sniperMat);
      mesh.rotation.z = Math.atan2(vy, vx) - Math.PI * 0.5;
    } else if (kind === "homing") {
      mesh = new THREE.Mesh(this.homingGeo, this.homingMat);
    } else {
      mesh = new THREE.Mesh(this.enemyGeo, this.enemyMat);
    }
    mesh.position.set(x, y, 0);
    this.group.add(mesh);

    this.enemyBullets.push({
      x,
      y,
      vx,
      vy,
      kind,
      r: kind === "homing" ? 0.28 : CONFIG.BULLET.ENEMY_BULLET_RADIUS,
      life: kind === "homing" ? 4.2 : CONFIG.BULLET.ENEMY_BULLET_LIFE,
      mesh
    });
  }

  update(dt, stage, player, fx, callbacks) {
    const pc = player.getCenter();

    for (const b of this.playerBullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      b.mesh.position.set(b.x, b.y, 0);
      if (b.powered) {
        b.mesh.rotation.z += 15 * dt;
        b.mesh.rotation.x += 11 * dt;
      }
      if (stage.isSolidAtWorld(b.x, b.y)) {
        b.life = 0;
        fx.burst(b.x, b.y, 0, b.powered ? 0xfacc15 : 0x38bdf8, 5, 5.5, 0.1);
      }
    }

    for (const eb of this.enemyBullets) {
      if (eb.kind === "homing") {
        // 緩やかな追尾ミサイル弾（ダッシュや射撃打ち消しで対処可能）
        const desired = Math.atan2(pc.y - eb.y, pc.x - eb.x);
        const cur = Math.atan2(eb.vy, eb.vx);
        let diff = desired - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const nextAng = cur + Math.max(-CONFIG.BULLET.HOMING_TURN_RATE * dt, Math.min(CONFIG.BULLET.HOMING_TURN_RATE * dt, diff));
        eb.vx = Math.cos(nextAng) * CONFIG.BULLET.HOMING_BULLET_SPEED;
        eb.vy = Math.sin(nextAng) * CONFIG.BULLET.HOMING_BULLET_SPEED;
        eb.mesh.rotation.z += 7 * dt;
        eb.mesh.rotation.y += 7 * dt;
      }

      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      eb.life -= dt;
      eb.mesh.position.set(eb.x, eb.y, 0);

      if (stage.isSolidAtWorld(eb.x, eb.y)) {
        eb.life = 0;
        fx.burst(eb.x, eb.y, 0, 0xff2a55, 4, 4.5, 0.1);
      }
    }

    // プレイヤー弾 × 敵弾 打ち消し
    for (const pb of this.playerBullets) {
      if (pb.life <= 0) continue;
      for (const eb of this.enemyBullets) {
        if (eb.life <= 0) continue;
        const rSum = pb.r + eb.r + 0.18;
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

    // 敵弾 × プレイヤー
    if (!player.isInvulnerable()) {
      for (const eb of this.enemyBullets) {
        if (eb.life <= 0) continue;
        const dx = eb.x - pc.x;
        const dy = eb.y - pc.y;
        const r = eb.r + 0.28;
        if (dx * dx + dy * dy <= r * r) {
          eb.life = 0;
          player.takeDamage(eb.x < pc.x ? 1 : -1, fx, callbacks.onPlayerDamaged);
          break;
        }
      }
    }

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
}
