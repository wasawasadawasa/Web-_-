// src/boss.js：Stage 4 ラスボス「MAINFRAME CORE-0」（3フェーズ・回転レーザー・下層危険化・衝撃波・撃破演出）

import * as THREE from "three";
import { CONFIG } from "./config.js";
import { audio } from "./audio.js";

export class BossCore {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.active = false;
    this.defeated = false;
    this.dyingTimer = 0;
    this.hp = CONFIG.BOSS.MAX_HP;
    this.maxHp = CONFIG.BOSS.MAX_HP;
    this.phase = 1;

    this.cx = 15.0;
    this.cy = 8.6;
    this.time = 0;
    this.hurtTimer = 0;

    // 攻撃タイマー
    this.laserAngle = 0;
    this.laserState = "idle"; // "idle" | "warn" | "fire"
    this.laserTimer = 1.6;
    this.barrageTimer = 2.0;
    this.summonTimer = 5.0;
    this.shockwaveTimer = 4.0;
    this.shockwaves = [];

    this.floorHazardActive = false;
    this.disposables = [];

    this.coreMesh = null;
    this.coreMat = null;
    this.rings = [];
    this.lasers = [];
    this.floorHazardMesh = null;
  }

  clear() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    for (const d of this.disposables) {
      if (d && typeof d.dispose === "function") d.dispose();
    }
    this.disposables = [];
    this.rings = [];
    this.lasers = [];
    this.shockwaves = [];
    this.active = false;
    this.defeated = false;
    this.floorHazardActive = false;
  }

  spawn(pos) {
    this.clear();
    this.active = true;
    this.defeated = false;
    this.dyingTimer = 0;
    this.hp = this.maxHp;
    this.phase = 1;
    this.cx = pos.x;
    this.cy = pos.y;
    this.time = 0;
    this.hurtTimer = 0;
    this.laserAngle = 0.4;
    this.laserState = "warn";
    this.laserTimer = 1.1;
    this.barrageTimer = 1.8;
    this.summonTimer = 4.5;
    this.shockwaveTimer = 3.5;

    // 巨大な幾何学コア（八面体）
    const coreGeo = new THREE.OctahedronGeometry(1.45);
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.9,
      roughness: 0.2
    });
    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.coreMesh.position.set(this.cx, this.cy, 0);
    this.group.add(this.coreMesh);
    this.disposables.push(coreGeo, this.coreMat);

    // 3重回転外殻リング
    const ringSpecs = [
      { r: 2.1, tube: 0.14, col: 0xffffff },
      { r: 2.7, tube: 0.12, col: 0xfb7185 },
      { r: 3.25, tube: 0.09, col: 0xfacc15 }
    ];
    for (const rs of ringSpecs) {
      const geo = new THREE.TorusGeometry(rs.r, rs.tube, 10, 32);
      const mat = new THREE.MeshStandardMaterial({ color: rs.col, emissive: rs.col, emissiveIntensity: 0.65 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(this.cx, this.cy, 0);
      this.group.add(mesh);
      this.rings.push(mesh);
      this.disposables.push(geo, mat);
    }

    // 回転レーザー3本（フェーズ1〜2は2本、フェーズ3は3本起動）
    const lGeo = new THREE.CylinderGeometry(0.16, 0.16, CONFIG.BOSS.LASER_LEN, 8);
    lGeo.translate(0, CONFIG.BOSS.LASER_LEN * 0.5, 0);
    this.disposables.push(lGeo);
    for (let i = 0; i < 3; i++) {
      const lMat = new THREE.MeshBasicMaterial({ color: 0xff2a55, transparent: true, opacity: 0.85 });
      const mesh = new THREE.Mesh(lGeo, lMat);
      mesh.position.set(this.cx, this.cy, 0.05);
      mesh.visible = false;
      this.group.add(mesh);
      this.lasers.push({ mesh, mat: lMat });
      this.disposables.push(lMat);
    }

    // フェーズ2で起動する下層クリムゾン危険エネルギー床
    const fGeo = new THREE.BoxGeometry(28, 0.7, 1.8);
    const fMat = new THREE.MeshBasicMaterial({ color: 0xff1e42, transparent: true, opacity: 0.55 });
    this.floorHazardMesh = new THREE.Mesh(fGeo, fMat);
    this.floorHazardMesh.position.set(15, 1.35, 0);
    this.floorHazardMesh.visible = false;
    this.group.add(this.floorHazardMesh);
    this.disposables.push(fGeo, fMat);
  }

  getPhase() {
    const ratio = this.hp / this.maxHp;
    if (ratio <= CONFIG.BOSS.PHASE3_RATIO) return 3;
    if (ratio <= CONFIG.BOSS.PHASE2_RATIO) return 2;
    return 1;
  }

  spawnShockwave() {
    const geo = new THREE.TorusGeometry(1.0, 0.14, 10, 36);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(this.cx, this.cy, 0.08);
    this.group.add(mesh);
    this.shockwaves.push({ mesh, geo, mat, radius: 1.5, speed: 9.2, maxRadius: 15.5 });
  }

  update(dt, beatState, player, bullets, enemies, fx, callbacks) {
    if (!this.active) return;

    // 撃破スローモーション演出中
    if (this.defeated) {
      this.dyingTimer -= dt;
      if (Math.random() < 0.45) {
        fx.burst(
          this.cx + (Math.random() - 0.5) * 3.5,
          this.cy + (Math.random() - 0.5) * 3.5,
          0,
          Math.random() < 0.5 ? 0xfacc15 : 0xf43f5e,
          10,
          12.0,
          0.22
        );
      }
      if (this.coreMesh) {
        this.coreMesh.scale.setScalar(Math.max(0.01, this.dyingTimer / 1.2));
        this.coreMesh.rotation.y += 14 * dt;
      }
      if (this.dyingTimer <= 0) {
        this.active = false;
        this.clear();
        callbacks.onBossDefeated();
      }
      return;
    }

    this.time += dt;
    if (this.hurtTimer > 0) this.hurtTimer = Math.max(0, this.hurtTimer - dt);

    // フェーズ移行判定
    const nextPhase = this.getPhase();
    if (nextPhase !== this.phase) {
      this.phase = nextPhase;
      audio.bossPhase();
      fx.spawnWaveRing(this.cx, this.cy, 0xffffff, 1.0, 7.0, 0.5);
      if (this.phase === 2) {
        this.floorHazardActive = true;
        this.floorHazardMesh.visible = true;
        audio.setIntensity(1.18);
        fx.showToast("⚠ PHASE 2: FLOOR HAZARD ACTIVE!", "#fb7185");
      } else if (this.phase === 3) {
        audio.setIntensity(1.38);
        fx.showToast("🔥 FINAL PHASE: OVERDRIVE!!", "#ffffff");
      }
    }

    // コア＆3重リングのビート連動アニメーション
    const pulse = beatState.beatPulse;
    const hoverY = this.cy + Math.sin(this.time * 1.8) * 0.45;
    this.coreMesh.position.y = hoverY;
    this.coreMesh.rotation.y = this.time * (1.2 + this.phase * 0.6);
    this.coreMesh.rotation.x = this.time * 0.8;
    this.coreMesh.scale.setScalar(1 + pulse * 0.14);
    this.coreMat.emissiveIntensity = this.hurtTimer > 0 ? 2.2 : 0.75 + pulse * 0.55;
    this.coreMat.color.setHex(this.hurtTimer > 0 ? 0xffffff : 0xf43f5e);

    this.rings.forEach((r, idx) => {
      r.position.y = hoverY;
      r.rotation.x = this.time * (0.9 + idx * 0.45) * (idx % 2 === 0 ? 1 : -1);
      r.rotation.y = this.time * (0.7 + idx * 0.35);
      r.scale.setScalar(1 + pulse * 0.08);
    });

    const pc = player.getCenter();

    // 1. 回転レーザー攻撃（フェーズ1〜3）
    const activeLaserCount = this.phase === 3 ? 3 : 2;
    this.laserTimer -= dt;
    if (this.laserState === "idle" && this.laserTimer <= 0) {
      this.laserState = "warn";
      this.laserTimer = 0.85;
    } else if (this.laserState === "warn" && this.laserTimer <= 0) {
      this.laserState = "fire";
      this.laserTimer = this.phase === 3 ? 2.6 : 2.2;
    } else if (this.laserState === "fire" && this.laserTimer <= 0) {
      this.laserState = "idle";
      this.laserTimer = this.phase === 3 ? 1.1 : 1.7;
    }

    const rotSpeed = this.phase === 3 ? 0.95 : this.phase === 2 ? 0.72 : 0.55;
    if (this.laserState === "fire") this.laserAngle += rotSpeed * dt;

    for (let i = 0; i < 3; i++) {
      const l = this.lasers[i];
      if (i >= activeLaserCount || this.laserState === "idle") {
        l.mesh.visible = false;
        continue;
      }
      const ang = this.laserAngle + (i * Math.PI * 2) / activeLaserCount;
      l.mesh.visible = this.laserState === "fire" || Math.floor(this.time * 16) % 2 === 0;
      l.mesh.position.set(this.cx, hoverY, 0.05);
      l.mesh.rotation.z = ang - Math.PI * 0.5;
      if (this.laserState === "warn") {
        l.mesh.scale.set(0.28, 1, 0.28);
        l.mat.color.setHex(0xfacc15);
      } else {
        l.mesh.scale.set(1.0 + pulse * 0.3, 1, 1.0);
        l.mat.color.setHex(0xff2a55);

        // レーザー線分とプレイヤー中心の距離判定
        if (!player.isInvulnerable()) {
          const lx = Math.cos(ang);
          const ly = Math.sin(ang);
          const vx = pc.x - this.cx;
          const vy = pc.y - hoverY;
          const proj = Math.max(0, Math.min(CONFIG.BOSS.LASER_LEN, vx * lx + vy * ly));
          const perp = Math.hypot(vx - lx * proj, vy - ly * proj);
          if (perp < 0.48) {
            player.takeDamage(pc.x >= this.cx ? 1 : -1, fx, callbacks.onPlayerDamaged);
          }
        }
      }
    }

    // 2. 放射弾幕＆追尾弾
    this.barrageTimer -= dt;
    if (this.barrageTimer <= 0) {
      if (this.phase === 1) {
        const count = 6;
        const base = this.time;
        for (let i = 0; i < count; i++) {
          const a = base + (i * Math.PI * 2) / count;
          bullets.spawnEnemyBullet(this.cx, hoverY, Math.cos(a) * 7.8, Math.sin(a) * 7.8, "normal");
        }
        this.barrageTimer = 2.4;
      } else if (this.phase === 2) {
        // 追尾ミサイル弾を2発
        const ang = Math.atan2(pc.y - hoverY, pc.x - this.cx);
        bullets.spawnEnemyBullet(this.cx, hoverY, Math.cos(ang + 0.5) * 7.0, Math.sin(ang + 0.5) * 7.0, "homing");
        bullets.spawnEnemyBullet(this.cx, hoverY, Math.cos(ang - 0.5) * 7.0, Math.sin(ang - 0.5) * 7.0, "homing");
        this.barrageTimer = 2.6;
      } else {
        // フェーズ3：追尾＋高速放射
        const ang = Math.atan2(pc.y - hoverY, pc.x - this.cx);
        bullets.spawnEnemyBullet(this.cx, hoverY, Math.cos(ang) * 8.5, Math.sin(ang) * 8.5, "homing");
        for (let k = -1; k <= 1; k++) {
          const a = ang + k * 0.35;
          bullets.spawnEnemyBullet(this.cx, hoverY, Math.cos(a) * 10.5, Math.sin(a) * 10.5, "normal");
        }
        this.barrageTimer = 1.9;
      }
    }

    // 3. フェーズ2〜3：下層危険床＆雑魚召喚
    if (this.floorHazardActive) {
      this.floorHazardMesh.material.opacity = 0.42 + pulse * 0.35;
      if (!player.isInvulnerable() && player.y < 1.65) {
        player.takeDamage(-player.facing, fx, callbacks.onPlayerDamaged);
        player.vy = 11.5; // 跳ね上げて空中戦へ戻す
      }

      this.summonTimer -= dt;
      if (this.summonTimer <= 0 && enemies.enemies.length < 2) {
        const spawnX = pc.x < 15 ? 24.0 : 5.0;
        enemies.spawnDynamic({ type: "wave", x: spawnX, y: 7.5 });
        this.summonTimer = 6.5;
      }
    }

    // 4. フェーズ3：拡大するリング衝撃波（ダッシュ無敵 or ジャンプ回避）
    if (this.phase === 3) {
      this.shockwaveTimer -= dt;
      if (this.shockwaveTimer <= 0) {
        this.spawnShockwave();
        audio.bossPhase();
        this.shockwaveTimer = 3.2;
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += sw.speed * dt;
      sw.mesh.position.set(this.cx, hoverY, 0.08);
      sw.mesh.scale.setScalar(sw.radius);
      sw.mat.opacity = Math.max(0, 1 - sw.radius / sw.maxRadius);

      if (!player.isInvulnerable()) {
        const distP = Math.hypot(pc.x - this.cx, pc.y - hoverY);
        if (Math.abs(distP - sw.radius) < 0.42) {
          player.takeDamage(pc.x >= this.cx ? 1 : -1, fx, callbacks.onPlayerDamaged);
        }
      }

      if (sw.radius >= sw.maxRadius) {
        this.group.remove(sw.mesh);
        sw.geo.dispose();
        sw.mat.dispose();
        this.shockwaves.splice(i, 1);
      }
    }

    // 5. プレイヤー弾 × ボスコア当たり判定
    for (const pb of bullets.playerBullets) {
      if (pb.life <= 0) continue;
      const d = Math.hypot(pb.x - this.cx, pb.y - hoverY);
      if (d <= CONFIG.BOSS.CORE_RADIUS + pb.r) {
        pb.life = 0;
        const dmg = pb.powered ? 2.5 : 1;
        this.hp = Math.max(0, this.hp - dmg);
        this.hurtTimer = 0.1;
        callbacks.onScore(CONFIG.SCORE.BOSS_HIT * (pb.powered ? 2 : 1));
        audio.hit();
        fx.burst(pb.x, pb.y, 0, pb.powered ? 0xfacc15 : 0x38bdf8, pb.powered ? 10 : 5, 8.5, 0.15);

        if (this.hp <= 0) {
          this.defeated = true;
          this.dyingTimer = 1.25;
          for (const l of this.lasers) l.mesh.visible = false;
          audio.bossExplode();
          fx.addSlowmo(0.22, 1.1);
          fx.addShake(CONFIG.CAMERA.SHAKE_BOSS_KILL_MAG, CONFIG.CAMERA.SHAKE_BOSS_KILL_DUR);
          fx.spawnConfetti(this.cx, hoverY);
          fx.showToast("CORE-0 DESTROYED!!", "#4ade80");
          break;
        }
      }
    }
  }
}
