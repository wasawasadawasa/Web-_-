// src/levels.js：長尺化（116〜132列）・床大幅削減・最小ジョイント＆ダッシュ必須の全4ステージ

function buildGrid(cols, rows, drawFn) {
  const grid = Array.from({ length: rows }, () => Array(cols).fill("."));

  const fillRect = (x0, y0, w, h, ch = "#") => {
    for (let x = x0; x < x0 + w; x++) {
      for (let y = y0; y < y0 + h; y++) {
        const r = rows - 1 - y;
        if (r >= 0 && r < rows && x >= 0 && x < cols) {
          grid[r][x] = ch;
        }
      }
    }
  };

  const setTile = (x, y, ch) => {
    const r = rows - 1 - y;
    if (r >= 0 && r < rows && x >= 0 && x < cols) {
      grid[r][x] = ch;
    }
  };

  drawFn({ fillRect, setTile });
  return grid.map((row) => row.join(""));
}

export const LEVELS = [
  // =========================================================================
  // STAGE 1: NEON DISTRICT（116列 × 14行 / 最小3ジョイント・ギミック0・敵2体）
  // 序盤ダッシュ必須ギャップ(13u) → 必須1点スイング(18u) → 1点+ダッシュ大渓谷(21u) → 賭けスイング(20u)
  // =========================================================================
  {
    id: 0,
    code: "STAGE 01",
    name: "NEON DISTRICT",
    story: "空中ダッシュと最小限のロープ支点だけで大渓谷を飛び越えろ。",
    bpm: 128,
    trackIndex: 0,
    isBoss: false,
    parTime: 48,
    theme: {
      bg: 0x070d1c,
      fog: 0x070d1c,
      fogDensity: 0.016,
      accent: 0x22d3ee,
      secondary: 0x38bdf8,
      blockBody: 0x16223d,
      blockEdge: 0x22d3ee,
      lightColor: 0xbae6fd
    },
    start: { x: 2.5, y: 3.0 },
    map: buildGrid(116, 14, ({ fillRect, setTile }) => {
      // 1. 基本移動・ジャンプ確認の短い助走足場 (0..7: y=3 → 8..11: y=4)
      fillRect(0, 0, 8, 3, "#");
      fillRect(8, 0, 4, 4, "#");

      // 2. ダッシュ必須ギャップ (12..24, 幅13u, ジョイントなし・逃げ道ゼロ) → 着地島 (25..31, y=4)
      fillRect(25, 0, 7, 4, "#");

      // 3. ダッシュ → ロープ支点接続 → 振り子解放コンボ渓谷 (32..50, 幅19u) → 中盤島 (51..56, y=4)
      fillRect(51, 0, 6, 4, "#");

      // 転：必須1ジョイント＋ダッシュ大渓谷 (57..75, 幅19u) → 高め小島 (76..81, y=5)
      fillRect(76, 0, 6, 5, "#");

      // 結：最後の一発勝負スイング渓谷 (82..100, 幅19u) → ゴール島 (101..115, y=5)
      fillRect(101, 0, 15, 5, "#");

      // 最小限の3ジョイント（余分な支点ゼロ）
      setTile(40, 11, "A");
      setTile(65, 11, "A");
      setTile(90, 11, "A");

      setTile(112, 5, "G");
    }),
    tutorials: [
      { id: "dash", x: 11.5, y: 7.4, title: "DASH", sub: "2段ジャンプ + Shift / E", trigger: "dash", clearX: 25.0 },
      { id: "swing", x: 34.5, y: 8.2, title: "DASH → ROPE", sub: "左クリック長押しでスイング", trigger: "swing", clearX: 51.0 }
    ],
    gimmicks: [
      { type: "hazard", x: 12, y: 0.2, w: 13 },
      { type: "hazard", x: 32, y: 0.2, w: 19 },
      { type: "hazard", x: 57, y: 0.2, w: 19 },
      { type: "hazard", x: 82, y: 0.2, w: 19 }
    ],
    enemies: [
      { type: "patrol", x: 53.0, y: 4.0 },
      { type: "patrol", x: 106.0, y: 5.0 }
    ]
  },

  // =========================================================================
  // STAGE 2: VERTICAL SPIRE（124列 × 14行 / 最小4ジョイント・ギミック2・敵3体）
  // 高台ダイブスイング → タメ漕ぎ上昇スイング(+3u) → 崩れ足場＋ダッシュ → 頂上への大賭けスイング
  // =========================================================================
  {
    id: 1,
    code: "STAGE 02",
    name: "VERTICAL SPIRE",
    story: "振り子のタメと解放ブーストで高層空間を登り詰めろ。",
    bpm: 138,
    trackIndex: 1,
    isBoss: false,
    parTime: 56,
    theme: {
      bg: 0x130820,
      fog: 0x130820,
      fogDensity: 0.016,
      accent: 0xe879f9,
      secondary: 0xc084fc,
      blockBody: 0x26153f,
      blockEdge: 0xe879f9,
      lightColor: 0xf5d0fe
    },
    start: { x: 2.5, y: 9.0 },
    map: buildGrid(124, 14, ({ fillRect, setTile }) => {
      // 起：高台スタート (0..9, y=9) → ダイブ必須1ジョイント渓谷 (10..28, 幅19u) → 中段島 (29..37, y=4)
      fillRect(0, 0, 10, 9, "#");
      fillRect(29, 0, 9, 4, "#");

      // 承：タメ漕ぎ上昇スイング (38..55, 幅18u, y=4->7) → 高台島 (56..64, y=7)
      fillRect(56, 0, 9, 7, "#");

      // 転：シビアスイング → 崩れる小足場 → ダッシュで着地島 (91..97, y=7)
      fillRect(91, 0, 7, 7, "#");

      // 結：頂上への大賭け上昇スイング (98..114, 幅17u, y=7->9) → ゴール島 (115..123, y=9)
      fillRect(115, 0, 9, 9, "#");

      // 最小4ジョイント
      setTile(18, 11, "A");
      setTile(46, 11, "A");
      setTile(73, 12, "A");
      setTile(106, 12, "A");

      setTile(121, 9, "G");
    }),
    tutorials: [],
    gimmicks: [
      { type: "pulseLaser", x: 60.5, y: 7.0, h: 4.0 },
      { type: "crumblePlatform", x: 80.5, y: 6.5, w: 2.8 },
      { type: "hazard", x: 10, y: 0.2, w: 19 },
      { type: "hazard", x: 38, y: 0.2, w: 18 },
      { type: "hazard", x: 65, y: 0.2, w: 26 },
      { type: "hazard", x: 98, y: 0.2, w: 17 }
    ],
    enemies: [
      { type: "charger", x: 33.5, y: 4.0 },
      { type: "wave", x: 85.5, y: 8.2 },
      { type: "sniper", x: 117.5, y: 9.0 }
    ]
  },

  // =========================================================================
  // STAGE 3: CORE APPROACH（132列 × 14行 / 最小4ジョイント・ギミック1・敵3体）
  // 序盤ダッシュ必須(13u) → 2ジョイント32u大峡谷 → 動く足場＋極限1点スイング(21u) → 最終スイング
  // =========================================================================
  {
    id: 2,
    code: "STAGE 03",
    name: "CORE APPROACH",
    story: "途切れた足場と数点のジョイントだけで、132列の空中回廊を横断せよ。",
    bpm: 145,
    trackIndex: 2,
    isBoss: false,
    parTime: 62,
    theme: {
      bg: 0x0c0b12,
      fog: 0x0c0b12,
      fogDensity: 0.016,
      accent: 0xf59e0b,
      secondary: 0x22d3ee,
      blockBody: 0x1a1724,
      blockEdge: 0xf59e0b,
      lightColor: 0xfef3c7
    },
    start: { x: 2.5, y: 5.0 },
    map: buildGrid(132, 14, ({ fillRect, setTile }) => {
      // 起：極小スタート島 (0..8, y=5) → ダッシュ必須ギャップ (9..21, 幅13u) → 小島 (22..27, y=5)
      fillRect(0, 0, 9, 5, "#");
      fillRect(22, 0, 6, 5, "#");

      // 承：2ジョイントのみで渡る32u大峡谷 (28..59) → 中継島 (60..68, y=6)
      fillRect(60, 0, 9, 6, "#");

      // 転：動く足場 (70.5..76.5) → 極限1点＋ダッシュ渓谷 (79..97, 幅19u) → 終盤小島 (98..104, y=6)
      fillRect(98, 0, 7, 6, "#");

      // 結：最終上昇スイング (105..122, 幅18u, y=6->8) → ゴール島 (123..131, y=8)
      fillRect(123, 0, 9, 8, "#");

      // 最小4ジョイント
      setTile(36, 11, "A");
      setTile(50, 12, "A");
      setTile(87, 12, "A");
      setTile(113, 12, "A");

      setTile(129, 8, "G");
    }),
    tutorials: [],
    gimmicks: [
      { type: "movingPlatform", x1: 70.5, y1: 6.0, x2: 76.5, y2: 6.0, w: 2.8, speed: 1.2 },
      { type: "hazard", x: 9, y: 0.2, w: 13 },
      { type: "hazard", x: 28, y: 0.2, w: 32 },
      { type: "hazard", x: 69, y: 0.2, w: 29 },
      { type: "hazard", x: 105, y: 0.2, w: 18 }
    ],
    enemies: [
      { type: "shield", x: 64.0, y: 6.0 },
      { type: "wave", x: 91.5, y: 7.8 },
      { type: "sniper", x: 125.5, y: 8.0 }
    ]
  },

  // =========================================================================
  // STAGE 4 / BOSS: MAINFRAME CORE-0（30列 × 14行 / 厳選2ジョイント）
  // =========================================================================
  {
    id: 3,
    code: "BOSS",
    name: "MAINFRAME CORE-0",
    story: "左右2点のジョイントで攻撃をかわし、水平射撃でメインフレームを破壊せよ！",
    bpm: 152,
    trackIndex: 3,
    isBoss: true,
    parTime: 65,
    theme: {
      bg: 0x16060b,
      fog: 0x16060b,
      fogDensity: 0.015,
      accent: 0xf43f5e,
      secondary: 0xffffff,
      blockBody: 0x2b101b,
      blockEdge: 0xf43f5e,
      lightColor: 0xffe4e6
    },
    start: { x: 4.5, y: 1.0 },
    map: buildGrid(30, 14, ({ fillRect, setTile }) => {
      fillRect(0, 0, 30, 1, "#");
      fillRect(0, 0, 1, 14, "#");
      fillRect(29, 0, 1, 14, "#");

      // 左右階段足場（1段ジャンプで登れて水平射撃がコア y=6.8 に命中）
      fillRect(1, 2, 3, 1, "#");
      fillRect(5, 4, 4, 1, "#");
      fillRect(26, 2, 3, 1, "#");
      fillRect(21, 4, 4, 1, "#");
      fillRect(12, 3, 6, 1, "#");

      // 厳選2ジョイント（4 -> 2へ削減し、スイングの判断と緊張感を高める）
      setTile(9, 11, "A");
      setTile(21, 11, "A");
    }),
    tutorials: [],
    gimmicks: [],
    enemies: [],
    bossPos: { x: 15.0, y: 6.8 }
  }
];
