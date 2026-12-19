// src/fx.js：ヒットストップ、スローモーション、カメラシェイク、3D破片パーティクル、ダッシュ残像、紙吹雪

import * as THREE from "three";
import { CONFIG } from "./config.js";

export class FXManager {
  constructor(scene, toastLayer) {
    this.scene = scene;
    this.toastLayer = toastLayer;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.sharedBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.ghostGeo = new THREE.CapsuleGeometry(0.28, 0.34, 6, 10);
    this.ringGeo = new THREE.TorusGeometry(0.6, 0.06, 8, 24);
    this.materialCache = new Map();

    this.particles = [];
    this.ghosts = [];
    this.rings = [];

    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.hitstopTimer = 0;
    this.slowmoTimer = 0;
    this.slowmoScale = 1.0;
    this.fovKick = 0;
  }

  getMaterial(colorHex) {
    if (!this.materialCache.has(colorHex)) {
      this.materialCache.set(
        colorHex,
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.45,
          roughness: 0.35
        })
      );
    }
    return this.materialCache.get(colorHex);
  }

  reset() {
    for (const p of this.particles) this.group.remove(p.mesh);
    for (const g of this.ghosts) {
      this.group.remove(g.mesh);
      g.mat.dispose();
    }
    for (const r of this.rings) {
      this.group.remove(r.mesh);
      r.mat.dispose();
    }
    this.particles = [];
    this.ghosts = [];
    this.rings = [];
    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.hitstopTimer = 0;
    this.slowmoTimer = 0;
    this.slowmoScale = 1.0;
    this.fovKick = 0;
    if (this.toastLayer) this.toastLayer.innerHTML = "";
  }

  addShake(mag, dur) {
    this.shakeMag = Math.min(CONFIG.CAMERA.MAX_SHAKE, Math.max(this.shakeMag, mag));
    this.shakeTimer = Math.max(this.shakeTimer, dur);
  }

  addHitstop(dur) {
    this.hitstopTimer = Math.max(this.hitstopTimer, dur);
  }

  addSlowmo(scale, dur) {
    this.slowmoScale = Math.min(this.slowmoScale, scale);
    this.slowmoTimer = Math.max(this.slowmoTimer, dur);
  }

  addFovKick(amount) {
    this.fovKick = Math.min(16, Math.max(this.fovKick, amount));
  }

  getTimeScale(realDt) {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - realDt);
      return 0;
    }
    if (this.slowmoTimer > 0) {
      this.slowmoTimer = Math.max(0, this.slowmoTimer - realDt);
      if (this.slowmoTimer <= 0) this.slowmoScale = 1.0;
      return this.slowmoScale;
    }
    return 1.0;
  }

  getShakeOffset() {
    if (this.shakeTimer <= 0) return { x: 0, y: 0 };
    return {
      x: (Math.random() - 0.5) * 2 * this.shakeMag,
      y: (Math.random() - 0.5) * 2 * this.shakeMag
    };
  }

  burst(x, y, z, colorHex, count = 10, speed = 8.0, size = 0.16) {
    const mat = this.getMaterial(colorHex);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.sharedBoxGeo, mat);
      const s = size * (0.65 + Math.random() * 0.7);
      mesh.scale.set(s, s, s);
      mesh.position.set(x, y, z + (Math.random() - 0.5) * 0.4);
      this.group.add(mesh);

      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.3 + Math.random() * 0.9);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + 2.0,
        vz: (Math.random() - 0.5) * 3.5,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        life: 0.3 + Math.random() * 0.38,
        maxLife: 0.68,
        gravity: 16.0,
        baseScale: s
      });
    }
  }

  // ダッシュ・高速移動時の残像（ゴーストメッシュ）
  spawnGhost(x, y, rotZ, colorHex = 0x22d3ee) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.55
    });
    const mesh = new THREE.Mesh(this.ghostGeo, mat);
    mesh.position.set(x, y, -0.04);
    mesh.rotation.z = rotZ;
    this.group.add(mesh);
    this.ghosts.push({ mesh, mat, life: 0.24, maxLife: 0.24 });
  }

  // 波形リング（ジャンプパッド・ブーストリング・チュートリアル達成・ボス衝撃波演出）
  spawnWaveRing(x, y, colorHex, startScale = 0.6, endScale = 3.0, dur = 0.35) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(x, y, 0.1);
    mesh.scale.setScalar(startScale);
    this.group.add(mesh);
    this.rings.push({ mesh, mat, startScale, endScale, life: dur, maxLife: dur });
  }

  spawnConfetti(cx, cy) {
    const colors = [0xfacc15, 0x22d3ee, 0x4ade80, 0xf43f5e, 0xe879f9, 0xffffff];
    for (let i = 0; i < 56; i++) {
      const col = colors[i % colors.length];
      const mesh = new THREE.Mesh(this.sharedBoxGeo, this.getMaterial(col));
      const sx = 0.18 + Math.random() * 0.14;
      mesh.scale.set(sx, sx * 0.5, 0.05);
      mesh.position.set(cx + (Math.random() - 0.5) * 6, cy + 1 + Math.random() * 4, (Math.random() - 0.5) * 2.5);
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 10,
        vy: 4 + Math.random() * 7,
        vz: (Math.random() - 0.5) * 4,
        rx: (Math.random() - 0.5) * 12,
        ry: (Math.random() - 0.5) * 12,
        life: 1.8 + Math.random() * 1.4,
        maxLife: 3.2,
        gravity: 5.5,
        baseScale: sx
      });
    }
  }

  showToast(text, color = "#facc15") {
    if (!this.toastLayer) return;
    while (this.toastLayer.children.length >= 3) {
      this.toastLayer.removeChild(this.toastLayer.firstChild);
    }
    const el = document.createElement("div");
    el.className = "toast-item";
    el.style.borderColor = color;
    el.style.color = color;
    el.textContent = text;
    this.toastLayer.appendChild(el);
    window.setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 1150);
  }

  update(dt) {
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer <= 0) this.shakeMag = 0;
    }
    if (this.fovKick > 0) {
      this.fovKick = Math.max(0, this.fovKick - 26 * dt);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      const t = Math.max(0.01, p.life / p.maxLife);
      p.mesh.scale.setScalar(p.baseScale * Math.min(1, t * 1.6));
    }

    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.life -= dt;
      if (g.life <= 0) {
        this.group.remove(g.mesh);
        g.mat.dispose();
        this.ghosts.splice(i, 1);
        continue;
      }
      const ratio = g.life / g.maxLife;
      g.mat.opacity = ratio * 0.52;
      g.mesh.scale.setScalar(0.85 + ratio * 0.15);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.group.remove(r.mesh);
        r.mat.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      const s = r.startScale + (r.endScale - r.startScale) * (1 - Math.pow(1 - p, 2));
      r.mesh.scale.setScalar(s);
      r.mat.opacity = (1 - p) * 0.85;
    }
  }
}
