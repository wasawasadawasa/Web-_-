// src/config.js：すべての物理・カメラ・スイング・弾・敵・色のチューニング定数

export const CONFIG = {
  // 基本シミュレーション
  TILE_SIZE: 1.0,
  MAX_DT: 0.033,

  // プレイヤー当たり判定＆基本移動
  PLAYER: {
    WIDTH: 0.7,
    HEIGHT: 0.9,
    START_X: 2.5,
    START_Y: 1.0, // 地面にピッタリ接地して開始時の余計な落下速度ノイズをなくす
    MOVE_SPEED: 8.5,
    GROUND_ACCEL: 76.0,
    GROUND_DECEL: 72.0,
    AIR_ACCEL: 36.0,
    AIR_DRAG: 1.3,
    GRAVITY_UP: 28.0,
    GRAVITY_DOWN_MULT: 1.6, // 下降時は1.6倍重くしてキレを出す
    MAX_FALL_SPEED: 22.0,
    JUMP_SPEED: 12.6,
    DOUBLE_JUMP_SPEED: 11.4,
    MAX_JUMPS: 2,
    COYOTE_TIME: 0.12,
    JUMP_BUFFER_TIME: 0.12,
    MAX_HP: 5,
    HIT_INVULN_TIME: 1.15,
    FALL_RESET_Y: -2.2
  },

  // ターザン・スイング
  SWING: {
    ATTACH_RANGE: 9.0,
    MIN_ROPE_LEN: 2.0,
    MAX_ROPE_LEN: 8.5,
    PUMP_ACCEL: 22.0,
    SWING_GRAVITY: 26.5,
    AIR_DAMPING: 0.06,
    AUTO_REEL_SPEED: 1.05,
    RELEASE_VY_BOOST: 2.2,
    RELEASE_VX_MULT: 1.08,
    RELEASE_POWER_GRACE: 0.55 // 解放直後の強化弾猶予時間
  },

  // 攻撃（通常弾 / 強化弾）
  BULLET: {
    FIRE_COOLDOWN: 0.16,
    POWER_COOLDOWN: 0.22,
    NORMAL_SPEED: 20.0,
    POWER_SPEED: 22.5,
    NORMAL_RADIUS: 0.18,
    POWER_RADIUS: 0.36, // サイズ2倍
    POWER_SPEED_THRESHOLD: 10.5, // この移動速度以上で自動強化弾
    NORMAL_LIFE: 1.15,
    POWER_LIFE: 1.6,
    POWER_PIERCE: 3,
    ENEMY_BULLET_SPEED: 8.6,
    ENEMY_BULLET_RADIUS: 0.22,
    ENEMY_BULLET_LIFE: 3.2
  },

  // 敵パラメータ
  ENEMY: {
    GROUND_SPEED: 2.6,
    GROUND_HP: 2,
    FLOAT_SPEED: 2.8,
    FLOAT_AMP: 0.95,
    FLOAT_FREQ: 2.6,
    FLOAT_HP: 2,
    TURRET_SHOOT_INTERVAL: 2.1,
    TURRET_RANGE: 14.5,
    TURRET_HP: 3,
    SLIP_VX: 14.5,
    SLIP_VY: 7.5,
    SLIP_GRAVITY: 24.0,
    SLIP_LIFE: 1.1,
    ACTIVE_RANGE: 22.0
  },

  // カメラ設定
  CAMERA: {
    FOV: 45,
    Z_DIST: 15.5,
    BASE_Y: 4.8,
    LOOK_AHEAD_FACTOR: 0.28,
    LOOK_AHEAD_MAX: 3.4,
    FACING_OFFSET: 1.2,
    SMOOTH_X: 7.5,
    SMOOTH_Y: 3.2, // 緩やかなY追従で酔いを防止
    MIN_Y: 4.2,
    MAX_Y: 6.4
  },

  // スコア＆コンボ
  SCORE: {
    ENEMY_KILL: 100,
    SLIP_KILL: 150,
    BULLET_CANCEL: 30,
    GOAL_CLEAR: 1000,
    COMBO_TIMEOUT: 2.8
  },

  // カラーパレット（ダークネイビー背景に対する高コントラスト配色）
  COLORS: {
    BG: 0x0f172a,
    FOG: 0x0f172a,
    BLOCK_TOP: 0x38bdf8,
    BLOCK_BODY: 0x263554,
    BLOCK_HAZARD: 0x451a2b,
    PLAYER_NORMAL: 0xfacc15,
    PLAYER_POWER: 0xfef08a,
    WIRE_NORMAL: 0x38bdf8,
    WIRE_POWER: 0xfde047,
    ANCHOR_CORE: 0x22d3ee,
    ANCHOR_RING: 0x38bdf8,
    ANCHOR_ACTIVE: 0xfacc15,
    ENEMY_GROUND: 0xf43f5e,
    ENEMY_FLOAT: 0xa855f7,
    ENEMY_TURRET: 0xf97316,
    BULLET_NORMAL: 0x38bdf8,
    BULLET_POWER: 0xfde047,
    BULLET_ENEMY: 0xff2a55,
    GOAL_PILLAR: 0x22c55e,
    GOAL_FLAG: 0xfacc15
  }
};
