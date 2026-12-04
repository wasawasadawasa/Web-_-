// ファイアバー：回る障害物

const BALL_COUNT = 5;
const BALL_GAP = 20;
const BALL_SIZE = 14;

function createBar(cx, cy, speed) {
  return { cx: cx, cy: cy, angle: 0, speed: speed };
}

let bars = [];

function resetBars() {
  bars = [];
  bars.push(createBar(320, 190, 1.5));
}

function ballsOf(bar) {
  const balls = [];
  for (let i = 1; i <= BALL_COUNT; i++) {
    const dist = i * BALL_GAP;
    const x = bar.cx + Math.cos(bar.angle) * dist;
    const y = bar.cy + Math.sin(bar.angle) * dist;
    balls.push({ x: x - BALL_SIZE / 2, y: y - BALL_SIZE / 2, w: BALL_SIZE, h: BALL_SIZE });
  }
  return balls;
}

function updateBars(dt) {
  for (const bar of bars) {
    bar.angle = bar.angle + bar.speed * dt;
  }
}

function collideWithBars() {
  if (player.hitTimer > 0 || player.stompInvuln > 0) {
    return;
  }
  for (const bar of bars) {
    for (const ball of ballsOf(bar)) {
      if (aabb(player, ball)) {
        player.hp = player.hp - 1;
        player.hitTimer = HIT_TIME;
        return;
      }
    }
  }
}

function drawBars() {
  for (const bar of bars) {
    ctx.fillStyle = "#64748b";
    ctx.fillRect(bar.cx - 5, bar.cy - 5, 10, 10);
    ctx.fillStyle = "#f97316";
    for (const ball of ballsOf(bar)) {
      ctx.fillRect(ball.x, ball.y, ball.w, ball.h);
    }
  }
}
