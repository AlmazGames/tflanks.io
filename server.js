const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const INDEX_PATH = path.join(__dirname, 'index.html');
const WORLD_SIZE = 2400;
const TICK_RATE = 60;

const SHAPE_TYPES = [
  { sides: 4, radius: 22, color: '#ffe869', hp: 30,  scoreMin: 20,    scoreMax: 55,    mass: 4.0,   weight: 0.43 },
  { sides: 3, radius: 24, color: '#fc7677', hp: 50,  scoreMin: 110,   scoreMax: 185,   mass: 9.0,   weight: 0.24 },
  { sides: 5, radius: 34, color: '#768dfc', hp: 192, scoreMin: 1450,  scoreMax: 2200,  mass: 28.0,  weight: 0.14 },
  { sides: 6, radius: 42, color: '#6ee38a', hp: 399, scoreMin: 5500,  scoreMax: 7500,  mass: 55.0,  weight: 0.095 },
  { sides: 7, radius: 50, color: '#ff9f5a', hp: 728, scoreMin: 11000, scoreMax: 18500, mass: 95.0,  weight: 0.065 },
  { sides: 8, radius: 58, color: '#6b3fa0', hp: 840, scoreMin: 22000, scoreMax: 34000, mass: 150.0, weight: 0.03 }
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
  { id: 'bot_0', name: '[bot] iajaj', preferredClass: 'twin',        baseSpeed: 1.62, aimJitter: 0.06, style: 'strafer' },
  { id: 'bot_1', name: '[bot] Vexor', preferredClass: 'flank_guard', baseSpeed: 1.78, aimJitter: 0.12, style: 'rammer' },
  { id: 'bot_2', name: '[bot] Kiro',  preferredClass: 'heavy',       baseSpeed: 1.62, aimJitter: 0.10, style: 'rusher' },
  { id: 'bot_3', name: '[bot] Neko',  preferredClass: 'sniper',      baseSpeed: 1.54, aimJitter: 0.05, style: 'spinner' }
];

function createBot(cfg, idx) {
  const ang = (idx / BOT_CONFIGS.length) * Math.PI * 2;
  return {
    id: cfg.id,
    name: cfg.name,
    preferredClass: cfg.preferredClass,
    style: cfg.style || 'strafer',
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
    respawnTimer: 0,
    aggroTargetId: null,
    aggroTimer: 0,
    orbitDir: idx % 2 === 0 ? 1 : -1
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
    initialDamage: damage,
    penetration: pen,
    pierceHits: 0,
    hitCooldowns: new Map(),
    life,
    maxLife: life,
    color
  });
}


const CLASS_EVOLUTIONS = {
  tank: ['twin', 'sniper', 'heavy', 'flank_guard'],
  twin: ['crossfire', 'twin_flank', 'big'],
  sniper: ['big', 'longshot', 'repeater'],
  heavy: ['big'],
  flank_guard: ['twin_flank', 'crossfire', 'jet'],
  crossfire: ['star', 'triad'],
  twin_flank: ['triad'],
  big: ['mega'],
  jet: ['rocket', 'wing'],
  longshot: ['deadeye'],
  repeater: ['deadeye'],
  star: [],
  rocket: [],
  wing: [],
  triad: [],
  mega: [],
  deadeye: []
};

const CLASS_MIN_LEVEL = {
  tank: 1,
  twin: 15,
  sniper: 15,
  heavy: 15,
  flank_guard: 15,
  crossfire: 30,
  twin_flank: 30,
  big: 30,
  jet: 30,
  longshot: 30,
  repeater: 30,
  star: 45,
  rocket: 45,
  wing: 45,
  triad: 45,
  mega: 45,
  deadeye: 45
};

function canSelectClassForPlayer(pl, classId) {
  if (!Object.prototype.hasOwnProperty.call(CLASS_MIN_LEVEL, classId)) return false;
  if (classId === 'tank') return true;
  if (pl.mode === 'sandbox') return true;

  const lvl = getLevelFromScore(pl.score);
  const reqLvl = CLASS_MIN_LEVEL[classId];
  if (lvl < reqLvl) return false;

  const allowedFromCurrent = CLASS_EVOLUTIONS[pl.tankClass] || [];
  return allowedFromCurrent.includes(classId);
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
  } else if (cls === 'flank_guard') {
    spawnBullet(p.id, 'player', p.x + cosA * 43, p.y + sinA * 43, a, bSpd * 1.04, 9.6, bDmg * 0.96, bPen * 0.96, 70, p.color, p.vx, p.vy);
    spawnBullet(p.id, 'player', p.x - cosA * 41, p.y - sinA * 41, a + Math.PI, bSpd * 0.98, 9.2, bDmg * 0.9, bPen * 0.92, 68, p.color, p.vx, p.vy);
    p.recoilVx -= cosA * 0.85;
    p.recoilVy -= sinA * 0.85;
    p.recoil = 9;
    p.reload = Math.max(16, Math.round(baseReload * 0.65));
  } else if (cls === 'jet') {
    spawnBullet(p.id, 'player', p.x + cosA * 43, p.y + sinA * 43, a, bSpd * 1.04, 9.6, bDmg * 0.96, bPen * 0.96, 70, p.color, p.vx, p.vy);
    p.recoilVx -= cosA * 0.55;
    p.recoilVy -= sinA * 0.55;
    p.recoil = 9;
    p.reload = Math.max(16, Math.round(baseReload * 0.88));
    if (!Array.isArray(p.pendingShots)) p.pendingShots = [];
    p.pendingShots.push({ delay: 6, kind: 'jetThrusters' });
  } else if (cls === 'rocket') {
    spawnBullet(p.id, 'player', p.x + cosA * 43, p.y + sinA * 43, a, bSpd * 1.12, 9.8, bDmg * 1.02, bPen * 1.02, 74, p.color, p.vx, p.vy);
    p.recoilVx -= cosA * 0.35;
    p.recoilVy -= sinA * 0.35;
    p.recoil = 10;
    p.reload = Math.max(16, Math.round(baseReload * 0.62));
    const seqOrder = (p.rocketRearToggle || 0) === 0 ? [0, 1, 2, 3] : [3, 2, 1, 0];
    p.rocketRearToggle = 1 - (p.rocketRearToggle || 0);
    if (!Array.isArray(p.pendingShots)) p.pendingShots = [];
    p.pendingShots.push({ delay: 0, kind: 'rocketRear', idx: seqOrder[0] });
    p.pendingShots.push({ delay: 4, kind: 'rocketRear', idx: seqOrder[1] });
    p.pendingShots.push({ delay: 8, kind: 'rocketRear', idx: seqOrder[2] });
    p.pendingShots.push({ delay: 12, kind: 'rocketRear', idx: seqOrder[3] });
  } else if (cls === 'wing') {
    spawnBullet(p.id, 'player', p.x + cosA * 43, p.y + sinA * 43, a, bSpd * 1.10, 10.2, bDmg * 1.12, bPen * 1.08, 78, p.color, p.vx, p.vy);
    p.recoilVx -= cosA * 0.65;
    p.recoilVy -= sinA * 0.65;
    p.recoil = 10;
    p.reload = Math.max(16, Math.round(baseReload * 0.78));
    const wingAngles = [-65 * Math.PI / 180, -35 * Math.PI / 180, 35 * Math.PI / 180, 65 * Math.PI / 180].map(off => a + Math.PI + off);
    for (const idx of [1, 2]) {
      const dir = wingAngles[idx];
      spawnBullet(p.id, 'player', p.x + Math.cos(dir) * 42, p.y + Math.sin(dir) * 42, dir, bSpd * 1.06, 9.2, bDmg * 0.94, bPen * 0.98, 76, p.color, p.vx, p.vy);
      p.recoilVx -= Math.cos(dir) * 0.62;
      p.recoilVy -= Math.sin(dir) * 0.62;
    }
    if (!Array.isArray(p.pendingShots)) p.pendingShots = [];
    p.pendingShots.push({ delay: 7, kind: 'wingRearB', baseAngle: a });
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

    if (Array.isArray(p.pendingShots) && p.pendingShots.length > 0) {
      for (let idxS = p.pendingShots.length - 1; idxS >= 0; idxS--) {
        const item = p.pendingShots[idxS];
        item.delay--;
        if (item.delay <= 0) {
          const bSpdS = 2.9 * (1 + (p.stats.bulletSpeed || 0) * 0.033) * 1.25;
          const bDmgS = 15 * (1 + (p.stats.bulletDamage || 0) * 0.05);
          const bPenS = 1 + (p.stats.bulletPenetration || 0) * 0.08;
          if (item.kind === 'jetThrusters') {
            for (const spread of [-0.42, 0.42]) {
              const dir = p.angle + Math.PI + spread;
              spawnBullet(p.id, 'player', p.x + Math.cos(dir) * 40, p.y + Math.sin(dir) * 40, dir, bSpdS * 1.05, 7.2, bDmgS * 0.62, bPenS * 0.78, 62, p.color, p.vx, p.vy);
            }
            p.recoilVx += Math.cos(p.angle) * 1.45;
            p.recoilVy += Math.sin(p.angle) * 1.45;
          } else if (item.kind === 'rocketRear') {
            const rocketOffsets = [132 * Math.PI / 180, -132 * Math.PI / 180, 150 * Math.PI / 180, -150 * Math.PI / 180];
            const rocketLens = [43 * 0.90, 43 * 0.90, 43 * 0.98, 43 * 0.98];
            const rIdx = item.idx || 0;
            const dir = p.angle + rocketOffsets[rIdx];
            const len = rocketLens[rIdx];
            spawnBullet(p.id, 'player', p.x + Math.cos(dir) * len, p.y + Math.sin(dir) * len, dir, bSpdS * 1.18, 9.2, bDmgS * 0.56, bPenS * 0.78, 58, p.color, p.vx, p.vy);
            p.recoilVx += Math.cos(p.angle) * 0.92;
            p.recoilVy += Math.sin(p.angle) * 0.92;
          } else if (item.kind === 'wingRearB') {
            const baseA = typeof item.baseAngle === 'number' ? item.baseAngle : p.angle;
            const wingAngles = [-65 * Math.PI / 180, -35 * Math.PI / 180, 35 * Math.PI / 180, 65 * Math.PI / 180].map(off => baseA + Math.PI + off);
            for (const wIdx of [0, 3]) {
              const dir = wingAngles[wIdx];
              spawnBullet(p.id, 'player', p.x + Math.cos(dir) * 42, p.y + Math.sin(dir) * 42, dir, bSpdS * 1.06, 9.2, bDmgS * 0.94, bPenS * 0.98, 76, p.color, p.vx, p.vy);
              p.recoilVx -= Math.cos(dir) * 0.62;
              p.recoilVy -= Math.sin(dir) * 0.62;
            }
          }
          p.pendingShots.splice(idxS, 1);
        }
      }
    }

    if (p.reload > 0) p.reload--;
    if (p.recoil > 0) p.recoil *= 0.86;
    if (p.input.shooting && p.reload <= 0) {
      firePlayerClass(p);
    }

    if (p.hp < p.maxHp) {
      const regen = 0.04 * (1 + (p.stats.healthRegen || 0) * 0.15);
      p.hp = Math.min(p.maxHp, p.hp + regen);
    }
  }

  for (let i = 0; i < bots.length; i++) {
    const bot = bots[i];
    const lvl = getLevelFromScore(bot.score);
    bot.maxHp = 100 + Math.min(28, (lvl - 1) * 1.4) * 2.2;
    bot.tankClass = lvl >= 15 ? bot.preferredClass : 'tank';

    if (bot.respawnTimer > 0) {
      bot.respawnTimer--;
      if (bot.respawnTimer <= 0) {
        const ang = Math.random() * Math.PI * 2;
        bot.x = Math.max(80, Math.min(WORLD_SIZE - 80, WORLD_SIZE * 0.5 + Math.cos(ang) * 450));
        bot.y = Math.max(80, Math.min(WORLD_SIZE - 80, WORLD_SIZE * 0.5 + Math.sin(ang) * 450));
        bot.vx = 0; bot.vy = 0; bot.recoilVx = 0; bot.recoilVy = 0;
        bot.hp = bot.maxHp;
        bot.score = Math.floor(bot.score * 0.25);
        bot.aggroTargetId = null;
        bot.aggroTimer = 0;
      }
      continue;
    }

    if (bot.aggroTimer > 0) {
      bot.aggroTimer--;
      if (bot.aggroTimer <= 0) bot.aggroTargetId = null;
    }

    bot.decisionTimer--;
    if (bot.decisionTimer <= 0) {
      bot.decisionTimer = 10 + (i % 7);
      if (Math.random() < 0.22) bot.orbitDir *= -1;

      let bestShape = null;
      let bestShapeScore = Infinity;
      for (const s of shapes) {
        const d = Math.hypot(s.x - bot.x, s.y - bot.y);
        if (d < 620) {
          const w = d / (1 + Math.sqrt(s.mass));
          if (w < bestShapeScore) {
            bestShapeScore = w;
            bestShape = s;
          }
        }
      }
      if (bestShape) {
        const ang = Math.atan2(bestShape.y - bot.y, bestShape.x - bot.x);
        const dist = Math.hypot(bestShape.x - bot.x, bestShape.y - bot.y);
        bot.wanderAngle = dist > 110 ? ang : ang + bot.orbitDir * 1.3;
      } else {
        bot.wanderAngle += (Math.random() - 0.5) * 1.4;
      }

      if (bot.x < 120) bot.wanderAngle = 0;
      else if (bot.x > WORLD_SIZE - 120) bot.wanderAngle = Math.PI;
      if (bot.y < 120) bot.wanderAngle = Math.PI * 0.5;
      else if (bot.y > WORLD_SIZE - 120) bot.wanderAngle = -Math.PI * 0.5;
    }

    const lowHp = bot.hp < bot.maxHp * 0.35;
    const acc = bot.speed * 0.095 * (lowHp ? 1.25 : 1.05);
    bot.vx += Math.cos(bot.wanderAngle) * acc;
    bot.vy += Math.sin(bot.wanderAngle) * acc;
    bot.vx *= 0.915;
    bot.vy *= 0.915;
    bot.recoilVx *= 0.965;
    bot.recoilVy *= 0.965;
    bot.x += bot.vx + bot.recoilVx;
    bot.y += bot.vy + bot.recoilVy;
    applySoftBoundary(bot);

    let targetEnemy = null;
    let bestEnemyDist = 520;

    for (const p of players.values()) {
      if (!p.alive || p.hp <= 0) continue;
      const d = Math.hypot(p.x - bot.x, p.y - bot.y);
      const bonus = (bot.aggroTargetId === p.id && bot.aggroTimer > 0) ? 260 : 0;
      if (d < bestEnemyDist + bonus) {
        bestEnemyDist = d;
        targetEnemy = { x: p.x, y: p.y };
      }
    }

    for (let k = 0; k < bots.length; k++) {
      if (k === i) continue;
      const otherBot = bots[k];
      if (!otherBot || otherBot.respawnTimer > 0 || otherBot.hp <= 0) continue;
      const d = Math.hypot(otherBot.x - bot.x, otherBot.y - bot.y);
      const bonus = (bot.aggroTargetId === otherBot.id && bot.aggroTimer > 0) ? 240 : 0;
      if (d < bestEnemyDist + bonus) {
        bestEnemyDist = d;
        targetEnemy = { x: otherBot.x, y: otherBot.y };
      }
    }

    let desiredAngle = bot.wanderAngle;
    let wantsFire = false;
    if (targetEnemy) {
      desiredAngle = Math.atan2(targetEnemy.y - bot.y, targetEnemy.x - bot.x);
      wantsFire = (!lowHp || bot.aggroTimer > 0) && bestEnemyDist < 360;
    } else {
      for (const s of shapes) {
        if (Math.hypot(s.x - bot.x, s.y - bot.y) < 300) {
          desiredAngle = Math.atan2(s.y - bot.y, s.x - bot.x);
          wantsFire = true;
          break;
        }
      }
    }

    let diff = desiredAngle - bot.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    bot.angle += diff * 0.12;

    if (bot.reload > 0) bot.reload--;
    if (bot.recoil > 0) bot.recoil *= 0.86;
    if (wantsFire && bot.reload <= 0) {
      const shotAng = bot.angle + (Math.random() - 0.5) * bot.aimJitter;
      spawnBullet(bot.id, 'bot', bot.x + Math.cos(shotAng) * 42, bot.y + Math.sin(shotAng) * 42, shotAng, 3.25, 9.6, 12.5, 1.0, 68, bot.color, bot.vx, bot.vy);
      bot.recoil = 8;
      bot.reload = 52;
    }

    if (bot.hp < bot.maxHp) {
      bot.hp = Math.min(bot.maxHp, bot.hp + 0.035);
    }
  }

  for (let i = 0; i < bots.length; i++) {
    const a = bots[i];
    if (a.respawnTimer > 0 || a.hp <= 0) continue;
    for (let j = i + 1; j < bots.length; j++) {
      const b = bots[j];
      if (b.respawnTimer > 0 || b.hp <= 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;
      if (dist < minDist && dist > 0) {
        const overlap = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        a.hp = Math.max(0, a.hp - 0.18);
        b.hp = Math.max(0, b.hp - 0.18);
        a.aggroTargetId = b.id;
        a.aggroTimer = 180;
        b.aggroTargetId = a.id;
        b.aggroTimer = 180;
        if (a.hp <= 0) {
          b.score += Math.max(80, Math.round(a.score * 0.25));
          a.respawnTimer = 240;
        }
        if (b.hp <= 0) {
          a.score += Math.max(80, Math.round(b.score * 0.25));
          b.respawnTimer = 240;
        }
      }
    }
  }

  for (let i = 0; i < shapes.length; i++) {
    const a = shapes[i];
    for (let j = i + 1; j < shapes.length; j++) {
      const b = shapes[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;
      if (dist < minDist && dist > 0.0001) {
        const overlap = minDist - dist;
        const nx = dx / dist;
        const ny = dy / dist;
        const totalM = a.mass + b.mass;
        const pushA = overlap * (b.mass / totalM) * 0.65;
        const pushB = overlap * (a.mass / totalM) * 0.65;
        a.x -= nx * pushA;
        a.y -= ny * pushA;
        b.x += nx * pushB;
        b.y += ny * pushB;
        const imp = overlap * 0.025;
        a.vx -= nx * imp / Math.sqrt(a.mass);
        a.vy -= ny * imp / Math.sqrt(a.mass);
        b.vx += nx * imp / Math.sqrt(b.mass);
        b.vy += ny * imp / Math.sqrt(b.mass);
      }
    }
  }

  for (const s of shapes) {
    s.x += s.vx;
    s.y += s.vy;
    const drag = Math.max(0.84, 0.965 - s.mass * 0.0008);
    s.vx *= drag;
    s.vy *= drag;
    s.angle += s.rotSpeed;
    if (s.x < s.radius) { s.x = s.radius; s.vx *= -1; }
    if (s.x > WORLD_SIZE - s.radius) { s.x = WORLD_SIZE - s.radius; s.vx *= -1; }
    if (s.y < s.radius) { s.y = s.radius; s.vy *= -1; }
    if (s.y > WORLD_SIZE - s.radius) { s.y = WORLD_SIZE - s.radius; s.vy *= -1; }
  }

  for (const p of players.values()) {
    if (!p.alive || p.hp <= 0) continue;
    const bodyDmgMult = 1 + (p.stats.bodyDamage || 0) * 0.14;

    for (let j = shapes.length - 1; j >= 0; j--) {
      const s = shapes[j];
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      const dist = Math.hypot(dx, dy);
      const minDist = p.radius + s.radius;
      if (dist < minDist && dist > 0.001) {
        const overlap = minDist - dist;
        const nx = dx / dist;
        const ny = dy / dist;
        const totalM = 2.6 + s.mass;
        p.recoilVx += nx * overlap * 0.02 * (s.mass / totalM);
        p.recoilVy += ny * overlap * 0.02 * (s.mass / totalM);
        const heavyRamResist = 1 / Math.pow(s.mass, 0.95);
        s.vx -= nx * overlap * 0.035 * heavyRamResist;
        s.vy -= ny * overlap * 0.035 * heavyRamResist;

        const spdBonus = 0.85 + Math.min(1.1, Math.hypot(p.vx + p.recoilVx, p.vy + p.recoilVy) * 0.5);
        s.hp -= 0.75 * bodyDmgMult * spdBonus;
        p.hp -= (0.16 + s.mass * 0.02) / Math.max(1, bodyDmgMult * 0.65);

        if (s.hp <= 0) {
          p.score += s.score;
          shapes[j] = createShape();
        }
        if (p.hp <= 0) {
          p.hp = 0;
          p.alive = false;
          try { p.ws.send(JSON.stringify({ type: 'dead', score: p.score })); } catch {}
          break;
        }
      }
    }
    if (!p.alive) continue;

    for (const bot of bots) {
      if (bot.respawnTimer > 0 || bot.hp <= 0) continue;
      const dx = p.x - bot.x;
      const dy = p.y - bot.y;
      const dist = Math.hypot(dx, dy);
      const minDist = p.radius + bot.radius;
      if (dist < minDist && dist > 0.001) {
        const overlap = minDist - dist;
        const nx = dx / dist;
        const ny = dy / dist;
        p.recoilVx += nx * overlap * 0.022;
        p.recoilVy += ny * overlap * 0.022;
        bot.recoilVx -= nx * overlap * 0.035;
        bot.recoilVy -= ny * overlap * 0.035;

        const spdBonus = 0.85 + Math.min(1.1, Math.hypot(p.vx + p.recoilVx, p.vy + p.recoilVy) * 0.5);
        bot.hp -= 0.72 * bodyDmgMult * spdBonus;
        bot.aggroTargetId = p.id;
        bot.aggroTimer = 210;
        p.hp -= 0.22 / Math.max(1, bodyDmgMult * 0.65);

        if (bot.hp <= 0) {
          p.score += Math.max(150, Math.round(bot.score * 0.35));
          bot.respawnTimer = 240;
        }
        if (p.hp <= 0) {
          p.hp = 0;
          p.alive = false;
          try { p.ws.send(JSON.stringify({ type: 'dead', score: p.score })); } catch {}
          break;
        }
      }
    }
    if (!p.alive) continue;

    for (const other of players.values()) {
      if (other.id === p.id || !other.alive || other.hp <= 0) continue;
      const dx = p.x - other.x;
      const dy = p.y - other.y;
      const dist = Math.hypot(dx, dy);
      const minDist = p.radius + other.radius;
      if (dist < minDist && dist > 0.001) {
        const overlap = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const ny = dy / dist;
        p.x += nx * overlap;
        p.y += ny * overlap;
        other.x -= nx * overlap;
        other.y -= ny * overlap;
        p.recoilVx += nx * 0.45;
        p.recoilVy += ny * 0.45;
        other.recoilVx -= nx * 0.45;
        other.recoilVy -= ny * 0.45;

        const otherBodyMult = 1 + (other.stats.bodyDamage || 0) * 0.14;
        other.hp -= 0.65 * bodyDmgMult;
        p.hp -= 0.65 * otherBodyMult;

        if (other.hp <= 0) {
          other.hp = 0;
          other.alive = false;
          p.score += Math.max(200, Math.round(other.score * 0.4));
          try { other.ws.send(JSON.stringify({ type: 'dead', score: other.score })); } catch {}
        }
        if (p.hp <= 0) {
          p.hp = 0;
          p.alive = false;
          other.score += Math.max(200, Math.round(p.score * 0.4));
          try { p.ws.send(JSON.stringify({ type: 'dead', score: p.score })); } catch {}
          break;
        }
      }
    }
  }

  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx;
    b.y += b.vy;
    b.vx *= 0.968;
    b.vy *= 0.968;
    b.life--;
    if (b.life <= 0 || b.damage <= 0.4) {
      bullets.splice(i, 1);
      continue;
    }

    let removed = false;

    if (b.hitCooldowns) {
      for (const [k, cd] of b.hitCooldowns.entries()) {
        if (cd <= 1) b.hitCooldowns.delete(k);
        else b.hitCooldowns.set(k, cd - 1);
      }
    }

    for (let j = shapes.length - 1; j >= 0; j--) {
      const s = shapes[j];
      const sKey = 'shape_' + s.id;
      if (b.hitCooldowns && b.hitCooldowns.has(sKey)) continue;
      if (Math.hypot(b.x - s.x, b.y - s.y) < b.radius + s.radius) {
        const penFactor = Math.max(1, b.penetration || 1);
        const dealt = b.damage * Math.sqrt(penFactor) * (b.pierceHits > 0 ? 0.32 : 0.55);
        s.hp -= dealt;
        const heavyResist = 1 / Math.pow(s.mass, 1.05);
        s.vx += b.vx * 0.032 * heavyResist;
        s.vy += b.vy * 0.032 * heavyResist;
        b.pierceHits++;
        b.damage *= Math.min(0.94, 0.72 + (penFactor - 1) * 0.14);
        b.vx *= Math.min(0.985, 0.94 + (penFactor - 1) * 0.025);
        b.vy *= Math.min(0.985, 0.94 + (penFactor - 1) * 0.025);
        b.life = Math.max(0, b.life - Math.max(1, Math.round(4 / Math.sqrt(penFactor))));
        if (b.hitCooldowns) b.hitCooldowns.set(sKey, 6);

        if (s.hp <= 0) {
          if (b.ownerType === 'player') {
            const owner = players.get(b.ownerId);
            if (owner) owner.score += s.score;
          } else if (b.ownerType === 'bot') {
            const ownerBot = bots.find(w => w.id === b.ownerId);
            if (ownerBot) ownerBot.score += s.score;
          }
          shapes[j] = createShape();
        }
        if (b.damage <= 0.35 || b.life <= 0) {
          bullets.splice(i, 1);
          removed = true;
          break;
        }
      }
    }
    if (removed) continue;

    for (const bot of bots) {
      if (bot.respawnTimer > 0 || bot.hp <= 0) continue;
      if (b.ownerType === 'bot' && b.ownerId === bot.id) continue;
      const botKey = 'bot_' + bot.id;
      if (b.hitCooldowns && b.hitCooldowns.has(botKey)) continue;
      if (Math.hypot(b.x - bot.x, b.y - bot.y) < b.radius + bot.radius) {
        const dealt = b.damage * (b.penetration || 1) * (b.pierceHits > 0 ? 0.22 : 0.42);
        bot.hp -= dealt;
        bot.aggroTargetId = b.ownerId;
        bot.aggroTimer = 210;
        bot.recoilVx += b.vx * 0.06;
        bot.recoilVy += b.vy * 0.06;
        b.pierceHits++;
        b.damage *= 0.74;
        b.vx *= 0.94;
        b.vy *= 0.94;
        b.life = Math.max(0, b.life - 4);
        if (b.hitCooldowns) b.hitCooldowns.set(botKey, 6);

        if (bot.hp <= 0) {
          if (b.ownerType === 'player') {
            const owner = players.get(b.ownerId);
            if (owner) owner.score += Math.max(150, Math.round(bot.score * 0.35));
          } else if (b.ownerType === 'bot') {
            const ownerBot = bots.find(w => w.id === b.ownerId);
            if (ownerBot) ownerBot.score += Math.max(100, Math.round(bot.score * 0.3));
          }
          bot.respawnTimer = 240;
        }
        if (b.damage <= 0.4 || b.life <= 0) {
          bullets.splice(i, 1);
          removed = true;
        }
        break;
      }
    }
    if (removed) continue;

    for (const p of players.values()) {
      if (!p.alive || p.hp <= 0 || (b.ownerType === 'player' && b.ownerId === p.id)) continue;
      const pKey = 'p_' + p.id;
      if (b.hitCooldowns && b.hitCooldowns.has(pKey)) continue;
      if (Math.hypot(b.x - p.x, b.y - p.y) < b.radius + p.radius) {
        const dealt = b.damage * (b.penetration || 1) * (b.pierceHits > 0 ? 0.22 : 0.42);
        p.hp -= dealt;
        p.recoilVx += b.vx * 0.06;
        p.recoilVy += b.vy * 0.06;
        b.pierceHits++;
        b.damage *= 0.74;
        b.vx *= 0.94;
        b.vy *= 0.94;
        b.life = Math.max(0, b.life - 4);
        if (b.hitCooldowns) b.hitCooldowns.set(pKey, 6);

        if (p.hp <= 0) {
          p.hp = 0;
          p.alive = false;
          if (b.ownerType === 'player') {
            const owner = players.get(b.ownerId);
            if (owner) owner.score += Math.max(200, Math.round(p.score * 0.4));
          } else if (b.ownerType === 'bot') {
            const ownerBot = bots.find(w => w.id === b.ownerId);
            if (ownerBot) {
              ownerBot.score += Math.max(150, Math.round(p.score * 0.35));
              ownerBot.aggroTargetId = p.id;
              ownerBot.aggroTimer = 210;
            }
          }
          try { p.ws.send(JSON.stringify({ type: 'dead', score: p.score })); } catch {}
        }
        if (b.damage <= 0.4 || b.life <= 0) {
          bullets.splice(i, 1);
          removed = true;
        }
        break;
      }
    }
  }
}

const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url.startsWith('/index.html')) {
    fs.readFile(INDEX_PATH, (err, data) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Failed to load index.html');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(data);
    });
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  const id = 'p_' + (nextPlayerId++);
  const player = {
    id,
    ws,
    name: 'Tank',
    x: WORLD_SIZE * 0.5 + (Math.random() - 0.5) * 320,
    y: WORLD_SIZE * 0.5 + (Math.random() - 0.5) * 320,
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
    lastEarnedLevel: 1,
    upgradePoints: 0,
    tankClass: 'tank',
    barrelToggle: 0,
    reload: 0,
    recoil: 0,
    alive: true,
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

  players.set(id, player);
  ws.send(JSON.stringify({ type: 'welcome', id, worldSize: WORLD_SIZE }));

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'join') {
      player.name = String(msg.nick || 'Tank').trim().slice(0, 18) || 'Tank';
      player.mode = msg.mode === 'sandbox' ? 'sandbox' : 'ffa';
      player.x = WORLD_SIZE * 0.5 + (Math.random() - 0.5) * 360;
      player.y = WORLD_SIZE * 0.5 + (Math.random() - 0.5) * 360;
      player.vx = 0;
      player.vy = 0;
      player.recoilVx = 0;
      player.recoilVy = 0;
      player.score = 0;
      player.lastEarnedLevel = 1;
      player.upgradePoints = 0;
      player.tankClass = 'tank';
      player.radius = 26;
      player.maxHp = 100;
      player.hp = 100;
      player.alive = true;
      for (const k of Object.keys(player.stats)) player.stats[k] = 0;
    } else if (msg.type === 'input') {
      player.input.moveX = Math.max(-1, Math.min(1, Number(msg.moveX) || 0));
      player.input.moveY = Math.max(-1, Math.min(1, Number(msg.moveY) || 0));
      player.input.angle = Number(msg.angle) || 0;
      player.input.shooting = Boolean(msg.shooting);
    } else if (msg.type === 'upgrade_stat') {
      const st = String(msg.statId || '');
      if (player.upgradePoints > 0 && Object.prototype.hasOwnProperty.call(player.stats, st) && player.stats[st] < 10) {
        player.stats[st]++;
        player.upgradePoints--;
        if (st === 'maxHealth') {
          player.maxHp = 100 + player.stats.maxHealth * 12;
          player.hp = Math.min(player.maxHp, player.hp + 12);
        }
      }
    } else if (msg.type === 'select_class') {
      const cls = String(msg.classId || 'tank');
      if (canSelectClassForPlayer(player, cls)) {
        player.tankClass = cls;
        player.barrelToggle = 0;
      }
    }
  });

  ws.on('close', () => {
    players.delete(id);
  });
});

setInterval(() => {
  stepPhysics();

  const publicPlayers = Array.from(players.values()).map(p => ({
    id: p.id,
    name: p.name,
    x: Math.round(p.x * 10) / 10,
    y: Math.round(p.y * 10) / 10,
    angle: Math.round(p.angle * 1000) / 1000,
    radius: p.radius,
    color: p.color || '#fc7677',
    hp: Math.round(p.hp * 10) / 10,
    maxHp: Math.round(p.maxHp * 10) / 10,
    score: Math.floor(p.score),
    tankClass: p.tankClass,
    recoil: Math.round(p.recoil * 10) / 10,
    upgradePoints: p.upgradePoints,
    stats: p.stats,
    alive: p.alive
  }));

  const publicBots = bots.filter(b => b.respawnTimer <= 0 && b.hp > 0).map(b => ({
    id: b.id,
    name: b.name,
    x: Math.round(b.x * 10) / 10,
    y: Math.round(b.y * 10) / 10,
    angle: Math.round(b.angle * 1000) / 1000,
    radius: b.radius,
    color: b.color,
    hp: Math.round(b.hp * 10) / 10,
    maxHp: Math.round(b.maxHp * 10) / 10,
    score: Math.floor(b.score),
    tankClass: b.tankClass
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
    maxHp: Math.round(s.maxHp * 10) / 10
  }));

  const publicBullets = bullets.map(bl => ({
    id: bl.id,
    x: Math.round(bl.x * 10) / 10,
    y: Math.round(bl.y * 10) / 10,
    radius: Math.round(bl.radius * 10) / 10,
    color: bl.color,
    life: bl.life,
    maxLife: bl.maxLife,
    alphaRatio: bl.initialDamage ? Math.max(0.25, Math.min(1, bl.damage / bl.initialDamage)) : 1
  }));

  for (const p of players.values()) {
    if (p.ws.readyState !== 1) continue;
    const selfSnapshot = {
      id: p.id,
      name: p.name,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      angle: Math.round(p.angle * 1000) / 1000,
      radius: p.radius,
      color: '#00b2e1',
      hp: Math.round(p.hp * 10) / 10,
      maxHp: Math.round(p.maxHp * 10) / 10,
      score: Math.floor(p.score),
      tankClass: p.tankClass,
      recoil: Math.round(p.recoil * 10) / 10,
      upgradePoints: p.upgradePoints,
      stats: p.stats,
      alive: p.alive
    };
    try {
      p.ws.send(JSON.stringify({
        type: 'state',
        selfId: p.id,
        self: selfSnapshot,
        players: publicPlayers,
        bots: publicBots,
        shapes: publicShapes,
        bullets: publicBullets
      }));
    } catch {}
  }
}, 1000 / TICK_RATE);

server.listen(PORT, () => {
  console.log(`Tflanks.io server listening on http://localhost:${PORT}`);
});
