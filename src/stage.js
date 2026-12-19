// src/stage.js：レベルデータから3Dネオンエッジ足場・スパース支点・ビート連動幾何学背景・ワールド内チュートリアルを生成

import * as THREE from "three";
import { CONFIG } from "./config.js";

export const TILE = CONFIG.TILE_SIZE;

// 外部画像ゼロでワールド内チュートリアル看板を描く CanvasTexture
function makeTutorialTexture(title, sub, done) {
  const c = document.createElement("canvas");
  c.width = 384;
  c.height = 128;
  const g = c.getContext("2d");

  g.fillStyle = done ? "rgba(22, 163, 74, 0.26)" : "rgba(10, 18, 38, 0.72)";
  g.strokeStyle = done ? "#4ade80" : "#22d3ee";
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(6, 6, 372, 116, 16);
  g.fill();
  g.stroke();

  g.textAlign = "center";
  g.fillStyle = done ? "#4ade80" : "#facc15";
  g.font = "900 32px Segoe UI, sans-serif";
  g.fillText(done ? "✓ " + title + " OK!" : title, 192, 54);

  g.fillStyle = "#e2e8f0";
  g.font = "bold 22px Segoe UI, Hiragino Kaku Gothic ProN, sans-serif";
  g.fillText(sub, 192, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class Stage {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.map = [];
    this.rows = 0;
    this.cols = 0;
    this.worldW = 0;
    this.worldH = 0;
    this.level = null;

    this.anchors = [];
    this.tutorials = [];
    this.bgMonoliths = [];
    this.bgCubes = [];
    this.edgeMats = [];
    this.disposables = [];

    this.goalPos = null;
    this.goalRect = null;
    this.goalFlag = null;
    this.goalRing = null;

    // 唯一のロックオン支点用：二重回転リング＋照準ガイド線
    this.lockGroup = null;
    this.lockOuter = null;
    this.lockInner = null;
    this.aimGuideLine = null;
    this.aimGuidePosAttr = null;
  }

  clear() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    for (const d of this.disposables) {
      if (d && typeof d.dispose === "function") d.dispose();
    }
    this.disposables = [];
    this.anchors = [];
    this.tutorials = [];
    this.bgMonoliths = [];
    this.bgCubes = [];
    this.edgeMats = [];
    this.goalPos = null;
    this.goalRect = null;
    this.goalFlag = null;
    this.goalRing = null;
    this.lockGroup = null;
    this.aimGuideLine = null;
  }

  load(level) {
    this.clear();
    this.level = level;
    this.map = level.map;
    this.rows = this.map.length;
    this.cols = this.map[0].length;
    this.worldW = this.cols * TILE;
    this.worldH = this.rows * TILE;

    const theme = level.theme;
    this.scene.background = new THREE.Color(theme.bg);
    this.scene.fog = new THREE.FogExp2(theme.fog, theme.fogDensity);

    const blockGeo = new THREE.BoxGeometry(TILE, TILE, 1.5);
    const edgeGeo = new THREE.EdgesGeometry(blockGeo);
    const capGeo = new THREE.BoxGeometry(TILE + 0.02, 0.14, 1.56);

    const blockMat = new THREE.MeshStandardMaterial({
      color: theme.blockBody,
      roughness: 0.62,
      metalness: 0.25
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: theme.blockEdge,
      emissive: theme.blockEdge,
      emissiveIntensity: 0.45,
      roughness: 0.25
    });
    const edgeMat = new THREE.LineBasicMaterial({
      color: theme.blockEdge,
      transparent: true,
      opacity: 0.55
    });
    this.edgeMats.push(capMat, edgeMat);

    const anchorCoreGeo = new THREE.SphereGeometry(0.28, 16, 16);
    const anchorRingGeo = new THREE.TorusGeometry(0.48, 0.055, 10, 24);
    const stemGeo = new THREE.CylinderGeometry(0.03, 0.03, 3.0, 6);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });

    this.disposables.push(blockGeo, edgeGeo, capGeo, blockMat, capMat, edgeMat, anchorCoreGeo, anchorRingGeo, stemGeo, stemMat);

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const ch = this.map[r][c];
        const cx = c * TILE + 0.5;
        const bottomY = this.rowToBottomY(r);
        const cy = bottomY + 0.5;

        if (ch === "#") {
          const mesh = new THREE.Mesh(blockGeo, blockMat);
          mesh.position.set(cx, cy, 0);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          this.group.add(mesh);

          // 表面タイルにのみネオンエッジ＆トップ発光ラインを付与（視認性＆描画軽量化の両立）
          const openTop = !this.isSolid(c, r - 1);
          const openSide = !this.isSolid(c - 1, r) || !this.isSolid(c + 1, r);
          if (openTop || openSide) {
            const edges = new THREE.LineSegments(edgeGeo, edgeMat);
            mesh.add(edges);
          }
          if (openTop) {
            const cap = new THREE.Mesh(capGeo, capMat);
            cap.position.set(cx, bottomY + TILE - 0.05, 0);
            this.group.add(cap);
          }
        } else if (ch === "A") {
          const coreMat = new THREE.MeshStandardMaterial({
            color: theme.accent,
            emissive: theme.accent,
            emissiveIntensity: 0.7
          });
          const ringMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: theme.accent,
            emissiveIntensity: 0.5
          });
          this.disposables.push(coreMat, ringMat);

          const core = new THREE.Mesh(anchorCoreGeo, coreMat);
          core.position.set(cx, cy, 0);
          const ring = new THREE.Mesh(anchorRingGeo, ringMat);
          ring.position.set(cx, cy, 0);
          const stem = new THREE.Mesh(stemGeo, stemMat);
          stem.position.set(cx, cy + 1.65, -0.18);
          this.group.add(core, ring, stem);

          this.anchors.push({
            id: this.anchors.length,
            x: cx,
            y: cy,
            col: c,
            row: r,
            core,
            ring,
            coreMat,
            ringMat
          });
        } else if (ch === "G") {
          this.goalPos = new THREE.Vector2(cx, bottomY + 1.4);
          this.goalRect = { x: c * TILE - 0.2, y: bottomY, w: TILE + 0.4, h: 3.0 };
          this.buildGoal(cx, bottomY);
        }
      }
    }

    this.buildLockOnVisuals();
    this.buildTutorials(level.tutorials || []);
    this.buildBeatBackdrop(theme);
  }

  buildLockOnVisuals() {
    // 唯一のロックオン支点に表示する二重回転リング
    this.lockGroup = new THREE.Group();
    const outerGeo = new THREE.TorusGeometry(0.84, 0.075, 10, 32);
    const innerGeo = new THREE.OctahedronGeometry(0.45);
    const outerMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true });
    this.disposables.push(outerGeo, innerGeo, outerMat, innerMat);

    this.lockOuter = new THREE.Mesh(outerGeo, outerMat);
    this.lockInner = new THREE.Mesh(innerGeo, innerMat);
    this.lockGroup.add(this.lockOuter, this.lockInner);
    this.lockGroup.visible = false;
    this.group.add(this.lockGroup);

    // マウス照準 → ロックオン支点への細いガイド線
    const lineGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(6);
    this.aimGuidePosAttr = new THREE.BufferAttribute(positions, 3);
    lineGeo.setAttribute("position", this.aimGuidePosAttr);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.55 });
    this.disposables.push(lineGeo, lineMat);
    this.aimGuideLine = new THREE.Line(lineGeo, lineMat);
    this.aimGuideLine.visible = false;
    this.group.add(this.aimGuideLine);
  }

  buildTutorials(list) {
    const planeGeo = new THREE.PlaneGeometry(4.6, 1.5);
    this.disposables.push(planeGeo);

    for (const t of list) {
      const tex = makeTutorialTexture(t.title, t.sub, false);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
      this.disposables.push(tex, mat);
      const mesh = new THREE.Mesh(planeGeo, mat);
      mesh.position.set(t.x, t.y, -1.0);
      this.group.add(mesh);

      this.tutorials.push({
        ...t,
        done: false,
        mesh,
        mat,
        tex
      });
    }
  }

  completeTutorial(triggerName, fx, onScore, audio) {
    for (const t of this.tutorials) {
      if (!t.done && t.trigger === triggerName) {
        t.done = true;
        const newTex = makeTutorialTexture(t.title, t.sub, true);
        this.disposables.push(newTex);
        t.mat.map = newTex;
        t.mat.needsUpdate = true;
        audio.tutorialDone();
        fx.spawnWaveRing(t.x, t.y, 0x4ade80, 0.8, 3.2, 0.4);
        fx.showToast(`✓ ${t.title} CLEAR! +100`, "#4ade80");
        onScore(CONFIG.SCORE.TUTORIAL_STEP);
      }
    }
  }

  buildGoal(cx, bottomY) {
    const pGeo = new THREE.CylinderGeometry(0.14, 0.18, 3.2, 12);
    const pMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 0.7 });
    const topGeo = new THREE.BoxGeometry(1.7, 0.25, 0.45);
    const flagGeo = new THREE.OctahedronGeometry(0.48);
    const flagMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 0.9 });
    const ringGeo = new THREE.TorusGeometry(0.95, 0.06, 10, 28);
    this.disposables.push(pGeo, pMat, topGeo, flagGeo, flagMat, ringGeo);

    const l = new THREE.Mesh(pGeo, pMat);
    l.position.set(cx - 0.6, bottomY + 1.6, 0);
    const r = new THREE.Mesh(pGeo, pMat);
    r.position.set(cx + 0.6, bottomY + 1.6, 0);
    const bar = new THREE.Mesh(topGeo, flagMat);
    bar.position.set(cx, bottomY + 3.25, 0);
    this.goalFlag = new THREE.Mesh(flagGeo, flagMat);
    this.goalFlag.position.set(cx, bottomY + 1.8, 0);
    this.goalRing = new THREE.Mesh(ringGeo, pMat);
    this.goalRing.position.set(cx, bottomY + 1.8, 0);

    this.group.add(l, r, bar, this.goalFlag, this.goalRing);
  }

  buildBeatBackdrop(theme) {
    // 遠景：ビート連動で伸縮・発光する巨大な幾何学モノリス群（背景を抑えて前景の敵弾・ギミックをくっきり浮かす）
    const monoGeo = new THREE.BoxGeometry(1.8, 1, 1.8);
    const monoMat = new THREE.MeshStandardMaterial({
      color: theme.blockBody,
      emissive: theme.accent,
      emissiveIntensity: 0.08,
      roughness: 0.78
    });
    const monoEdgeGeo = new THREE.EdgesGeometry(monoGeo);
    const monoEdgeMat = new THREE.LineBasicMaterial({ color: theme.accent, transparent: true, opacity: 0.16 });

    // 中景：浮遊する幾何学キューブ群
    const cubeGeo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
    const cubeMat = new THREE.MeshStandardMaterial({
      color: theme.secondary,
      emissive: theme.secondary,
      emissiveIntensity: 0.35,
      wireframe: true
    });

    this.disposables.push(monoGeo, monoMat, monoEdgeGeo, monoEdgeMat, cubeGeo, cubeMat);
    this.edgeMats.push(monoMat, monoEdgeMat);

    for (let x = -4; x < this.worldW + 10; x += 5.5) {
      const baseH = 9 + ((Math.abs(x * 13) | 0) % 9);
      const m = new THREE.Mesh(monoGeo, monoMat);
      m.add(new THREE.LineSegments(monoEdgeGeo, monoEdgeMat));
      m.scale.set(1, baseH, 1);
      m.position.set(x, baseH * 0.5 - 3, -9.5 - ((Math.abs(x) | 0) % 4) * 2.2);
      this.group.add(m);
      this.bgMonoliths.push({ mesh: m, baseH, phase: x * 0.3 });
    }

    for (let x = 2; x < this.worldW + 4; x += 4.5) {
      const c = new THREE.Mesh(cubeGeo, cubeMat);
      const baseY = 3 + ((x * 7) % 10);
      c.position.set(x, baseY, -4.5 - (x % 3) * 1.4);
      this.group.add(c);
      this.bgCubes.push({ mesh: c, baseY, phase: x * 0.7 });
    }

    // 奥のネオン水平グリッド線（疾走感＆ビート発光）
    for (let y = 2; y <= 14; y += 3) {
      const railGeo = new THREE.BoxGeometry(this.worldW + 24, 0.06, 0.06);
      const rail = new THREE.Mesh(railGeo, monoEdgeMat);
      rail.position.set(this.worldW * 0.5, y, -6.5);
      this.disposables.push(railGeo);
      this.group.add(rail);
    }
  }

  rowToBottomY(row) {
    return (this.rows - 1 - row) * TILE;
  }

  worldYToRow(y) {
    return this.rows - 1 - Math.floor(y / TILE);
  }

  isSolid(col, row) {
    if (col < 0 || col >= this.cols) return true;
    if (row < 0) return false;
    if (row >= this.rows) return false;
    return this.map[row][col] === "#";
  }

  isSolidAtWorld(x, y) {
    const col = Math.floor(x / TILE);
    const row = this.worldYToRow(y);
    return this.isSolid(col, row);
  }

  resolveX(entity) {
    const eps = 0.03;
    const minRow = this.worldYToRow(entity.y + entity.h - eps);
    const maxRow = this.worldYToRow(entity.y + eps);

    if (entity.vx > 0) {
      const rightCol = Math.floor((entity.x + entity.w) / TILE);
      for (let r = minRow; r <= maxRow; r++) {
        if (this.isSolid(rightCol, r)) {
          entity.x = rightCol * TILE - entity.w;
          entity.vx = 0;
          return true;
        }
      }
    } else if (entity.vx < 0) {
      const leftCol = Math.floor(entity.x / TILE);
      for (let r = minRow; r <= maxRow; r++) {
        if (this.isSolid(leftCol, r)) {
          entity.x = (leftCol + 1) * TILE;
          entity.vx = 0;
          return true;
        }
      }
    }
    return false;
  }

  resolveY(entity, dynamicPlatforms = [], onPlatformLand = null) {
    const eps = 0.04;
    const leftCol = Math.floor((entity.x + eps) / TILE);
    const rightCol = Math.floor((entity.x + entity.w - eps) / TILE);
    let landed = false;

    if (entity.vy <= 0) {
      const bottomRow = this.worldYToRow(entity.y);
      for (let c = leftCol; c <= rightCol; c++) {
        if (this.isSolid(c, bottomRow)) {
          entity.y = this.rowToBottomY(bottomRow) + TILE;
          entity.vy = 0;
          landed = true;
          break;
        }
      }

      // 動く足場・崩れる足場の上面着地チェック
      if (!landed && dynamicPlatforms.length > 0) {
        const prevBottom = entity.y - entity.vy * 0.035;
        for (const p of dynamicPlatforms) {
          const platTop = p.y + p.h;
          const overlapX = entity.x + entity.w > p.x + 0.05 && entity.x < p.x + p.w - 0.05;
          if (overlapX && prevBottom >= platTop - 0.35 && entity.y <= platTop + 0.08) {
            entity.y = platTop;
            entity.vy = 0;
            landed = true;
            if (onPlatformLand) onPlatformLand(p);
            break;
          }
        }
      }
    } else {
      const topRow = this.worldYToRow(entity.y + entity.h);
      for (let c = leftCol; c <= rightCol; c++) {
        if (this.isSolid(c, topRow)) {
          entity.y = this.rowToBottomY(topRow) - entity.h;
          entity.vy = 0;
          break;
        }
      }
    }
    return landed;
  }

  updateVisuals(timeSec, beatState, lockedAnchor, activeAnchor, aimWorld) {
    const pulse = beatState.beatPulse;

    // 1. 背景モノリス＆浮遊キューブのビート同期
    for (const m of this.bgMonoliths) {
      const stretch = 1 + pulse * 0.09 * (0.6 + 0.4 * Math.sin(m.phase + timeSec));
      m.mesh.scale.y = m.baseH * stretch;
    }
    for (const c of this.bgCubes) {
      c.mesh.rotation.x = timeSec * 0.8 + c.phase;
      c.mesh.rotation.y = timeSec * 1.1 + c.phase;
      c.mesh.position.y = c.baseY + Math.sin(timeSec * 1.6 + c.phase) * 0.35;
      c.mesh.scale.setScalar(0.95 + pulse * 0.25);
    }

    // 足場エッジ＆モノリスのビート脈動（眩しすぎない絶妙なコントラスト）
    if (this.edgeMats.length >= 2) {
      this.edgeMats[0].emissiveIntensity = 0.36 + pulse * 0.4;
      this.edgeMats[1].opacity = 0.45 + pulse * 0.32;
    }
    if (this.edgeMats.length >= 4) {
      this.edgeMats[2].emissiveIntensity = 0.06 + pulse * 0.1;
      this.edgeMats[3].opacity = 0.14 + pulse * 0.14;
    }

    // 2. 支点の拍動（背景と同化しないようシアン/ライム/ゴールドで明確に差別化）
    const baseAnchorCol = this.level && this.level.id === 2 ? 0x22d3ee : (this.level ? this.level.theme.accent : 0x22d3ee);
    for (const a of this.anchors) {
      const isAct = a === activeAnchor;
      const isLock = a === lockedAnchor;
      a.ring.rotation.z = timeSec * (isAct ? 5.0 : 1.5);
      a.ring.scale.setScalar(1 + pulse * 0.16);
      const col = isAct ? 0xfacc15 : isLock ? 0x4ade80 : baseAnchorCol;
      a.coreMat.color.setHex(col);
      a.coreMat.emissive.setHex(col);
    }

    // 3. 唯一のロックオン支点リング＆照準からの細いガイド線
    const target = activeAnchor || lockedAnchor;
    if (target && this.lockGroup) {
      this.lockGroup.visible = true;
      this.lockGroup.position.set(target.x, target.y, 0.08);
      this.lockOuter.rotation.z = timeSec * (activeAnchor ? 5.5 : 3.2);
      this.lockInner.rotation.z = -timeSec * 4.0;
      this.lockInner.rotation.x = timeSec * 2.5;
      const s = activeAnchor ? 1.15 : 1.0 + pulse * 0.14;
      this.lockGroup.scale.setScalar(s);

      if (aimWorld && !activeAnchor && this.aimGuideLine) {
        this.aimGuideLine.visible = true;
        const arr = this.aimGuidePosAttr.array;
        arr[0] = aimWorld.x;
        arr[1] = aimWorld.y;
        arr[2] = 0.06;
        arr[3] = target.x;
        arr[4] = target.y;
        arr[5] = 0.06;
        this.aimGuidePosAttr.needsUpdate = true;
      } else if (this.aimGuideLine) {
        this.aimGuideLine.visible = false;
      }
    } else {
      if (this.lockGroup) this.lockGroup.visible = false;
      if (this.aimGuideLine) this.aimGuideLine.visible = false;
    }

    // 4. ゴール回転
    if (this.goalFlag && this.goalPos) {
      this.goalFlag.rotation.y = timeSec * 2.8;
      this.goalFlag.position.y = this.goalPos.y + 0.4 + Math.sin(timeSec * 3.5) * 0.15;
    }
    if (this.goalRing) {
      this.goalRing.rotation.x = Math.sin(timeSec * 2.0) * 0.35;
      this.goalRing.rotation.y = timeSec * 2.0;
      this.goalRing.scale.setScalar(1 + pulse * 0.15);
    }
  }
}
