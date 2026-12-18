// src/fx.js：ヒットストップ、カメラシェイク、3Dパーティクル（Box破片）、トースト通知

import * as THREE from "three";

export class FXManager {
  constructor(scene, toastLayer) {
    this.scene = scene;
    this.toastLayer = toastLayer;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.sharedBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.materialCache = new Map();

    this.particles = [];
    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.hitstopTimer = 0;
  }

  getMaterial(colorHex) {
    if (!this.materialCache.has(colorHex)) {
      this.materialCache.set(
        colorHex,
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.35,
          roughness: 0.4
        })
      );
    }
    return this.materialCache.get(colorHex);
  }

  reset() {
    for (const p of this.particles) {
      this.group.remove(p.mesh);
    }
    this.particles = [];
    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.hitstopTimer = 0;
    if (this.toastLayer) {
      this.toastLayer.innerHTML = "";
    }
  }

  addShake(mag, dur) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTimer = Math.max(this.shakeTimer, dur);
  }

  addHitstop(dur) {
    this.hitstopTimer = Math.max(this.hitstopTimer, dur);
  }

  consumeHitstop(dt) {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return true;
    }
    return false;
  }

  getShakeOffset() {
    if (this.shakeTimer <= 0) return { x: 0, y: 0 };
    return {
      x: (Math.random() - 0.5) * 2 * this.shakeMag,
      y: (Math.random() - 0.5) * 2 * this.shakeMag
    };
  }

  burst(x, y, z, colorHex, count = 10, speed = 7.5, size = 0.16) {
    const mat = this.getMaterial(colorHex);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.sharedBoxGeo, mat);
      const s = size * (0.65 + Math.random() * 0.7);
      mesh.scale.set(s, s, s);
      mesh.position.set(x, y, z + (Math.random() - 0.5) * 0.4);
      this.group.add(mesh);

      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + 2.2,
        vz: (Math.random() - 0.5) * 3.5,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        life: 0.32 + Math.random() * 0.35,
        maxLife: 0.67,
        gravity: 16.0,
        baseScale: s
      });
    }
  }

  spawnGoalConfetti(gx, gy) {
    const colors = [0xfacc15, 0x22d3ee, 0x4ade80, 0xf43f5e, 0xa855f7, 0xffffff];
    for (let i = 0; i < 48; i++) {
      const col = colors[i % colors.length];
      const mesh = new THREE.Mesh(this.sharedBoxGeo, this.getMaterial(col));
      const sx = 0.16 + Math.random() * 0.12;
      const sy = 0.08 + Math.random() * 0.08;
      mesh.scale.set(sx, sy, 0.04);
      mesh.position.set(gx + (Math.random() - 0.5) * 4, gy + 1.5 + Math.random() * 3, (Math.random() - 0.5) * 2);
      this.group.add(mesh);

      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 8,
        vy: 3.5 + Math.random() * 6,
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

  showToast(text, borderColor = "#facc15") {
    if (!this.toastLayer) return;
    while (this.toastLayer.children.length >= 3) {
      this.toastLayer.removeChild(this.toastLayer.firstChild);
    }
    const el = document.createElement("div");
    el.className = "toast-item";
    el.style.borderColor = borderColor;
    el.style.color = borderColor;
    el.textContent = text;
    this.toastLayer.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 1260);
  }

  update(dt) {
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer <= 0) this.shakeMag = 0;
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
  }

  getActiveCount() {
    return this.particles.length;
  }
}
