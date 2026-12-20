// src/levels.js：ロープアクション中心・長尺マリオ風起承転結・ギミック/敵を厳選した全4ステージ（CPなし）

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
  // STAGE 1: NEON DISTRICT（88列 × 14行 / ロープ基本＆連続スイング導入 / 128 BPM）
  // 起：平地→小段差 / 承：初ロープ谷→高台 / 転：3連続スイング区間 / 結：階段→ゴール
  // =========================================================================
  {
    id: 0,
    code: "STAGE 01",
    name: "NEON DISTRICT",
    story: "ロープを掴んで振り子で飛び、ネオン都市を駆け抜けろ。",
    bpm: 128,
    trackIndex: 0,
    isBoss: false,
    parTime: 44,
    theme: {
      bg: 0x070d1c,
      fog: 0x070d1c,
      fogDensity: 0.017,
      accent: 0x22d3ee,
      secondary: 0x38bdf8,
      blockBody: 0x16223d,
      blockEdge: 0x22d3ee,
      lightColor: 0xbae6fd
    },
    start: { x: 2.5, y: 1.0 },
    map: buildGrid(88, 14, ({ fillRect, setTile }) => {
      // 起：安全な平地 → 小段差（0..25）
      fillRect(0, 0, 26, 1, "#");
      fillRect(12, 1, 4, 1, "#"); // y=2
      fillRect(16, 1, 4, 2, "#"); // y=3
      fillRect(20, 1, 6, 3, "#"); // y=4

      // 承：最初のロープ谷（26..33）→ 中盤高台＆マリオ風浮き足場（34..51）
      fillRect(34, 0, 18, 4, "#");
      fillRect(40, 6, 5, 1, "#"); // 上段の小足場

      // 転：見せ場の3連続ロープスイング区間（52..77）
      fillRect(61, 0, 4, 4, "#"); // 中継の安心小島
      fillRect(78, 0, 10, 5, "#"); // 結：ゴールテラス

      // スパースなロープ支点（間隔8〜10uでリズムよく連続スイング）
      setTile(29, 10, "A");
      setTile(55, 10, "A");
      setTile(65, 11, "A");
      setTile(73, 11, "A");

      setTile(84, 5, "G");
    }),
    tutorials: [
      { id: "swing", x: 29.0, y: 12.2, title: "WIRE SWING", sub: "左クリック長押しでスイング", trigger: "swing" },
      { id: "shoot", x: 42.5, y: 9.2, title: "SHOT", sub: "右クリック / F で向き方向へ射撃", trigger: "shoot" },
      { id: "dash", x: 63.0, y: 7.4, title: "AIR DASH", sub: "Shift / E で空中ダッシュ", trigger: "dash" }
    ],
    gimmicks: [
      { type: "hazard", x: 26, y: 0.2, w: 8 },
      { type: "hazard", x: 52, y: 0.2, w: 9 },
      { type: "hazard", x: 65, y: 0.2, w: 13 }
    ],
    enemies: [
      { type: "patrol", x: 17.5, y: 3.0 },
      { type: "patrol", x: 38.0, y: 4.0 },
      { type: "wave", x: 48.0, y: 5.5 },
      { type: "patrol", x: 80.5, y: 5.0 }
    ]
  },

  // =========================================================================
  // STAGE 2: VERTICAL SPIRE（92列 × 14行 / 高低差＆連続スイング / 138 BPM）
  // ジャンプ台は象徴的な1箇所のみ、ブーストリング0、敵5体
  // =========================================================================
  {
    id: 1,
    code: "STAGE 02",
    name: "VERTICAL SPIRE",
    story: "高層ビルからダイブし、ロープと足場を繋いで頂上を目指せ。",
    bpm: 138,
    trackIndex: 1,
    isBoss: false,
    parTime: 52,
    theme: {
      bg: 0x130820,
      fog: 0x130820,
      fogDensity: 0.017,
      accent: 0xe879f9,
      secondary: 0xc084fc,
      blockBody: 0x26153f,
      blockEdge: 0xe879f9,
      lightColor: 0xf5d0fe
    },
    start: { x: 2.5, y: 9.0 },
    map: buildGrid(92, 14, ({ fillRect, setTile }) => {
      // 起：高台スタート（0..11, y=9）→ ダイブ谷（12..19）
      fillRect(0, 0, 12, 9, "#");
      // 承：下層平地＆小段差（20..45）
      fillRect(20, 0, 26, 2, "#");
      fillRect(30, 2, 5, 1, "#"); // y=3
      // 上昇後の中段テラス（49..59, y=7）
      fillRect(49, 0, 11, 7, "#");
      // 転：高空連続ロープスイング（60..81）＋中継小島
      fillRect(69, 5, 4, 1, "#");
      // 結：頂上ゴール（82..91, y=8）
      fillRect(82, 0, 10, 8, "#");

      // ロープ支点（間隔8〜10u）
      setTile(15, 10, "A");
      setTile(46, 10, "A");
      setTile(63, 12, "A");
      setTile(72, 12, "A");
      setTile(79, 12, "A");

      setTile(88, 8, "G");
    }),
    tutorials: [],
    gimmicks: [
      { type: "hazard", x: 12, y: 0.2, w: 8 },
      { type: "pulseLaser", x: 32.5, y: 3.0, h: 4.0 },
      { type: "jumpPad", x: 44.0, y: 2.0, powerY: 17.8, powerX: 2.5 }, // 象徴的な1個のみ
      { type: "crumblePlatform", x: 64.5, y: 6.0, w: 2.6 },
      { type: "hazard", x: 46, y: 0.2, w: 3 },
      { type: "hazard", x: 60, y: 0.2, w: 22 }
    ],
    enemies: [
      { type: "charger", x: 25.0, y: 2.0 },
      { type: "patrol", x: 37.5, y: 2.0 },
      { type: "sniper", x: 53.5, y: 7.0 },
      { type: "wave", x: 67.0, y: 7.5 },
      { type: "patrol", x: 84.5, y: 8.0 }
    ]
  },

  // =========================================================================
  // STAGE 3: CORE APPROACH（96列 × 14行 / 長尺ロープアスレチック / 145 BPM）
  // ブーストリングは象徴的な1個のみ、ジャンプ台0、敵5体
  // =========================================================================
  {
    id: 2,
    code: "STAGE 03",
    name: "CORE APPROACH",
    story: "最上層メインフレームへの最終アプローチ。連続スイングで突破せよ。",
    bpm: 145,
    trackIndex: 2,
    isBoss: false,
    parTime: 56,
    theme: {
      bg: 0x0c0b12,
      fog: 0x0c0b12,
      fogDensity: 0.017,
      accent: 0xf59e0b,
      secondary: 0x22d3ee,
      blockBody: 0x1a1724,
      blockEdge: 0xf59e0b,
      lightColor: 0xfef3c7
    },
    start: { x: 2.5, y: 5.0 },
    map: buildGrid(96, 14, ({ fillRect, setTile }) => {
      // 起：平地→小段差（0..15）
      fillRect(0, 0, 16, 5, "#");
      fillRect(10, 5, 6, 1, "#"); // y=6
      // 承：最初のスイング谷（16..27）→ 中盤足場（28..42, y=5）
      fillRect(28, 0, 15, 5, "#");
      // 動く足場越え（43..52）→ 中継高台（53..60, y=6）
      fillRect(53, 0, 8, 6, "#");
      // 転：4連続ロープスイングの大見せ場（61..85）
      fillRect(73, 5, 3, 1, "#");
      // 結：ゴールテラス（86..95, y=7）
      fillRect(86, 0, 10, 7, "#");

      // ロープ支点（間隔8〜9.5u）
      setTile(21, 11, "A");
      setTile(48, 11, "A");
      setTile(64, 12, "A");
      setTile(72, 12, "A");
      setTile(81, 12, "A");

      setTile(92, 7, "G");
    }),
    tutorials: [],
    gimmicks: [
      { type: "boostRing", x: 22.0, y: 7.5, vx: 18.5, vy: 2.5 }, // 象徴的な1個のみ
      { type: "pulseLaser", x: 35.5, y: 5.0, h: 4.0 },
      { type: "movingPlatform", x1: 44.0, y1: 5.2, x2: 50.0, y2: 5.2, w: 2.8, speed: 1.2 },
      { type: "hazard", x: 16, y: 0.2, w: 12 },
      { type: "hazard", x: 43, y: 0.2, w: 10 },
      { type: "hazard", x: 61, y: 0.2, w: 25 }
    ],
    enemies: [
      { type: "shield", x: 31.5, y: 5.0 },
      { type: "sniper", x: 40.5, y: 5.0 },
      { type: "charger", x: 56.0, y: 6.0 },
      { type: "wave", x: 76.0, y: 8.0 },
      { type: "shield", x: 88.0, y: 7.0 }
    ]
  },

  // =========================================================================
  // STAGE 4 / BOSS: MAINFRAME CORE-0（30列 × 14行 / 152 BPM）
  // 向き固定射撃でも左右・中央足場＆スイングから確実にコアへ命中する高さ設計
  // =========================================================================
  {
    id: 3,
    code: "BOSS",
    name: "MAINFRAME CORE-0",
    story: "メインフレーム「CORE-0」起動。ロープで飛び回り、水平射撃でコアを撃ち抜け！",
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

      // 左右の階段状足場（段差2uずつ＆1列離して頭ぶつけゼロ、中段y=5から水平射撃でコアy=6.8に余裕命中）
      fillRect(1, 2, 3, 1, "#");
      fillRect(5, 4, 4, 1, "#");
      fillRect(26, 2, 3, 1, "#");
      fillRect(21, 4, 4, 1, "#");

      // 中央低め足場（フェーズ2の退避＆踏み台）
      fillRect(12, 3, 6, 1, "#");

      // ロープ空中戦用の厳選4支点
      setTile(6, 11, "A");
      setTile(12, 12, "A");
      setTile(18, 12, "A");
      setTile(24, 11, "A");
    }),
    tutorials: [],
    gimmicks: [],
    enemies: [],
    bossPos: { x: 15.0, y: 6.8 }
  }
];
