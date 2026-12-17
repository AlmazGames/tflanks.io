const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const INDEX_PATH = path.join(__dirname, 'index.html');
const BASE_WORLD_SIZE = 2400;
const MAX_WORLD_SIZE = 6000;
const BASE_SHAPE_COUNT = 65;
let worldSize = BASE_WORLD_SIZE;
const TICK_RATE = 20;
const STEP_SCALE = 60 / TICK_RATE;
const SPEED_MULT = 3;

const SHAPE_TYPES = [
  { sides: 4, radius: 22,  color: '#ffe869', hp: 95,    scoreMin: 20,    scoreMax: 55,    mass: 4.0,   weight: 0.4225 },
  { sides: 3, radius: 24,  color: '#fc7677', hp: 160,   scoreMin: 110,   scoreMax: 185,   mass: 9.0,   weight: 0.24 },
  { sides: 5, radius: 34,  color: '#768dfc', hp: 620,   scoreMin: 1450,  scoreMax: 2200,  mass: 28.0,  weight: 0.14 },
  { sides: 6, radius: 42,  color: '#6ee38a', hp: 1300,  scoreMin: 5500,  scoreMax: 7500,  mass: 55.0,  weight: 0.095 },
  { sides: 7, radius: 50,  color: '#ff9f5a', hp: 2350,  scoreMin: 11000, scoreMax: 18500, mass: 95.0,  weight: 0.065 },
  { sides: 8, radius: 58,  color: '#6b3fa0', hp: 3200,  scoreMin: 22000, scoreMax: 34000, mass: 150.0, weight: 0.03 },
  { sides: 9, radius: 174, color: '#ff6eb4', hp: 11000, scoreMin: 44000, scoreMax: 68000, mass: 450.0, weight: 0.0075 }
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

function killPlayer(p) {
  if (p.alive === false) return;
  const finalScore = Math.floor(p.score);
  p.lastDeathScore = finalScore;
  const respawnScore = Math.floor(finalScore * 0.5);
  const respawnLevel = getLevelFromScore(respawnScore);
  try {
    p.ws.send(JSON.stringify({ type: 'dead', score: finalScore, respawnScore, respawnLevel }));
  } catch {}
  p.hp = 0;
  p.alive = false;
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

const SHAPE_EVO_STEP_TICKS = 9;

function getShapeTypeForScoreServer(targetScore) {
  let chosen = SHAPE_TYPES[0];
  for (const t of SHAPE_TYPES) {
    const mid = (t.scoreMin + t.scoreMax) * 0.5;
    if (targetScore >= mid * 0.85) chosen = t;
  }
  return chosen;
}

function recordServerShapeDamage(shape, sourceKey, amount) {
  if (!shape || amount <= 0) return;
  if (!shape.damageBySource) shape.damageBySource = new Map();
  shape.damageBySource.set(sourceKey, (shape.damageBySource.get(sourceKey) || 0) + amount);
  shape.totalDamageTaken = (shape.totalDamageTaken || 0) + amount;
}

function awardServerShapeScoreByDamage(shape, fallbackOwnerId, fallbackOwnerType) {
  const totalPool = Math.max(0, Math.round(shape.score || 0));
  if (totalPool <= 0) return;

  const map = shape.damageBySource;
  const totalDmg = shape.totalDamageTaken || 0;
  if (!map || map.size === 0 || totalDmg <= 0) {
    if (fallbackOwnerType === 'player') {
      const owner = players.get(fallbackOwnerId);
      if (owner) owner.score += totalPool;
    } else if (fallbackOwnerType === 'bot') {
      const ownerBot = bots.find(w => w.id === fallbackOwnerId);
      if (ownerBot) ownerBot.score += totalPool;
    }
    return;
  }

  let awarded = 0;
  const entries = Array.from(map.entries());
  for (let i = 0; i < entries.length; i++) {
    const [srcKey, dmg] = entries[i];
    const pts = (i === entries.length - 1)
      ? Math.max(0, totalPool - awarded)
      : Math.floor(totalPool * (dmg / totalDmg));
    awarded += pts;

    if (pts > 0) {
      if (srcKey.startsWith('p_')) {
        const pl = players.get(srcKey);
        if (pl) pl.score += pts;
      } else if (srcKey.startsWith('bot_')) {
        const b = bots.find(w => w.id === srcKey);
        if (b) b.score += pts;
      }
    }
  }
}

function absorbServerTankXpIntoShape(shape, tankScore) {
  if (!shape) return;
  const gained = Math.floor((Math.max(0, tankScore) || 0) * 0.10);
  if (gained <= 0) return;
  shape.score = (shape.score || 0) + gained;

  const targetType = getShapeTypeForScoreServer(shape.score);
  const curIdx = SHAPE_TYPES.findIndex(t => t.sides === shape.sides && t.color === shape.color);
  const tgtIdx = SHAPE_TYPES.findIndex(t => t === targetType);

  if (tgtIdx > curIdx) {
    shape.evoQueue = [];
    for (let idx = Math.max(0, curIdx + 1); idx <= tgtIdx; idx++) {
      shape.evoQueue.push(SHAPE_TYPES[idx]);
    }
    if (!shape.evoTimer || shape.evoTimer <= 0) {
      shape.evoTimer = SHAPE_EVO_STEP_TICKS;
    }
  }
}

function stepServerShapeEvolution(shape) {
  if (!shape || !Array.isArray(shape.evoQueue) || shape.evoQueue.length === 0) return;
  if (!shape.evoTimer || shape.evoTimer <= 0) shape.evoTimer = SHAPE_EVO_STEP_TICKS;
  shape.evoTimer--;

  const nextType = shape.evoQueue[0];
  shape.radius += (nextType.radius - shape.radius) * 0.28;

  if (shape.evoTimer <= 0) {
    shape.sides = nextType.sides;
    shape.radius = nextType.radius;
    shape.color = nextType.color;
    shape.mass = nextType.mass;
    const ratio = shape.maxHp > 0 ? Math.max(0.25, shape.hp / shape.maxHp) : 1;
    shape.maxHp = Math.max(shape.maxHp, nextType.hp);
    shape.hp = Math.min(shape.maxHp, nextType.hp * ratio);
    shape.evoQueue.shift();
    shape.evoTimer = shape.evoQueue.length > 0 ? SHAPE_EVO_STEP_TICKS : 0;
  }
}

let nextShapeId = 1;
function createShape() {
  const t = pickShapeType();
  return {
    id: 's_' + (nextShapeId++),
    x: Math.random() * Math.max(120, worldSize - t.radius * 2) + t.radius,
    y: Math.random() * Math.max(120, worldSize - t.radius * 2) + t.radius,
    vx: (Math.random() - 0.5) * 0.14 * SPEED_MULT,
    vy: (Math.random() - 0.5) * 0.14 * SPEED_MULT,
    angle: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.0045 * SPEED_MULT,
    radius: t.radius,
    sides: t.sides,
    color: t.color,
    hp: t.hp,
    maxHp: t.hp,
    mass: t.mass,
    score: randInt(t.scoreMin, t.scoreMax),
    damageBySource: new Map(),
    totalDamageTaken: 0,
    evoQueue: [],
    evoTimer: 0
  };
}

const shapes = Array.from({ length: BASE_SHAPE_COUNT }, createShape);
const players = new Map();
const bots = [];
const bullets = [];
let nextBulletId = 1;
let nextPlayerId = 1;

function findSafeSpawnPoint(entityRadius = 26) {
  const minCoord = 180;
  const maxCoord = Math.max(minCoord + 100, worldSize - 180);
  let bestPoint = {
    x: minCoord + Math.random() * (maxCoord - minCoord),
    y: minCoord + Math.random() * (maxCoord - minCoord)
  };
  let bestMinDist = -Infinity;

  for (let attempt = 0; attempt < 35; attempt++) {
    const x = minCoord + Math.random() * (maxCoord - minCoord);
    const y = minCoord + Math.random() * (maxCoord - minCoord);
    let safe = true;
    let minHazardDist = Infinity;

    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];
      const d = Math.hypot(x - s.x, y - s.y);
      const req = entityRadius + s.radius + 75;
      const clearance = d - req;
      if (clearance < minHazardDist) minHazardDist = clearance;
      if (d <= req) {
        safe = false;
      }
    }

    for (const p of players.values()) {
      if (!p.alive || p.hp <= 0) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      const clearance = d - 320;
      if (clearance < minHazardDist) minHazardDist = clearance;
      if (d < 320) {
        safe = false;
      }
    }

    for (let i = 0; i < bots.length; i++) {
      const b = bots[i];
      if (!b || b.respawnTimer > 0 || b.hp <= 0) continue;
      const d = Math.hypot(x - b.x, y - b.y);
      const clearance = d - 320;
      if (clearance < minHazardDist) minHazardDist = clearance;
      if (d < 320) {
        safe = false;
      }
    }

    for (let i = 0; i < bullets.length; i++) {
      const bl = bullets[i];
      const d = Math.hypot(x - bl.x, y - bl.y);
      const clearance = d - 160;
      if (clearance < minHazardDist) minHazardDist = clearance;
      if (d < 160) {
        safe = false;
      }
    }

    if (safe) {
      return { x, y };
    }
    if (minHazardDist > bestMinDist) {
      bestMinDist = minHazardDist;
      bestPoint = { x, y };
    }
  }

  return bestPoint;
}

// Дерево маршрутов эволюции и профили прокачки характеристик для ботов
const BOT_CONFIGS = [
  {
    id: 'bot_0',
    name: '[bot] iajaj',
    preferredClass: 'twin',
    evolutionPath: { 15: 'twin', 30: 'crossfire', 45: 'star' },
    statBuild: ['reload', 'bulletSpeed', 'bulletDamage', 'bulletPenetration', 'movementSpeed', 'maxHealth', 'healthRegen', 'bodyDamage'],
    statWeights: { reload: 10, bulletDamage: 10, bulletPenetration: 10, bulletSpeed: 8, movementSpeed: 6, maxHealth: 5, healthRegen: 4, bodyDamage: 0 },
    baseSpeed: 1.88,
    aimJitter: 0.06,
    style: 'strafer'
  },
  {
    id: 'bot_1',
    name: '[bot] Vexor',
    preferredClass: 'flank_guard',
    evolutionPath: { 15: 'flank_guard', 30: 'jet', 45: 'rocket' },
    statBuild: ['movementSpeed', 'reload', 'bulletSpeed', 'bulletDamage', 'bulletPenetration', 'maxHealth', 'healthRegen', 'bodyDamage'],
    statWeights: { movementSpeed: 10, reload: 10, bulletSpeed: 9, bulletDamage: 8, bulletPenetration: 8, maxHealth: 5, healthRegen: 5, bodyDamage: 2 },
    baseSpeed: 2.05,
    aimJitter: 0.11,
    style: 'flanker'
  },
  {
    id: 'bot_2',
    name: '[bot] Kiro',
    preferredClass: 'heavy',
    evolutionPath: { 15: 'heavy', 30: 'big', 45: 'mega' },
    statBuild: ['bulletDamage', 'bulletPenetration', 'reload', 'maxHealth', 'healthRegen', 'bulletSpeed', 'movementSpeed', 'bodyDamage'],
    statWeights: { bulletDamage: 10, bulletPenetration: 10, reload: 9, maxHealth: 8, healthRegen: 6, bulletSpeed: 6, movementSpeed: 5, bodyDamage: 3 },
    baseSpeed: 1.88,
    aimJitter: 0.09,
    style: 'brawler'
  },
  {
    id: 'bot_3',
    name: '[bot] Neko',
    preferredClass: 'sniper',
    evolutionPath: { 15: 'sniper', 30: 'longshot', 45: 'deadeye' },
    statBuild: ['bulletSpeed', 'bulletDamage', 'bulletPenetration', 'reload', 'movementSpeed', 'maxHealth', 'healthRegen', 'bodyDamage'],
    statWeights: { bulletSpeed: 10, bulletDamage: 10, bulletPenetration: 10, reload: 8, movementSpeed: 7, maxHealth: 4, healthRegen: 4, bodyDamage: 0 },
    baseSpeed: 1.78,
    aimJitter: 0.04,
    style: 'sniper'
  }
];

function createBot(cfg, idx) {
  const ang = (idx / BOT_CONFIGS.length) * Math.PI * 2;
  const spawn = findSafeSpawnPoint(26);
  const bot = {
    id: cfg.id,
    name: cfg.name,
    preferredClass: cfg.preferredClass,
    evolutionPath: cfg.evolutionPath || { 15: cfg.preferredClass },
    statBuild: cfg.statBuild || ['reload', 'bulletDamage', 'bulletPenetration', 'bulletSpeed', 'movementSpeed', 'maxHealth', 'healthRegen', 'bodyDamage'],
    statWeights: cfg.statWeights || { reload: 8, bulletDamage: 8, bulletPenetration: 8, bulletSpeed: 7, movementSpeed: 6, maxHealth: 5, healthRegen: 4, bodyDamage: 0 },
    style: cfg.style || 'strafer',
    tankClass: 'tank',
    x: spawn.x,
    y: spawn.y,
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
    score: 0,
    lastEarnedLevel: 1,
    upgradePoints: 0,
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
    reload: 25 + idx * 6,
    recoil: 0,
    wanderAngle: ang + 0.6,
    decisionTimer: idx * 6,
    respawnTimer: 0,
    aggroTargetId: null,
    aggroTimer: 0,
    orbitDir: idx % 2 === 0 ? 1 : -1,
    strafeTimer: 18 + idx * 7,
    strafePhase: idx % 2 === 0 ? 1 : -1,
    shapeDamageCooldowns: new Map()
  };
  initPlayerBarrelState(bot);
  return bot;
}

const WING_BACK_SPREAD_ANGLES = [-65 * Math.PI / 180, -35 * Math.PI / 180, 35 * Math.PI / 180, 65 * Math.PI / 180];
const TRIAD_BRANCH_ANGLES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];

const CLASS_RELOAD_MULTS = {
  tank: 1.0,
  twin: 0.62,
  sniper: 1.32,
  heavy: 1.12,
  flank_guard: 0.60,
  crossfire: 0.96,
  twin_flank: 0.95,
  big: 1.24,
  jet: 0.88,
  longshot: 1.56,
  repeater: 1.42,
  star: 0.56,
  rocket: 0.62,
  wing: 0.78,
  triad: 0.68,
  mega: 2.05,
  deadeye: 1.78
};

function initPlayerBarrelState(p) {
  p.recoilOffset = 0;
  p.recoilVel = 0;
  p.twinSideToggle = 0;
  p.twinRecoilTop = 0;
  p.twinRecoilTopVel = 0;
  p.twinRecoilBot = 0;
  p.twinRecoilBotVel = 0;
  p.flankRecoilBack = 0;
  p.flankRecoilBackVel = 0;
  p.flankSideToggle = 0;
  p.twinFlankRecoilBackTop = 0;
  p.twinFlankRecoilBackTopVel = 0;
  p.twinFlankRecoilBackBot = 0;
  p.twinFlankRecoilBackBotVel = 0;
  p.triadBranchToggles = [0, 0, 0];
  p.triadRecoilTop = [0, 0, 0];
  p.triadRecoilTopVel = [0, 0, 0];
  p.triadRecoilBot = [0, 0, 0];
  p.triadRecoilBotVel = [0, 0, 0];
  p.starPhaseToggle = 0;
  p.starStraightRecoil = 0;
  p.starStraightRecoilVel = 0;
  p.starDiagRecoil = 0;
  p.starDiagRecoilVel = 0;
  p.rocketRearRecoil = [0, 0, 0, 0];
  p.rocketRearRecoilVel = [0, 0, 0, 0];
  p.rocketRearToggle = 0;
  p.wingRearRecoil = [0, 0, 0, 0];
  p.wingRearRecoilVel = [0, 0, 0, 0];
  p.wingRearToggle = 0;
  p.jetBackRecoilTop = 0;
  p.jetBackRecoilTopVel = 0;
  p.jetBackRecoilBot = 0;
  p.jetBackRecoilBotVel = 0;
  p.repeaterSubRecoil = 0;
  p.repeaterSubRecoilVel = 0;
  p.pendingShots = [];
  p.recoil = 0;
}

BOT_CONFIGS.forEach((cfg, idx) => {
  bots.push(createBot(cfg, idx));
});

function getGunScaleForPlayer(p) {
  const lvl = getLevelFromScore(p.score);
  const effectiveLvl = Math.min(45, Math.max(1, lvl));
  return 1 + (effectiveLvl - 1) * 0.01;
}

function stepBarrelSpring(val, vel, maxVal = 5.5) {
  let v = val + vel;
  let sp = vel;
  if (v > maxVal) {
    v = maxVal;
    if (sp > 0) sp = 0;
  }
  if (v < 0) {
    v = 0;
    if (sp < 0) sp = 0;
  }
  sp += -v * 0.055;
  sp *= 0.78;
  v *= 0.88;
  if (v < 0.02 && Math.abs(sp) < 0.02) {
    v = 0;
    sp = 0;
  }
  return [v, sp];
}

function kickBarrel(p, prop, velProp, maxVal = 5.5, kickOffset = 2.8, kickVel = 1.25) {
  p[velProp] = Math.min(2.2, Math.max(p[velProp], kickVel));
  p[prop] = Math.min(maxVal, Math.max(p[prop], kickOffset));
}

function kickArrayBarrel(p, arrProp, velArrProp, idx, maxVal = 5.5, kickOffset = 2.8, kickVel = 1.25) {
  p[velArrProp][idx] = Math.min(2.2, Math.max(p[velArrProp][idx], kickVel));
  p[arrProp][idx] = Math.min(maxVal, Math.max(p[arrProp][idx], kickOffset));
}

function updatePlayerBarrelSprings(p) {
  const maxMain = 5.5;
  p.recoilOffset += p.recoilVel;
  if (p.recoilOffset > maxMain) {
    p.recoilOffset = maxMain;
    if (p.recoilVel > 0) p.recoilVel = 0;
  }
  if (p.recoilOffset < 0) {
    p.recoilOffset = 0;
    if (p.recoilVel < 0) p.recoilVel = 0;
  }
  p.recoilVel += -p.recoilOffset * 0.055;
  p.recoilVel *= 0.78;
  p.recoilOffset *= 0.88;
  if (p.recoilOffset < 0.02 && Math.abs(p.recoilVel) < 0.02) {
    p.recoilOffset = 0;
    p.recoilVel = 0;
  }

  [p.twinRecoilTop, p.twinRecoilTopVel] = stepBarrelSpring(p.twinRecoilTop, p.twinRecoilTopVel, 5.2);
  [p.twinRecoilBot, p.twinRecoilBotVel] = stepBarrelSpring(p.twinRecoilBot, p.twinRecoilBotVel, 5.2);
  [p.flankRecoilBack, p.flankRecoilBackVel] = stepBarrelSpring(p.flankRecoilBack, p.flankRecoilBackVel, 5.2);
  [p.twinFlankRecoilBackTop, p.twinFlankRecoilBackTopVel] = stepBarrelSpring(p.twinFlankRecoilBackTop, p.twinFlankRecoilBackTopVel, 5.2);
  [p.twinFlankRecoilBackBot, p.twinFlankRecoilBackBotVel] = stepBarrelSpring(p.twinFlankRecoilBackBot, p.twinFlankRecoilBackBotVel, 5.2);
  [p.jetBackRecoilTop, p.jetBackRecoilTopVel] = stepBarrelSpring(p.jetBackRecoilTop, p.jetBackRecoilTopVel, 5.5);
  [p.jetBackRecoilBot, p.jetBackRecoilBotVel] = stepBarrelSpring(p.jetBackRecoilBot, p.jetBackRecoilBotVel, 5.5);
  [p.repeaterSubRecoil, p.repeaterSubRecoilVel] = stepBarrelSpring(p.repeaterSubRecoil, p.repeaterSubRecoilVel, 5.5);
  [p.starStraightRecoil, p.starStraightRecoilVel] = stepBarrelSpring(p.starStraightRecoil, p.starStraightRecoilVel, 5.2);
  [p.starDiagRecoil, p.starDiagRecoilVel] = stepBarrelSpring(p.starDiagRecoil, p.starDiagRecoilVel, 5.2);

  for (let i = 0; i < 3; i++) {
    [p.triadRecoilTop[i], p.triadRecoilTopVel[i]] = stepBarrelSpring(p.triadRecoilTop[i], p.triadRecoilTopVel[i], 5.2);
    [p.triadRecoilBot[i], p.triadRecoilBotVel[i]] = stepBarrelSpring(p.triadRecoilBot[i], p.triadRecoilBotVel[i], 5.2);
  }
  for (let i = 0; i < 4; i++) {
    [p.rocketRearRecoil[i], p.rocketRearRecoilVel[i]] = stepBarrelSpring(p.rocketRearRecoil[i], p.rocketRearRecoilVel[i], 4.0);
    [p.wingRearRecoil[i], p.wingRearRecoilVel[i]] = stepBarrelSpring(p.wingRearRecoil[i], p.wingRearRecoilVel[i], 5.2);
  }

  let maxSpring = p.recoilOffset;
  const candidates = [
    p.twinRecoilTop, p.twinRecoilBot, p.flankRecoilBack,
    p.twinFlankRecoilBackTop, p.twinFlankRecoilBackBot,
    p.jetBackRecoilTop, p.jetBackRecoilBot, p.repeaterSubRecoil,
    p.starStraightRecoil, p.starDiagRecoil,
    ...p.triadRecoilTop, ...p.triadRecoilBot,
    ...p.rocketRearRecoil, ...p.wingRearRecoil
  ];
  for (const val of candidates) {
    if (val > maxSpring) maxSpring = val;
  }
  p.recoil = Math.round(maxSpring * 10) / 10;
}

function buildBarrelStateSnapshot(p) {
  return {
    recoilOffset: Math.round(p.recoilOffset * 100) / 100,
    recoilVel: Math.round(p.recoilVel * 100) / 100,
    twinRecoilTop: Math.round(p.twinRecoilTop * 100) / 100,
    twinRecoilTopVel: Math.round(p.twinRecoilTopVel * 100) / 100,
    twinRecoilBot: Math.round(p.twinRecoilBot * 100) / 100,
    twinRecoilBotVel: Math.round(p.twinRecoilBotVel * 100) / 100,
    flankRecoilBack: Math.round(p.flankRecoilBack * 100) / 100,
    flankRecoilBackVel: Math.round(p.flankRecoilBackVel * 100) / 100,
    twinFlankRecoilBackTop: Math.round(p.twinFlankRecoilBackTop * 100) / 100,
    twinFlankRecoilBackTopVel: Math.round(p.twinFlankRecoilBackTopVel * 100) / 100,
    twinFlankRecoilBackBot: Math.round(p.twinFlankRecoilBackBot * 100) / 100,
    twinFlankRecoilBackBotVel: Math.round(p.twinFlankRecoilBackBotVel * 100) / 100,
    triadRecoilTop: p.triadRecoilTop.map(v => Math.round(v * 100) / 100),
    triadRecoilTopVel: p.triadRecoilTopVel.map(v => Math.round(v * 100) / 100),
    triadRecoilBot: p.triadRecoilBot.map(v => Math.round(v * 100) / 100),
    triadRecoilBotVel: p.triadRecoilBotVel.map(v => Math.round(v * 100) / 100),
    jetBackRecoilTop: Math.round(p.jetBackRecoilTop * 100) / 100,
    jetBackRecoilTopVel: Math.round(p.jetBackRecoilTopVel * 100) / 100,
    jetBackRecoilBot: Math.round(p.jetBackRecoilBot * 100) / 100,
    jetBackRecoilBotVel: Math.round(p.jetBackRecoilBotVel * 100) / 100,
    repeaterSubRecoil: Math.round(p.repeaterSubRecoil * 100) / 100,
    repeaterSubRecoilVel: Math.round(p.repeaterSubRecoilVel * 100) / 100,
    starStraightRecoil: Math.round(p.starStraightRecoil * 100) / 100,
    starStraightRecoilVel: Math.round(p.starStraightRecoilVel * 100) / 100,
    starDiagRecoil: Math.round(p.starDiagRecoil * 100) / 100,
    starDiagRecoilVel: Math.round(p.starDiagRecoilVel * 100) / 100,
    rocketRearRecoil: p.rocketRearRecoil.map(v => Math.round(v * 100) / 100),
    rocketRearRecoilVel: p.rocketRearRecoilVel.map(v => Math.round(v * 100) / 100),
    wingRearRecoil: p.wingRearRecoil.map(v => Math.round(v * 100) / 100),
    wingRearRecoilVel: p.wingRearRecoilVel.map(v => Math.round(v * 100) / 100)
  };
}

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
  } else if (ent.x > worldSize) {
    const overX = Math.min(maxOvershoot, ent.x - worldSize);
    const push = outPushBase + overX * outSpring;
    ent.x = Math.min(worldSize + maxOvershoot, ent.x);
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
  } else if (ent.y > worldSize) {
    const overY = Math.min(maxOvershoot, ent.y - worldSize);
    const push = outPushBase + overY * outSpring;
    ent.y = Math.min(worldSize + maxOvershoot, ent.y);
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
    life: Math.max(1, Math.round(life * STEP_SCALE)),
    maxLife: Math.max(1, Math.round(life * STEP_SCALE)),
    color
  });
}

function spawnPlayerClassBullet(p, angle, speedMult, radius, life, damageMult, penMult, muzzleDist, sideOffset = 0, vxInheritMult = 0.12, ownerType = 'player') {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const perpX = -sinA;
  const perpY = cosA;
  const gs = getGunScaleForPlayer(p);

  const bx = p.x + cosA * (muzzleDist * gs) + perpX * (sideOffset * gs);
  const by = p.y + sinA * (muzzleDist * gs) + perpY * (sideOffset * gs);

  const rangeLife = Math.max(4, Math.round(life * 1.40 * STEP_SCALE));
  const bSpeed = 3.45 * SPEED_MULT * (1 + (p.stats.bulletSpeed || 0) * 0.036) * speedMult * 1.02;
  const shooterLvl = getLevelFromScore(p.score);
  const levelDmgMult = 1 + Math.min(44, Math.max(0, shooterLvl - 1)) * 0.004;
  const bDamage = 15 * (1 + (p.stats.bulletDamage || 0) * 0.05) * damageMult * levelDmgMult;
  const bPen = (1 + (p.stats.bulletPenetration || 0) * 0.08) * penMult;

  bullets.push({
    id: 'b_' + (nextBulletId++),
    ownerId: p.id,
    ownerType,
    x: bx,
    y: by,
    vx: cosA * bSpeed + p.vx * vxInheritMult,
    vy: sinA * bSpeed + p.vy * vxInheritMult,
    radius: radius * gs,
    damage: bDamage,
    initialDamage: bDamage,
    penetration: bPen,
    pierceHits: 0,
    hitCooldowns: new Map(),
    life: rangeLife,
    maxLife: rangeLife,
    color: p.color
  });
}

function firePlayerTwinFlankBarrel(p, barrelCode, baseAngle = p.angle, ownerType = 'player') {
  const cosA = Math.cos(baseAngle);
  const sinA = Math.sin(baseAngle);
  if (barrelCode === 'frontTop') {
    spawnPlayerClassBullet(p, baseAngle, 0.98, 7.6, 35, 0.68, 0.84, 42, -6.25, 0.12, ownerType);
    kickBarrel(p, 'twinRecoilTop', 'twinRecoilTopVel', 5.2, 2.5, 1.15);
    p.recoilVx -= cosA * 0.38;
    p.recoilVy -= sinA * 0.38;
  } else if (barrelCode === 'frontBot') {
    spawnPlayerClassBullet(p, baseAngle, 0.98, 7.6, 35, 0.68, 0.84, 42, 6.25, 0.12, ownerType);
    kickBarrel(p, 'twinRecoilBot', 'twinRecoilBotVel', 5.2, 2.5, 1.15);
    p.recoilVx -= cosA * 0.38;
    p.recoilVy -= sinA * 0.38;
  } else if (barrelCode === 'backBoth') {
    const backA = baseAngle + Math.PI;
    const bCos = Math.cos(backA);
    const bSin = Math.sin(backA);
    spawnPlayerClassBullet(p, backA, 0.96, 7.6, 34, 0.66, 0.82, 42, -6.25, 0.12, ownerType);
    spawnPlayerClassBullet(p, backA, 0.96, 7.6, 34, 0.66, 0.82, 42, 6.25, 0.12, ownerType);
    kickBarrel(p, 'twinFlankRecoilBackTop', 'twinFlankRecoilBackTopVel', 5.2, 2.5, 1.15);
    kickBarrel(p, 'twinFlankRecoilBackBot', 'twinFlankRecoilBackBotVel', 5.2, 2.5, 1.15);
    p.recoilVx -= bCos * 0.72;
    p.recoilVy -= bSin * 0.72;
  }
}

function firePlayerTriadAllBranchesStep(p, shotBaseAngle = p.angle, ownerType = 'player') {
  for (let bIdx = 0; bIdx < TRIAD_BRANCH_ANGLES.length; bIdx++) {
    const dir = shotBaseAngle + TRIAD_BRANCH_ANGLES[bIdx];
    const isTop = p.triadBranchToggles[bIdx] === 0;
    p.triadBranchToggles[bIdx] = 1 - p.triadBranchToggles[bIdx];
    const sideOffset = isTop ? -6.25 : 6.25;

    spawnPlayerClassBullet(p, dir, 1.06, 8.6, 39, 0.84, 0.96, 42, sideOffset, 0.12, ownerType);

    if (isTop) {
      kickArrayBarrel(p, 'triadRecoilTop', 'triadRecoilTopVel', bIdx, 5.2, 2.5, 1.15);
    } else {
      kickArrayBarrel(p, 'triadRecoilBot', 'triadRecoilBotVel', bIdx, 5.2, 2.5, 1.15);
    }

    p.recoilVx -= Math.cos(dir) * 0.24;
    p.recoilVy -= Math.sin(dir) * 0.24;
  }
}

function firePlayerJetThrusters(p, baseAngle = p.angle, ownerType = 'player') {
  const cosA = Math.cos(baseAngle);
  const sinA = Math.sin(baseAngle);
  const jetSpread = 0.42;
  const backAngle1 = baseAngle + Math.PI - jetSpread;
  const backAngle2 = baseAngle + Math.PI + jetSpread;

  spawnPlayerClassBullet(p, backAngle1, 1.05, 7.2, 31, 0.62, 0.78, 40, 0, 0.12, ownerType);
  spawnPlayerClassBullet(p, backAngle2, 1.05, 7.2, 31, 0.62, 0.78, 40, 0, 0.12, ownerType);

  kickBarrel(p, 'jetBackRecoilTop', 'jetBackRecoilTopVel', 5.5, 2.8, 1.25);
  kickBarrel(p, 'jetBackRecoilBot', 'jetBackRecoilBotVel', 5.5, 2.8, 1.25);

  p.recoilVx += cosA * 1.45;
  p.recoilVy += sinA * 1.45;
}

function firePlayerRocketRearBarrel(p, idx, baseAngle = p.angle, ownerType = 'player') {
  const frontGunLen = 43;
  const rocketBarrels = [
    { angleOffset: 132 * Math.PI / 180, len: frontGunLen * 0.90 },
    { angleOffset: -132 * Math.PI / 180, len: frontGunLen * 0.90 },
    { angleOffset: 150 * Math.PI / 180, len: frontGunLen * 0.98 },
    { angleOffset: -150 * Math.PI / 180, len: frontGunLen * 0.98 }
  ];
  const rb = rocketBarrels[idx] || rocketBarrels[0];
  const barrelAngle = baseAngle + rb.angleOffset;
  const cosB = Math.cos(barrelAngle);
  const sinB = Math.sin(barrelAngle);
  const gs = getGunScaleForPlayer(p);

  const tipX = p.x + cosB * (rb.len * gs);
  const tipY = p.y + sinB * (rb.len * gs);

  const rangeLife = Math.max(4, Math.round(30 * 1.20 * STEP_SCALE));
  const bSpeed = 3.45 * SPEED_MULT * (1 + (p.stats.bulletSpeed || 0) * 0.036) * 1.18 * 1.02;
  const shooterLvl = getLevelFromScore(p.score);
  const levelDmgMult = 1 + Math.min(44, Math.max(0, shooterLvl - 1)) * 0.004;
  const bDamage = 15 * (1 + (p.stats.bulletDamage || 0) * 0.05) * 0.56 * levelDmgMult;
  const bPen = (1 + (p.stats.bulletPenetration || 0) * 0.08) * 0.78;

  bullets.push({
    id: 'b_' + (nextBulletId++),
    ownerId: p.id,
    ownerType,
    x: tipX,
    y: tipY,
    vx: cosB * bSpeed + p.vx * 0.1,
    vy: sinB * bSpeed + p.vy * 0.1,
    radius: 9.2 * gs,
    damage: bDamage,
    initialDamage: bDamage,
    penetration: bPen,
    pierceHits: 0,
    hitCooldowns: new Map(),
    life: rangeLife,
    maxLife: rangeLife,
    color: p.color
  });

  kickArrayBarrel(p, 'rocketRearRecoil', 'rocketRearRecoilVel', idx, 4.0, 2.1, 1.05);

  p.recoilVx += Math.cos(baseAngle) * 0.92;
  p.recoilVy += Math.sin(baseAngle) * 0.92;
}

function firePlayerWingRearPair(p, pairIdx, shotBaseAngle = p.angle, ownerType = 'player') {
  const worldAngles = WING_BACK_SPREAD_ANGLES.map(offset => shotBaseAngle + Math.PI + offset);
  const indices = pairIdx === 0 ? [1, 2] : [0, 3];
  for (const idx of indices) {
    const dir = worldAngles[idx];
    spawnPlayerClassBullet(p, dir, 1.06, 9.2, 39, 0.94, 0.98, 42, 0, 0.12, ownerType);
    kickArrayBarrel(p, 'wingRearRecoil', 'wingRearRecoilVel', idx, 5.2, 2.6, 1.2);
    p.recoilVx -= Math.cos(dir) * 0.62;
    p.recoilVy -= Math.sin(dir) * 0.62;
  }
}

function processPlayerDelayedShots(p, ownerType = 'player') {
  if (!Array.isArray(p.pendingShots) || p.pendingShots.length === 0) return;
  for (let i = p.pendingShots.length - 1; i >= 0; i--) {
    const item = p.pendingShots[i];
    item.delay -= STEP_SCALE;
    if (item.delay <= 0) {
      const baseA = typeof item.baseAngle === 'number' ? item.baseAngle : p.angle;
      const ot = item.ownerType || ownerType;
      if (item.kind === 'twinFlankBarrel') {
        firePlayerTwinFlankBarrel(p, item.barrel, baseA, ot);
      } else if (item.kind === 'triadNextPair') {
        firePlayerTriadAllBranchesStep(p, baseA, ot);
      } else if (item.kind === 'jetThrusters') {
        firePlayerJetThrusters(p, baseA, ot);
      } else if (item.kind === 'rocketRear') {
        firePlayerRocketRearBarrel(p, item.idx || 0, baseA, ot);
      } else if (item.kind === 'wingRearB') {
        firePlayerWingRearPair(p, 1, baseA, ot);
      } else if (item.kind === 'repeaterSub') {
        const rCos = Math.cos(baseA);
        const rSin = Math.sin(baseA);
        spawnPlayerClassBullet(p, baseA, 1.26, 8.2, 47, 1.05, 0.98, 59, 0, 0.12, ot);
        kickBarrel(p, 'repeaterSubRecoil', 'repeaterSubRecoilVel', 5.5, 2.8, 1.25);
        p.recoilVx -= rCos * 1.1;
        p.recoilVy -= rSin * 1.1;
      }
      p.pendingShots.splice(i, 1);
    }
  }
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

function firePlayerClass(p, ownerType = 'player') {
  const a = p.angle;
  const cosA = Math.cos(a);
  const sinA = Math.sin(a);
  const baseReload = Math.max(32, Math.round(58 * (1 - (p.stats.reload || 0) * 0.045)));
  const cls = p.tankClass || 'tank';
  if (!Array.isArray(p.pendingShots)) p.pendingShots = [];

  if (cls === 'twin') {
    const isTop = p.twinSideToggle === 0;
    p.twinSideToggle = 1 - p.twinSideToggle;
    const sideOffset = isTop ? -6.25 : 6.25;
    spawnPlayerClassBullet(p, a, 0.98, 7.6, 35, 0.72, 0.86, 42, sideOffset, 0.12, ownerType);
    if (isTop) {
      kickBarrel(p, 'twinRecoilTop', 'twinRecoilTopVel', 5.2, 2.5, 1.15);
    } else {
      kickBarrel(p, 'twinRecoilBot', 'twinRecoilBotVel', 5.2, 2.5, 1.15);
    }
    p.recoilVx -= cosA * 0.52;
    p.recoilVy -= sinA * 0.52;
  } else if (cls === 'sniper') {
    spawnPlayerClassBullet(p, a, 1.26, 8.6, 48, 1.12, 1.02, 54, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 1.25;
    p.recoilVy -= sinA * 1.25;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.8, 1.3);
  } else if (cls === 'longshot') {
    spawnPlayerClassBullet(p, a, 1.48, 9.4, 64, 1.22, 1.12, 63, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 1.45;
    p.recoilVy -= sinA * 1.45;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 3.1, 1.4);
  } else if (cls === 'repeater') {
    spawnPlayerClassBullet(p, a, 1.26, 8.6, 48, 1.10, 1.0, 54, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 1.2;
    p.recoilVy -= sinA * 1.2;
    p.recoilVel = Math.max(p.recoilVel, 1.75);
    p.recoilOffset = Math.min(15, Math.max(p.recoilOffset, 4.5));
    p.pendingShots.push({ delay: 8, kind: 'repeaterSub', baseAngle: a, ownerType });
  } else if (cls === 'deadeye') {
    spawnPlayerClassBullet(p, a, 1.813, 10.6, 72, 1.72, 1.56, 73, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 1.75;
    p.recoilVy -= sinA * 1.75;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 3.4, 1.55);
  } else if (cls === 'heavy') {
    spawnPlayerClassBullet(p, a, 0.96, 11.6, 38, 1.24, 1.20, 44, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 1.32;
    p.recoilVy -= sinA * 1.32;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.9, 1.3);
  } else if (cls === 'big') {
    spawnPlayerClassBullet(p, a, 0.92, 13.6, 40, 1.45, 1.38, 44, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 1.45;
    p.recoilVy -= sinA * 1.45;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 3.2, 1.4);
  } else if (cls === 'mega') {
    spawnPlayerClassBullet(p, a, 0.84, 17.5, 44, 2.35, 2.15, 51, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 2.55;
    p.recoilVy -= sinA * 2.55;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 3.8, 1.65);
  } else if (cls === 'flank_guard') {
    const isFrontShot = p.flankSideToggle === 0;
    p.flankSideToggle = 1 - p.flankSideToggle;
    if (isFrontShot) {
      spawnPlayerClassBullet(p, a, 1.02, 9.6, 36, 0.95, 0.96, 43, 0, 0.12, ownerType);
      p.recoilVx -= cosA * 0.95;
      p.recoilVy -= sinA * 0.95;
      kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.8, 1.25);
    } else {
      const backAngle = a + Math.PI;
      const backCos = Math.cos(backAngle);
      const backSin = Math.sin(backAngle);
      spawnPlayerClassBullet(p, backAngle, 0.98, 9.2, 35, 0.90, 0.92, 41, 0, 0.12, ownerType);
      p.recoilVx -= backCos * 0.95;
      p.recoilVy -= backSin * 0.95;
      kickBarrel(p, 'flankRecoilBack', 'flankRecoilBackVel', 5.2, 2.8, 1.25);
    }
  } else if (cls === 'twin_flank') {
    firePlayerTwinFlankBarrel(p, 'frontTop', a, ownerType);
    p.pendingShots.push({ delay: 6, kind: 'twinFlankBarrel', barrel: 'frontBot', baseAngle: a, ownerType });
    p.pendingShots.push({ delay: 13, kind: 'twinFlankBarrel', barrel: 'backBoth', baseAngle: a, ownerType });
  } else if (cls === 'triad') {
    firePlayerTriadAllBranchesStep(p, a, ownerType);
    p.pendingShots.push({ delay: 7, kind: 'triadNextPair', baseAngle: a, ownerType });
  } else if (cls === 'crossfire') {
    for (let k = 0; k < 4; k++) {
      const dir = a + (k * Math.PI) / 2;
      spawnPlayerClassBullet(p, dir, 0.98, 8.8, 36, 0.78, 0.90, 42, 0, 0.12, ownerType);
    }
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.5, 1.15);
  } else if (cls === 'star') {
    const isStraight = p.starPhaseToggle === 0;
    p.starPhaseToggle = 1 - p.starPhaseToggle;
    const baseOffset = isStraight ? 0 : (Math.PI / 4);
    for (let k = 0; k < 4; k++) {
      const dir = a + baseOffset + (k * Math.PI) / 2;
      spawnPlayerClassBullet(p, dir, 1.04, 9.2, 39, 0.88, 0.98, 42, 0, 0.12, ownerType);
    }
    if (isStraight) {
      kickBarrel(p, 'starStraightRecoil', 'starStraightRecoilVel', 5.2, 2.6, 1.2);
    } else {
      kickBarrel(p, 'starDiagRecoil', 'starDiagRecoilVel', 5.2, 2.6, 1.2);
    }
  } else if (cls === 'jet') {
    spawnPlayerClassBullet(p, a, 1.04, 9.6, 36, 0.96, 0.96, 43, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 0.55;
    p.recoilVy -= sinA * 0.55;
    p.recoilVel = Math.max(p.recoilVel, 1.65);
    p.recoilOffset = Math.min(14, Math.max(p.recoilOffset, 4.5));
    p.pendingShots.push({ delay: 6, kind: 'jetThrusters', baseAngle: a, ownerType });
  } else if (cls === 'rocket') {
    spawnPlayerClassBullet(p, a, 1.12, 9.8, 38, 1.02, 1.02, 43, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 0.35;
    p.recoilVy -= sinA * 0.35;
    p.recoilVel = Math.max(p.recoilVel, 1.65);
    p.recoilOffset = Math.min(14, Math.max(p.recoilOffset, 4.4));
    const seqOrder = p.rocketRearToggle === 0 ? [0, 1, 2, 3] : [3, 2, 1, 0];
    p.rocketRearToggle = 1 - p.rocketRearToggle;
    firePlayerRocketRearBarrel(p, seqOrder[0], a, ownerType);
    p.pendingShots.push({ delay: 4, kind: 'rocketRear', idx: seqOrder[1], baseAngle: a, ownerType });
    p.pendingShots.push({ delay: 8, kind: 'rocketRear', idx: seqOrder[2], baseAngle: a, ownerType });
    p.pendingShots.push({ delay: 12, kind: 'rocketRear', idx: seqOrder[3], baseAngle: a, ownerType });
  } else if (cls === 'wing') {
    spawnPlayerClassBullet(p, a, 1.10, 10.2, 40, 1.12, 1.08, 43, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 0.65;
    p.recoilVy -= sinA * 0.65;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.9, 1.3);
    firePlayerWingRearPair(p, 0, a, ownerType);
    p.pendingShots.push({ delay: 7, kind: 'wingRearB', baseAngle: a, ownerType });
  } else {
    spawnPlayerClassBullet(p, a, 1.0, 10, 36, 1.0, 1.0, 42, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 0.95;
    p.recoilVy -= sinA * 0.95;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.5, 1.15);
  }

  const mult = Object.prototype.hasOwnProperty.call(CLASS_RELOAD_MULTS, cls) ? CLASS_RELOAD_MULTS[cls] : 1.0;
  p.reload = Math.max(16, Math.round(baseReload * mult));
}

// ============================================================================
// УМНЫЙ ИИ БОТОВ: ПРОКАЧКА, ЭВОЛЮЦИЯ, УКЛОНЕНИЕ, УПРЕЖДЕНИЕ И МАНЁВРЫ
// ============================================================================

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function getBotBulletSpeed(bot) {
  const cls = bot.tankClass || 'tank';
  let speedMult = 1.0;
  if (cls === 'twin' || cls === 'twin_flank' || cls === 'crossfire') speedMult = 0.98;
  else if (cls === 'sniper' || cls === 'repeater') speedMult = 1.26;
  else if (cls === 'longshot') speedMult = 1.48;
  else if (cls === 'deadeye') speedMult = 1.813;
  else if (cls === 'heavy') speedMult = 0.96;
  else if (cls === 'big') speedMult = 0.92;
  else if (cls === 'mega') speedMult = 0.84;
  else if (cls === 'flank_guard') speedMult = 1.02;
  else if (cls === 'triad' || cls === 'star') speedMult = 1.05;
  else if (cls === 'jet') speedMult = 1.04;
  else if (cls === 'rocket') speedMult = 1.12;
  else if (cls === 'wing') speedMult = 1.10;
  return 3.45 * SPEED_MULT * (1 + (bot.stats.bulletSpeed || 0) * 0.036) * speedMult * 1.02;
}

function getBotPreferredCombatRange(bot) {
  const cls = bot.tankClass || 'tank';
  if (cls === 'deadeye') return 390;
  if (cls === 'longshot') return 355;
  if (cls === 'sniper' || cls === 'repeater') return 315;
  if (cls === 'mega' || cls === 'big' || cls === 'heavy') return 195;
  if (cls === 'rocket' || cls === 'jet' || cls === 'wing') return 185;
  if (cls === 'star' || cls === 'triad' || cls === 'crossfire') return 215;
  return 210;
}

// Авто-прокачка статов и эволюция классов на 15, 30 и 45 уровнях
function updateBotProgression(bot) {
  const lvl = getLevelFromScore(bot.score);
  if (lvl > bot.lastEarnedLevel) {
    bot.upgradePoints += (lvl - bot.lastEarnedLevel);
    bot.lastEarnedLevel = lvl;
  }

  // Эволюция по уровням 15 -> 30 -> 45 строго в соответствии с деревом CLASS_EVOLUTIONS
  const path = bot.evolutionPath || {};
  const milestones = [15, 30, 45];
  for (const mLvl of milestones) {
    if (lvl >= mLvl && path[mLvl]) {
      const targetCls = path[mLvl];
      if (bot.tankClass !== targetCls) {
        const allowed = CLASS_EVOLUTIONS[bot.tankClass] || [];
        if (allowed.includes(targetCls)) {
          bot.tankClass = targetCls;
          bot.pendingShots = [];
        } else if (mLvl === 15 && bot.tankClass === 'tank') {
          bot.tankClass = targetCls;
          bot.pendingShots = [];
        }
      }
    }
  }

  // Распределение очков прокачки по приоритету выбранного класса
  while (bot.upgradePoints > 0) {
    let bestStat = null;
    let bestScore = -1;
    const buildOrder = bot.statBuild || Object.keys(bot.stats);

    for (let idx = 0; idx < buildOrder.length; idx++) {
      const st = buildOrder[idx];
      const curVal = bot.stats[st] || 0;
      if (curVal >= 10) continue;
      const weight = (bot.statWeights && typeof bot.statWeights[st] === 'number') ? bot.statWeights[st] : 5;
      if (weight <= 0) continue;

      // Балансируем прокачку: приоритетные статы качаются первыми, но не уходят в отрыв в ущерб остальным
      const score = (weight * 14) - (curVal * 9) - (idx * 0.35);
      if (score > bestScore) {
        bestScore = score;
        bestStat = st;
      }
    }

    if (!bestStat) break;
    bot.stats[bestStat]++;
    bot.upgradePoints--;
  }

  const baseMaxHp = 100 + Math.min(28, (lvl - 1) * 1.4) * 2.2;
  const newMaxHp = baseMaxHp + (bot.stats.maxHealth || 0) * 12;
  if (newMaxHp > bot.maxHp) {
    bot.hp = Math.min(newMaxHp, bot.hp + (newMaxHp - bot.maxHp));
  }
  bot.maxHp = newMaxHp;
  const effectiveLvl = Math.min(45, Math.max(1, lvl));
  const sizeScale = 1 + (effectiveLvl - 1) * 0.01;
  bot.radius = Math.round(26 * sizeScale * 100) / 100;
}

// Расчёт упреждения при выстреле по движущейся цели
function computeLeadAimAngle(shooterX, shooterY, targetX, targetY, targetVx, targetVy, bulletSpeed) {
  const dx = targetX - shooterX;
  const dy = targetY - shooterY;
  const dist = Math.hypot(dx, dy);
  if (dist < 1 || bulletSpeed <= 0.1) {
    return Math.atan2(dy, dx);
  }

  // Квадратичное решение времени полёта пули t: |P + V*t|^2 = (s*t)^2
  const a = (targetVx * targetVx + targetVy * targetVy) - (bulletSpeed * bulletSpeed);
  const b = 2 * (dx * targetVx + dy * targetVy);
  const c = dx * dx + dy * dy;

  let t = dist / bulletSpeed;
  if (Math.abs(a) < 1e-6) {
    if (Math.abs(b) > 1e-6) {
      const linearT = -c / b;
      if (linearT > 0) t = linearT;
    }
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sqrtD = Math.sqrt(disc);
      const t1 = (-b - sqrtD) / (2 * a);
      const t2 = (-b + sqrtD) / (2 * a);
      const validTs = [t1, t2].filter(val => val > 0);
      if (validTs.length > 0) {
        t = Math.min(...validTs);
      }
    }
  }

  // Ограничиваем время упреждения, чтобы бот не стрелял в стену при резких разворотах цели
  t = Math.max(0, Math.min(t, 28));
  const predX = targetX + targetVx * t * 0.88;
  const predY = targetY + targetVy * t * 0.88;
  return Math.atan2(predY - shooterY, predX - shooterX);
}

// Векторное обхождение полигонов, границ карты и опасных врагов (Safe Distance + обход по касательной дуге)
function computeBotSteering(bot, targetEnemy, targetShape, lowHp) {
  let steerX = 0;
  let steerY = 0;
  let dangerBrake = 0;

  const botVelX = bot.vx + bot.recoilVx;
  const botVelY = bot.vy + bot.recoilVy;
  const botSpeed = Math.hypot(botVelX, botVelY);

  // 1. Безопасная дистанция от границ арены
  const wallMargin = 195;
  if (bot.x < wallMargin) {
    const f = (wallMargin - bot.x) / wallMargin;
    steerX += f * f * 2.8;
    dangerBrake = Math.max(dangerBrake, f * 0.45);
  } else if (bot.x > worldSize - wallMargin) {
    const f = (bot.x - (worldSize - wallMargin)) / wallMargin;
    steerX -= f * f * 2.8;
    dangerBrake = Math.max(dangerBrake, f * 0.45);
  }
  if (bot.y < wallMargin) {
    const f = (wallMargin - bot.y) / wallMargin;
    steerY += f * f * 2.8;
    dangerBrake = Math.max(dangerBrake, f * 0.45);
  } else if (bot.y > worldSize - wallMargin) {
    const f = (bot.y - (worldSize - wallMargin)) / wallMargin;
    steerY -= f * f * 2.8;
    dangerBrake = Math.max(dangerBrake, f * 0.45);
  }

  // 2. Уклонение от полигонов с облётом по дуге и торможением перед крупными фигурами
  for (let j = 0; j < shapes.length; j++) {
    const s = shapes[j];
    const dx = bot.x - s.x;
    const dy = bot.y - s.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) continue;

    // Увеличиваем безопасную дистанцию для тяжёлых и крупных полигонов (пятиугольники, шестиугольники, альфа-фигуры)
    const sizeBonus = s.radius >= 34 ? (48 + s.radius * 0.75) : 26;
    const safeDist = bot.radius + s.radius + sizeBonus;
    const lookAheadDist = safeDist + 55 + botSpeed * 6;

    if (dist < lookAheadDist) {
      const nx = dx / dist;
      const ny = dy / dist;

      // Проверяем, летит ли бот прямо в полигон (проекция скорости на вектор к полигону)
      const closingSpeed = -(botVelX * nx + botVelY * ny);
      const proximity = Math.max(0, (lookAheadDist - dist) / lookAheadDist);

      // Касательный вектор для плавного облёта фигуры по дуге
      const tangX = -ny * bot.orbitDir;
      const tangY = nx * bot.orbitDir;

      if (dist < safeDist) {
        const urgency = (safeDist - dist) / safeDist;
        const massWeight = s.mass >= 28 ? 3.4 : 2.1;
        steerX += nx * (1.2 + urgency * massWeight) + tangX * (1.15 + urgency * 1.4);
        steerY += ny * (1.2 + urgency * massWeight) + tangY * (1.15 + urgency * 1.4);
        if (closingSpeed > 0.2) {
          dangerBrake = Math.max(dangerBrake, Math.min(0.75, 0.3 + urgency * 0.55));
        }
      } else if (closingSpeed > 0.15) {
        // Заблаговременный плавный обход по дуге без тарана
        const arcStrength = proximity * (s.mass >= 28 ? 1.85 : 1.15);
        steerX += nx * (arcStrength * 0.45) + tangX * arcStrength;
        steerY += ny * (arcStrength * 0.45) + tangY * arcStrength;
        if (s.mass >= 28) {
          dangerBrake = Math.max(dangerBrake, proximity * 0.38);
        }
      }
    }
  }

  // 3. Безопасная дистанция от других танков (минимальный радиус разведения, без отталкивания от текущей цели для brawler/flanker)
  const ignoreCurrentTargetRepulsion = (bot.style === 'brawler' || bot.style === 'flanker') && targetEnemy;

  for (const p of players.values()) {
    if (!p.alive || p.hp <= 0) continue;
    if (ignoreCurrentTargetRepulsion && targetEnemy.id === p.id) continue;
    const dx = bot.x - p.x;
    const dy = bot.y - p.y;
    const dist = Math.hypot(dx, dy);
    const enemySafeDist = bot.radius + p.radius + 12;
    if (dist > 0.001 && dist < enemySafeDist) {
      const f = (enemySafeDist - dist) / enemySafeDist;
      const nx = dx / dist;
      const ny = dy / dist;
      const tangX = -ny * bot.strafePhase;
      const tangY = nx * bot.strafePhase;
      steerX += nx * f * 1.5 + tangX * f * 0.75;
      steerY += ny * f * 1.5 + tangY * f * 0.75;
    }
  }

  for (let k = 0; k < bots.length; k++) {
    const other = bots[k];
    if (!other || other.id === bot.id || other.respawnTimer > 0 || other.hp <= 0) continue;
    if (ignoreCurrentTargetRepulsion && targetEnemy.id === other.id) continue;
    const dx = bot.x - other.x;
    const dy = bot.y - other.y;
    const dist = Math.hypot(dx, dy);
    const allySafeDist = bot.radius + other.radius + 12;
    if (dist > 0.001 && dist < allySafeDist) {
      const f = (allySafeDist - dist) / allySafeDist;
      steerX += (dx / dist) * f * 1.35;
      steerY += (dy / dist) * f * 1.35;
    }
  }

  // 4. Основная цель движения: 4 уникальные боевые тактики по bot.style, отступление при низком HP или фарм фигур
  if (targetEnemy) {
    const toEnemyX = targetEnemy.x - bot.x;
    const toEnemyY = targetEnemy.y - bot.y;
    const enemyDist = Math.hypot(toEnemyX, toEnemyY) || 1;
    const dirX = toEnemyX / enemyDist;
    const dirY = toEnemyY / enemyDist;
    const strafeX = -dirY * bot.strafePhase;
    const strafeY = dirX * bot.strafePhase;

    if (lowHp) {
      // Отступление от врага с небольшим зигзагом/стрейфом
      steerX += -dirX * 1.95 + strafeX * 0.65;
      steerY += -dirY * 1.95 + strafeY * 0.65;
    } else if (bot.style === 'brawler') {
      // Штурмовик (Kiro / Mega): постоянно давит вперёд на дистанцию ~110–130 px с лёгким диагональным смещением
      const targetDist = 120;
      const rangeError = enemyDist - targetDist;
      const radialDrive = rangeError > 0
        ? Math.max(0.55, Math.min(1.55, rangeError / 95))
        : Math.max(-0.35, rangeError / 110);
      const diagOffset = 0.38;
      steerX += dirX * radialDrive + strafeX * diagOffset;
      steerY += dirY * radialDrive + strafeY * diagOffset;
    } else if (bot.style === 'flanker') {
      // Фланговый обходчик (Vexor / Rocket): закручивает врага по кругу/дуге (orbitDir) со сближением под углом 60–90°
      const orbitTangX = -dirY * bot.orbitDir;
      const orbitTangY = dirX * bot.orbitDir;
      const targetOrbitDist = 155;
      const rangeError = enemyDist - targetOrbitDist;
      // При сближении (angle ~60-75°) сочетаем мощный касательный вектор и резкий заход в бок/спину
      const radialDrive = enemyDist > targetOrbitDist
        ? Math.max(0.45, Math.min(1.15, rangeError / 140))
        : Math.max(-0.45, rangeError / 130);
      const orbitWeight = 1.65;
      steerX += dirX * radialDrive + orbitTangX * orbitWeight;
      steerY += dirY * radialDrive + orbitTangY * orbitWeight;
    } else if (bot.style === 'sniper') {
      // Дальнобойный стрелок (Neko / Deadeye): держит дистанцию ~360–400 px, отступает при сближении врага и смещается по перпендикуляру
      const sniperMinDist = 360;
      const sniperMaxDist = 400;
      let radialDrive = 0;
      if (enemyDist < sniperMinDist) {
        // Враг пытается сблизиться — активно разрываем дистанцию
        radialDrive = -Math.min(1.45, 0.55 + (sniperMinDist - enemyDist) / 140);
      } else if (enemyDist > sniperMaxDist) {
        radialDrive = Math.min(0.95, (enemyDist - sniperMaxDist) / 160);
      }
      const perpWeight = 0.95;
      steerX += dirX * radialDrive + strafeX * perpWeight;
      steerY += dirY * radialDrive + strafeY * perpWeight;
    } else {
      // Импульсный дуэлянт (strafer, iajaj / Star): 65% времени держит ~190 px со стрейфом, 35% (по strafeTimer) делает рывок вперёд до ~120 px
      const isLungePhase = (bot.strafeTimer % 20) < 7;
      const targetDist = isLungePhase ? 120 : 190;
      const rangeError = enemyDist - targetDist;
      const radialDrive = isLungePhase
        ? Math.max(-0.45, Math.min(1.45, rangeError / 85))
        : Math.max(-1.05, Math.min(1.05, rangeError / 115));
      const strafeWeight = isLungePhase ? 0.55 : 1.35;
      steerX += dirX * radialDrive + strafeX * strafeWeight;
      steerY += dirY * radialDrive + strafeY * strafeWeight;
    }
  } else if (targetShape) {
    const toShapeX = targetShape.x - bot.x;
    const toShapeY = targetShape.y - bot.y;
    const shapeDist = Math.hypot(toShapeX, toShapeY) || 1;
    const dirX = toShapeX / shapeDist;
    const dirY = toShapeY / shapeDist;
    const farmRange = bot.radius + targetShape.radius + 95;

    if (shapeDist > farmRange + 25) {
      steerX += dirX * 1.15;
      steerY += dirY * 1.15;
    } else if (shapeDist < farmRange - 25) {
      steerX -= dirX * 0.85;
      steerY -= dirY * 0.85;
    } else {
      // Облетаем крупный полигон по орбите во время расстрела
      const orbitX = -dirY * bot.orbitDir;
      const orbitY = dirX * bot.orbitDir;
      steerX += orbitX * 0.95;
      steerY += orbitY * 0.95;
    }
  } else {
    steerX += Math.cos(bot.wanderAngle) * 0.9;
    steerY += Math.sin(bot.wanderAngle) * 0.9;
  }

  const totalMag = Math.hypot(steerX, steerY);
  if (totalMag > 0.001) {
    steerX /= totalMag;
    steerY /= totalMag;
  }

  return { steerX, steerY, dangerBrake };
}

function updateDynamicWorldSizeAndShapes() {
  let alivePlayersCount = 0;
  for (const p of players.values()) {
    if (p.alive === true) alivePlayersCount++;
  }

  const targetWorldSize = Math.min(
    MAX_WORLD_SIZE,
    BASE_WORLD_SIZE + Math.max(0, alivePlayersCount - 1) * 400
  );

  if (worldSize < targetWorldSize) {
    worldSize = Math.min(targetWorldSize, worldSize + 2);
  } else if (worldSize > targetWorldSize) {
    worldSize = Math.max(targetWorldSize, worldSize - 2);
  }

  const targetShapeCount = Math.round(BASE_SHAPE_COUNT * ((worldSize / BASE_WORLD_SIZE) ** 2));

  if (shapes.length < targetShapeCount) {
    shapes.push(createShape());
  } else if (shapes.length > targetShapeCount) {
    // Аккуратно удаляем одну лишнюю мелкую неповреждённую фигуру за тик
    let removeIdx = -1;
    let bestSides = Infinity;
    for (let i = shapes.length - 1; i >= 0; i--) {
      const s = shapes[i];
      if ((s.totalDamageTaken || 0) <= 0 && s.sides < bestSides) {
        bestSides = s.sides;
        removeIdx = i;
        if (bestSides === 3) break;
      }
    }
    if (removeIdx === -1) {
      for (let i = shapes.length - 1; i >= 0; i--) {
        if (shapes[i].sides < bestSides) {
          bestSides = shapes[i].sides;
          removeIdx = i;
        }
      }
    }
    if (removeIdx !== -1) {
      shapes.splice(removeIdx, 1);
    }
  }
}

function stepPhysics() {
  updateDynamicWorldSizeAndShapes();

  for (const p of players.values()) {
    if (!p.alive) continue;

    const lvl = getLevelFromScore(p.score);
    if (lvl > p.lastEarnedLevel) {
      p.upgradePoints += (lvl - p.lastEarnedLevel);
      p.lastEarnedLevel = lvl;
    }
    const effectiveLvl = Math.min(45, Math.max(1, lvl));
    const sizeScale = 1 + (effectiveLvl - 1) * 0.01;
    p.radius = Math.round(26 * sizeScale * 100) / 100;

    const levelSpeedMult = Math.max(0.92, 1.10 - Math.min(44, Math.max(0, lvl - 1)) * 0.0038);
    const moveSpeed = 1.85 * SPEED_MULT * (1 + (p.stats.movementSpeed || 0) * 0.045) * levelSpeedMult;
    let mx = p.input.moveX || 0;
    let my = p.input.moveY || 0;
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }

    const accelFactor = Math.min(0.58, 0.115 * SPEED_MULT);
    p.vx += (mx * moveSpeed - p.vx) * accelFactor;
    p.vy += (my * moveSpeed - p.vy) * accelFactor;
    p.recoilVx *= 0.972;
    p.recoilVy *= 0.972;
    p.x += p.vx + p.recoilVx;
    p.y += p.vy + p.recoilVy;
    p.angle = typeof p.input.angle === 'number' ? p.input.angle : p.angle;
    applySoftBoundary(p);

    if (p.reload > 0) p.reload = Math.max(0, p.reload - STEP_SCALE);
    if (p.input.shooting && p.reload <= 0) {
      firePlayerClass(p);
    }
    processPlayerDelayedShots(p);
    updatePlayerBarrelSprings(p);

    if (p.hp < p.maxHp) {
      const regen = 0.04 * STEP_SCALE * (1 + (p.stats.healthRegen || 0) * 0.15);
      p.hp = Math.min(p.maxHp, p.hp + regen);
    }
  }

  for (let i = 0; i < bots.length; i++) {
    const bot = bots[i];
    updateBotProgression(bot);

    // Обновление таймеров периодического урона от полигонов для этого бота
    if (bot.shapeDamageCooldowns) {
      for (const [sId, cd] of bot.shapeDamageCooldowns.entries()) {
        if (cd <= STEP_SCALE) bot.shapeDamageCooldowns.delete(sId);
        else bot.shapeDamageCooldowns.set(sId, cd - STEP_SCALE);
      }
    }

    if (bot.respawnTimer > 0) {
      bot.respawnTimer = Math.max(0, bot.respawnTimer - STEP_SCALE);
      if (bot.respawnTimer <= 0) {
        const spawn = findSafeSpawnPoint(26);
        bot.x = spawn.x;
        bot.y = spawn.y;
        bot.vx = 0; bot.vy = 0; bot.recoilVx = 0; bot.recoilVy = 0;
        bot.score = Math.floor(bot.score * 0.25);
        const respawnLvl = getLevelFromScore(bot.score);
        bot.lastEarnedLevel = 1;
        bot.upgradePoints = Math.max(0, respawnLvl - 1);
        for (const k of Object.keys(bot.stats)) bot.stats[k] = 0;
        bot.tankClass = 'tank';
        initPlayerBarrelState(bot);
        updateBotProgression(bot);
        bot.hp = bot.maxHp;
        bot.aggroTargetId = null;
        bot.aggroTimer = 0;
        if (bot.shapeDamageCooldowns) bot.shapeDamageCooldowns.clear();
      }
      continue;
    }

    if (bot.aggroTimer > 0) {
      bot.aggroTimer = Math.max(0, bot.aggroTimer - STEP_SCALE);
      if (bot.aggroTimer <= 0) bot.aggroTargetId = null;
    }

    // Таймер смены направления стрейфа (влево-вправо) в бою
    bot.strafeTimer -= STEP_SCALE;
    if (bot.strafeTimer <= 0) {
      bot.strafeTimer = randInt(16, 34);
      bot.strafePhase *= -1;
    }

    bot.decisionTimer -= STEP_SCALE;
    if (bot.decisionTimer <= 0) {
      bot.decisionTimer = 8 + (i % 5);
      if (Math.random() < 0.18) bot.orbitDir *= -1;
      bot.wanderAngle += (Math.random() - 0.5) * 1.1;
    }

    // Поиск ближайшего/приоритетного врага (игрока или другого бота)
    let targetEnemy = null;
    let bestEnemyDist = bot.tankClass === 'deadeye' || bot.tankClass === 'longshot' ? 660 : 540;

    for (const p of players.values()) {
      if (!p.alive || p.hp <= 0) continue;
      const d = Math.hypot(p.x - bot.x, p.y - bot.y);
      const bonus = (bot.aggroTargetId === p.id && bot.aggroTimer > 0) ? 260 : 0;
      if (d < bestEnemyDist + bonus) {
        bestEnemyDist = d;
        targetEnemy = {
          id: p.id,
          x: p.x,
          y: p.y,
          vx: p.vx + p.recoilVx,
          vy: p.vy + p.recoilVy,
          dist: d
        };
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
        targetEnemy = {
          id: otherBot.id,
          x: otherBot.x,
          y: otherBot.y,
          vx: otherBot.vx + otherBot.recoilVx,
          vy: otherBot.vy + otherBot.recoilVy,
          dist: d
        };
      }
    }

    // Поиск лучшего полигона для фарма
    let bestShape = null;
    let bestShapeScore = Infinity;
    for (const s of shapes) {
      const d = Math.hypot(s.x - bot.x, s.y - bot.y);
      if (d < 640) {
        const w = d / (1 + Math.sqrt(s.mass) * 0.85);
        if (w < bestShapeScore) {
          bestShapeScore = w;
          bestShape = s;
        }
      }
    }

    if (
      targetEnemy &&
      bestShape &&
      (bestShape.sides >= 5 || bestShape.isGreen === true) &&
      Math.hypot(bestShape.x - bot.x, bestShape.y - bot.y) < 330 &&
      targetEnemy.dist > 240 &&
      (bot.aggroTargetId !== targetEnemy.id || bot.aggroTimer <= 0)
    ) {
      targetEnemy = null;
    }

    const lowHp = bot.hp < bot.maxHp * 0.35;
    const { steerX, steerY, dangerBrake } = computeBotSteering(bot, targetEnemy, bestShape, lowHp);
    if (Math.hypot(steerX, steerY) > 0.01) {
      bot.wanderAngle = Math.atan2(steerY, steerX);
    }

    const botLvl = getLevelFromScore(bot.score);
    const levelSpeedMult = Math.max(0.92, 1.10 - Math.min(44, Math.max(0, botLvl - 1)) * 0.0038);
    const moveSpeedMult = 1 + (bot.stats.movementSpeed || 0) * 0.04;
    const brakeFactor = 1 - Math.min(0.65, dangerBrake);
    const acc = bot.speed * moveSpeedMult * levelSpeedMult * SPEED_MULT * 0.095 * (lowHp ? 1.18 : 1.0) * brakeFactor;
    bot.vx += steerX * acc;
    bot.vy += steerY * acc;
    bot.vx *= 0.915;
    bot.vy *= 0.915;
    bot.recoilVx *= 0.968;
    bot.recoilVy *= 0.968;
    bot.x += bot.vx + bot.recoilVx;
    bot.y += bot.vy + bot.recoilVy;
    applySoftBoundary(bot);

    // Прицеливание с упреждением и использование отдачи при отступлении (HP < 35%)
    let desiredAngle = bot.wanderAngle;
    let wantsFire = false;
    const bulletSpd = getBotBulletSpeed(bot);
    const cls = bot.tankClass || 'tank';

    if (lowHp) {
      // Отступление от врага с небольшим зигзагом/стрейфом
      const escapeAngle = Math.hypot(steerX, steerY) > 0.05
        ? Math.atan2(steerY, steerX)
        : (targetEnemy ? Math.atan2(bot.y - targetEnemy.y, bot.x - targetEnemy.x) : bot.wanderAngle);

      // Для классов с мощными задними двигателями (jet, rocket, wing) ускорение от выстрелов идёт вперёд по направлению дула
      if (cls === 'jet' || cls === 'rocket' || cls === 'wing') {
        desiredAngle = escapeAngle;
      } else {
        desiredAngle = normalizeAngle(escapeAngle + Math.PI);
      }
      wantsFire = true;
    } else if (targetEnemy) {
      desiredAngle = computeLeadAimAngle(bot.x, bot.y, targetEnemy.x, targetEnemy.y, targetEnemy.vx, targetEnemy.vy, bulletSpd);
      const maxFireDist = (cls === 'deadeye' || cls === 'longshot') ? 520 : ((cls === 'sniper' || cls === 'repeater') ? 440 : 340);
      wantsFire = targetEnemy.dist < maxFireDist;
    } else if (bestShape && Math.hypot(bestShape.x - bot.x, bestShape.y - bot.y) < 290) {
      desiredAngle = computeLeadAimAngle(bot.x, bot.y, bestShape.x, bestShape.y, bestShape.vx, bestShape.vy, bulletSpd);
      wantsFire = true;
    }

    const diff = normalizeAngle(desiredAngle - bot.angle);
    let styleTurnRate = 0.18;
    if (bot.style === 'flanker' || bot.style === 'strafer') styleTurnRate = 0.22;
    else if (bot.style === 'brawler') styleTurnRate = 0.14;
    else if (bot.style === 'sniper') styleTurnRate = 0.20;
    const turnRate = lowHp ? 0.24 : styleTurnRate;
    bot.angle = normalizeAngle(bot.angle + diff * turnRate);

    if (bot.reload > 0) bot.reload = Math.max(0, bot.reload - STEP_SCALE);
    if (wantsFire && bot.reload <= 0) {
      const savedAngle = bot.angle;
      const jitter = lowHp ? bot.aimJitter * 0.45 : bot.aimJitter;
      bot.angle = normalizeAngle(bot.angle + (Math.random() - 0.5) * jitter);
      firePlayerClass(bot, 'bot');
      bot.angle = savedAngle;
    }
    processPlayerDelayedShots(bot, 'bot');
    updatePlayerBarrelSprings(bot);

    if (bot.hp < bot.maxHp) {
      const regen = 0.035 * STEP_SCALE * (1 + (bot.stats.healthRegen || 0) * 0.15);
      bot.hp = Math.min(bot.maxHp, bot.hp + regen);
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
        a.hp = Math.max(0, a.hp - 0.18 * STEP_SCALE);
        b.hp = Math.max(0, b.hp - 0.18 * STEP_SCALE);
        a.aggroTargetId = b.id;
        a.aggroTimer = Math.round(180 * STEP_SCALE);
        b.aggroTargetId = a.id;
        b.aggroTimer = Math.round(180 * STEP_SCALE);
        if (a.hp <= 0) {
          b.score += Math.max(80, Math.round(a.score * 0.25));
          a.respawnTimer = Math.round(240 * STEP_SCALE);
        }
        if (b.hp <= 0) {
          a.score += Math.max(80, Math.round(b.score * 0.25));
          b.respawnTimer = Math.round(240 * STEP_SCALE);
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
    stepServerShapeEvolution(s);
    s.x += s.vx;
    s.y += s.vy;
    const drag = Math.pow(Math.max(0.84, 0.965 - s.mass * 0.0008), STEP_SCALE);
    s.vx *= drag;
    s.vy *= drag;
    s.angle += s.rotSpeed;
    if (s.x < s.radius) { s.x = s.radius; s.vx *= -1; }
    if (s.x > worldSize - s.radius) { s.x = worldSize - s.radius; s.vx *= -1; }
    if (s.y < s.radius) { s.y = s.radius; s.vy *= -1; }
    if (s.y > worldSize - s.radius) { s.y = worldSize - s.radius; s.vy *= -1; }
  }

  // Столкновения ботов с полигонами: дискретный урон рывками раз в 0.1 - 0.4 сек (в 60Hz тиках: 6..24 тика)
  for (let i = 0; i < bots.length; i++) {
    const bot = bots[i];
    if (bot.respawnTimer > 0 || bot.hp <= 0) continue;
    const botBodyMult = 1 + (bot.stats.bodyDamage || 0) * 0.14;

    for (let j = shapes.length - 1; j >= 0; j--) {
      const s = shapes[j];
      const dx = bot.x - s.x;
      const dy = bot.y - s.y;
      const dist = Math.hypot(dx, dy);
      const minDist = bot.radius + s.radius;
      if (dist < minDist) {
        const nx = dist > 0.0001 ? dx / dist : Math.cos(bot.angle);
        const ny = dist > 0.0001 ? dy / dist : Math.sin(bot.angle);
        const overlap = dist > 0.0001 ? (minDist - dist) : minDist;
        const botMass = 2.5;
        const totalM = botMass + s.mass;
        const botShare = s.mass / totalM;
        const shapeShare = botMass / totalM;

        bot.x += nx * overlap * (0.35 + 0.65 * botShare);
        bot.y += ny * overlap * (0.35 + 0.65 * botShare);
        s.x -= nx * overlap * (0.15 + 0.85 * shapeShare);
        s.y -= ny * overlap * (0.15 + 0.85 * shapeShare);

        const relVx = bot.vx + bot.recoilVx - s.vx;
        const relVy = bot.vy + bot.recoilVy - s.vy;
        const approachSpeed = Math.max(0, -(relVx * nx + relVy * ny));
        const ramPower = 1.0 + Math.min(1.6, approachSpeed * 0.55);

        bot.recoilVx += nx * (overlap * 0.045 * (0.3 + 0.7 * botShare) + 0.45 * botShare);
        bot.recoilVy += ny * (overlap * 0.045 * (0.3 + 0.7 * botShare) + 0.45 * botShare);
        s.vx -= nx * (overlap * 0.065 * shapeShare + approachSpeed * 0.14 * shapeShare) / Math.pow(s.mass, 0.35);
        s.vy -= ny * (overlap * 0.065 * shapeShare + approachSpeed * 0.14 * shapeShare) / Math.pow(s.mass, 0.35);

        // Нанесение урона рывками с интервалом 0.1 - 0.4 секунды (6..24 базовых тика)
        const canPulse = !bot.shapeDamageCooldowns || !bot.shapeDamageCooldowns.has(s.id);
        if (canPulse) {
          const pulseTicks = randInt(6, 24);
          if (bot.shapeDamageCooldowns) bot.shapeDamageCooldowns.set(s.id, pulseTicks);

          const pulseScale = pulseTicks * 0.62;
          const botRamDmg = 0.58 * botBodyMult * ramPower * pulseScale;
          recordServerShapeDamage(s, bot.id, botRamDmg);
          s.hp -= botRamDmg;

          // Смягчённый рывковый урон по танку от больших фигур, чтобы лёгкое задевание не убивало мгновенно
          const rawShapeHit = (0.035 + Math.min(0.42, Math.pow(s.mass, 0.45) * 0.025)) * (0.75 + 0.25 * ramPower) * pulseScale;
          bot.hp -= rawShapeHit / Math.max(1, botBodyMult * 0.65);

          if (s.hp <= 0) {
            awardServerShapeScoreByDamage(s, bot.id, 'bot');
            shapes[j] = createShape();
          }
          if (bot.hp <= 0) {
            absorbServerTankXpIntoShape(s, bot.score);
            bot.hp = 0;
            bot.respawnTimer = Math.round(240 * STEP_SCALE);
            break;
          }
        }
      }
    }
    if (bot.respawnTimer > 0 || bot.hp <= 0) continue;
    applySoftBoundary(bot);
  }

  for (const p of players.values()) {
    if (!p.alive || p.hp <= 0) continue;
    const bodyDmgMult = 1 + (p.stats.bodyDamage || 0) * 0.14;

    if (!p.shapeDamageCooldowns) p.shapeDamageCooldowns = new Map();
    for (const [sId, cd] of p.shapeDamageCooldowns.entries()) {
      if (cd <= STEP_SCALE) p.shapeDamageCooldowns.delete(sId);
      else p.shapeDamageCooldowns.set(sId, cd - STEP_SCALE);
    }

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

        // Нанесение урона от полигонов рывками раз в 0.1 - 0.4 секунды (6..24 базовых тика)
        if (!p.shapeDamageCooldowns.has(s.id)) {
          const pulseTicks = randInt(6, 24);
          p.shapeDamageCooldowns.set(s.id, pulseTicks);

          const pulseScale = pulseTicks * 0.62;
          const spdBonus = 0.85 + Math.min(1.1, Math.hypot(p.vx + p.recoilVx, p.vy + p.recoilVy) * 0.5);
          const ramDmg = 0.55 * bodyDmgMult * spdBonus * pulseScale;
          recordServerShapeDamage(s, p.id, ramDmg);
          s.hp -= ramDmg;

          const rawShapeHit = (0.035 + Math.min(0.42, Math.pow(s.mass, 0.45) * 0.025)) * pulseScale;
          p.hp -= rawShapeHit / Math.max(1, bodyDmgMult * 0.65);

          if (s.hp <= 0) {
            awardServerShapeScoreByDamage(s, p.id, 'player');
            shapes[j] = createShape();
          }
          if (p.hp <= 0) {
            absorbServerTankXpIntoShape(s, p.score);
            killPlayer(p);
            break;
          }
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

        const botBodyMult = 1 + (bot.stats.bodyDamage || 0) * 0.14;
        const spdBonus = 0.85 + Math.min(1.1, Math.hypot(p.vx + p.recoilVx, p.vy + p.recoilVy) * 0.5);
        bot.hp -= 0.72 * bodyDmgMult * spdBonus * STEP_SCALE;
        bot.aggroTargetId = p.id;
        bot.aggroTimer = Math.round(210 * STEP_SCALE);
        p.hp -= ((0.22 * botBodyMult) / Math.max(1, bodyDmgMult * 0.65)) * STEP_SCALE;

        if (bot.hp <= 0) {
          p.score += Math.max(150, Math.round(bot.score * 0.35));
          bot.respawnTimer = Math.round(240 * STEP_SCALE);
        }
        if (p.hp <= 0) {
          killPlayer(p);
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
        other.hp -= 0.65 * bodyDmgMult * STEP_SCALE;
        p.hp -= 0.65 * otherBodyMult * STEP_SCALE;

        if (other.hp <= 0) {
          p.score += Math.max(200, Math.round(other.score * 0.4));
          killPlayer(other);
        }
        if (p.hp <= 0) {
          other.score += Math.max(200, Math.round(p.score * 0.4));
          killPlayer(p);
          break;
        }
      }
    }
  }

  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx;
    b.y += b.vy;
    b.vx *= Math.pow(0.978, STEP_SCALE);
    b.vy *= Math.pow(0.978, STEP_SCALE);
    b.life -= STEP_SCALE;
    if (b.life <= 0 || b.damage <= 0.4) {
      bullets.splice(i, 1);
      continue;
    }

    let removed = false;

    if (b.hitCooldowns) {
      for (const [k, cd] of b.hitCooldowns.entries()) {
        if (cd <= STEP_SCALE) b.hitCooldowns.delete(k);
        else b.hitCooldowns.set(k, cd - STEP_SCALE);
      }
    }

    for (let j = shapes.length - 1; j >= 0; j--) {
      const s = shapes[j];
      const sKey = 'shape_' + s.id;
      if (b.hitCooldowns && b.hitCooldowns.has(sKey)) continue;
      if (Math.hypot(b.x - s.x, b.y - s.y) < b.radius + s.radius) {
        const penFactor = Math.max(1, b.penetration || 1);
        const dealt = b.damage * Math.sqrt(penFactor) * (b.pierceHits > 0 ? 0.32 : 0.55) * STEP_SCALE;
        recordServerShapeDamage(s, b.ownerId, dealt);
        s.hp -= dealt;
        const heavyResist = 1 / Math.pow(s.mass, 1.05);
        s.vx += b.vx * 0.032 * heavyResist;
        s.vy += b.vy * 0.032 * heavyResist;
        b.pierceHits++;
        b.damage *= Math.pow(Math.min(0.94, 0.72 + (penFactor - 1) * 0.14), STEP_SCALE);
        b.vx *= Math.pow(Math.min(0.985, 0.94 + (penFactor - 1) * 0.025), STEP_SCALE);
        b.vy *= Math.pow(Math.min(0.985, 0.94 + (penFactor - 1) * 0.025), STEP_SCALE);
        b.life = Math.max(0, b.life - Math.max(1, Math.round(4 / Math.sqrt(penFactor))) * STEP_SCALE);
        if (b.hitCooldowns) b.hitCooldowns.set(sKey, 6 * STEP_SCALE);

        if (s.hp <= 0) {
          awardServerShapeScoreByDamage(s, b.ownerId, b.ownerType);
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
        const dealt = b.damage * (b.penetration || 1) * (b.pierceHits > 0 ? 0.22 : 0.42) * STEP_SCALE;
        bot.hp -= dealt;
        bot.aggroTargetId = b.ownerId;
        bot.aggroTimer = Math.round(210 * STEP_SCALE);
        bot.recoilVx += b.vx * 0.06;
        bot.recoilVy += b.vy * 0.06;
        b.pierceHits++;
        b.damage *= Math.pow(0.74, STEP_SCALE);
        b.vx *= Math.pow(0.94, STEP_SCALE);
        b.vy *= Math.pow(0.94, STEP_SCALE);
        b.life = Math.max(0, b.life - 4 * STEP_SCALE);
        if (b.hitCooldowns) b.hitCooldowns.set(botKey, 6 * STEP_SCALE);

        if (bot.hp <= 0) {
          if (b.ownerType === 'player') {
            const owner = players.get(b.ownerId);
            if (owner) owner.score += Math.max(150, Math.round(bot.score * 0.35));
          } else if (b.ownerType === 'bot') {
            const ownerBot = bots.find(w => w.id === b.ownerId);
            if (ownerBot) ownerBot.score += Math.max(100, Math.round(bot.score * 0.3));
          }
          bot.respawnTimer = Math.round(240 * STEP_SCALE);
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
        const dealt = b.damage * (b.penetration || 1) * (b.pierceHits > 0 ? 0.22 : 0.42) * STEP_SCALE;
        p.hp -= dealt;
        p.recoilVx += b.vx * 0.06;
        p.recoilVy += b.vy * 0.06;
        b.pierceHits++;
        b.damage *= Math.pow(0.74, STEP_SCALE);
        b.vx *= Math.pow(0.94, STEP_SCALE);
        b.vy *= Math.pow(0.94, STEP_SCALE);
        b.life = Math.max(0, b.life - 4 * STEP_SCALE);
        if (b.hitCooldowns) b.hitCooldowns.set(pKey, 6 * STEP_SCALE);

        if (p.hp <= 0) {
          if (b.ownerType === 'player') {
            const owner = players.get(b.ownerId);
            if (owner) owner.score += Math.max(200, Math.round(p.score * 0.4));
          } else if (b.ownerType === 'bot') {
            const ownerBot = bots.find(w => w.id === b.ownerId);
            if (ownerBot) {
              ownerBot.score += Math.max(150, Math.round(p.score * 0.35));
              ownerBot.aggroTargetId = p.id;
              ownerBot.aggroTimer = Math.round(210 * STEP_SCALE);
            }
          }
          killPlayer(p);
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
  const initialSpawn = findSafeSpawnPoint(26);
  const player = {
    id,
    ws,
    name: 'Tank',
    x: initialSpawn.x,
    y: initialSpawn.y,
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
    lastDeathScore: 0,
    lastEarnedLevel: 1,
    upgradePoints: 0,
    tankClass: 'tank',
    reload: 0,
    alive: false,
    lastJoinTime: 0,
    shapeDamageCooldowns: new Map(),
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
  initPlayerBarrelState(player);

  players.set(id, player);
  ws.send(JSON.stringify({ type: 'welcome', id, worldSize: Math.round(worldSize) }));

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'join') {
      const now = Date.now();
      if (player.alive && (now - (player.lastJoinTime || 0)) < 1500) return;
      player.lastJoinTime = now;
      player.name = String(msg.nick || 'Tank').trim().slice(0, 18) || 'Tank';
      player.mode = msg.mode === 'sandbox' ? 'sandbox' : 'ffa';
      let startLvl = 1;
      if (player.mode === 'ffa') {
        const startScore = Math.floor((player.lastDeathScore || 0) * 0.5);
        player.lastDeathScore = 0;
        player.score = startScore;
        startLvl = getLevelFromScore(startScore);
        player.lastEarnedLevel = startLvl;
        player.upgradePoints = Math.max(0, startLvl - 1);
      } else {
        player.score = 0;
        player.lastEarnedLevel = 1;
        player.upgradePoints = 0;
      }
      player.tankClass = 'tank';
      player.radius = Math.round(26 * (1 + (Math.min(45, Math.max(1, startLvl)) - 1) * 0.01) * 100) / 100;
      const spawn = findSafeSpawnPoint(player.radius);
      player.x = spawn.x;
      player.y = spawn.y;
      player.vx = 0;
      player.vy = 0;
      player.recoilVx = 0;
      player.recoilVy = 0;
      player.maxHp = 100;
      player.hp = 100;
      player.reload = 0;
      player.alive = true;
      player.shapeDamageCooldowns = new Map();
      initPlayerBarrelState(player);
      for (const k of Object.keys(player.stats)) player.stats[k] = 0;
    } else if (msg.type === 'input') {
      const rawMoveX = Number(msg.moveX);
      const rawMoveY = Number(msg.moveY);
      const rawAngle = Number(msg.angle);
      player.input.moveX = Number.isFinite(rawMoveX) ? Math.max(-1, Math.min(1, rawMoveX)) : 0;
      player.input.moveY = Number.isFinite(rawMoveY) ? Math.max(-1, Math.min(1, rawMoveY)) : 0;
      if (Number.isFinite(rawAngle)) {
        player.input.angle = rawAngle;
      }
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
        player.pendingShots = [];
      }
    }
  });

  ws.on('close', () => {
    players.delete(id);
  });
});

setInterval(() => {
  stepPhysics();

  const publicPlayers = Array.from(players.values()).filter(p => p.alive).map(p => ({
    id: p.id,
    name: p.name,
    x: Math.round(p.x * 10) / 10,
    y: Math.round(p.y * 10) / 10,
    vx: Math.round(p.vx * 1000) / 1000,
    vy: Math.round(p.vy * 1000) / 1000,
    recoilVx: Math.round(p.recoilVx * 1000) / 1000,
    recoilVy: Math.round(p.recoilVy * 1000) / 1000,
    angle: Math.round(p.angle * 1000) / 1000,
    radius: p.radius,
    color: p.color || '#fc7677',
    hp: Math.round(p.hp * 10) / 10,
    maxHp: Math.round(p.maxHp * 10) / 10,
    score: Math.floor(p.score),
    tankClass: p.tankClass,
    recoil: Math.round(p.recoil * 10) / 10,
    barrelState: buildBarrelStateSnapshot(p),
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
    tankClass: b.tankClass,
    recoil: Math.round((b.recoil || 0) * 10) / 10,
    barrelState: buildBarrelStateSnapshot(b)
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
    ownerId: bl.ownerId,
    ownerType: bl.ownerType,
    x: Math.round(bl.x * 10) / 10,
    y: Math.round(bl.y * 10) / 10,
    radius: Math.round(bl.radius * 10) / 10,
    color: bl.color,
    life: bl.life,
    maxLife: bl.maxLife,
    alphaRatio: bl.initialDamage ? Math.max(0.25, Math.min(1, bl.damage / bl.initialDamage)) : 1
  }));

  const currentWorldSize = Math.round(worldSize);

  for (const p of players.values()) {
    if (p.ws.readyState !== 1) continue;
    const selfSnapshot = {
      id: p.id,
      name: p.name,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      vx: Math.round(p.vx * 1000) / 1000,
      vy: Math.round(p.vy * 1000) / 1000,
      recoilVx: Math.round(p.recoilVx * 1000) / 1000,
      recoilVy: Math.round(p.recoilVy * 1000) / 1000,
      angle: Math.round(p.angle * 1000) / 1000,
      radius: p.radius,
      color: '#00b2e1',
      hp: Math.round(p.hp * 10) / 10,
      maxHp: Math.round(p.maxHp * 10) / 10,
      score: Math.floor(p.score),
      tankClass: p.tankClass,
      recoil: Math.round(p.recoil * 10) / 10,
      barrelState: buildBarrelStateSnapshot(p),
      upgradePoints: p.upgradePoints,
      stats: p.stats,
      respawnScore: Math.floor((p.lastDeathScore || 0) * 0.5),
      respawnLevel: getLevelFromScore(Math.floor((p.lastDeathScore || 0) * 0.5)),
      alive: p.alive
    };
    try {
      p.ws.send(JSON.stringify({
        type: 'state',
        selfId: p.id,
        worldSize: currentWorldSize,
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
