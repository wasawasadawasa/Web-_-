// src/levels.js：全4ステージの高低差レベルデザイン・スパース支点・ギミック・敵・チュートリアル定義

// 2Dグリッドを安全に構築し、課題11-A準拠の文字列配列 map[] を出力するビルダー
function buildGrid(cols, rows, drawFn) {
  const grid = Array.from({ length: rows }, () => Array(cols).fill("."));

  // ワールドY（0=最下行、rows-1=最上行）で矩形を塗る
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
  // STAGE 1: NEON DISTRICT（チュートリアル＆高速導入 / 128 BPM）
  // =========================================================================
  {
    id: 0,
    code: "STAGE 01",
    name: "NEON DISTRICT",
    story: "コアを奪われたネオン都市。まずは基本移動とワイヤー感覚を取り戻せ。",
    bpm: 128,
    trackIndex: 0,
    isBoss: false,
    parTime: 36,
    theme: {
      bg: 0x070d1c,
      fog: 0x070d1c,
      fogDensity: 0.019,
      accent: 0x22d3ee,
      secondary: 0x38bdf8,
      blockBody: 0x16223d,
      blockEdge: 0x22d3ee,
      lightColor: 0xbae6fd
    },
    start: { x: 2.5, y: 1.0 },
    map: buildGrid(64, 14, ({ fillRect, setTile }) => {
      // 序盤：平地から階段状に登る (0..21)
      fillRect(0, 0, 22, 1, "#");
      fillRect(10, 1, 4, 1, "#"); // y=2
      fillRect(14, 1, 4, 2, "#"); // y=3
      fillRect(18, 1, 4, 3, "#"); // y=4

      // 大スイング谷 (22..29) → 着地高台 (30..36, y=5)
      fillRect(30, 0, 7, 5, "#");
      // 谷底の安全床ではなくハザード帯で緊張感（落ちても即CP復帰）

      // ジャンプパッドで高台 (37..44, y=8) へ → 空中ダッシュで (46..51, y=7)
      fillRect(37, 0, 7, 8, "#");
      fillRect(46, 0, 6, 6, "#");

      // 最後の大スイング谷 (52..57) → ゴールテラス (58..63, y=5)
      fillRect(58, 0, 6, 5, "#");

      // スパース支点（たった3個：間隔10u以上で絶対に迷わない）
      setTile(25, 10, "A");
      setTile(44, 12, "A");
      setTile(54, 11, "A");

      // ゴール
      setTile(61, 5, "G");
    }),
    checkpoints: [
      { x: 31.5, y: 5.0 },
      { x: 47.5, y: 6.0 }
    ],
    tutorials: [
      { id: "move", x: 5.5, y: 3.6, title: "MOVE", sub: "A / D または ← / →", trigger: "move" },
      { id: "jump", x: 13.0, y: 5.8, title: "DOUBLE JUMP", sub: "Space / W で2段ジャンプ", trigger: "jump" },
      { id: "swing", x: 23.0, y: 11.8, title: "WIRE SWING", sub: "左クリック長押しで光る支点へ", trigger: "swing" },
      { id: "dash", x: 43.0, y: 10.6, title: "AIR DASH", sub: "Shift / E で空中ダッシュ！", trigger: "dash" },
      { id: "shoot", x: 50.0, y: 10.4, title: "POWER SHOT", sub: "右クリック / F (高速で強化弾!)", trigger: "shoot" }
    ],
    gimmicks: [
      { type: "jumpPad", x: 35.0, y: 5.0, powerY: 16.5, powerX: 2.5 },
      { type: "boostRing", x: 54.5, y: 7.5, vx: 19.0, vy: 3.5 },
      { type: "hazard", x: 22, y: 0.2, w: 8 },
      { type: "hazard", x: 44, y: 0.2, w: 2 },
      { type: "hazard", x: 52, y: 0.2, w: 6 }
    ],
    enemies: [
      { type: "patrol", x: 15.0, y: 3.0 },
      { type: "wave", x: 27.5, y: 5.5 },
      { type: "patrol", x: 39.5, y: 8.0 },
      { type: "wave", x: 49.0, y: 7.8 },
      { type: "patrol", x: 58.6, y: 5.0 }
    ]
  },

  // =========================================================================
  // STAGE 2: VERTICAL SPIRE（高層ビル縦方向＆急降下・上昇 / 138 BPM）
  // =========================================================================
  {
    id: 1,
    code: "STAGE 02",
    name: "VERTICAL SPIRE",
    story: "高層ビルの縦坑へダイブし、パルスレーザーと動く足場を越えて頂上を目指せ。",
    bpm: 138,
    trackIndex: 1,
    isBoss: false,
    parTime: 46,
    theme: {
      bg: 0x130820,
      fog: 0x130820,
      fogDensity: 0.018,
      accent: 0xe879f9,
      secondary: 0xc084fc,
      blockBody: 0x26153f,
      blockEdge: 0xe879f9,
      lightColor: 0xf5d0fe
    },
    start: { x: 2.5, y: 11.0 },
    map: buildGrid(70, 16, ({ fillRect, setTile }) => {
      // 高層スタート足場 (0..9, y=11) → 一気に急降下ダイブ (10..17)
      fillRect(0, 0, 10, 11, "#");
      // 下層アリーナ (17..35, y=2)
      fillRect(17, 0, 19, 2, "#");
      // 下層の天井＆中段棚
      fillRect(22, 6, 5, 1, "#");
      // 上昇エレベーター右のタワー壁＆上層足場 (39..45, y=9)
      fillRect(39, 0, 7, 9, "#");
      // 空中中継足場 (51..54, y=9)
      fillRect(51, 8, 4, 1, "#");
      // 頂上ゴールビル (61..69, y=11)
      fillRect(61, 0, 9, 11, "#");

      // スパース支点（間隔9〜11u）
      setTile(14, 11, "A"); // ダイブ受け止めスイング
      setTile(34, 10, "A"); // 上昇サポート
      setTile(48, 14, "A"); // 高空スイング1
      setTile(58, 14, "A"); // 高空スイング2 → ゴールへ

      setTile(66, 11, "G");
    }),
    checkpoints: [
      { x: 18.5, y: 2.0 },
      { x: 40.5, y: 9.0 }
    ],
    tutorials: [],
    gimmicks: [
      { type: "hazard", x: 10, y: 0.2, w: 7 },
      { type: "pulseLaser", x: 24.5, y: 2.0, h: 4.0 },
      { type: "pulseLaser", x: 30.5, y: 2.0, h: 5.5 },
      { type: "jumpPad", x: 34.0, y: 2.0, powerY: 18.5, powerX: 2.0 },
      { type: "movingPlatform", x1: 36.2, y1: 3.0, x2: 36.2, y2: 9.0, w: 2.6, speed: 1.5 },
      { type: "crumblePlatform", x: 46.5, y: 8.5, w: 2.5 },
      { type: "crumblePlatform", x: 56.0, y: 9.5, w: 2.5 },
      { type: "boostRing", x: 58.0, y: 11.2, vx: 19.5, vy: 4.0 },
      { type: "hazard", x: 46, y: 0.2, w: 15 }
    ],
    enemies: [
      { type: "wave", x: 14.0, y: 7.0 },
      { type: "charger", x: 21.0, y: 2.0 },
      { type: "sniper", x: 25.5, y: 7.0 },
      { type: "patrol", x: 29.0, y: 2.0 },
      { type: "charger", x: 42.5, y: 9.0 },
      { type: "wave", x: 50.0, y: 11.5 },
      { type: "sniper", x: 52.5, y: 9.0 },
      { type: "patrol", x: 63.0, y: 11.0 }
    ]
  },

  // =========================================================================
  // STAGE 3: CORE APPROACH（高速ギミックラッシュ＆強敵複合 / 145 BPM）
  // =========================================================================
  {
    id: 2,
    code: "STAGE 03",
    name: "CORE APPROACH",
    story: "メインフレーム外郭防衛網。ブーストリングと強化弾で盾兵と狙撃網を粉砕せよ。",
    bpm: 145,
    trackIndex: 2,
    isBoss: false,
    parTime: 52,
    theme: {
      bg: 0x0c0b12,
      fog: 0x0c0b12,
      fogDensity: 0.018,
      accent: 0xf59e0b,
      secondary: 0x22d3ee,
      blockBody: 0x1a1724,
      blockEdge: 0xf59e0b,
      lightColor: 0xfef3c7
    },
    start: { x: 2.5, y: 6.0 },
    map: buildGrid(74, 16, ({ fillRect, setTile }) => {
      // スタート高台 (0..8, y=6)
      fillRect(0, 0, 9, 6, "#");
      // 最初のブースト滑空先の島 (20..28, y=6)
      fillRect(20, 0, 9, 6, "#");
      // 中盤のビートレーザー＆動く足場地帯の受け島 (42..50, y=4)
      fillRect(42, 0, 9, 4, "#");
      // 中盤上の狙撃台 (45..48, y=9)
      fillRect(45, 8, 4, 1, "#");
      // 終盤メインフレーム入口 (65..73, y=10)
      fillRect(65, 0, 9, 10, "#");

      // スパース支点（間隔9〜11u）
      setTile(15, 12, "A");
      setTile(35, 12, "A");
      setTile(55, 13, "A");
      setTile(63, 14, "A");

      setTile(70, 10, "G");
    }),
    checkpoints: [
      { x: 21.5, y: 6.0 },
      { x: 43.5, y: 4.0 }
    ],
    tutorials: [],
    gimmicks: [
      { type: "boostRing", x: 11.5, y: 8.2, vx: 21.0, vy: 3.0 },
      { type: "boostRing", x: 17.5, y: 8.6, vx: 21.0, vy: 2.0 },
      { type: "movingPlatform", x1: 30.0, y1: 6.0, x2: 39.5, y2: 6.0, w: 3.0, speed: 1.35 },
      { type: "pulseLaser", x: 25.0, y: 6.0, h: 4.5 },
      { type: "pulseLaser", x: 47.0, y: 4.0, h: 4.0 },
      { type: "crumblePlatform", x: 39.5, y: 4.5, w: 2.4 },
      { type: "jumpPad", x: 49.5, y: 4.0, powerY: 19.0, powerX: 3.5 },
      { type: "boostRing", x: 54.0, y: 9.8, vx: 21.5, vy: 3.8 },
      { type: "crumblePlatform", x: 58.0, y: 8.5, w: 2.6 },
      { type: "boostRing", x: 61.5, y: 10.5, vx: 20.5, vy: 3.5 },
      { type: "hazard", x: 9, y: 0.2, w: 11 },
      { type: "hazard", x: 29, y: 0.2, w: 13 },
      { type: "hazard", x: 51, y: 0.2, w: 14 }
    ],
    enemies: [
      { type: "shield", x: 23.0, y: 6.0 },
      { type: "wave", x: 32.0, y: 9.2 },
      { type: "charger", x: 45.5, y: 4.0 },
      { type: "sniper", x: 46.5, y: 9.0 },
      { type: "wave", x: 56.0, y: 10.5 },
      { type: "shield", x: 66.5, y: 10.0 },
      { type: "sniper", x: 68.5, y: 10.0 }
    ]
  },

  // =========================================================================
  // STAGE 4 / BOSS: MAINFRAME CORE-0（3フェーズ・ラスボスアリーナ / 152 BPM）
  // =========================================================================
  {
    id: 3,
    code: "BOSS",
    name: "MAINFRAME CORE-0",
    story: "最上層メインフレーム「CORE-0」起動。スイングとダッシュで3フェーズの攻撃を捌き、コアを破壊せよ！",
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
    map: buildGrid(30, 15, ({ fillRect, setTile }) => {
      // アリーナ床＆左右外壁
      fillRect(0, 0, 30, 1, "#");
      fillRect(0, 0, 1, 15, "#");
      fillRect(29, 0, 1, 15, "#");

      // 左右の中段足場＆低めの中央足場（地上からもボスへの射線を確保）
      fillRect(3, 5, 5, 1, "#");
      fillRect(22, 5, 5, 1, "#");
      fillRect(12, 3, 6, 1, "#");

      // 戦略的に絞られた4つのスパース支点（間隔6uで空中戦が超快適）
      setTile(6, 11, "A");
      setTile(12, 12, "A");
      setTile(18, 12, "A");
      setTile(24, 11, "A");
    }),
    checkpoints: [{ x: 4.5, y: 6.0 }],
    tutorials: [],
    gimmicks: [
      { type: "jumpPad", x: 2.0, y: 1.0, powerY: 16.5, powerX: 2.5 },
      { type: "jumpPad", x: 27.5, y: 1.0, powerY: 16.5, powerX: -2.5 }
    ],
    enemies: [],
    bossPos: { x: 15.0, y: 9.0 }
  }
];
