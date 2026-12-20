// src/config.js：ロープアクション中心・微減速スイング・向き固定射撃・酔い対策固定カメラの一元設定

export const CONFIG = {
  TILE_SIZE: 1.0,
  MAX_DT: 0.033,

  PLAYER: {
    WIDTH: 0.7,
    HEIGHT: 0.9,
    MOVE_SPEED: 8.6,
    GROUND_ACCEL: 82.0,
    GROUND_DECEL: 76.0,
    AIR_ACCEL: 38.0,
    AIR_DRAG: 1.2,
    GRAVITY_UP: 28.0,
    GRAVITY_DOWN_MULT: 1.6,
    MAX_FALL_SPEED: 22.0,
    JUMP_SPEED: 12.8,
    DOUBLE_JUMP_SPEED: 11.6,
    MAX_JUMPS: 2,
    COYOTE_TIME: 0.12,
    JUMP_BUFFER_TIME: 0.12,
    MAX_HP: 5,
    HIT_INVULN_TIME: 1.15
  },

  // 補助アクション：空中ダッシュ（カメラFOV変化・振動なし）
  DASH: {
    SPEED: 19.5,
    DURATION: 0.15,
    COOLDOWN: 0.85,
    END_VELOCITY_KEEP: 0.5,
    FOV_BOOST: 0,
    HITSTOP: 0.02,
    GHOST_INTERVAL: 0.035
  },

  // 主役：ロープスイング（速度を微減速し、次の支点・足場を狙いやすい心地よいテンポに）
  SWING: {
    MIN_ATTACH_DIST: 1.6,
    ATTACH_RANGE: 10.8,
    MIN_ROPE_LEN: 2.0,
    MAX_ROPE_LEN: 9.0,
    PUMP_ACCEL: 17.5,          // 24.0 -> 17.5（微減速）
    SWING_GRAVITY: 22.0,       // 26.5 -> 22.0（角速度を穏やかに）
    AIR_DAMPING: 0.09,         // 0.05 -> 0.09（暴走抑制）
    AUTO_REEL_SPEED: 0.95,
    RELEASE_VY_BOOST: 1.9,     // 2.4 -> 1.9（解放初速を微減速）
    RELEASE_VX_MULT: 1.03,     // 1.09 -> 1.03
    RELEASE_POWER_GRACE: 0.65,
    CLICK_BUFFER_TIME: 0.12,
    RECENT_ANCHOR_COOLDOWN: 0.25,
    WEIGHT_MOUSE: 1.45,
    WEIGHT_PLAYER: 0.4,
    BONUS_FORWARD: -2.4,
    PENALTY_BACKWARD: 3.8,
    BONUS_ABOVE: -1.8,
    PENALTY_BELOW: 4.5,
    PENALTY_RECENT: 22.0
  },

  // 向き固定射撃＆大幅に減速した敵弾
  BULLET: {
    FIRE_COOLDOWN: 0.16,
    POWER_COOLDOWN: 0.22,
    NORMAL_SPEED: 22.0,
    POWER_SPEED: 24.0,
    NORMAL_RADIUS: 0.18,
    POWER_RADIUS: 0.36,
    POWER_SPEED_THRESHOLD: 9.6, // スイング微減速に合わせて確実に強化弾が出るよう調整
    NORMAL_LIFE: 1.15,
    POWER_LIFE: 1.5,
    POWER_PIERCE: 3,
    ENEMY_BULLET_SPEED: 5.2,    // 9.2 -> 5.2（見てから余裕で回避可能）
    SNIPER_BULLET_SPEED: 10.5,  // 19.5 -> 10.5
    HOMING_BULLET_SPEED: 4.6,   // 7.4 -> 4.6
    HOMING_TURN_RATE: 1.8,      // 2.6 -> 1.8
    ENEMY_BULLET_RADIUS: 0.23,
    ENEMY_BULLET_LIFE: 4.2
  },

  ENEMY: {
    ACTIVE_RANGE: 24.0,
    PATROL_SPEED: 2.4,
    WAVE_SPEED: 2.5,
    WAVE_AMP: 0.95,
    WAVE_FREQ: 2.4,
    SNIPER_AIM_TIME: 0.75,
    SNIPER_COOLDOWN: 2.5,
    SNIPER_RANGE: 16.5,
    SHIELD_SPEED: 1.7,
    CHARGER_DETECT_RANGE: 9.5,
    CHARGER_TELEGRAPH: 0.5,
    CHARGER_SPEED: 13.5,
    CHARGER_COOLDOWN: 2.0,
    SLIP_VX: 14.5,
    SLIP_VY: 7.5,
    SLIP_GRAVITY: 24.0,
    SLIP_LIFE: 1.1
  },

  GIMMICK: {
    JUMPPAD_VY: 17.5,
    BOOST_SPEED: 18.5,
    BOOST_RADIUS: 1.4,
    BOOST_FOV_ADD: 0,
    BOOST_POWER_GRACE: 1.1,
    CRUMBLE_DELAY: 0.65,
    CRUMBLE_RESPAWN: 3.4
  },

  BOSS: {
    MAX_HP: 42,
    PHASE2_RATIO: 0.66,
    PHASE3_RATIO: 0.33,
    CORE_RADIUS: 1.75,
    LASER_LEN: 14.0
  },

  // 酔い防止：FOV・Y軸・ロール完全固定＋被弾・撃破のみごく微弱な振動
  CAMERA: {
    BASE_FOV: 46,
    MAX_FOV: 46,
    Z_DIST: 19.5,
    LOOK_AHEAD_X: 0,
    LOOK_AHEAD_MAX_X: 0,
    LOOK_AHEAD_Y_FALL: 0,
    FACING_OFFSET: 0,
    SMOOTH_X: 6.0,
    SMOOTH_Y: 0,
    MAX_SHAKE: 0.14,
    SHAKE_DAMAGE_MAG: 0.08,
    SHAKE_DAMAGE_DUR: 0.1,
    SHAKE_KILL_MAG: 0.045,
    SHAKE_KILL_DUR: 0.07,
    SHAKE_BOSS_KILL_MAG: 0.12,
    SHAKE_BOSS_KILL_DUR: 0.12
  },

  SCORE: {
    ENEMY_KILL: 120,
    SLIP_KILL: 180,
    SHIELD_BREAK: 220,
    BULLET_CANCEL: 40,
    BOOST_RING: 150,
    TUTORIAL_STEP: 100,
    BOSS_HIT: 50,
    BOSS_CLEAR: 3000,
    STAGE_CLEAR: 1200,
    COMBO_TIMEOUT: 3.0
  }
};
