// src/gimmicks.js：6種のステージギミック（ジャンプパッド・ブーストリング・動く足場・崩れる足場・ビートレーザー・ハザード）＋チェックポイント

import * as THREE from "three";
import { CONFIG } from "./config.js";
import { audio } from "./audio.js";

function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export class GimmickManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.items = [];
    this.checkpoints = [];
    this.disposables = [];

    // 共有ジオメトリ
    this.padGeo = new THREE.BoxGeometry(1.3, 0.24, 1.3);
    this.padArrowGeo = new THREE.ConeGeometry(0.28, 0.45, 4);
    this.boostGeo = new THREE.TorusGeometry(1.15, 0.12, 10, 28);
    this.cpPillarGeo = new THREE.CylinderGeometry(0.12, 0.16, 2.2, 8);
    this.cpOrbGeo = new THREE.OctahedronGeometry(0.32);
    this.spikeGeo = new THREE.ConeGeometry(0.32, 0.65, 4);
  }

  clear() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    for (const d of this.disposables) {
      if (d && typeof d.dispose === "function") d.dispose();
    }
    this.disposables = [];
    this.items = [];
    this.checkpoints = [];
  }

  load(level) {
    this.clear();
    const accent = level.theme.accent;

    // チェックポイント生成
    for (const cp of level.checkpoints || []) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        emissive: 0x334155,
        emissiveIntensity: 0.4
      });
      this.disposables.push(mat);

      const g = new THREE.Group();
      const pillar = new THREE.Mesh(this.cpPillarGeo, mat);
      pillar.position.set(cp.x, cp.y + 1.1, -0.3);
      const orb = new THREE.Mesh(this.cpOrbGeo, mat);
      orb.position.set(cp.x, cp.y + 2.4, -0.3);
      g.add(pillar, orb);
      this.group.add(g);

      this.checkpoints.push({
        x: cp.x,
        y: cp.y,
        activated: false,
        mat,
        orb
      });
    }

    // ギミック生成
    for (const spec of level.gimmicks || []) {
      if (spec.type === "jumpPad") {
        const mat = new THREE.MeshStandardMaterial({
          color: 0x4ade80,
          emissive: 0x22c55e,
          emissiveIntensity: 0.75
        });
        this.disposables.push(mat);
        const mesh = new THREE.Group();
        const base = new THREE.Mesh(this.padGeo, mat);
        base.position.set(0, 0.12, 0);
        const arrow = new THREE.Mesh(this.padArrowGeo, mat);
        arrow.position.set(0, 0.55, 0);
        mesh.add(base, arrow);
        mesh.position.set(spec.x, spec.y, 0);
        this.group.add(mesh);

        this.items.push({
          type: "jumpPad",
          x: spec.x - 0.65,
          y: spec.y,
          w: 1.3,
          h: 0.55,
          cx: spec.x,
          cy: spec.y + 0.25,
          powerY: spec.powerY || CONFIG.GIMMICK.JUMPPAD_VY,
          powerX: spec.powerX || 0,
          cooldown: 0,
          mesh,
          arrow
        });
      } else if (spec.type === "boostRing") {
        // ステージ3のオレンジ背景ともくっきり分離する明るいシアン＆イエロー二重カラー
        const ringCol = level.id === 2 ? 0x22d3ee : 0xfacc15;
        const mat = new THREE.MeshStandardMaterial({
          color: ringCol,
          emissive: ringCol,
          emissiveIntensity: 0.9
        });
        this.disposables.push(mat);
        const mesh = new THREE.Mesh(this.boostGeo, mat);
        mesh.position.set(spec.x, spec.y, 0);
        mesh.rotation.y = Math.PI * 0.22;
        this.group.add(mesh);

        this.items.push({
          type: "boostRing",
          cx: spec.x,
          cy: spec.y,
          vx: spec.vx || CONFIG.GIMMICK.BOOST_SPEED,
          vy: spec.vy || 3.0,
          cooldown: 0,
          mesh,
          mat
        });
      } else if (spec.type === "movingPlatform") {
        const w = spec.w || 2.8;
        const h = 0.45;
        const geo = new THREE.BoxGeometry(w, h, 1.4);
        const edgeGeo = new THREE.EdgesGeometry(geo);
        const mat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          emissive: accent,
          emissiveIntensity: 0.25
        });
        const lineMat = new THREE.LineBasicMaterial({ color: accent });
        this.disposables.push(geo, edgeGeo, mat, lineMat);

        const mesh = new THREE.Mesh(geo, mat);
        mesh.add(new THREE.LineSegments(edgeGeo, lineMat));
        mesh.position.set(spec.x1 + w * 0.5, spec.y1 + h * 0.5, 0);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.group.add(mesh);

        this.items.push({
          type: "movingPlatform",
          x1: spec.x1,
          y1: spec.y1,
          x2: spec.x2,
          y2: spec.y2,
          x: spec.x1,
          y: spec.y1,
          prevX: spec.x1,
          prevY: spec.y1,
          w,
          h,
          speed: spec.speed || 1.4,
          phase: 0,
          mesh
        });
      } else if (spec.type === "crumblePlatform") {
        const w = spec.w || 2.4;
        const h = 0.45;
        const geo = new THREE.BoxGeometry(w, h, 1.35);
        const mat = new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.35
        });
        this.disposables.push(geo, mat);

        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(spec.x + w * 0.5, spec.y + h * 0.5, 0);
        this.group.add(mesh);

        this.items.push({
          type: "crumblePlatform",
          x: spec.x,
          y: spec.y,
          w,
          h,
          state: "solid", // "solid" | "shaking" | "gone"
          timer: 0,
          mesh,
          mat
        });
      } else if (spec.type === "pulseLaser") {
        const h = spec.h || 4.0;
        const emitGeo = new THREE.BoxGeometry(0.5, 0.3, 0.5);
        const emitMat = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0xf43f5e, emissiveIntensity: 0.4 });
        const beamGeo = new THREE.CylinderGeometry(0.14, 0.14, h, 8);
        const beamMat = new THREE.MeshBasicMaterial({ color: 0xff2a55, transparent: true, opacity: 0.9 });
        this.disposables.push(emitGeo, emitMat, beamGeo, beamMat);

        const g = new THREE.Group();
        const bot = new THREE.Mesh(emitGeo, emitMat);
        bot.position.set(spec.x, spec.y + 0.15, 0);
        const top = new THREE.Mesh(emitGeo, emitMat);
        top.position.set(spec.x, spec.y + h - 0.15, 0);
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(spec.x, spec.y + h * 0.5, 0);
        g.add(bot, top, beam);
        this.group.add(g);

        this.items.push({
          type: "pulseLaser",
          x: spec.x - 0.22,
          y: spec.y,
          w: 0.44,
          h,
          beam,
          beamMat,
          active: false
        });
      } else if (spec.type === "hazard") {
        const w = spec.w || 4;
        const mat = new THREE.MeshStandardMaterial({
          color: 0xf43f5e,
          emissive: 0xe11d48,
          emissiveIntensity: 0.7
        });
        this.disposables.push(mat);

        const g = new THREE.Group();
        for (let i = 0; i < w; i++) {
          const spike = new THREE.Mesh(this.spikeGeo, mat);
          spike.position.set(spec.x + i + 0.5, spec.y + 0.3, 0);
          g.add(spike);
        }
        this.group.add(g);

        this.items.push({
          type: "hazard",
          x: spec.x,
          y: spec.y,
          w,
          h: 0.65
        });
      }
    }
  }

  // 動的足場（動く足場・崩れる足場）の着地サポート用リスト
  getSolidPlatforms() {
    const out = [];
    for (const item of this.items) {
      if (item.type === "movingPlatform") {
        out.push(item);
      } else if (item.type === "crumblePlatform" && item.state !== "gone") {
        out.push(item);
      }
    }
    return out;
  }

  update(dt, timeSec, beatState, player, fx, callbacks) {
    const pc = player.getCenter();

    // チェックポイント判定
    for (const cp of this.checkpoints) {
      cp.orb.rotation.y = timeSec * 2.5;
      cp.orb.position.y = cp.y + 2.4 + Math.sin(timeSec * 3.5) * 0.15;
      if (!cp.activated && Math.abs(pc.x - cp.x) < 1.3 && Math.abs(pc.y - (cp.y + 1.0)) < 2.2) {
        cp.activated = true;
        cp.mat.color.setHex(0x4ade80);
        cp.mat.emissive.setHex(0x22c55e);
        cp.mat.emissiveIntensity = 0.95;
        audio.checkpoint();
        fx.spawnWaveRing(cp.x, cp.y + 1.5, 0x4ade80, 0.4, 2.8, 0.4);
        fx.showToast("CHECKPOINT SAVED", "#4ade80");
        callbacks.onCheckpoint(cp.x, cp.y + 0.1);
      }
    }

    for (const item of this.items) {
      if (item.type === "jumpPad") {
        if (item.cooldown > 0) item.cooldown = Math.max(0, item.cooldown - dt);
        item.arrow.position.y = 0.55 + beatState.beatPulse * 0.25;
        if (item.cooldown <= 0 && aabb(player, item)) {
          item.cooldown = 0.22;
          player.swinging = false;
          player.anchor = null;
          player.vy = item.powerY;
          if (item.powerX !== 0) player.vx = Math.sign(item.powerX) * Math.max(Math.abs(player.vx), Math.abs(item.powerX) * 2.5);
          player.onGround = false;
          player.jumpsLeft = CONFIG.PLAYER.MAX_JUMPS;
          player.scaleX = 0.72;
          player.scaleY = 1.38;
          audio.jumpPad();
          fx.spawnWaveRing(item.cx, item.cy, 0x4ade80, 0.5, 2.6, 0.32);
          fx.burst(item.cx, item.cy, 0, 0x4ade80, 10, 8.0, 0.14);
        }
      } else if (item.type === "boostRing") {
        if (item.cooldown > 0) item.cooldown = Math.max(0, item.cooldown - dt);
        item.mesh.rotation.z = timeSec * 2.4;
        item.mesh.scale.setScalar(1 + beatState.beatPulse * 0.14);
        const d = Math.hypot(pc.x - item.cx, pc.y - item.cy);
        if (item.cooldown <= 0 && d < CONFIG.GIMMICK.BOOST_RADIUS) {
          item.cooldown = 0.45;
          player.swinging = false;
          player.anchor = null;
          player.vx = item.vx;
          player.vy = item.vy;
          player.jumpsLeft = CONFIG.PLAYER.MAX_JUMPS;
          player.releaseGraceTimer = CONFIG.GIMMICK.BOOST_POWER_GRACE;
          audio.boostRing();
          fx.addFovKick(CONFIG.GIMMICK.BOOST_FOV_ADD);
          fx.addSlowmo(0.45, 0.08);
          fx.spawnWaveRing(item.cx, item.cy, 0xfacc15, 0.8, 3.8, 0.38);
          fx.burst(item.cx, item.cy, 0, 0xfacc15, 16, 10.0, 0.16);
          fx.showToast("⚡ BOOST RING! +150", "#facc15");
          callbacks.onScore(CONFIG.SCORE.BOOST_RING);
        }
      } else if (item.type === "movingPlatform") {
        item.prevX = item.x;
        item.prevY = item.y;
        item.phase += dt * item.speed;
        const t = 0.5 - 0.5 * Math.cos(item.phase);
        item.x = item.x1 + (item.x2 - item.x1) * t;
        item.y = item.y1 + (item.y2 - item.y1) * t;
        item.mesh.position.set(item.x + item.w * 0.5, item.y + item.h * 0.5, 0);
      } else if (item.type === "crumblePlatform") {
        if (item.state === "shaking") {
          item.timer -= dt;
          item.mesh.position.x = item.x + item.w * 0.5 + (Math.random() - 0.5) * 0.14;
          item.mat.color.setHex(0xf43f5e);
          if (item.timer <= 0) {
            item.state = "gone";
            item.timer = CONFIG.GIMMICK.CRUMBLE_RESPAWN;
            item.mesh.visible = false;
            fx.burst(item.x + item.w * 0.5, item.y + item.h * 0.5, 0, 0xf59e0b, 10, 6.5, 0.15);
          }
        } else if (item.state === "gone") {
          item.timer -= dt;
          if (item.timer <= 0) {
            item.state = "solid";
            item.mesh.visible = true;
            item.mesh.position.x = item.x + item.w * 0.5;
            item.mat.color.setHex(0xf59e0b);
          }
        }
      } else if (item.type === "pulseLaser") {
        // ビート4拍周期に完全同期：拍0-1 OFF / 拍2 細い予兆点滅 / 拍3 本発射ON
        const b = beatState.barBeat;
        if (b === 3) {
          item.active = true;
          item.beam.visible = true;
          item.beam.scale.set(1.1 + beatState.beatPulse * 0.4, 1, 1.1);
          item.beamMat.color.setHex(0xff2a55);
          item.beamMat.opacity = 0.92;
          if (!player.isInvulnerable() && aabb(player, item)) {
            player.takeDamage(-player.facing, fx, callbacks.onPlayerDamaged);
          }
        } else if (b === 2) {
          item.active = false;
          item.beam.visible = Math.floor(beatState.beatPhase * 8) % 2 === 0;
          item.beam.scale.set(0.28, 1, 0.28);
          item.beamMat.color.setHex(0xfacc15);
          item.beamMat.opacity = 0.65;
        } else {
          item.active = false;
          item.beam.visible = false;
        }
      } else if (item.type === "hazard") {
        if (aabb(player, item)) {
          callbacks.onHazardHit();
        }
      }
    }
  }

  triggerCrumble(platform) {
    if (platform.type === "crumblePlatform" && platform.state === "solid") {
      platform.state = "shaking";
      platform.timer = CONFIG.GIMMICK.CRUMBLE_DELAY;
    }
  }
}
