const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const INDEX_PATH = path.join(__dirname, 'index.html');
const WORLD_SIZE = 2400;
const TICK_RATE = 60;

const SHAPE_TYPES = [
  { sides: 4, radius: 22, color: '#ffe869', hp: 30,  scoreMin: 20,    scoreMax: 55,    mass: 1.0,  weight: 0.43 },
  { sides: 3, radius: 24, color: '#fc7677', hp: 50,  scoreMin: 110,   scoreMax: 185,   mass: 1.8,  weight: 0.24 },
  { sides: 5, radius: 34, color: '#768dfc', hp: 192, scoreMin: 1450,  scoreMax: 2200,  mass: 4.5,  weight: 0.14 },
  { sides: 6, radius: 42, color: '#6ee38a', hp: 399, scoreMin: 5500,  scoreMax: 7500,  mass: 7.2,  weight: 0.095 },
  { sides: 7, radius: 50, color: '#ff9f5a', hp: 728, scoreMin: 11000, scoreMax: 18500, mass: 10.0, weight: 0.065 },
  { sides: 8, radius: 58, color: '#6b3fa0', hp: 840, scoreMin: 22000, scoreMax: 34000, mass: 13.5, weight: 0.03 }
];

const BASE_LEVEL_THRESHOLDS = [
  0, 500, 550, 625, 700, 825, 950, 1150,
  1375, 1625, 1900, 2200, 2550, 2950, 3400, 3900,
  4450, 5050, 5700, 6400, 7200, 8100, 9100, 10200,
  11400, 12700, 14100, 15600, 17200, 19000, 21000
];
const levelThresholds = [...BASE_LEVEL_THRESHOLDS];

function getLevelFromScore(sc) {
  let lvl = 1;
  while (levelThresholds.length <= lvl + 2) {
    const idx = levelThresholds.length;
    const prev = levelThresholds[idx - 1];
    const prevStep = levelThresholds[idx - 1] - levelThresholds[idx - 2];
    levelThresholds.push(prev + Math.round(prevStep * 1.24 + 140 + idx * 28));
  }
  while (sc >= levelThresholds[lvl]) {
    lvl++;
    while (levelThresholds.length <= lvl + 2) {
      const idx = levelThresholds.length;
      const prev = levelThresholds[idx - 1];
      const prevStep = levelThresholds[idx - 1] - levelThresholds[idx - 2];
      levelThresholds.push(prev + Math.round(prevStep * 1.24 + 140 + idx * 28));
    }
  }
  return lvl;
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickShapeType() {
  const r = Math.random();
  let acc = 0;
  for (const t of SHAPE_TYPES) {
    acc += t.weight;
    if (r <= acc) return t;
  }
  return SHAPE_TYPES[0];
}

let nextShapeId = 1;
function createShape() {
  const t = pickShapeType();
  return {
    id: 's_' + (nextShapeId++),
    x: Math.random() * (WORLD_SIZE - 120) + 60,
    y: Math.random() * (WORLD_SIZE - 120) + 60,
    vx: (Math.random() - 0.5) * 0.14,
    vy: (Math.random() - 0.5) * 0.14,
    angle: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.0045,
    radius: t.radius,
    sides: t.sides,
    color: t.color,
    hp: t.hp,
    maxHp: t.hp,
    mass: t.mass,
    score: randInt(t.scoreMin, t.scoreMax)
  };
}

const shapes = Array.from({ length: 65 }, createShape);

const BOT_CONFIGS = [
  { id: 'bot_0', name: '[bot] iajaj', preferredClass: 'twin',        baseSpeed: 1.62, aimJitter: 0.06 },
  { id: 'bot_1', name: '[bot] Vexor', preferredClass: 'flank_guard', baseSpeed: 1.78, aimJitter: 0.12 },
  { id: 'bot_2', name: '[bot] Kiro',  preferredClass: 'heavy',       baseSpeed: 1.62, aimJitter: 0.10 },
  { id: 'bot_3', name: '[bot] Neko',  preferredClass: 'sniper',      baseSpeed: 1.54, aimJitter: 0.05 },
  { id: 'bot_4', name: '[bot] Zorg',  preferredClass: 'twin',        baseSpeed: 1.72, aimJitter: 0.10 },
  { id: 'bot_5', name: '[bot] Mita',  preferredClass: 'flank_guard', baseSpeed: 1.60, aimJitter: 0.09 }
];

function createBot(cfg, idx) {
  const ang = (idx / BOT_CONFIGS.length) * Math.PI * 2;
  return {
    id: cfg.id,
    name: cfg.name,
    preferredClass: cfg.preferredClass,
    tankClass: 'tank',
    x: WORLD_SIZE * 0.5 + Math.cos(ang) * 420,
    y: WORLD_SIZE * 0.5 + Math.sin(ang) * 420,
    vx: 0,
    vy: 0,
    recoilVx: 0,
    recoilVy: 0,
    radius: 26,
    angle: ang,
    color: '#fc7677',
    speed: cfg.baseSpeed,
    aimJitter: cfg.aimJitter,
    hp: 100,
    maxHp: 100,
    score: 180 + idx * 120,
    reload: 25 + idx * 6,
    recoil: 0,
    wanderAngle: ang + 0.6,
    decisionTimer: idx * 6,
    respawnTimer: 0
  };
}

const bots = BOT_CONFIGS.map(createBot);
const players = new Map();
const bullets = [];
let nextBulletId = 1;
let nextPlayerId = 1;

function applySoftBoundary(ent) {
  const maxOvershoot = ent.radius * 1.15;
  const outPushBase = 0.24;
  const outSpring = 0.048;

  if (ent.x < 0) {
    const overX = Math.min(maxOvershoot, -ent.x);
    const push = outPushBase + overX * outSpring;
    ent.x = Math.max(-maxOvershoot, ent.x);
    if (ent.vx < 0) ent.vx = Math.max(ent.vx * 0.15, -0.12);
    if (ent.recoilVx < 0) ent.recoilVx = Math.max(ent.recoilVx * 0.15, -0.12);
    ent.recoilVx += push * 0.85;
    ent.vx += push * 0.55;
  } else if (ent.x > WORLD_SIZE) {
    const overX = Math.min(maxOvershoot, ent.x - WORLD_SIZE);
    const push = outPushBase + overX * outSpring;
    ent.x = Math.min(WORLD_SIZE + maxOvershoot, ent.x);
    if (ent.vx > 0) ent.vx = Math.min(ent.vx * 0.15, 0.12);
    if (ent.recoilVx > 0) ent.recoilVx = Math.min(ent.recoilVx * 0.15, 0.12);
    ent.recoilVx -= push * 0.85;
    ent.vx -= push * 0.55;
  }

  if (ent.y < 0) {
    const overY = Math.min(maxOvershoot, -ent.y);
    const push = outPushBase + overY * outSpring;
    ent.y = Math.max(-maxOvershoot, ent.y);
    if (ent.vy < 0) ent.vy = Math.max(ent.vy * 0.15, -0.12);
    if (ent.recoilVy < 0) ent.recoilVy = Math.max(ent.recoilVy * 0.15, -0.12);
    ent.recoilVy += push * 0.85;
    ent.vy += push * 0.55;
  } else if (ent.y > WORLD_SIZE) {
    const overY = Math.min(maxOvershoot, ent.y - WORLD_SIZE);
    const push = outPushBase + overY * outSpring;
    ent.y = Math.min(WORLD_SIZE + maxOvershoot, ent.y);
    if (ent.vy > 0) ent.vy = Math.min(ent.vy * 0.15, 0.12);
    if (ent.recoilVy > 0) ent.recoilVy = Math.min(ent.recoilVy * 0.15, 0.12);
    ent.recoilVy -= push * 0.85;
    ent.vy -= push * 0.55;
  }
}

function spawnBullet(ownerId, ownerType, x, y, angle, speed, radius, damage, pen, life, color, vxInherit = 0, vyInherit = 0) {
  bullets.push({
    id: 'b_' + (nextBulletId++),
    ownerId,
    ownerType,
    x,
    y,
    vx: Math.cos(angle) * speed + vxInherit * 0.1,
    vy: Math.sin(angle) * speed + vyInherit * 0.1,
    radius,
    damage,
    penetration: pen,
    pierceHits: 0,
    hitCooldowns: new Map(),
    life,
    maxLife: life,
    color
  });
}

function firePlayerClass(p) {
  const a = p.angle;
  const cosA = Math.cos(a);
  const sinA = Math.sin(a);
  const bSpd = 2.9 * (1 + (p.stats.bulletSpeed || 0) * 0.033) * 1.25;
  const bDmg = 15 * (1 + (p.stats.bulletDamage || 0) * 0.05);
  const bPen = 1 + (p.stats.bulletPenetration || 0) * 0.08;
  const baseReload = Math.max(32, Math.round(58 * (1 - (p.stats.reload || 0) * 0.045)));
  const cls = p.tankClass || 'tank';

  if (cls === 'twin' || cls === 'twin_flank') {
    const isTop = p.barrelToggle === 0;
    p.barrelToggle = 1 - p.barrelToggle;
    const off = isTop ? -6.25 : 6.25;
    const perpX = -sinA * off;
    const perpY = cosA * off;
    spawnBullet(p.id, 'player', p.x + cosA * 42 + perpX, p.y + sinA * 42 + perpY, a, bSpd * 0.98, 7.6, bDmg * 0.72, bPen * 0.86, 68, p.color, p.vx, p.vy);
    if (cls === 'twin_flank') {
      spawnBullet(p.id, 'player', p.x - cosA * 42 - perpX, p.y - sinA * 42 - perpY, a + Math.PI, bSpd * 0.96, 7.6, bDmg * 0.66, bPen * 0.82, 66, p.color, p.vx, p.vy);
    }
    p.recoilVx -= cosA * 0.52;
    p.recoilVy -= sinA * 0.52;
    p.recoil = 8;
    p.reload = Math.max(16, Math.round(baseReload * 0.62));
  } else if (cls === 'sniper' || cls === 'longshot' || cls === 'repeater' || cls === 'deadeye') {
    const mult = cls === 'deadeye' ? 1.72 : (cls === 'longshot' ? 1.22 : 1.12);
    const spdMult = cls === 'deadeye' ? 1.8 : (cls === 'longshot' ? 1.48 : 1.26);
    spawnBullet(p.id, 'player', p.x + cosA * 56, p.y + sinA * 56, a, bSpd * spdMult, 9.2, bDmg * mult, bPen * 1.1, 105, p.color, p.vx, p.vy);
    p.recoilVx -= cosA * 1.35;
    p.recoilVy -= sinA * 1.35;
    p.recoil = 10;
    p.reload = Math.max(20, Math.round(baseReload * 1.35));
  } else if (cls === 'heavy' || cls === 'big' || cls === 'mega') {
    const dmgMult = cls === 'mega' ? 2.35 : (cls === 'big' ? 1.45 : 1.24);
    const rad = cls === 'mega' ? 17.5 : (cls === 'big' ? 13.6 : 11.6);
    const kick = cls === 'mega' ? 2.55 : (cls === 'big' ? 1.45 : 1.32);
    spawnBullet(p.id, 'player', p.x + cosA * 46, p.y + sinA * 46, a, bSpd * 0.9, rad, bDmg * dmgMult, bPen * 1.35, 78, p.color, p.vx, p.vy);
    p.recoilVx -= cosA * kick;
    p.recoilVy -= sinA * kick;
    p.recoil = 11;
    p.reload = Math.max(22, Math.round(baseReload * (cls === 'mega' ? 2.0 : 1.2)));
  } else if (cls === 'flank_guard' || cls === 'jet' || cls === 'rocket' || cls === 'wing') {
    spawnBullet(p.id, 'player', p.x + cosA * 43, p.y + sinA * 43, a, bSpd * 1.04, 9.6, bDmg * 0.96, bPen * 0.96, 70, p.color, p.vx, p.vy);
    if (cls === 'flank_guard') {
      spawnBullet(p.id, 'player', p.x - cosA * 41, p.y - sinA * 41, a + Math.PI, bSpd * 0.98, 9.2, bDmg * 0.9, bPen * 0.92, 68, p.color, p.vx, p.vy);
    } else {
      spawnBullet(p.id, 'player', p.x + Math.cos(a + Math.PI - 0.42) * 40, p.y + Math.sin(a + Math.PI - 0.42) * 40, a + Math.PI - 0.42, bSpd * 1.08, 8.2, bDmg * 0.65, bPen * 0.85, 62, p.color, p.vx, p.vy);
      spawnBullet(p.id, 'player', p.x + Math.cos(a + Math.PI + 0.42) * 40, p.y + Math.sin(a + Math.PI + 0.42) * 40, a + Math.PI + 0.42, bSpd * 1.08, 8.2, bDmg * 0.65, bPen * 0.85, 62, p.color, p.vx, p.vy);
      p.recoilVx += cosA * 1.15;
      p.recoilVy += sinA * 1.15;
    }
    p.recoil = 9;
    p.reload = Math.max(16, Math.round(baseReload * 0.72));
  } else if (cls === 'crossfire' || cls === 'star' || cls === 'triad') {
    const count = cls === 'star' ? 8 : (cls === 'triad' ? 3 : 4);
    for (let k = 0; k < count; k++) {
      const dir = a + (k * Math.PI * 2) / count;
      spawnBullet(p.id, 'player', p.x + Math.cos(dir) * 42, p.y + Math.sin(dir) * 42, dir, bSpd, 8.8, bDmg * 0.82, bPen * 0.92, 70, p.color, p.vx, p.vy);
    }
    p.recoil = 8;
    p.reload = Math.max(16, Math.round(baseReload * 0.85));
  } else {
    spawnBullet(p.id, 'player', p.x + cosA * 42, p.y + sinA * 42, a, bSpd, 10, bDmg, bPen, 70, p.color, p.vx, p.vy);
    p.recoilVx -= cosA * 0.95;
    p.recoilVy -= sinA * 0.95;
    p.recoil = 9;
    p.reload = baseReload;
  }
}

function stepPhysics() {
  for (const p of players.values()) {
    if (!p.alive) continue;

    const lvl = getLevelFromScore(p.score);
    if (lvl > p.lastEarnedLevel) {
      p.upgradePoints += (lvl - p.lastEarnedLevel);
      p.lastEarnedLevel = lvl;
    }
    p.radius = lvl >= 45 ? 30.2 : (lvl >= 30 ? 28.8 : 26);

    const moveSpeed = 1.55 * (1 + (p.stats.movementSpeed || 0) * 0.04);
    let mx = p.input.moveX || 0;
    let my = p.input.moveY || 0;
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }

    p.vx += (mx * moveSpeed - p.vx) * 0.065;
    p.vy += (my * moveSpeed - p.vy) * 0.065;
    p.recoilVx *= 0.972;
    p.recoilVy *= 0.972;

    p.x += p.vx + p.recoilVx;
    p.y += p.vy + p.recoilVy;
    p.angle = typeof p.input.angle === 'number' ? p.input.angle : p.angle;
    applySoftBoundary(p);

    if (p.reload > 0) p.reload--;
    if (p.recoil > 0) p.recoil *= 0.88;
    if (p.input.shooting && p.reload <= 0) {
      firePlayerClass(p);
    }

    p.maxHp = 100 + (p.stats.maxHealth || 0) * 12;
    const regen = 0.04 * (1 + (p.stats.healthRegen || 0) * 0.15);
    if (!p.ramming && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + regen);
    }
    p.ramming = false;
  }

  // Физика ботов
  for (let i = 0; i < bots.length; i++) {
    const b = bots[i];
    if (b.respawnTimer > 0) {
      b.respawnTimer--;
      if (b.respawnTimer <= 0) {
        const ang = Math.random() * Math.PI * 2;
        b.x = WORLD_SIZE * 0.5 + Math.cos(ang) * 520;
        b.y = WORLD_SIZE * 0.5 + Math.sin(ang) * 520;
        b.vx = 0;
        b.vy = 0;
        b.recoilVx = 0;
        b.recoilVy = 0;
        b.hp = b.maxHp;
        b.score = Math.floor(b.score * 0.25);
      }
      continue;
    }

    b.tankClass = getLevelFromScore(b.score) >= 15 ? b.preferredClass : 'tank';
    b.decisionTimer--;
    if (b.decisionTimer <= 0) {
      b.decisionTimer = 18 + i * 3;
      let target = null;
      let bestD = 540;
      for (const p of players.values()) {
        if (!p.alive) continue;
        const d = Math.hypot(p.x - b.x, p.y - b.y);
        if (d < bestD) { bestD = d; target = p; }
      }
      if (!target) {
        for (const s of shapes) {
          const d = Math.hypot(s.x - b.x, s.y - b.y);
          if (d < bestD) { bestD = d; target = s; }
        }
      }
      if (target) {
        b.wanderAngle = Math.atan2(target.y - b.y, target.x - b.x);
        b.angle = b.wanderAngle + (Math.random() - 0.5) * b.aimJitter;
      } else {
        b.wanderAngle += (Math.random() - 0.5) * 1.2;
        b.angle = b.wanderAngle;
      }
      if (b.x < 120) b.wanderAngle = 0;
      if (b.x > WORLD_SIZE - 120) b.wanderAngle = Math.PI;
      if (b.y < 120) b.wanderAngle = Math.PI * 0.5;
      if (b.y > WORLD_SIZE - 120) b.wanderAngle = -Math.PI * 0.5;
    }

    b.vx += (Math.cos(b.wanderAngle) * b.speed - b.vx) * 0.065;
    b.vy += (Math.sin(b.wanderAngle) * b.speed - b.vy) * 0.065;
    b.recoilVx *= 0.965;
    b.recoilVy *= 0.965;
    b.x += b.vx + b.recoilVx;
    b.y += b.vy + b.recoilVy;
    applySoftBoundary(b);

    if (b.reload > 0) b.reload--;
    if (b.reload <= 0) {
      spawnBullet(b.id, 'bot', b.x + Math.cos(b.angle) * 42, b.y + Math.sin(b.angle) * 42, b.angle, 3.2, 9.2, 12, 1.0, 68, b.color, b.vx, b.vy);
      b.recoilVx -= Math.cos(b.angle) * 0.65;
      b.recoilVy -= Math.sin(b.angle) * 0.65;
      b.recoil = 8;
      b.reload = 52;
    }
    if (b.recoil > 0) b.recoil *= 0.88;
    if (b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + 0.035);
  }

  // Физика фигур и столкновения с игроками и ботами
  while (shapes.length < 65) shapes.push(createShape());
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i];
    s.x += s.vx;
    s.y += s.vy;
    const damping = 0.972 + Math.min(0.015, s.mass * 0.0014);
    s.vx *= damping;
    s.vy *= damping;
    s.angle += s.rotSpeed;

    if (s.x < s.radius) { s.x = s.radius; s.vx *= -1; }
    if (s.x > WORLD_SIZE - s.radius) { s.x = WORLD_SIZE - s.radius; s.vx *= -1; }
    if (s.y < s.radius) { s.y = s.radius; s.vy *= -1; }
    if (s.y > WORLD_SIZE - s.radius) { s.y = WORLD_SIZE - s.radius; s.vy *= -1; }

    for (const p of players.values()) {
      if (!p.alive) continue;
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      const dist = Math.hypot(dx, dy);
      const minDist = p.radius + s.radius;
      if (dist < minDist && dist > 0) {
        p.ramming = true;
        const overlap = minDist - dist;
        const nx = dx / dist;
        const ny = dy / dist;
        const playerMass = 2.4;
        const totalMass = playerMass + s.mass;
        const playerResist = s.mass / totalMass;
        const shapePush = playerMass / totalMass;
        const spdMag = Math.hypot(p.vx + p.recoilVx, p.vy + p.recoilVy);
        const ramFactor = 0.75 + Math.min(0.9, spdMag * 0.45);

        p.recoilVx += nx * overlap * 0.018 * (0.35 + 0.65 * playerResist);
        p.recoilVy += ny * overlap * 0.018 * (0.35 + 0.65 * playerResist);
        p.vx *= 0.94;
        p.vy *= 0.94;

        s.vx -= nx * overlap * 0.032 * shapePush / Math.pow(s.mass, 0.45);
        s.vy -= ny * overlap * 0.032 * shapePush / Math.pow(s.mass, 0.45);

        const bodyMult = 1 + (p.stats.bodyDamage || 0) * 0.06;
        s.hp -= 0.52 * ramFactor * bodyMult;
        p.hp -= (0.22 + s.mass * 0.035) * ramFactor;

        if (p.hp <= 0) {
          p.alive = false;
          p.hp = 0;
          if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify({ type: 'dead' }));
        }
        if (s.hp <= 0) {
          p.score += s.score;
          shapes.splice(i, 1);
          shapes.push(createShape());
          break;
        }
      }
    }
  }

  // Взаимное отталкивание игроков
  const alivePlayers = Array.from(players.values()).filter(p => p.alive);
  for (let i = 0; i < alivePlayers.length; i++) {
    for (let j = i + 1; j < alivePlayers.length; j++) {
      const a = alivePlayers[i];
      const b = alivePlayers[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;
      if (dist < minDist && dist > 0) {
        const overlap = minDist - dist;
        const nx = dx / dist;
        const ny = dy / dist;
        a.recoilVx -= nx * overlap * 0.02;
        a.recoilVy -= ny * overlap * 0.02;
        b.recoilVx += nx * overlap * 0.02;
        b.recoilVy += ny * overlap * 0.02;
      }
    }
  }

  // Физика снарядов (торможение, пробитие, столкновение пуль)
  for (let i = bullets.length - 1; i >= 0; i--) {
    const bl = bullets[i];
    bl.x += bl.vx;
    bl.y += bl.vy;
    bl.vx *= 0.968;
    bl.vy *= 0.968;
    bl.life--;

    for (const [k, cd] of bl.hitCooldowns.entries()) {
      if (cd <= 1) bl.hitCooldowns.delete(k);
      else bl.hitCooldowns.set(k, cd - 1);
    }

    if (bl.life <= 0 || bl.damage <= 0.4) {
      bullets.splice(i, 1);
      continue;
    }

    // Пули сбивают чужие пули
    for (let j = i - 1; j >= 0; j--) {
      const other = bullets[j];
      if (other.ownerId === bl.ownerId) continue;
      if (Math.hypot(bl.x - other.x, bl.y - other.y) < bl.radius + other.radius) {
        const d1 = bl.damage * bl.penetration * 0.55;
        const d2 = other.damage * other.penetration * 0.55;
        other.damage -= d1;
        bl.damage -= d2;
        bl.vx *= 0.84; bl.vy *= 0.84;
        other.vx *= 0.84; other.vy *= 0.84;
      }
    }

    // Попадания по фигурам
    for (let j = shapes.length - 1; j >= 0; j--) {
      const s = shapes[j];
      if (bl.hitCooldowns.has(s.id)) continue;
      if (Math.hypot(bl.x - s.x, bl.y - s.y) < bl.radius + s.radius) {
        const decay = bl.pierceHits > 0 ? 0.24 : 0.78;
        s.hp -= bl.damage * bl.penetration * decay;
        const pushScale = (bl.pierceHits > 0 ? 0.018 : 0.055) / Math.pow(s.mass, 0.72);
        s.vx += bl.vx * pushScale;
        s.vy += bl.vy * pushScale;

        bl.pierceHits++;
        bl.damage *= 0.26;
        bl.vx *= 0.72;
        bl.vy *= 0.72;
        bl.life = Math.max(0, bl.life - 7);
        bl.hitCooldowns.set(s.id, 18);

        if (s.hp <= 0) {
          if (bl.ownerType === 'player' && players.has(bl.ownerId)) {
            players.get(bl.ownerId).score += s.score;
          } else if (bl.ownerType === 'bot') {
            const botObj = bots.find(x => x.id === bl.ownerId);
            if (botObj) botObj.score += s.score;
          }
          shapes.splice(j, 1);
          shapes.push(createShape());
        }
        break;
      }
    }

    if (bl.damage <= 0.4 || bl.life <= 0) {
      bullets.splice(i, 1);
      continue;
    }

    // Попадания по ботам
    for (const botObj of bots) {
      if (botObj.respawnTimer > 0 || botObj.id === bl.ownerId || bl.hitCooldowns.has(botObj.id)) continue;
      if (Math.hypot(bl.x - botObj.x, bl.y - botObj.y) < bl.radius + botObj.radius) {
        const decay = bl.pierceHits > 0 ? 0.22 : 0.76;
        botObj.hp -= bl.damage * bl.penetration * decay;
        botObj.recoilVx += bl.vx * 0.055;
        botObj.recoilVy += bl.vy * 0.055;
        bl.pierceHits++;
        bl.damage *= 0.24;
        bl.vx *= 0.72;
        bl.vy *= 0.72;
        bl.hitCooldowns.set(botObj.id, 18);

        if (botObj.hp <= 0) {
          botObj.respawnTimer = 240;
          if (bl.ownerType === 'player' && players.has(bl.ownerId)) {
            players.get(bl.ownerId).score += Math.max(150, Math.round(botObj.score * 0.35));
          }
        }
        break;
      }
    }

    // Попадания по игрокам
    for (const [pid, p] of players.entries()) {
      if (!p.alive || pid === bl.ownerId || bl.hitCooldowns.has(pid)) continue;
      if (Math.hypot(bl.x - p.x, bl.y - p.y) < bl.radius + p.radius) {
        const decay = bl.pierceHits > 0 ? 0.22 : 0.76;
        p.hp -= bl.damage * bl.penetration * decay;
        p.recoilVx += bl.vx * 0.07;
        p.recoilVy += bl.vy * 0.07;
        bl.pierceHits++;
        bl.damage *= 0.24;
        bl.vx *= 0.72;
        bl.vy *= 0.72;
        bl.hitCooldowns.set(pid, 18);

        if (p.hp <= 0) {
          p.alive = false;
          p.hp = 0;
          if (bl.ownerType === 'player' && players.has(bl.ownerId)) {
            players.get(bl.ownerId).score += Math.max(200, Math.round(p.score * 0.4));
          }
          if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify({ type: 'dead' }));
        }
        break;
      }
    }

    if (bl.damage <= 0.4 || bl.life <= 0) {
      bullets.splice(i, 1);
    }
  }
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/' || urlPath === '/index.html') {
    fs.readFile(INDEX_PATH, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('index.html not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(data);
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Tflanks.io server is running');
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  const id = 'p_' + (nextPlayerId++);
  const playerState = {
    id,
    ws,
    name: 'Tank',
    x: WORLD_SIZE * 0.5 + (Math.random() - 0.5) * 260,
    y: WORLD_SIZE * 0.5 + (Math.random() - 0.5) * 260,
    vx: 0,
    vy: 0,
    recoilVx: 0,
    recoilVy: 0,
    radius: 26,
    angle: 0,
    color: '#00b2e1',
    hp: 100,
    maxHp: 100,
    score: 0,
    tankClass: 'tank',
    reload: 0,
    recoil: 0,
    barrelToggle: 0,
    alive: true,
    ramming: false,
    upgradePoints: 0,
    lastEarnedLevel: 1,
    stats: {
      reload: 0,
      bulletSpeed: 0,
      bulletDamage: 0,
      bulletPenetration: 0,
      movementSpeed: 0,
      bodyDamage: 0,
      healthRegen: 0,
      maxHealth: 0
    },
    input: { moveX: 0, moveY: 0, angle: 0, shooting: false }
  };
  players.set(id, playerState);
  ws.send(JSON.stringify({ type: 'welcome', id }));

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || !msg.type) return;

    if (msg.type === 'join') {
      playerState.name = String(msg.nick || 'Tank').trim().slice(0, 18) || 'Tank';
      playerState.alive = true;
      playerState.hp = 100;
      playerState.maxHp = 100;
      playerState.score = 0;
      playerState.tankClass = 'tank';
      playerState.upgradePoints = 0;
      playerState.lastEarnedLevel = 1;
      for (const k of Object.keys(playerState.stats)) playerState.stats[k] = 0;
      playerState.x = WORLD_SIZE * 0.5 + (Math.random() - 0.5) * 260;
      playerState.y = WORLD_SIZE * 0.5 + (Math.random() - 0.5) * 260;
      playerState.vx = 0;
      playerState.vy = 0;
      playerState.recoilVx = 0;
      playerState.recoilVy = 0;
    } else if (msg.type === 'input') {
      playerState.input = {
        moveX: Math.max(-1, Math.min(1, Number(msg.moveX) || 0)),
        moveY: Math.max(-1, Math.min(1, Number(msg.moveY) || 0)),
        angle: Number(msg.angle) || 0,
        shooting: Boolean(msg.shooting)
      };
    } else if (msg.type === 'select_class' && typeof msg.classId === 'string') {
      playerState.tankClass = msg.classId;
    } else if (msg.type === 'upgrade_stat' && typeof msg.statId === 'string') {
      if (playerState.upgradePoints > 0 && Object.prototype.hasOwnProperty.call(playerState.stats, msg.statId)) {
        if (playerState.stats[msg.statId] < 10) {
          playerState.stats[msg.statId]++;
          playerState.upgradePoints--;
        }
      }
    }
  });

  ws.on('close', () => players.delete(id));
  ws.on('error', () => players.delete(id));
});

let tickCount = 0;
setInterval(() => {
  stepPhysics();
  tickCount++;
  if (tickCount % 2 !== 0) return; // Рассылаем состояние 30 раз/сек при 60 FPS физике

  const publicPlayers = Array.from(players.values()).map(p => ({
    id: p.id,
    name: p.name,
    x: Math.round(p.x * 10) / 10,
    y: Math.round(p.y * 10) / 10,
    angle: Math.round(p.angle * 1000) / 1000,
    radius: p.radius,
    color: p.color,
    hp: Math.round(p.hp * 10) / 10,
    maxHp: Math.round(p.maxHp * 10) / 10,
    score: Math.floor(p.score),
    tankClass: p.tankClass,
    recoil: Math.round(p.recoil * 10) / 10,
    upgradePoints: p.upgradePoints,
    stats: p.stats,
    alive: p.alive
  }));

  const publicBots = bots.map(b => ({
    id: b.id,
    name: b.name,
    x: Math.round(b.x * 10) / 10,
    y: Math.round(b.y * 10) / 10,
    angle: Math.round(b.angle * 1000) / 1000,
    radius: b.radius,
    color: b.color,
    hp: b.respawnTimer > 0 ? 0 : Math.round(b.hp * 10) / 10,
    maxHp: b.maxHp,
    score: Math.floor(b.score),
    tankClass: b.tankClass,
    recoil: Math.round(b.recoil * 10) / 10
  }));

  const publicShapes = shapes.map(s => ({
    id: s.id,
    x: Math.round(s.x * 10) / 10,
    y: Math.round(s.y * 10) / 10,
    angle: Math.round(s.angle * 1000) / 1000,
    radius: s.radius,
    sides: s.sides,
    color: s.color,
    hp: Math.round(s.hp * 10) / 10,
    maxHp: s.maxHp
  }));

  const publicBullets = bullets.map(bl => ({
    id: bl.id,
    x: Math.round(bl.x * 10) / 10,
    y: Math.round(bl.y * 10) / 10,
    radius: bl.radius,
    color: bl.color
  }));

  for (const [pid, p] of players.entries()) {
    if (!p.ws || p.ws.readyState !== 1) continue;
    const selfSnapshot = publicPlayers.find(x => x.id === pid) || null;
    p.ws.send(JSON.stringify({
      type: 'state',
      selfId: pid,
      self: selfSnapshot,
      players: publicPlayers,
      bots: publicBots,
      shapes: publicShapes,
      bullets: publicBullets
    }));
  }
}, 1000 / TICK_RATE);

server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
