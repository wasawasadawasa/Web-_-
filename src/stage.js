// src/stage.js：課題11-A準拠の60列×9行マップ定義、3Dメッシュ生成、タイル衝突判定、支点・ゴール管理

import * as THREE from "three";
import { CONFIG } from "./config.js";

export const TILE = CONFIG.TILE_SIZE;

// 課題11-A準拠：横60列 × 縦9行（どの行も60文字）
// "#" = ブロック / "." = 空白 / "A" = ワイヤー支点 / "G" = ゴール（1つ）
// 区間設計：
//   0〜14列: 安全な平地＋低い段差・初スイング練習
//  15〜29列: 段差＋地上敵・浮遊敵・砲台敵
//  30〜44列: 連続スイング・ターザン区間（下は危険地帯、途中安全足場＆即復帰対応）
//  45〜59列: クライマックス連続スイング＆壁越え → ゴール "G"
//          0         1         2         3         4         5
//          012345678901234567890123456789012345678901234567890123456789
export const map = [
  "............................................................",
  "..............A....A....A....A...A...A...A...A...A...A......",
  ".........A..................................................",
  "............................................................",
  ".......................###..................................",
  ".............###.....##...##.................###....##......",
  "........##.........##.......##......................##......",
  "......####........###.......###..............###....###..G..",
  "################################....##.....#################"
];

export const MAP_ROWS = map.length;
export const MAP_COLS = map[0].length;
export const WORLD_W = MAP_COLS * TILE;
export const WORLD_H = MAP_ROWS * TILE;

// 落下復帰用の安全チェックポイント（X座標の昇順）
const CHECKPOINTS = [
  { triggerX: 0, x: 2.5, y: 2.0 },
  { triggerX: 14, x: 14.2, y: 4.5 },
  { triggerX: 28, x: 30.2, y: 2.2 },
  { triggerX: 36, x: 36.6, y: 2.2 },
  { triggerX: 43, x: 44.2, y: 2.2 }
];

export class Stage {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.anchors = [];
    this.goalPos = new THREE.Vector2(57.5, 1.5);
    this.goalRect = { x: 57, y: 1, w: 1, h: 2.4 };
    this.goalFlag = null;
    this.goalRing = null;

    this.highlightRing = null;
    this.build();
  }

  // row (0=上, 8=下) を 3D ワールドのブロック下端Yへ変換（行8が y=0..1）
  rowToBottomY(row) {
    return (MAP_ROWS - 1 - row) * TILE;
  }

  worldYToRow(y) {
    return MAP_ROWS - 1 - Math.floor(y / TILE);
  }

  isSolid(col, row) {
    if (col < 0 || col >= MAP_COLS) return true;
    if (row < 0) return false;
    if (row >= MAP_ROWS) return false; // 下の穴は落下できる
    return map[row][col] === "#";
  }

  isSolidAtWorld(x, y) {
    const col = Math.floor(x / TILE);
    const row = this.worldYToRow(y);
    return this.isSolid(col, row);
  }

  getSafeCheckpoint(playerX) {
    let cp = CHECKPOINTS[0];
    for (const c of CHECKPOINTS) {
      if (playerX >= c.triggerX) cp = c;
    }
    return cp;
  }

  build() {
    const blockBodyMat = new THREE.MeshStandardMaterial({
      color: CONFIG.COLORS.BLOCK_BODY,
      roughness: 0.65,
      metalness: 0.15
    });
    const blockTopMat = new THREE.MeshStandardMaterial({
      color: CONFIG.COLORS.BLOCK_TOP,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.18,
      roughness: 0.35,
      metalness: 0.2
    });
    const blockGeo = new THREE.BoxGeometry(TILE, TILE, 1.4);
    const capGeo = new THREE.BoxGeometry(TILE + 0.02, 0.16, 1.48);

    const anchorCoreGeo = new THREE.SphereGeometry(0.28, 16, 16);
    const anchorCoreMat = new THREE.MeshStandardMaterial({
      color: CONFIG.COLORS.ANCHOR_CORE,
      emissive: CONFIG.COLORS.ANCHOR_CORE,
      emissiveIntensity: 0.65,
      roughness: 0.25
    });
    const anchorOuterGeo = new THREE.TorusGeometry(0.46, 0.055, 10, 24);
    const anchorOuterMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.4,
      roughness: 0.3
    });
    const stemGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });

    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const ch = map[r][c];
        const cx = c * TILE + TILE * 0.5;
        const bottomY = this.rowToBottomY(r);
        const cy = bottomY + TILE * 0.5;

        if (ch === "#") {
          const mesh = new THREE.Mesh(blockGeo, blockBodyMat);
          mesh.position.set(cx, cy, 0);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          this.group.add(mesh);

          // 上にブロックがない場合は明るいトップキャップで足場視認性を極大化
          if (!this.isSolid(c, r - 1)) {
            const cap = new THREE.Mesh(capGeo, blockTopMat);
            cap.position.set(cx, bottomY + TILE - 0.06, 0);
            cap.receiveShadow = true;
            this.group.add(cap);
          }
        } else if (ch === "A") {
          const core = new THREE.Mesh(anchorCoreGeo, anchorCoreMat.clone());
          core.position.set(cx, cy, 0);
          this.group.add(core);

          const outer = new THREE.Mesh(anchorOuterGeo, anchorOuterMat.clone());
          outer.position.set(cx, cy, 0);
          this.group.add(outer);

          const stem = new THREE.Mesh(stemGeo, stemMat);
          stem.position.set(cx, cy + 1.25, -0.15);
          this.group.add(stem);

          this.anchors.push({
            x: cx,
            y: cy,
            col: c,
            row: r,
            core,
            outer
          });
        } else if (ch === "G") {
          this.goalPos.set(cx, bottomY + 1.2);
          this.goalRect = { x: c * TILE - 0.15, y: bottomY, w: TILE + 0.3, h: 2.8 };
          this.buildGoalMesh(cx, bottomY);
        }
      }
    }

    // 吸着候補ハイライト用の大きな光るターゲットリング（Torus）
    const hlGeo = new THREE.TorusGeometry(0.76, 0.085, 12, 32);
    const hlMat = new THREE.MeshStandardMaterial({
      color: CONFIG.COLORS.ANCHOR_RING,
      emissive: CONFIG.COLORS.ANCHOR_RING,
      emissiveIntensity: 0.9,
      roughness: 0.2
    });
    this.highlightRing = new THREE.Mesh(hlGeo, hlMat);
    this.highlightRing.visible = false;
    this.group.add(this.highlightRing);

    this.buildHazardStrip();
    this.buildDepthBackdrop();
  }

  buildGoalMesh(cx, bottomY) {
    const pillarGeo = new THREE.CylinderGeometry(0.14, 0.18, 3.0, 12);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: CONFIG.COLORS.GOAL_PILLAR,
      emissive: 0x16a34a,
      emissiveIntensity: 0.45,
      roughness: 0.3
    });
    const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
    leftPillar.position.set(cx - 0.55, bottomY + 1.5, 0);
    leftPillar.castShadow = true;
    this.group.add(leftPillar);

    const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
    rightPillar.position.set(cx + 0.55, bottomY + 1.5, 0);
    rightPillar.castShadow = true;
    this.group.add(rightPillar);

    // ゲート上部バー
    const topBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.26, 0.4),
      new THREE.MeshStandardMaterial({
        color: CONFIG.COLORS.GOAL_FLAG,
        emissive: 0xfacc15,
        emissiveIntensity: 0.55,
        roughness: 0.25
      })
    );
    topBar.position.set(cx, bottomY + 3.05, 0);
    this.group.add(topBar);

    // 回転する金の旗・シンボル（Cone + Box）
    const flagGroup = new THREE.Group();
    flagGroup.position.set(cx, bottomY + 1.75, 0);
    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45),
      new THREE.MeshStandardMaterial({
        color: CONFIG.COLORS.GOAL_FLAG,
        emissive: 0xfacc15,
        emissiveIntensity: 0.85,
        roughness: 0.2
      })
    );
    flagGroup.add(diamond);
    this.group.add(flagGroup);
    this.goalFlag = flagGroup;

    // ゴール回転リング
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.06, 10, 28),
      new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x4ade80,
        emissiveIntensity: 0.7
      })
    );
    ring.position.set(cx, bottomY + 1.75, 0);
    this.group.add(ring);
    this.goalRing = ring;
  }

  buildHazardStrip() {
    // ターザン区間の穴の下に赤い危険帯を配置し、穴の位置を直感的に伝える
    const hazMat = new THREE.MeshStandardMaterial({
      color: 0x9f1239,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.5,
      roughness: 0.4
    });
    for (let c = 0; c < MAP_COLS; c++) {
      if (!this.isSolid(c, MAP_ROWS - 1)) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(TILE, 0.16, 1.3), hazMat);
        strip.position.set(c * TILE + 0.5, -0.5, 0);
        this.group.add(strip);
      }
    }
  }

  buildDepthBackdrop() {
    // 奥行き演出用のシンプルな立体柱＆ライン（Z=-5〜-11、視認性を邪魔しない控えめトーン）
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x162038,
      roughness: 0.85
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.12,
      roughness: 0.6
    });

    for (let x = 2; x < WORLD_W; x += 6) {
      const h = 7 + ((x * 7) % 6);
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, h, 1.4), pillarMat);
      col.position.set(x, h * 0.5 - 1.5, -6.5 - (x % 3) * 1.6);
      this.group.add(col);

      if (x % 12 === 2) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 1.5), accentMat);
        bar.position.set(x, h - 2.2, col.position.z + 0.05);
        this.group.add(bar);
      }
    }

    // 遠い水平ガイドライン（スピード感用）
    const rail = new THREE.Mesh(new THREE.BoxGeometry(WORLD_W + 10, 0.08, 0.1), accentMat);
    rail.position.set(WORLD_W * 0.5, 3.5, -4.5);
    this.group.add(rail);
  }

  // AABB の X 方向タイル衝突解決
  resolveX(entity) {
    const eps = 0.02;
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

  // AABB の Y 方向タイル衝突解決（着地したら true）
  resolveY(entity) {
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

  updateVisuals(timeSec, bestAnchor, activeAnchor) {
    // 支点アニメーション
    for (const a of this.anchors) {
      const isAct = a === activeAnchor;
      a.outer.rotation.z = timeSec * (isAct ? 4.5 : 1.4);
      a.core.material.color.setHex(isAct ? CONFIG.COLORS.ANCHOR_ACTIVE : CONFIG.COLORS.ANCHOR_CORE);
      a.core.material.emissive.setHex(isAct ? CONFIG.COLORS.ANCHOR_ACTIVE : CONFIG.COLORS.ANCHOR_CORE);
    }

    // 吸着候補リング（Torus）表示
    const target = activeAnchor || bestAnchor;
    if (target) {
      this.highlightRing.visible = true;
      this.highlightRing.position.set(target.x, target.y, 0.05);
      const pulse = activeAnchor ? 1.15 : 1.0 + Math.sin(timeSec * 8) * 0.1;
      this.highlightRing.scale.setScalar(pulse);
      this.highlightRing.rotation.z = timeSec * (activeAnchor ? 5 : 2.5);
      const col = activeAnchor ? CONFIG.COLORS.ANCHOR_ACTIVE : CONFIG.COLORS.ANCHOR_RING;
      this.highlightRing.material.color.setHex(col);
      this.highlightRing.material.emissive.setHex(col);
    } else {
      this.highlightRing.visible = false;
    }

    // ゴール回転演出
    if (this.goalFlag) {
      this.goalFlag.rotation.y = timeSec * 2.8;
      this.goalFlag.position.y = this.goalPos.y + 0.55 + Math.sin(timeSec * 3.5) * 0.14;
    }
    if (this.goalRing) {
      this.goalRing.rotation.x = Math.sin(timeSec * 2.0) * 0.35;
      this.goalRing.rotation.y = timeSec * 1.8;
    }
  }
}
