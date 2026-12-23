const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const DEV_SECRET_CODE = String(process.env.DEV_SECRET_CODE || '').trim();
const INDEX_PATH = path.join(__dirname, 'index.html');
const STATIC_FILES = {
  '/': { file: 'index.html', contentType: 'text/html; charset=utf-8' },
  '/index.html': { file: 'index.html', contentType: 'text/html; charset=utf-8' },
  '/style.css': { file: 'style.css', contentType: 'text/css; charset=utf-8' },
  '/tanks.js': { file: 'tanks.js', contentType: 'application/javascript; charset=utf-8' },
  '/hud.js': { file: 'hud.js', contentType: 'application/javascript; charset=utf-8' },
  '/menu.js': { file: 'menu.js', contentType: 'application/javascript; charset=utf-8' },
  '/game.js': { file: 'game.js', contentType: 'application/javascript; charset=utf-8' }
};
const BASE_WORLD_SIZE = 4800;
const MAX_WORLD_SIZE = 4800;
const BASE_SHAPE_COUNT = 65;
const CUSTOM_WORLD_SIZE = 600;
const CUSTOM_SHAPE_COUNT = 12;
const SANDBOX_WORLD_SIZE = 1350;
const SANDBOX_SHAPE_COUNT = 12;
const MAX_CUSTOM_ROOMS = 3;
const MAX_SERVER_PLAYERS = Math.max(1, parseInt(process.env.MAX_SERVER_PLAYERS || '10', 10));
const TDM_BASE_WIDTH = 680;

function getTeamColor(team) {
  return team === 'blue' ? '#00b2e1' : '#fc7677';
}

function getActivePlayersCount() {
  let count = 0;
  for (const room of rooms.values()) {
    for (const p of room.players.values()) {
      if (p.alive === true) count++;
    }
  }
  return count;
}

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

const MAX_LEVEL = 45;

function getScoreForLevel(targetLvl) {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(targetLvl) || 1)));
  while (levelThresholds.length <= clamped) {
    const idx = levelThresholds.length;
    const prev = levelThresholds[idx - 1];
    const prevStep = levelThresholds[idx - 1] - levelThresholds[idx - 2];
    levelThresholds.push(prev + Math.round(prevStep * 1.24 + 140 + idx * 28));
  }
  return clamped === 1 ? 0 : levelThresholds[clamped - 1];
}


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

function awardServerShapeScoreByDamage(room, shape, fallbackOwnerId, fallbackOwnerType) {
  const totalPool = Math.max(0, Math.round(shape.score || 0));
  if (totalPool <= 0) return;

  const map = shape.damageBySource;
  const totalDmg = shape.totalDamageTaken || 0;
  if (!map || map.size === 0 || totalDmg <= 0) {
    if (fallbackOwnerType === 'player') {
      const owner = room.players.get(fallbackOwnerId) || players.get(fallbackOwnerId);
      if (owner) owner.score += totalPool;
    } else if (fallbackOwnerType === 'bot') {
      const ownerBot = room.bots.find(w => w.id === fallbackOwnerId);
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
        const pl = room.players.get(srcKey) || players.get(srcKey);
        if (pl) pl.score += pts;
      } else if (srcKey.startsWith('bot_')) {
        const b = room.bots.find(w => w.id === srcKey);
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

function broadcastRoomEvent(room, payload) {
  if (!room || !room.players) return;
  const raw = JSON.stringify(payload);
  for (const p of room.players.values()) {
    if (p && p.ws && p.ws.readyState === 1) {
      try { p.ws.send(raw); } catch {}
    }
  }
}

let nextShapeId = 1;
function createShapeForWorld(currentWorldSize, forceType = null, force3d = false, room = null) {
  const ws = Math.max(240, currentWorldSize);
  let t;
  let is3d = false;
  let hpOverride = null;
  let scoreOverride = null;
  let massOverride = null;
  let colorOverride = null;
  let radiusOverride = null;

  if (forceType === null) {
    const r3d = Math.random();
    if (r3d < 0.0001) {
      // 0.01%: 3D Pentagon
      t = SHAPE_TYPES.find(st => st.sides === 5) || SHAPE_TYPES[2];
      is3d = true;
      hpOverride = 275000;
      scoreOverride = 755000;
      massOverride = 150;
      colorOverride = '#768dfc';
      radiusOverride = 54;
    } else if (r3d < 0.0011) {
      // 0.1%: 3D Triangle
      t = SHAPE_TYPES.find(st => st.sides === 3) || SHAPE_TYPES[1];
      is3d = true;
      hpOverride = 75000;
      scoreOverride = 175000;
      massOverride = 65;
      colorOverride = '#fc7677';
      radiusOverride = 38;
    } else if (r3d < 0.0061) {
      // 0.5%: 3D Cube
      t = SHAPE_TYPES.find(st => st.sides === 4) || SHAPE_TYPES[0];
      is3d = true;
      hpOverride = 25000;
      scoreOverride = 75000;
      massOverride = 35;
      colorOverride = '#ffe869';
      radiusOverride = 34;
    } else {
      t = pickShapeType();
      is3d = false;
    }
  } else {
    t = SHAPE_TYPES.find(st => st.sides === forceType) || pickShapeType();
    is3d = Boolean(force3d);
    if (is3d) {
      if (t.sides === 5) {
        hpOverride = 275000;
        scoreOverride = 755000;
        massOverride = 150;
        colorOverride = '#768dfc';
        radiusOverride = 54;
      } else if (t.sides === 3) {
        hpOverride = 75000;
        scoreOverride = 175000;
        massOverride = 65;
        colorOverride = '#fc7677';
        radiusOverride = 38;
      } else if (t.sides === 4) {
        hpOverride = 25000;
        scoreOverride = 755000;
        massOverride = 35;
        colorOverride = '#ffe869';
        radiusOverride = 34;
      } else {
        radiusOverride = t.radius * 1.55;
      }
    }
  }

  const resolvedRadius = is3d
    ? (radiusOverride !== null ? radiusOverride : t.radius * 1.55)
    : t.radius;
  const margin = Math.min(resolvedRadius, ws * 0.2);
  const span = Math.max(80, ws - margin * 2);
  const hp = hpOverride !== null ? hpOverride : t.hp;
  const maxHp = hpOverride !== null ? hpOverride : t.hp;
  const score = scoreOverride !== null ? scoreOverride : randInt(t.scoreMin, t.scoreMax);
  const mass = massOverride !== null ? massOverride : (is3d ? t.mass * 3 : t.mass);

  const shape = {
    id: 's_' + (nextShapeId++),
    x: Math.random() * span + margin,
    y: Math.random() * span + margin,
    vx: (Math.random() - 0.5) * 0.14 * SPEED_MULT,
    vy: (Math.random() - 0.5) * 0.14 * SPEED_MULT,
    angle: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.0045 * SPEED_MULT,
    radius: resolvedRadius,
    sides: t.sides,
    color: colorOverride || t.color,
    hp,
    maxHp,
    mass,
    score,
    is3d,
    damageBySource: new Map(),
    totalDamageTaken: 0,
    evoQueue: [],
    evoTimer: 0
  };

  if (room && room.id === 'ffa' && is3d && (shape.sides === 3 || shape.sides === 5)) {
    let hasAlivePlayer = false;
    for (const pl of room.players.values()) {
      if (pl && pl.alive === true) {
        hasAlivePlayer = true;
        break;
      }
    }
    if (hasAlivePlayer) {
      broadcastRoomEvent(room, { type: 'shape_3d_spawn', sides: shape.sides, xp: shape.score });
    }
  }

  return shape;
}

const players = new Map();
const rooms = new Map();
let nextBulletId = 1;
let nextPlayerId = 1;
let nextCustomRoomId = 1;

function findTdmBaseSpawnPoint(room, team, entityRadius = 26) {
  const ws = Math.max(800, room.worldSize || BASE_WORLD_SIZE);
  const radius = entityRadius;
  const minX = team === 'blue' ? entityRadius + 40 : ws - TDM_BASE_WIDTH + entityRadius + 40;
  const maxX = team === 'blue' ? TDM_BASE_WIDTH - entityRadius - 40 : ws - entityRadius - 40;
  const minY = 120;
  const maxY = Math.max(minY + 60, ws - 120);

  let bestPoint = {
    x: minX + Math.random() * (maxX - minX),
    y: minY + Math.random() * (maxY - minY)
  };
  let bestMinDist = -Infinity;

  for (let attempt = 0; attempt < 30; attempt++) {
    const x = minX + Math.random() * (maxX - minX);
    const y = minY + Math.random() * (maxY - minY);
    let safe = true;
    let minHazardDist = Infinity;

    for (let i = 0; i < room.shapes.length; i++) {
      const s = room.shapes[i];
      const d = Math.hypot(x - s.x, y - s.y) - (radius + s.radius + 20);
      if (d < minHazardDist) minHazardDist = d;
      if (d < 0) safe = false;
    }

    for (const p of room.players.values()) {
      if (!p.alive || p.hp <= 0) continue;
      const d = Math.hypot(x - p.x, y - p.y) - (radius + p.radius + 24);
      if (d < minHazardDist) minHazardDist = d;
      if (d < 0) safe = false;
    }

    for (let i = 0; i < room.bots.length; i++) {
      const b = room.bots[i];
      if (!b || b.respawnTimer > 0 || b.hp <= 0) continue;
      const d = Math.hypot(x - b.x, y - b.y) - (radius + b.radius + 24);
      if (d < minHazardDist) minHazardDist = d;
      if (d < 0) safe = false;
    }

    if (safe) return { x, y };
    if (minHazardDist > bestMinDist) {
      bestMinDist = minHazardDist;
      bestPoint = { x, y };
    }
  }

  return bestPoint;
}

function findSafeSpawnPointInRoom(room, entityRadius = 26) {
  const ws = Math.max(240, room.worldSize);
  const edgePad = Math.min(180, Math.max(48, Math.floor(ws * 0.14)));
  const minCoord = edgePad;
  const maxCoord = Math.max(minCoord + 60, ws - edgePad);
  const hazardClearanceShapes = Math.min(75, Math.max(18, ws * 0.06));
  const hazardClearanceTank = Math.min(320, Math.max(95, ws * 0.26));
  const hazardClearanceBullet = Math.min(160, Math.max(55, ws * 0.14));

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

    for (let i = 0; i < room.shapes.length; i++) {
      const s = room.shapes[i];
      const d = Math.hypot(x - s.x, y - s.y);
      const req = entityRadius + s.radius + hazardClearanceShapes;
      const clearance = d - req;
      if (clearance < minHazardDist) minHazardDist = clearance;
      if (d <= req) {
        safe = false;
      }
    }

    for (const p of room.players.values()) {
      if (!p.alive || p.hp <= 0) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      const clearance = d - hazardClearanceTank;
      if (clearance < minHazardDist) minHazardDist = clearance;
      if (d < hazardClearanceTank) {
        safe = false;
      }
    }

    for (let i = 0; i < room.bots.length; i++) {
      const b = room.bots[i];
      if (!b || b.respawnTimer > 0 || b.hp <= 0) continue;
      const d = Math.hypot(x - b.x, y - b.y);
      const clearance = d - hazardClearanceTank;
      if (clearance < minHazardDist) minHazardDist = clearance;
      if (d < hazardClearanceTank) {
        safe = false;
      }
    }

    for (let i = 0; i < room.bullets.length; i++) {
      const bl = room.bullets[i];
      const d = Math.hypot(x - bl.x, y - bl.y);
      const clearance = d - hazardClearanceBullet;
      if (clearance < minHazardDist) minHazardDist = clearance;
      if (d < hazardClearanceBullet) {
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
const BOT_NICK_POOL = ['iaj', 'Vexor', 'Kiro', 'Neko', 'Zorg', 'Mita', 'Lex', 'Rex', 'Nova', 'Blaze', 'Koda', 'Riven', 'Sora', 'Axel', 'Taro', 'Jinx', 'Mako', 'Nyx', 'Valk', 'Zed', 'Orion', 'Kairo', 'Luma', 'Pyro', 'Frost', 'Volt', 'Echo', 'Dax', 'Raze', 'Haze', 'Kira', 'Zane', 'Flint', 'Spike', 'Dash', 'Buster'];

const BOT_EVOLUTION_PATHS = [
  { 15: 'twin', 30: 'crossfire', 45: 'star' },
  { 15: 'twin', 30: 'triple_shot', 45: 'penta_shot' },
  { 15: 'twin', 30: 'triple_shot', 45: 'spread_shot' },
  { 15: 'twin', 30: 'trio', 45: 'rearplet' },
  { 15: 'twin', 30: 'twin_auto', 45: 'trio_auto' },
  { 15: 'flank_guard', 30: 'jet', 45: 'rocket' },
  { 15: 'flank_guard', 30: 'jet', 45: 'hornet' },
  { 15: 'heavy', 30: 'big', 45: 'mega' },
  { 15: 'sniper', 30: 'longshot', 45: 'deadeye' },
  { 15: 'machine_gun', 30: 'sprayer', 45: 'streamliner' },
  { 15: 'auto_tank', 30: 'auto_3', 45: 'auto_5' },
  { 15: 'auto_tank', 30: 'warden', 45: 'overwatch' }
];

function pickUniqueBotNick(room) {
  const used = new Set();
  if (room && Array.isArray(room.bots)) {
    for (const b of room.bots) {
      if (b && b.respawnTimer <= 0 && b.hp > 0 && typeof b.name === 'string') {
        used.add(b.name.replace(/^\[bot\]\s*/, ''));
      }
    }
  }
  const available = BOT_NICK_POOL.filter(n => !used.has(n));
  const pool = available.length > 0 ? available : BOT_NICK_POOL;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  return '[bot] ' + chosen;
}

function pickRandomBotEvolutionPath() {
  return BOT_EVOLUTION_PATHS[Math.floor(Math.random() * BOT_EVOLUTION_PATHS.length)];
}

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

const WING_BACK_SPREAD_ANGLES = [-65 * Math.PI / 180, -35 * Math.PI / 180, 35 * Math.PI / 180, 65 * Math.PI / 180];
const TRIAD_BRANCH_ANGLES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];

const CLASS_RELOAD_MULTS = {
  tank: 1.0,
  twin: 0.62,
  triple_shot: 1.18,
  twin_auto: 0.92,
  trio: 0.46,
  sniper: 1.32,
  heavy: 1.12,
  flank_guard: 0.60,
  machine_gun: 0.36,
  crossfire: 0.96,
  twin_flank: 0.95,
  big: 1.24,
  jet: 0.88,
  longshot: 1.56,
  repeater: 1.42,
  sprayer: 0.42,
  star: 0.56,
  rocket: 0.62,
  wing: 0.78,
  triad: 0.68,
  mega: 2.05,
  deadeye: 1.78,
  streamliner: 1.85,
  rammer: 0.72,
  dart: 0.86,
  viper: 0.88,
  hornet: 0.68,
  auto_tank: 1.04,
  auto_3: 1.0,
  heavy_3: 1.0,
  auto_5: 1.0,
  warden: 1.0,
  goliath: 1.48,
  penta_shot: 1.15,
  spread_shot: 1.32,
  rearplet: 0.48,
  trio_auto: 0.48,
  overwatch: 0.68,
  director: 2.15,
  overseer: 1.85,
  overguard: 1.0
};

function initPlayerBarrelState(p) {
  p.recoilOffset = 0;
  p.recoilVel = 0;
  p.twinSideToggle = 0;
  p.twinRecoilTop = 0;
  p.twinRecoilTopVel = 0;
  p.twinRecoilBot = 0;
  p.twinRecoilBotVel = 0;
  p.trioBarrelIndex = 0;
  p.trioRecoils = [0, 0, 0];
  p.trioRecoilVels = [0, 0, 0];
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
  p.sprayerCycleCount = 0;
  p.rammerCycleCount = 0;
  p.dartCycleCount = 0;
  p.viperCycleCount = 0;
  p.hornetCycleCount = 0;
  p.autoTurretAngle = 0;
  p.autoTurretReload = 0;
  p.autoTurretRecoil = 0;
  p.autoTurretRecoilVel = 0;
  p.auto3Angles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
  p.auto3Reloads = [0, 8, 16];
  p.auto3Recoils = [0, 0, 0];
  p.auto3RecoilVels = [0, 0, 0];
  p.heavy3Angles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
  p.heavy3Reloads = [0, 18, 36];
  p.heavy3Recoils = [0, 0, 0];
  p.heavy3RecoilVels = [0, 0, 0];
  p.auto5Angles = [0, 1, 2, 3, 4].map(i => (i * 2 * Math.PI) / 5);
  p.auto5Reloads = [0, 8, 16, 24, 32];
  p.auto5Recoils = [0, 0, 0, 0, 0];
  p.auto5RecoilVels = [0, 0, 0, 0, 0];
  p.rearAutoAngles = [0, 0];
  p.rearAutoReloads = [0, 14];
  p.rearAutoRecoils = [0, 0];
  p.rearAutoRecoilVels = [0, 0];
  p.droneSpawnerToggle = 0;
  p.droneRecoilA = 0;
  p.droneRecoilAVel = 0;
  p.droneRecoilB = 0;
  p.droneRecoilBVel = 0;
  p.overguardDroneReload = 0;
  p.pendingShots = [];
  p.recoil = 0;
}

function createBotForRoom(room, cfg, idx, team = null) {
  const ang = (idx / BOT_CONFIGS.length) * Math.PI * 2;
  const isTdm = room && room.type === '2tdm' && (team === 'blue' || team === 'red');
  const spawn = isTdm ? findTdmBaseSpawnPoint(room, team, 26) : findSafeSpawnPointInRoom(room, 26);
  const randomPath = pickRandomBotEvolutionPath();
  const bot = {
    id: cfg.id,
    name: pickUniqueBotNick(room),
    preferredClass: randomPath[15] || cfg.preferredClass,
    evolutionPath: randomPath,
    statBuild: cfg.statBuild || ['reload', 'bulletDamage', 'bulletPenetration', 'bulletSpeed', 'movementSpeed', 'maxHealth', 'healthRegen', 'bodyDamage'],
    statWeights: cfg.statWeights || { reload: 8, bulletDamage: 8, bulletPenetration: 8, bulletSpeed: 7, movementSpeed: 6, maxHealth: 5, healthRegen: 4, bodyDamage: 0 },
    style: cfg.style || 'strafer',
    tankClass: 'tank',
    team: isTdm ? team : null,
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    recoilVx: 0,
    recoilVy: 0,
    radius: 26,
    angle: isTdm ? (team === 'blue' ? 0 : Math.PI) : ang,
    color: isTdm ? getTeamColor(team) : '#fc7677',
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

function createFfaRoom() {
  const ffaRoom = {
    id: 'ffa',
    type: 'ffa',
    name: 'FFA',
    worldSize: BASE_WORLD_SIZE,
    players: new Map(),
    bots: [],
    shapes: [],
    bullets: []
  };
  ffaRoom.shapes = Array.from({ length: BASE_SHAPE_COUNT }, () => createShapeForWorld(ffaRoom.worldSize));
  BOT_CONFIGS.forEach((cfg, idx) => {
    ffaRoom.bots.push(createBotForRoom(ffaRoom, cfg, idx));
  });
  return ffaRoom;
}

function createSandboxRoom(roomId) {
  const sbRoom = {
    id: roomId,
    type: 'sandbox',
    name: 'Sandbox',
    worldSize: SANDBOX_WORLD_SIZE,
    players: new Map(),
    bots: [],
    shapes: [],
    bullets: []
  };
  sbRoom.shapes = Array.from({ length: SANDBOX_SHAPE_COUNT }, () => createShapeForWorld(sbRoom.worldSize, null, false, sbRoom));
  return sbRoom;
}

function createCustomRoomObject(id, rawName, rawMaxPlayers, rawPassword, ownerId) {
  const cleanName = String(rawName || '').trim().slice(0, 22) || 'Custom Room';
  const clampedMax = Math.max(1, Math.min(5, Math.floor(Number(rawMaxPlayers) || 5)));
  const cleanPassword = typeof rawPassword === 'string' ? rawPassword : (rawPassword != null ? String(rawPassword) : '');

  const customRoom = {
    id,
    type: 'custom',
    name: cleanName,
    maxPlayers: clampedMax,
    password: cleanPassword,
    ownerId,
    worldSize: CUSTOM_WORLD_SIZE,
    players: new Map(),
    bots: [],
    shapes: [],
    bullets: []
  };
  customRoom.shapes = Array.from({ length: CUSTOM_SHAPE_COUNT }, () => createShapeForWorld(CUSTOM_WORLD_SIZE));
  return customRoom;
}

function createTdmRoom() {
  const tdmRoom = {
    id: '2tdm',
    type: '2tdm',
    name: '2 TDM',
    worldSize: BASE_WORLD_SIZE,
    players: new Map(),
    bots: [],
    shapes: [],
    bullets: [],
    baseDroneCooldown: { blue: 0, red: 0 }
  };
  tdmRoom.shapes = Array.from({ length: BASE_SHAPE_COUNT }, () => createShapeForWorld(tdmRoom.worldSize));
  BOT_CONFIGS.forEach((cfg, idx) => {
    const team = idx < 2 ? 'blue' : 'red';
    tdmRoom.bots.push(createBotForRoom(tdmRoom, cfg, idx, team));
  });
  return tdmRoom;
}

const ffaRoom = createFfaRoom();
rooms.set('ffa', ffaRoom);
const tdmRoom = createTdmRoom();
rooms.set('2tdm', tdmRoom);

// Совместимые ссылки на основной мир ('ffa')
const shapes = ffaRoom.shapes;
const bots = ffaRoom.bots;
const bullets = ffaRoom.bullets;

function getActiveCustomRooms() {
  const list = [];
  for (const room of rooms.values()) {
    if (room.type === 'custom') {
      list.push(room);
    }
  }
  return list;
}

function buildRoomsListPayload() {
  const customRoomsList = getActiveCustomRooms().map(room => ({
    id: room.id,
    name: String(room.name || '').slice(0, 22),
    playersCount: room.players.size,
    maxPlayers: room.maxPlayers,
    hasPassword: Boolean(room.password && room.password.length > 0)
  }));
  return {
    type: 'rooms_list',
    rooms: customRoomsList,
    maxRooms: MAX_CUSTOM_ROOMS
  };
}

function sendRoomsListToClient(ws) {
  if (!ws || ws.readyState !== 1) return;
  try {
    ws.send(JSON.stringify(buildRoomsListPayload()));
  } catch {}
}

function broadcastRoomsList() {
  const payloadStr = JSON.stringify(buildRoomsListPayload());
  for (const p of players.values()) {
    if (p.ws && p.ws.readyState === 1) {
      try {
        p.ws.send(payloadStr);
      } catch {}
    }
  }
}

function transferOrCleanupCustomRoom(room, leavingPlayerId) {
  if (!room || room.type !== 'custom') return;
  room.players.delete(leavingPlayerId);

  if (room.players.size === 0) {
    rooms.delete(room.id);
    return;
  }

  if (room.ownerId === leavingPlayerId) {
    const nextOwner = room.players.values().next().value;
    room.ownerId = nextOwner ? nextOwner.id : null;
  }
}

function removePlayerFromCurrentRoom(player, deleteEmptyCustom = true) {
  const curRoomId = player.roomId;
  if (!curRoomId) return;
  const room = rooms.get(curRoomId);
  player.roomId = null;
  player.mode = null;

  if (!room) return;
  room.players.delete(player.id);

  if (room.type === 'custom') {
    if (deleteEmptyCustom) {
      if (room.players.size === 0) {
        rooms.delete(room.id);
      } else if (room.ownerId === player.id) {
        const nextOwner = room.players.values().next().value;
        room.ownerId = nextOwner ? nextOwner.id : null;
      }
    } else if (room.ownerId === player.id && room.players.size > 0) {
      const nextOwner = room.players.values().next().value;
      room.ownerId = nextOwner ? nextOwner.id : null;
    }
  } else if (room.type === 'sandbox') {
    if (room.players.size === 0) {
      rooms.delete(room.id);
    }
  }
}

function killPlayerInRoom(room, p) {
  if (p.alive === false) return;
  const finalScore = Math.floor(p.score);
  const isFfa = room && room.type === 'ffa';
  const isTdm = room && room.type === '2tdm';
  const isCustom = room && room.type === 'custom';
  if (isTdm) {
    p.lastTdmDeathScore = finalScore;
  } else {
    p.lastDeathScore = isFfa ? finalScore : 0;
  }
  const respawnScore = (isFfa || isTdm) ? Math.floor(finalScore * 0.5) : 0;
  const respawnLevel = getLevelFromScore(respawnScore);
  p.hp = 0;
  p.alive = false;
  p.chatMessages = [];
  p.input = { moveX: 0, moveY: 0, angle: p.angle, shooting: false, repel: false };
  p.pendingShots = [];
  if (room && Array.isArray(room.bullets)) {
    for (let bi = room.bullets.length - 1; bi >= 0; bi--) {
      const bl = room.bullets[bi];
      if (bl.isPlayerDrone === true && bl.ownerId === p.id) {
        room.bullets.splice(bi, 1);
      }
    }
  }

  if (isCustom && room) {
    removePlayerFromCurrentRoom(p, true);
    broadcastRoomsList();
  }

  try {
    p.ws.send(JSON.stringify({ type: 'dead', score: finalScore, respawnScore, respawnLevel }));
  } catch {}
}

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
  [p.autoTurretRecoil, p.autoTurretRecoilVel] = stepBarrelSpring(p.autoTurretRecoil || 0, p.autoTurretRecoilVel || 0, 4.8);
  [p.droneRecoilA, p.droneRecoilAVel] = stepBarrelSpring(p.droneRecoilA || 0, p.droneRecoilAVel || 0, 5.2);
  [p.droneRecoilB, p.droneRecoilBVel] = stepBarrelSpring(p.droneRecoilB || 0, p.droneRecoilBVel || 0, 5.2);

  if (!Array.isArray(p.trioRecoils)) p.trioRecoils = [0, 0, 0];
  if (!Array.isArray(p.trioRecoilVels)) p.trioRecoilVels = [0, 0, 0];
  if (!Array.isArray(p.auto3Recoils)) p.auto3Recoils = [0, 0, 0];
  if (!Array.isArray(p.auto3RecoilVels)) p.auto3RecoilVels = [0, 0, 0];
  if (!Array.isArray(p.heavy3Recoils)) p.heavy3Recoils = [0, 0, 0];
  if (!Array.isArray(p.heavy3RecoilVels)) p.heavy3RecoilVels = [0, 0, 0];
  if (!Array.isArray(p.auto5Recoils)) p.auto5Recoils = [0, 0, 0, 0, 0];
  if (!Array.isArray(p.auto5RecoilVels)) p.auto5RecoilVels = [0, 0, 0, 0, 0];
  if (!Array.isArray(p.rearAutoRecoils)) p.rearAutoRecoils = [0, 0];
  if (!Array.isArray(p.rearAutoRecoilVels)) p.rearAutoRecoilVels = [0, 0];
  for (let i = 0; i < 3; i++) {
    [p.trioRecoils[i], p.trioRecoilVels[i]] = stepBarrelSpring(p.trioRecoils[i] || 0, p.trioRecoilVels[i] || 0, 5.2);
    [p.triadRecoilTop[i], p.triadRecoilTopVel[i]] = stepBarrelSpring(p.triadRecoilTop[i], p.triadRecoilTopVel[i], 5.2);
    [p.triadRecoilBot[i], p.triadRecoilBotVel[i]] = stepBarrelSpring(p.triadRecoilBot[i], p.triadRecoilBotVel[i], 5.2);
    [p.auto3Recoils[i], p.auto3RecoilVels[i]] = stepBarrelSpring(p.auto3Recoils[i] || 0, p.auto3RecoilVels[i] || 0, 4.8);
    [p.heavy3Recoils[i], p.heavy3RecoilVels[i]] = stepBarrelSpring(p.heavy3Recoils[i] || 0, p.heavy3RecoilVels[i] || 0, 5.2);
  }
  for (let i = 0; i < 5; i++) {
    [p.auto5Recoils[i], p.auto5RecoilVels[i]] = stepBarrelSpring(p.auto5Recoils[i] || 0, p.auto5RecoilVels[i] || 0, 4.8);
  }
  for (let i = 0; i < 2; i++) {
    [p.rearAutoRecoils[i], p.rearAutoRecoilVels[i]] = stepBarrelSpring(p.rearAutoRecoils[i] || 0, p.rearAutoRecoilVels[i] || 0, 4.8);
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
    p.starStraightRecoil, p.starDiagRecoil, p.autoTurretRecoil || 0,
    p.droneRecoilA || 0, p.droneRecoilB || 0,
    ...p.trioRecoils,
    ...p.triadRecoilTop, ...p.triadRecoilBot,
    ...p.auto3Recoils,
    ...p.heavy3Recoils,
    ...p.auto5Recoils,
    ...p.rearAutoRecoils,
    ...p.rocketRearRecoil, ...p.wingRearRecoil
  ];
  for (const val of candidates) {
    if (val > maxSpring) maxSpring = val;
  }
  p.recoil = Math.round(maxSpring * 10) / 10;
}

function hasActiveBarrelRecoil(p) {
  if (!p) return false;
  if ((p.recoil || 0) > 0 || (p.recoilOffset || 0) > 0 || Math.abs(p.recoilVel || 0) >= 0.02) return true;
  const scalarPairs = [
    ['twinRecoilTop', 'twinRecoilTopVel'],
    ['twinRecoilBot', 'twinRecoilBotVel'],
    ['flankRecoilBack', 'flankRecoilBackVel'],
    ['twinFlankRecoilBackTop', 'twinFlankRecoilBackTopVel'],
    ['twinFlankRecoilBackBot', 'twinFlankRecoilBackBotVel'],
    ['jetBackRecoilTop', 'jetBackRecoilTopVel'],
    ['jetBackRecoilBot', 'jetBackRecoilBotVel'],
    ['repeaterSubRecoil', 'repeaterSubRecoilVel'],
    ['starStraightRecoil', 'starStraightRecoilVel'],
    ['starDiagRecoil', 'starDiagRecoilVel'],
    ['autoTurretRecoil', 'autoTurretRecoilVel'],
    ['droneRecoilA', 'droneRecoilAVel'],
    ['droneRecoilB', 'droneRecoilBVel']
  ];
  for (const [vKey, sKey] of scalarPairs) {
    if ((p[vKey] || 0) > 0 || Math.abs(p[sKey] || 0) >= 0.02) return true;
  }
  const arrayPairs = [
    ['trioRecoils', 'trioRecoilVels'],
    ['triadRecoilTop', 'triadRecoilTopVel'],
    ['triadRecoilBot', 'triadRecoilBotVel'],
    ['auto3Recoils', 'auto3RecoilVels'],
    ['heavy3Recoils', 'heavy3RecoilVels'],
    ['auto5Recoils', 'auto5RecoilVels'],
    ['rearAutoRecoils', 'rearAutoRecoilVels'],
    ['rocketRearRecoil', 'rocketRearRecoilVel'],
    ['wingRearRecoil', 'wingRearRecoilVel']
  ];
  for (const [vArrKey, sArrKey] of arrayPairs) {
    const vArr = p[vArrKey];
    const sArr = p[sArrKey];
    if (Array.isArray(vArr)) {
      for (let i = 0; i < vArr.length; i++) {
        if ((vArr[i] || 0) > 0) return true;
      }
    }
    if (Array.isArray(sArr)) {
      for (let i = 0; i < sArr.length; i++) {
        if (Math.abs(sArr[i] || 0) >= 0.02) return true;
      }
    }
  }
  return false;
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
    wingRearRecoilVel: p.wingRearRecoilVel.map(v => Math.round(v * 100) / 100),
    ...((p.tankClass === 'auto_tank' || p.tankClass === 'twin_auto' || p.tankClass === 'trio_auto') ? {
      autoTurretRecoil: Math.round((p.autoTurretRecoil || 0) * 100) / 100,
      autoTurretRecoilVel: Math.round((p.autoTurretRecoilVel || 0) * 100) / 100
    } : {}),
    ...((p.tankClass === 'trio' || p.tankClass === 'rearplet' || p.tankClass === 'trio_auto') ? {
      trioRecoils: (p.trioRecoils || [0, 0, 0]).map(v => Math.round(v * 100) / 100),
      trioRecoilVels: (p.trioRecoilVels || [0, 0, 0]).map(v => Math.round(v * 100) / 100)
    } : {}),
    ...(p.tankClass === 'auto_3' ? {
      auto3Recoils: (p.auto3Recoils || [0, 0, 0]).map(v => Math.round(v * 100) / 100),
      auto3RecoilVels: (p.auto3RecoilVels || [0, 0, 0]).map(v => Math.round(v * 100) / 100)
    } : {}),
    ...(p.tankClass === 'heavy_3' ? {
      heavy3Recoils: (p.heavy3Recoils || [0, 0, 0]).map(v => Math.round(v * 100) / 100),
      heavy3RecoilVels: (p.heavy3RecoilVels || [0, 0, 0]).map(v => Math.round(v * 100) / 100)
    } : {}),
    ...(p.tankClass === 'auto_5' ? {
      auto5Recoils: (p.auto5Recoils || [0, 0, 0, 0, 0]).map(v => Math.round(v * 100) / 100),
      auto5RecoilVels: (p.auto5RecoilVels || [0, 0, 0, 0, 0]).map(v => Math.round(v * 100) / 100)
    } : {}),
    ...((p.tankClass === 'warden' || p.tankClass === 'goliath' || p.tankClass === 'overwatch') ? {
      rearAutoRecoils: (p.rearAutoRecoils || [0, 0]).map(v => Math.round(v * 100) / 100),
      rearAutoRecoilVels: (p.rearAutoRecoilVels || [0, 0]).map(v => Math.round(v * 100) / 100)
    } : {}),
    ...((p.tankClass === 'overseer' || p.tankClass === 'overguard') ? {
      droneRecoilA: Math.round((p.droneRecoilA || 0) * 100) / 100,
      droneRecoilAVel: Math.round((p.droneRecoilAVel || 0) * 100) / 100,
      droneRecoilB: Math.round((p.droneRecoilB || 0) * 100) / 100,
      droneRecoilBVel: Math.round((p.droneRecoilBVel || 0) * 100) / 100
    } : {})
  };
}

function applySoftBoundaryInWorld(ent, currentWorldSize) {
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
  } else if (ent.x > currentWorldSize) {
    const overX = Math.min(maxOvershoot, ent.x - currentWorldSize);
    const push = outPushBase + overX * outSpring;
    ent.x = Math.min(currentWorldSize + maxOvershoot, ent.x);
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
  } else if (ent.y > currentWorldSize) {
    const overY = Math.min(maxOvershoot, ent.y - currentWorldSize);
    const push = outPushBase + overY * outSpring;
    ent.y = Math.min(currentWorldSize + maxOvershoot, ent.y);
    if (ent.vy > 0) ent.vy = Math.min(ent.vy * 0.15, 0.12);
    if (ent.recoilVy > 0) ent.recoilVy = Math.min(ent.recoilVy * 0.15, 0.12);
    ent.recoilVy -= push * 0.85;
    ent.vy -= push * 0.55;
  }
}

function spawnPlayerClassBullet(room, p, angle, speedMult, radius, life, damageMult, penMult, muzzleDist, sideOffset = 0, vxInheritMult = 0.12, ownerType = 'player') {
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

  room.bullets.push({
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
    team: p.team || null,
    color: p.color
  });
}

function firePlayerTwinFlankBarrel(room, p, barrelCode, baseAngle = p.angle, ownerType = 'player') {
  const cosA = Math.cos(baseAngle);
  const sinA = Math.sin(baseAngle);
  if (barrelCode === 'frontTop') {
    spawnPlayerClassBullet(room, p, baseAngle, 0.98, 7.6, 35, 0.68, 0.84, 42, -6.25, 0.12, ownerType);
    kickBarrel(p, 'twinRecoilTop', 'twinRecoilTopVel', 5.2, 2.5, 1.15);
    p.recoilVx -= cosA * 0.38;
    p.recoilVy -= sinA * 0.38;
  } else if (barrelCode === 'frontBot') {
    spawnPlayerClassBullet(room, p, baseAngle, 0.98, 7.6, 35, 0.68, 0.84, 42, 6.25, 0.12, ownerType);
    kickBarrel(p, 'twinRecoilBot', 'twinRecoilBotVel', 5.2, 2.5, 1.15);
    p.recoilVx -= cosA * 0.38;
    p.recoilVy -= sinA * 0.38;
  } else if (barrelCode === 'backBoth') {
    const backA = baseAngle + Math.PI;
    const bCos = Math.cos(backA);
    const bSin = Math.sin(backA);
    spawnPlayerClassBullet(room, p, backA, 0.96, 7.6, 34, 0.66, 0.82, 42, -6.25, 0.12, ownerType);
    spawnPlayerClassBullet(room, p, backA, 0.96, 7.6, 34, 0.66, 0.82, 42, 6.25, 0.12, ownerType);
    kickBarrel(p, 'twinFlankRecoilBackTop', 'twinFlankRecoilBackTopVel', 5.2, 2.5, 1.15);
    kickBarrel(p, 'twinFlankRecoilBackBot', 'twinFlankRecoilBackBotVel', 5.2, 2.5, 1.15);
    p.recoilVx -= bCos * 0.72;
    p.recoilVy -= bSin * 0.72;
  }
}

function firePlayerTriadAllBranchesStep(room, p, shotBaseAngle = p.angle, ownerType = 'player') {
  for (let bIdx = 0; bIdx < TRIAD_BRANCH_ANGLES.length; bIdx++) {
    const dir = shotBaseAngle + TRIAD_BRANCH_ANGLES[bIdx];
    const isTop = p.triadBranchToggles[bIdx] === 0;
    p.triadBranchToggles[bIdx] = 1 - p.triadBranchToggles[bIdx];
    const sideOffset = isTop ? -6.25 : 6.25;

    spawnPlayerClassBullet(room, p, dir, 1.06, 8.6, 39, 0.84, 0.96, 42, sideOffset, 0.12, ownerType);

    if (isTop) {
      kickArrayBarrel(p, 'triadRecoilTop', 'triadRecoilTopVel', bIdx, 5.2, 2.5, 1.15);
    } else {
      kickArrayBarrel(p, 'triadRecoilBot', 'triadRecoilBotVel', bIdx, 5.2, 2.5, 1.15);
    }

    p.recoilVx -= Math.cos(dir) * 0.24;
    p.recoilVy -= Math.sin(dir) * 0.24;
  }
}

function firePlayerJetThrusters(room, p, baseAngle = p.angle, ownerType = 'player') {
  const cosA = Math.cos(baseAngle);
  const sinA = Math.sin(baseAngle);
  const jetSpread = 0.42;
  const backAngle1 = baseAngle + Math.PI - jetSpread;
  const backAngle2 = baseAngle + Math.PI + jetSpread;

  spawnPlayerClassBullet(room, p, backAngle1, 1.05, 7.2, 31, 0.62, 0.78, 40, 0, 0.12, ownerType);
  spawnPlayerClassBullet(room, p, backAngle2, 1.05, 7.2, 31, 0.62, 0.78, 40, 0, 0.12, ownerType);

  kickBarrel(p, 'jetBackRecoilTop', 'jetBackRecoilTopVel', 5.5, 2.8, 1.25);
  kickBarrel(p, 'jetBackRecoilBot', 'jetBackRecoilBotVel', 5.5, 2.8, 1.25);

  p.recoilVx += cosA * 1.45;
  p.recoilVy += sinA * 1.45;
}

function firePlayerRocketRearBarrel(room, p, idx, baseAngle = p.angle, ownerType = 'player') {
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

  room.bullets.push({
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
    team: p.team || null,
    color: p.color
  });

  kickArrayBarrel(p, 'rocketRearRecoil', 'rocketRearRecoilVel', idx, 4.0, 2.1, 1.05);

  p.recoilVx += Math.cos(baseAngle) * 0.92;
  p.recoilVy += Math.sin(baseAngle) * 0.92;
}

function firePlayerWingRearPair(room, p, pairIdx, shotBaseAngle = p.angle, ownerType = 'player') {
  const worldAngles = WING_BACK_SPREAD_ANGLES.map(offset => shotBaseAngle + Math.PI + offset);
  const indices = pairIdx === 0 ? [1, 2] : [0, 3];
  for (const idx of indices) {
    const dir = worldAngles[idx];
    spawnPlayerClassBullet(room, p, dir, 1.06, 9.2, 39, 0.94, 0.98, 42, 0, 0.12, ownerType);
    kickArrayBarrel(p, 'wingRearRecoil', 'wingRearRecoilVel', idx, 5.2, 2.6, 1.2);
    p.recoilVx -= Math.cos(dir) * 0.62;
    p.recoilVy -= Math.sin(dir) * 0.62;
  }
}

function processPlayerDelayedShots(room, p, ownerType = 'player') {
  if (!Array.isArray(p.pendingShots) || p.pendingShots.length === 0) return;
  for (let i = p.pendingShots.length - 1; i >= 0; i--) {
    const item = p.pendingShots[i];
    item.delay -= STEP_SCALE;
    if (item.delay <= 0) {
      const baseA = typeof item.baseAngle === 'number' ? item.baseAngle : p.angle;
      const ot = item.ownerType || ownerType;
      if (item.kind === 'twinFlankBarrel') {
        firePlayerTwinFlankBarrel(room, p, item.barrel, baseA, ot);
      } else if (item.kind === 'triadNextPair') {
        firePlayerTriadAllBranchesStep(room, p, baseA, ot);
      } else if (item.kind === 'jetThrusters') {
        firePlayerJetThrusters(room, p, baseA, ot);
      } else if (item.kind === 'rocketRear') {
        firePlayerRocketRearBarrel(room, p, item.idx || 0, baseA, ot);
      } else if (item.kind === 'wingRearB') {
        firePlayerWingRearPair(room, p, 1, baseA, ot);
      } else if (item.kind === 'repeaterSub') {
        const rCos = Math.cos(baseA);
        const rSin = Math.sin(baseA);
        spawnPlayerClassBullet(room, p, baseA, 1.26, 8.2, 47, 1.05, 0.98, 59, 0, 0.12, ot);
        kickBarrel(p, 'repeaterSubRecoil', 'repeaterSubRecoilVel', 5.5, 2.8, 1.25);
        p.recoilVx -= rCos * 1.1;
        p.recoilVy -= rSin * 1.1;
      } else if (item.kind === 'sprayerSub') {
        const subAngle = baseA + (Math.random() - 0.5) * 0.08;
        const sCos = Math.cos(subAngle);
        const sSin = Math.sin(subAngle);
        spawnPlayerClassBullet(room, p, subAngle, 1.22, 6.2, 40, 0.56, 0.82, 50, 0, 0.12, ot);
        kickBarrel(p, 'repeaterSubRecoil', 'repeaterSubRecoilVel', 5.5, 2.5, 1.2);
        p.recoilVx -= sCos * 0.35;
        p.recoilVy -= sSin * 0.35;
      } else if (item.kind === 'streamlinerSub') {
        const subAngle = baseA + (Math.random() - 0.5) * 0.06;
        const stCos = Math.cos(subAngle);
        const stSin = Math.sin(subAngle);
        spawnPlayerClassBullet(room, p, subAngle, 1.32, 8.4, 72, 0.34, 0.45, 72, 0, 0.12, ot);
        kickBarrel(p, 'recoilOffset', 'recoilVel', 5.0, 1.8, 1.0);
        p.recoilVx -= stCos * 0.16;
        p.recoilVy -= stSin * 0.16;
      } else if (item.kind === 'trioRight') {
        const tCos = Math.cos(baseA);
        const tSin = Math.sin(baseA);
        spawnPlayerClassBullet(room, p, baseA, 1.02, 7.8, 37, 0.56, 0.78, 46, 7.5, 0.12, ot);
        kickBarrel(p, 'twinRecoilBot', 'twinRecoilBotVel', 5.2, 2.5, 1.15);
        p.recoilVx -= tCos * 0.38;
        p.recoilVy -= tSin * 0.38;
      } else if (item.kind === 'trioCenter') {
        const tCos = Math.cos(baseA);
        const tSin = Math.sin(baseA);
        spawnPlayerClassBullet(room, p, baseA, 1.02, 7.8, 37, 0.56, 0.78, 49, 0, 0.12, ot);
        kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.5, 1.15);
        p.recoilVx -= tCos * 0.42;
        p.recoilVy -= tSin * 0.42;
      } else if (item.kind === 'pentaPair') {
        const pCos = Math.cos(baseA);
        const pSin = Math.sin(baseA);
        const off = item.offset;
        const spd = item.speedMult;
        const rad = item.radius;
        const life = item.life;
        const dmg = item.damageMult;
        const pen = item.penMult;
        const dist = item.muzzleDist;
        spawnPlayerClassBullet(room, p, baseA - off, spd, rad, life, dmg, pen, dist, 0, 0.12, ot);
        spawnPlayerClassBullet(room, p, baseA + off, spd, rad, life, dmg, pen, dist, 0, 0.12, ot);
        kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.4, 1.1);
        p.recoilVx -= pCos * 0.35;
        p.recoilVy -= pSin * 0.35;
      } else if (item.kind === 'spreadPair') {
        const sCos = Math.cos(baseA);
        const sSin = Math.sin(baseA);
        const off = item.offset;
        spawnPlayerClassBullet(room, p, baseA - off, 1.15, 5.8, 44, 0.28, 0.60, 40, 0, 0.12, ot);
        spawnPlayerClassBullet(room, p, baseA + off, 1.15, 5.8, 44, 0.28, 0.60, 40, 0, 0.12, ot);
        kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 1.8, 0.9);
        p.recoilVx -= sCos * 0.2;
        p.recoilVy -= sSin * 0.2;
      }
      p.pendingShots.splice(i, 1);
    }
  }
}

const CLASS_EVOLUTIONS = {
  tank: ['twin', 'sniper', 'heavy', 'flank_guard', 'machine_gun', 'auto_tank', 'director'],
  twin: ['crossfire', 'twin_flank', 'big', 'triple_shot', 'twin_auto', 'trio'],
  sniper: ['big', 'longshot', 'repeater'],
  heavy: ['big'],
  flank_guard: ['twin_flank', 'crossfire', 'jet', 'warden', 'overguard'],
  machine_gun: ['sprayer'],
  crossfire: ['star', 'triad'],
  twin_flank: ['triad'],
  big: ['mega', 'rammer', 'heavy_3', 'goliath'],
  jet: ['rocket', 'wing', 'rammer', 'dart', 'viper', 'hornet'],
  longshot: ['deadeye', 'dart'],
  repeater: ['deadeye', 'viper'],
  sprayer: ['streamliner'],
  star: [],
  rocket: [],
  wing: [],
  triad: [],
  mega: [],
  deadeye: [],
  streamliner: [],
  rammer: [],
  dart: [],
  viper: [],
  hornet: [],
  auto_tank: ['auto_3', 'warden', 'twin_auto'],
  auto_3: ['heavy_3', 'auto_5'],
  heavy_3: [],
  auto_5: [],
  warden: ['goliath', 'overwatch'],
  goliath: [],
  triple_shot: ['penta_shot', 'spread_shot'],
  twin_auto: ['trio_auto', 'overwatch'],
  trio: ['rearplet', 'trio_auto'],
  penta_shot: [],
  spread_shot: [],
  rearplet: [],
  trio_auto: [],
  overwatch: [],
  director: ['overseer', 'overguard'],
  overseer: [],
  overguard: []
};

const CLASS_MIN_LEVEL = {
  tank: 1,
  twin: 15,
  sniper: 15,
  heavy: 15,
  flank_guard: 15,
  machine_gun: 15,
  crossfire: 30,
  twin_flank: 30,
  big: 30,
  jet: 30,
  longshot: 30,
  repeater: 30,
  sprayer: 30,
  star: 45,
  rocket: 45,
  wing: 45,
  triad: 45,
  mega: 45,
  deadeye: 45,
  streamliner: 45,
  rammer: 45,
  dart: 45,
  viper: 45,
  hornet: 45,
  auto_tank: 15,
  auto_3: 30,
  heavy_3: 45,
  auto_5: 45,
  warden: 30,
  goliath: 45,
  triple_shot: 30,
  twin_auto: 30,
  trio: 30,
  penta_shot: 45,
  spread_shot: 45,
  rearplet: 45,
  trio_auto: 45,
  overwatch: 45,
  director: 15,
  overseer: 30,
  overguard: 30
};

function isFreeSandboxRoom(room) {
  return room && (room.type === 'sandbox' || room.type === 'custom');
}

function canSelectClassForPlayer(pl, classId) {
  if (!Object.prototype.hasOwnProperty.call(CLASS_MIN_LEVEL, classId)) return false;
  if (classId === 'tank') return true;
  if (pl.isDev === true) return true;
  const room = pl.roomId ? rooms.get(pl.roomId) : null;
  if (pl.mode === 'sandbox' || pl.mode === 'custom' || isFreeSandboxRoom(room)) return true;

  const lvl = getLevelFromScore(pl.score);
  const reqLvl = CLASS_MIN_LEVEL[classId];
  if (lvl < reqLvl) return false;

  const allowedFromCurrent = CLASS_EVOLUTIONS[pl.tankClass] || [];
  return allowedFromCurrent.includes(classId);
}

function firePlayerClass(room, p, ownerType = 'player') {
  const a = p.angle;
  const cosA = Math.cos(a);
  const sinA = Math.sin(a);
  const cls = p.tankClass || 'tank';
  const effectiveReloadStat = (cls === 'streamliner') ? (p.stats.reload || 0) * 0.33 : (p.stats.reload || 0);
  const baseReload = Math.max(32, Math.round(58 * (1 - effectiveReloadStat * 0.045)));
  if (!Array.isArray(p.pendingShots)) p.pendingShots = [];

  if (cls === 'twin') {
    const isTop = p.twinSideToggle === 0;
    p.twinSideToggle = 1 - p.twinSideToggle;
    const sideOffset = isTop ? -6.25 : 6.25;
    spawnPlayerClassBullet(room, p, a, 0.98, 7.6, 35, 0.72, 0.86, 42, sideOffset, 0.12, ownerType);
    if (isTop) {
      kickBarrel(p, 'twinRecoilTop', 'twinRecoilTopVel', 5.2, 2.5, 1.15);
    } else {
      kickBarrel(p, 'twinRecoilBot', 'twinRecoilBotVel', 5.2, 2.5, 1.15);
    }
    p.recoilVx -= cosA * 0.52;
    p.recoilVy -= sinA * 0.52;
  } else if (cls === 'sniper') {
    spawnPlayerClassBullet(room, p, a, 1.26, 8.6, 48, 1.12, 1.02, 54, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 1.25;
    p.recoilVy -= sinA * 1.25;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.8, 1.3);
  } else if (cls === 'longshot') {
    spawnPlayerClassBullet(room, p, a, 1.48, 9.4, 64, 1.22, 1.12, 63, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 1.45;
    p.recoilVy -= sinA * 1.45;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 3.1, 1.4);
  } else if (cls === 'repeater') {
    spawnPlayerClassBullet(room, p, a, 1.26, 8.6, 48, 1.10, 1.0, 54, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 1.2;
    p.recoilVy -= sinA * 1.2;
    p.recoilVel = Math.max(p.recoilVel, 1.75);
    p.recoilOffset = Math.min(15, Math.max(p.recoilOffset, 4.5));
    p.pendingShots.push({ delay: 8, kind: 'repeaterSub', baseAngle: a, ownerType });
  } else if (cls === 'deadeye') {
    spawnPlayerClassBullet(room, p, a, 1.813, 10.6, 72, 1.72, 1.56, 73, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 1.75;
    p.recoilVy -= sinA * 1.75;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 3.4, 1.55);
  } else if (cls === 'heavy') {
    spawnPlayerClassBullet(room, p, a, 0.96, 11.6, 38, 1.24, 1.20, 44, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 1.32;
    p.recoilVy -= sinA * 1.32;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.9, 1.3);
  } else if (cls === 'big') {
    spawnPlayerClassBullet(room, p, a, 0.92, 13.6, 40, 1.45, 1.38, 44, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 1.45;
    p.recoilVy -= sinA * 1.45;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 3.2, 1.4);
  } else if (cls === 'mega') {
    spawnPlayerClassBullet(room, p, a, 0.84, 17.5, 44, 2.35, 2.15, 51, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 2.55;
    p.recoilVy -= sinA * 2.55;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 3.8, 1.65);
  } else if (cls === 'flank_guard') {
    const isFrontShot = p.flankSideToggle === 0;
    p.flankSideToggle = 1 - p.flankSideToggle;
    if (isFrontShot) {
      spawnPlayerClassBullet(room, p, a, 1.02, 9.6, 36, 0.95, 0.96, 43, 0, 0.12, ownerType);
      p.recoilVx -= cosA * 0.95;
      p.recoilVy -= sinA * 0.95;
      kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.8, 1.25);
    } else {
      const backAngle = a + Math.PI;
      const backCos = Math.cos(backAngle);
      const backSin = Math.sin(backAngle);
      spawnPlayerClassBullet(room, p, backAngle, 0.98, 9.2, 35, 0.90, 0.92, 41, 0, 0.12, ownerType);
      p.recoilVx -= backCos * 0.95;
      p.recoilVy -= backSin * 0.95;
      kickBarrel(p, 'flankRecoilBack', 'flankRecoilBackVel', 5.2, 2.8, 1.25);
    }
  } else if (cls === 'twin_flank') {
    firePlayerTwinFlankBarrel(room, p, 'frontTop', a, ownerType);
    p.pendingShots.push({ delay: 6, kind: 'twinFlankBarrel', barrel: 'frontBot', baseAngle: a, ownerType });
    p.pendingShots.push({ delay: 13, kind: 'twinFlankBarrel', barrel: 'backBoth', baseAngle: a, ownerType });
  } else if (cls === 'triad') {
    firePlayerTriadAllBranchesStep(room, p, a, ownerType);
    p.pendingShots.push({ delay: 7, kind: 'triadNextPair', baseAngle: a, ownerType });
  } else if (cls === 'crossfire') {
    for (let k = 0; k < 4; k++) {
      const dir = a + (k * Math.PI) / 2;
      spawnPlayerClassBullet(room, p, dir, 0.98, 8.8, 36, 0.78, 0.90, 42, 0, 0.12, ownerType);
    }
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.5, 1.15);
  } else if (cls === 'star') {
    const isStraight = p.starPhaseToggle === 0;
    p.starPhaseToggle = 1 - p.starPhaseToggle;
    const baseOffset = isStraight ? 0 : (Math.PI / 4);
    for (let k = 0; k < 4; k++) {
      const dir = a + baseOffset + (k * Math.PI) / 2;
      spawnPlayerClassBullet(room, p, dir, 1.04, 9.2, 39, 0.88, 0.98, 42, 0, 0.12, ownerType);
    }
    if (isStraight) {
      kickBarrel(p, 'starStraightRecoil', 'starStraightRecoilVel', 5.2, 2.6, 1.2);
    } else {
      kickBarrel(p, 'starDiagRecoil', 'starDiagRecoilVel', 5.2, 2.6, 1.2);
    }
  } else if (cls === 'jet') {
    spawnPlayerClassBullet(room, p, a, 1.04, 9.6, 36, 0.96, 0.96, 43, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 0.55;
    p.recoilVy -= sinA * 0.55;
    p.recoilVel = Math.max(p.recoilVel, 1.65);
    p.recoilOffset = Math.min(14, Math.max(p.recoilOffset, 4.5));
    p.pendingShots.push({ delay: 6, kind: 'jetThrusters', baseAngle: a, ownerType });
  } else if (cls === 'rammer') {
    const jetSpread = 0.42;
    const backAngle1 = a + Math.PI - jetSpread;
    const backAngle2 = a + Math.PI + jetSpread;
    spawnPlayerClassBullet(room, p, backAngle1, 1.05, 7.2, 31, 0.60, 0.76, 40, 0, 0.12, ownerType);
    spawnPlayerClassBullet(room, p, backAngle2, 1.05, 7.2, 31, 0.60, 0.76, 40, 0, 0.12, ownerType);
    kickBarrel(p, 'jetBackRecoilTop', 'jetBackRecoilTopVel', 5.5, 2.8, 1.25);
    kickBarrel(p, 'jetBackRecoilBot', 'jetBackRecoilBotVel', 5.5, 2.8, 1.25);
    p.recoilVx += cosA * 1.45;
    p.recoilVy += sinA * 1.45;

    p.rammerCycleCount = ((p.rammerCycleCount || 0) + 1) % 3;
    if (p.rammerCycleCount === 0) {
      spawnPlayerClassBullet(room, p, a, 0.94, 13.6, 40, 1.45, 1.38, 44, 0, 0.12, ownerType);
      p.recoilVx -= cosA * 1.15;
      p.recoilVy -= sinA * 1.15;
      kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 3.2, 1.4);
    }
  } else if (cls === 'dart') {
    const jetSpread = 0.42;
    const backAngle1 = a + Math.PI - jetSpread;
    const backAngle2 = a + Math.PI + jetSpread;
    spawnPlayerClassBullet(room, p, backAngle1, 1.05, 7.2, 31, 0.60, 0.76, 40, 0, 0.12, ownerType);
    spawnPlayerClassBullet(room, p, backAngle2, 1.05, 7.2, 31, 0.60, 0.76, 40, 0, 0.12, ownerType);
    kickBarrel(p, 'jetBackRecoilTop', 'jetBackRecoilTopVel', 5.5, 2.8, 1.25);
    kickBarrel(p, 'jetBackRecoilBot', 'jetBackRecoilBotVel', 5.5, 2.8, 1.25);
    p.recoilVx += cosA * 1.40;
    p.recoilVy += sinA * 1.40;

    p.dartCycleCount = ((p.dartCycleCount || 0) + 1) % 2;
    if (p.dartCycleCount === 0) {
      spawnPlayerClassBullet(room, p, a, 1.48, 9.4, 64, 1.18, 1.10, 63, 0, 0.12, ownerType);
      kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 3.1, 1.4);
      p.recoilVx -= cosA * 0.95;
      p.recoilVy -= sinA * 0.95;
    }
  } else if (cls === 'viper') {
    const jetSpread = 0.42;
    const backAngle1 = a + Math.PI - jetSpread;
    const backAngle2 = a + Math.PI + jetSpread;
    spawnPlayerClassBullet(room, p, backAngle1, 1.05, 7.2, 31, 0.60, 0.76, 40, 0, 0.12, ownerType);
    spawnPlayerClassBullet(room, p, backAngle2, 1.05, 7.2, 31, 0.60, 0.76, 40, 0, 0.12, ownerType);
    kickBarrel(p, 'jetBackRecoilTop', 'jetBackRecoilTopVel', 5.5, 2.8, 1.25);
    kickBarrel(p, 'jetBackRecoilBot', 'jetBackRecoilBotVel', 5.5, 2.8, 1.25);
    p.recoilVx += cosA * 1.40;
    p.recoilVy += sinA * 1.40;

    p.viperCycleCount = ((p.viperCycleCount || 0) + 1) % 2;
    if (p.viperCycleCount === 0) {
      spawnPlayerClassBullet(room, p, a, 1.26, 8.6, 48, 1.04, 0.98, 54, 0, 0.12, ownerType);
      kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.8, 1.3);
      p.recoilVx -= cosA * 0.95;
      p.recoilVy -= sinA * 0.95;
      p.pendingShots.push({ delay: 8, kind: 'repeaterSub', baseAngle: a, ownerType });
    }
  } else if (cls === 'hornet') {
    const isTop = p.twinSideToggle === 0;
    p.twinSideToggle = 1 - p.twinSideToggle;
    const sideOffset = isTop ? -6.25 : 6.25;
    spawnPlayerClassBullet(room, p, a, 1.02, 7.6, 36, 0.65, 0.80, 42, sideOffset, 0.12, ownerType);
    if (isTop) {
      kickBarrel(p, 'twinRecoilTop', 'twinRecoilTopVel', 5.2, 2.5, 1.15);
    } else {
      kickBarrel(p, 'twinRecoilBot', 'twinRecoilBotVel', 5.2, 2.5, 1.15);
    }
    p.recoilVx -= cosA * 0.25;
    p.recoilVy -= sinA * 0.25;

    p.hornetCycleCount = ((p.hornetCycleCount || 0) + 1) % 2;
    if (p.hornetCycleCount === 0) {
      p.pendingShots.push({ delay: 4, kind: 'jetThrusters', baseAngle: a, ownerType });
    }
  } else if (cls === 'rocket') {
    spawnPlayerClassBullet(room, p, a, 1.12, 9.8, 38, 1.02, 1.02, 43, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 0.35;
    p.recoilVy -= sinA * 0.35;
    p.recoilVel = Math.max(p.recoilVel, 1.65);
    p.recoilOffset = Math.min(14, Math.max(p.recoilOffset, 4.4));
    const seqOrder = p.rocketRearToggle === 0 ? [0, 1, 2, 3] : [3, 2, 1, 0];
    p.rocketRearToggle = 1 - p.rocketRearToggle;
    firePlayerRocketRearBarrel(room, p, seqOrder[0], a, ownerType);
    p.pendingShots.push({ delay: 4, kind: 'rocketRear', idx: seqOrder[1], baseAngle: a, ownerType });
    p.pendingShots.push({ delay: 8, kind: 'rocketRear', idx: seqOrder[2], baseAngle: a, ownerType });
    p.pendingShots.push({ delay: 12, kind: 'rocketRear', idx: seqOrder[3], baseAngle: a, ownerType });
  } else if (cls === 'wing') {
    spawnPlayerClassBullet(room, p, a, 1.10, 10.2, 40, 1.12, 1.08, 43, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 0.65;
    p.recoilVy -= sinA * 0.65;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.9, 1.3);
    firePlayerWingRearPair(room, p, 0, a, ownerType);
    p.pendingShots.push({ delay: 7, kind: 'wingRearB', baseAngle: a, ownerType });
  } else if (cls === 'machine_gun') {
    const count = Math.random() < 0.45 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const shotAngle = a + (Math.random() - 0.5) * 0.52;
      const spd = 1.14 + (Math.random() - 0.5) * 0.14;
      spawnPlayerClassBullet(room, p, shotAngle, spd, 6.2, 50, 0.28, 0.48, 42, 0, 0.12, ownerType);
    }
    kickBarrel(p, 'recoilOffset', 'recoilVel', 4.5, 1.8, 0.95);
    p.recoilVx -= cosA * 0.26;
    p.recoilVy -= sinA * 0.26;
  } else if (cls === 'sprayer') {
    for (let i = 0; i < 2; i++) {
      const shotAngle = a + (Math.random() - 0.5) * 0.64;
      const spd = 1.20 + (Math.random() - 0.5) * 0.18;
      spawnPlayerClassBullet(room, p, shotAngle, spd, 5.6, 36, 0.19, 0.38, 42, 0, 0.12, ownerType);
    }
    p.sprayerCycleCount = ((p.sprayerCycleCount || 0) + 1) % 3;
    if (p.sprayerCycleCount === 0) {
      const centerAngle = a + (Math.random() - 0.5) * 0.08;
      const cCos = Math.cos(centerAngle);
      const cSin = Math.sin(centerAngle);
      spawnPlayerClassBullet(room, p, centerAngle, 1.24, 10.2, 40, 0.56, 0.78, 52, 0, 0.12, ownerType);
      kickBarrel(p, 'repeaterSubRecoil', 'repeaterSubRecoilVel', 4.5, 2.0, 1.05);
      p.recoilVx -= cCos * 0.32;
      p.recoilVy -= cSin * 0.32;
    }
    kickBarrel(p, 'recoilOffset', 'recoilVel', 4.5, 2.1, 1.05);
    p.recoilVx -= cosA * 0.32;
    p.recoilVy -= sinA * 0.32;
  } else if (cls === 'streamliner') {
    const firstA = a + (Math.random() - 0.5) * 0.06;
    const fCos = Math.cos(firstA);
    const fSin = Math.sin(firstA);
    spawnPlayerClassBullet(room, p, firstA, 1.32, 8.4, 72, 0.34, 0.45, 72, 0, 0.12, ownerType);
    p.recoilVx -= fCos * 0.16;
    p.recoilVy -= fSin * 0.16;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.0, 1.8, 1.0);
    for (const d of [6, 12, 18, 24]) {
      p.pendingShots.push({ delay: d, kind: 'streamlinerSub', ownerType });
    }
  } else if (cls === 'triple_shot') {
    for (const off of [0, -0.65, 0.65]) {
      spawnPlayerClassBullet(room, p, a + off, 0.98, 8.6, 36, 0.68, 0.84, 43, 0, 0.12, ownerType);
    }
    p.recoilVx -= cosA * 0.95;
    p.recoilVy -= sinA * 0.95;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.8, 1.25);
  } else if (cls === 'twin_auto') {
    const isTop = p.twinSideToggle === 0;
    p.twinSideToggle = 1 - p.twinSideToggle;
    const sideOffset = isTop ? -6.25 : 6.25;
    spawnPlayerClassBullet(room, p, a, 0.98, 7.6, 35, 0.68, 0.84, 42, sideOffset, 0.12, ownerType);
    if (isTop) {
      kickBarrel(p, 'twinRecoilTop', 'twinRecoilTopVel', 5.2, 2.5, 1.15);
    } else {
      kickBarrel(p, 'twinRecoilBot', 'twinRecoilBotVel', 5.2, 2.5, 1.15);
    }
    p.recoilVx -= cosA * 0.48;
    p.recoilVy -= sinA * 0.48;
  } else if (cls === 'penta_shot') {
    spawnPlayerClassBullet(room, p, a, 1.0, 8.5, 38, 0.60, 0.80, 46, 0, 0.12, ownerType);
    p.pendingShots.push({
      delay: 2,
      kind: 'pentaPair',
      offset: 0.38,
      speedMult: 0.98,
      radius: 8.2,
      life: 36,
      damageMult: 0.56,
      penMult: 0.78,
      muzzleDist: 42,
      baseAngle: a,
      ownerType
    });
    p.pendingShots.push({
      delay: 4,
      kind: 'pentaPair',
      offset: 0.76,
      speedMult: 0.96,
      radius: 8.0,
      life: 35,
      damageMult: 0.54,
      penMult: 0.76,
      muzzleDist: 38,
      baseAngle: a,
      ownerType
    });
    p.recoilVx -= cosA * 0.95;
    p.recoilVy -= sinA * 0.95;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 3.1, 1.35);
  } else if (cls === 'spread_shot') {
    spawnPlayerClassBullet(room, p, a, 1.02, 10.2, 42, 0.95, 0.95, 46, 0, 0.12, ownerType);
    const spreadOffsets = [
      [2, 0.26],
      [4, 0.52],
      [6, 0.78],
      [8, 1.04],
      [10, 1.30]
    ];
    for (const [delayTicks, off] of spreadOffsets) {
      p.pendingShots.push({
        delay: delayTicks,
        kind: 'spreadPair',
        offset: off,
        baseAngle: a,
        ownerType
      });
    }
    p.recoilVx -= cosA * 1.05;
    p.recoilVy -= sinA * 1.05;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.9, 1.25);
  } else if (cls === 'rearplet') {
    if (!Array.isArray(p.trioRecoils)) p.trioRecoils = [0, 0, 0];
    if (!Array.isArray(p.trioRecoilVels)) p.trioRecoilVels = [0, 0, 0];
    const idx = p.trioBarrelIndex || 0;
    const trioBarrels = [
      { sideOffset: -7.5, muzzleDist: 46 },
      { sideOffset: 7.5, muzzleDist: 46 },
      { sideOffset: 0, muzzleDist: 49 }
    ];
    const barrel = trioBarrels[idx] || trioBarrels[0];
    spawnPlayerClassBullet(room, p, a, 1.04, 7.8, 38, 0.58, 0.80, barrel.muzzleDist, barrel.sideOffset, 0.12, ownerType);
    kickArrayBarrel(p, 'trioRecoils', 'trioRecoilVels', idx, 5.2, 2.5, 1.15);
    p.recoilVx -= cosA * (idx === 2 ? 0.42 : 0.38);
    p.recoilVy -= sinA * (idx === 2 ? 0.42 : 0.38);
    p.trioBarrelIndex = (idx + 1) % 3;

    const backAngle = a + Math.PI;
    const backCos = Math.cos(backAngle);
    const backSin = Math.sin(backAngle);
    spawnPlayerClassBullet(room, p, backAngle, 0.98, 8.6, 35, 0.72, 0.82, 41, 0, 0.12, ownerType);
    kickBarrel(p, 'flankRecoilBack', 'flankRecoilBackVel', 5.2, 2.8, 1.25);
    p.recoilVx -= backCos * 0.65;
    p.recoilVy -= backSin * 0.65;
  } else if (cls === 'trio_auto') {
    if (!Array.isArray(p.trioRecoils)) p.trioRecoils = [0, 0, 0];
    if (!Array.isArray(p.trioRecoilVels)) p.trioRecoilVels = [0, 0, 0];
    const idx = p.trioBarrelIndex || 0;
    const trioBarrels = [
      { sideOffset: -7.5, muzzleDist: 46 },
      { sideOffset: 7.5, muzzleDist: 46 },
      { sideOffset: 0, muzzleDist: 49 }
    ];
    const barrel = trioBarrels[idx] || trioBarrels[0];
    spawnPlayerClassBullet(room, p, a, 1.02, 7.8, 37, 0.58, 0.80, barrel.muzzleDist, barrel.sideOffset, 0.12, ownerType);
    kickArrayBarrel(p, 'trioRecoils', 'trioRecoilVels', idx, 5.2, 2.5, 1.15);
    p.recoilVx -= cosA * (idx === 2 ? 0.42 : 0.38);
    p.recoilVy -= sinA * (idx === 2 ? 0.42 : 0.38);
    p.trioBarrelIndex = (idx + 1) % 3;
  } else if (cls === 'overwatch') {
    const isTop = p.twinSideToggle === 0;
    p.twinSideToggle = 1 - p.twinSideToggle;
    const sideOffset = isTop ? -6.25 : 6.25;
    spawnPlayerClassBullet(room, p, a, 0.98, 7.6, 35, 0.68, 0.84, 42, sideOffset, 0.12, ownerType);
    if (isTop) {
      kickBarrel(p, 'twinRecoilTop', 'twinRecoilTopVel', 5.2, 2.5, 1.15);
    } else {
      kickBarrel(p, 'twinRecoilBot', 'twinRecoilBotVel', 5.2, 2.5, 1.15);
    }
    p.recoilVx -= cosA * 0.48;
    p.recoilVy -= sinA * 0.48;
  } else if (cls === 'trio') {
    if (!Array.isArray(p.trioRecoils)) p.trioRecoils = [0, 0, 0];
    if (!Array.isArray(p.trioRecoilVels)) p.trioRecoilVels = [0, 0, 0];
    const idx = p.trioBarrelIndex || 0;
    const trioBarrels = [
      { sideOffset: -7.5, muzzleDist: 46 },
      { sideOffset: 7.5, muzzleDist: 46 },
      { sideOffset: 0, muzzleDist: 49 }
    ];
    const barrel = trioBarrels[idx] || trioBarrels[0];
    spawnPlayerClassBullet(room, p, a, 1.02, 7.8, 37, 0.56, 0.78, barrel.muzzleDist, barrel.sideOffset, 0.12, ownerType);
    kickArrayBarrel(p, 'trioRecoils', 'trioRecoilVels', idx, 5.2, 2.5, 1.15);
    p.recoilVx -= cosA * (idx === 2 ? 0.42 : 0.38);
    p.recoilVy -= sinA * (idx === 2 ? 0.42 : 0.38);
    p.trioBarrelIndex = (idx + 1) % 3;
  } else if (cls === 'auto_tank') {
    spawnPlayerClassBullet(room, p, a, 1.0, 10, 36, 0.92, 0.95, 42, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 0.95;
    p.recoilVy -= sinA * 0.95;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.5, 1.15);
  } else if (cls === 'warden') {
    spawnPlayerClassBullet(room, p, a, 1.0, 10, 36, 0.96, 0.96, 42, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 0.70;
    p.recoilVy -= sinA * 0.70;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.5, 1.15);
  } else if (cls === 'goliath') {
    spawnPlayerClassBullet(room, p, a, 0.95, 14.5, 42, 1.42, 1.36, 46, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 1.25;
    p.recoilVy -= sinA * 1.25;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 3.2, 1.4);
  } else if (cls === 'auto_3' || cls === 'heavy_3' || cls === 'auto_5') {
    p.reload = 20;
    return;
  } else if (cls === 'overguard') {
    spawnPlayerClassBullet(room, p, a, 1.0, 10, 36, 1.0, 1.0, 42, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 0.95;
    p.recoilVy -= sinA * 0.95;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.5, 1.15);
  } else {
    spawnPlayerClassBullet(room, p, a, 1.0, 10, 36, 1.0, 1.0, 42, 0, 0.12, ownerType);
    p.recoilVx -= cosA * 0.95;
    p.recoilVy -= sinA * 0.95;
    kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 2.5, 1.15);
  }

  const mult = Object.prototype.hasOwnProperty.call(CLASS_RELOAD_MULTS, cls) ? CLASS_RELOAD_MULTS[cls] : 1.0;
  const minReload = cls === 'machine_gun' ? 7 : (cls === 'sprayer' ? 10 : 16);
  const computedReload = Math.max(minReload, Math.round(baseReload * mult));
  p.reload = (cls === 'streamliner') ? Math.max(computedReload, Math.round(baseReload * 1.85)) : computedReload;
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
  else if (cls === 'sniper' || cls === 'repeater' || cls === 'viper') speedMult = 1.26;
  else if (cls === 'longshot' || cls === 'dart') speedMult = 1.48;
  else if (cls === 'deadeye') speedMult = 1.813;
  else if (cls === 'heavy') speedMult = 0.96;
  else if (cls === 'big') speedMult = 0.92;
  else if (cls === 'mega') speedMult = 0.84;
  else if (cls === 'flank_guard') speedMult = 1.02;
  else if (cls === 'triad' || cls === 'star') speedMult = 1.05;
  else if (cls === 'jet') speedMult = 1.04;
  else if (cls === 'hornet') speedMult = 1.02;
  else if (cls === 'rocket') speedMult = 1.12;
  else if (cls === 'wing') speedMult = 1.10;
  else if (cls === 'machine_gun') speedMult = 1.02;
  else if (cls === 'sprayer') speedMult = 1.08;
  else if (cls === 'streamliner') speedMult = 1.16;
  return 3.45 * SPEED_MULT * (1 + (bot.stats.bulletSpeed || 0) * 0.036) * speedMult * 1.02;
}

function updateBotProgression(bot) {
  const lvl = getLevelFromScore(bot.score);
  if (lvl > bot.lastEarnedLevel) {
    bot.upgradePoints += (lvl - bot.lastEarnedLevel);
    bot.lastEarnedLevel = lvl;
  }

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

function computeLeadAimAngle(shooterX, shooterY, targetX, targetY, targetVx, targetVy, bulletSpeed) {
  const dx = targetX - shooterX;
  const dy = targetY - shooterY;
  const dist = Math.hypot(dx, dy);
  if (dist < 1 || bulletSpeed <= 0.1) {
    return Math.atan2(dy, dx);
  }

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

  t = Math.max(0, Math.min(t, 28));
  const predX = targetX + targetVx * t * 0.88;
  const predY = targetY + targetVy * t * 0.88;
  return Math.atan2(predY - shooterY, predX - shooterX);
}

function computeBotSteering(room, bot, targetEnemy, targetShape, lowHp) {
  let steerX = 0;
  let steerY = 0;
  let dangerBrake = 0;
  const ws = room.worldSize;

  const botVelX = bot.vx + bot.recoilVx;
  const botVelY = bot.vy + bot.recoilVy;
  const botSpeed = Math.hypot(botVelX, botVelY);

  const wallMargin = 195;
  if (bot.x < wallMargin) {
    const f = (wallMargin - bot.x) / wallMargin;
    steerX += f * f * 2.8;
    dangerBrake = Math.max(dangerBrake, f * 0.45);
  } else if (bot.x > ws - wallMargin) {
    const f = (bot.x - (ws - wallMargin)) / wallMargin;
    steerX -= f * f * 2.8;
    dangerBrake = Math.max(dangerBrake, f * 0.45);
  }
  if (bot.y < wallMargin) {
    const f = (wallMargin - bot.y) / wallMargin;
    steerY += f * f * 2.8;
    dangerBrake = Math.max(dangerBrake, f * 0.45);
  } else if (bot.y > ws - wallMargin) {
    const f = (bot.y - (ws - wallMargin)) / wallMargin;
    steerY -= f * f * 2.8;
    dangerBrake = Math.max(dangerBrake, f * 0.45);
  }

  for (let j = 0; j < room.shapes.length; j++) {
    const s = room.shapes[j];
    const dx = bot.x - s.x;
    const dy = bot.y - s.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) continue;

    const sizeBonus = s.radius >= 34 ? (48 + s.radius * 0.75) : 26;
    const safeDist = bot.radius + s.radius + sizeBonus;
    const lookAheadDist = safeDist + 55 + botSpeed * 6;

    if (dist < lookAheadDist) {
      const nx = dx / dist;
      const ny = dy / dist;

      const closingSpeed = -(botVelX * nx + botVelY * ny);
      const proximity = Math.max(0, (lookAheadDist - dist) / lookAheadDist);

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
        const arcStrength = proximity * (s.mass >= 28 ? 1.85 : 1.15);
        steerX += nx * (arcStrength * 0.45) + tangX * arcStrength;
        steerY += ny * (arcStrength * 0.45) + tangY * arcStrength;
        if (s.mass >= 28) {
          dangerBrake = Math.max(dangerBrake, proximity * 0.38);
        }
      }
    }
  }

  const ignoreCurrentTargetRepulsion = (bot.style === 'brawler' || bot.style === 'flanker') && targetEnemy;

  for (const p of room.players.values()) {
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

  for (let k = 0; k < room.bots.length; k++) {
    const other = room.bots[k];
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

  if (targetEnemy) {
    const toEnemyX = targetEnemy.x - bot.x;
    const toEnemyY = targetEnemy.y - bot.y;
    const enemyDist = Math.hypot(toEnemyX, toEnemyY) || 1;
    const dirX = toEnemyX / enemyDist;
    const dirY = toEnemyY / enemyDist;
    const strafeX = -dirY * bot.strafePhase;
    const strafeY = dirX * bot.strafePhase;

    if (lowHp) {
      steerX += -dirX * 1.95 + strafeX * 0.65;
      steerY += -dirY * 1.95 + strafeY * 0.65;
    } else if (bot.style === 'brawler') {
      const targetDist = 120;
      const rangeError = enemyDist - targetDist;
      const radialDrive = rangeError > 0
        ? Math.max(0.55, Math.min(1.55, rangeError / 95))
        : Math.max(-0.35, rangeError / 110);
      const diagOffset = 0.38;
      steerX += dirX * radialDrive + strafeX * diagOffset;
      steerY += dirY * radialDrive + strafeY * diagOffset;
    } else if (bot.style === 'flanker') {
      const orbitTangX = -dirY * bot.orbitDir;
      const orbitTangY = dirX * bot.orbitDir;
      const targetOrbitDist = 155;
      const rangeError = enemyDist - targetOrbitDist;
      const radialDrive = enemyDist > targetOrbitDist
        ? Math.max(0.45, Math.min(1.15, rangeError / 140))
        : Math.max(-0.45, rangeError / 130);
      const orbitWeight = 1.65;
      steerX += dirX * radialDrive + orbitTangX * orbitWeight;
      steerY += dirY * radialDrive + orbitTangY * orbitWeight;
    } else if (bot.style === 'sniper') {
      const sniperMinDist = 360;
      const sniperMaxDist = 400;
      let radialDrive = 0;
      if (enemyDist < sniperMinDist) {
        radialDrive = -Math.min(1.45, 0.55 + (sniperMinDist - enemyDist) / 140);
      } else if (enemyDist > sniperMaxDist) {
        radialDrive = Math.min(0.95, (enemyDist - sniperMaxDist) / 160);
      }
      const perpWeight = 0.95;
      steerX += dirX * radialDrive + strafeX * perpWeight;
      steerY += dirY * radialDrive + strafeY * perpWeight;
    } else {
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

function updateRoomWorldSizeAndShapes(room) {
  if (room.type === 'sandbox') {
    room.worldSize = SANDBOX_WORLD_SIZE;
    while (room.shapes.length < SANDBOX_SHAPE_COUNT) {
      room.shapes.push(createShapeForWorld(SANDBOX_WORLD_SIZE, null, false, room));
    }
    while (room.shapes.length > SANDBOX_SHAPE_COUNT) {
      room.shapes.pop();
    }
    return;
  }

  if (room.type === 'custom') {
    room.worldSize = CUSTOM_WORLD_SIZE;
    while (room.shapes.length < CUSTOM_SHAPE_COUNT) {
      room.shapes.push(createShapeForWorld(CUSTOM_WORLD_SIZE));
    }
    while (room.shapes.length > CUSTOM_SHAPE_COUNT) {
      room.shapes.pop();
    }
    return;
  }

  room.worldSize = 4800;
  while (room.shapes.length < 65) {
    room.shapes.push(createShapeForWorld(4800, null, false, room));
  }
}

function updateAutoTurret(room, ent, ownerType) {
  if (!ent || (ent.tankClass !== 'auto_tank' && ent.tankClass !== 'twin_auto' && ent.tankClass !== 'trio_auto')) return;
  if (ent.autoTurretReload > 0) {
    ent.autoTurretReload = Math.max(0, ent.autoTurretReload - STEP_SCALE);
  }

  if (ent.autoPassive === true) {
    const curAngle = ent.autoTurretAngle || 0;
    const diff = normalizeAngle(ent.angle - curAngle);
    const turnStep = Math.sign(diff) * Math.min(Math.abs(diff), 0.12 * STEP_SCALE);
    ent.autoTurretAngle = normalizeAngle(curAngle + turnStep);
    return;
  }

  const maxRange = 430;
  let target = null;
  let bestEnemyDist = maxRange;

  for (const other of room.players.values()) {
    if (!other || !other.alive || other.hp <= 0 || other.id === ent.id) continue;
    if (room.type === '2tdm' && ent.team && other.team === ent.team) continue;
    const d = Math.hypot(other.x - ent.x, other.y - ent.y);
    if (d < bestEnemyDist) {
      bestEnemyDist = d;
      target = { x: other.x, y: other.y, vx: (other.vx || 0) + (other.recoilVx || 0), vy: (other.vy || 0) + (other.recoilVy || 0) };
    }
  }

  for (let k = 0; k < room.bots.length; k++) {
    const bot = room.bots[k];
    if (!bot || bot.respawnTimer > 0 || bot.hp <= 0 || bot.id === ent.id) continue;
    if (room.type === '2tdm' && ent.team && bot.team === ent.team) continue;
    const d = Math.hypot(bot.x - ent.x, bot.y - ent.y);
    if (d < bestEnemyDist) {
      bestEnemyDist = d;
      target = { x: bot.x, y: bot.y, vx: (bot.vx || 0) + (bot.recoilVx || 0), vy: (bot.vy || 0) + (bot.recoilVy || 0) };
    }
  }

  if (!target) {
    let bestShapeDist = maxRange;
    for (let j = 0; j < room.shapes.length; j++) {
      const s = room.shapes[j];
      const d = Math.hypot(s.x - ent.x, s.y - ent.y);
      if (d < bestShapeDist) {
        bestShapeDist = d;
        target = { x: s.x, y: s.y, vx: s.vx || 0, vy: s.vy || 0 };
      }
    }
  }

  if (target) {
    const turretBulletSpd = 3.45 * SPEED_MULT * (1 + (ent.stats.bulletSpeed || 0) * 0.036) * 1.08 * 1.02;
    const desiredAngle = computeLeadAimAngle(ent.x, ent.y, target.x, target.y, target.vx, target.vy, turretBulletSpd);
    const curAngle = ent.autoTurretAngle || 0;
    const diff = normalizeAngle(desiredAngle - curAngle);
    const turnRate = 0.22 * STEP_SCALE;
    ent.autoTurretAngle = normalizeAngle(curAngle + Math.sign(diff) * Math.min(Math.abs(diff), Math.max(0.08, Math.abs(diff) * 0.45 + turnRate * 0.15)));

    if (ent.autoTurretReload <= 0 && Math.abs(diff) < 0.35) {
      spawnPlayerClassBullet(room, ent, ent.autoTurretAngle, 1.08, 6.4, 32, ent.tankClass === 'trio_auto' ? 0.44 : 0.42, ent.tankClass === 'trio_auto' ? 0.68 : 0.65, 26, 0, 0.12, ownerType);
      kickBarrel(ent, 'autoTurretRecoil', 'autoTurretRecoilVel', 4.8, 2.4, 1.15);
      ent.autoTurretReload = Math.max(16, Math.round(44 * (1 - (ent.stats.reload || 0) * 0.045)));
    }
  } else {
    ent.autoTurretAngle = normalizeAngle((ent.autoTurretAngle || 0) + 0.04 * STEP_SCALE);
  }
}

function spawnAuto3Bullet(room, ent, tx, ty, angle, ownerType) {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const gs = getGunScaleForPlayer(ent);
  const muzzleDist = 20 * gs;

  const bx = tx + cosA * muzzleDist;
  const by = ty + sinA * muzzleDist;

  const rangeLife = Math.max(4, Math.round(36 * 1.40 * STEP_SCALE));
  const bSpeed = 3.45 * SPEED_MULT * (1 + (ent.stats.bulletSpeed || 0) * 0.036) * 1.12 * 1.02;
  const shooterLvl = getLevelFromScore(ent.score);
  const levelDmgMult = 1 + Math.min(44, Math.max(0, shooterLvl - 1)) * 0.004;
  const bDamage = 15 * (1 + (ent.stats.bulletDamage || 0) * 0.05) * 0.48 * levelDmgMult;
  const bPen = (1 + (ent.stats.bulletPenetration || 0) * 0.08) * 0.72;

  room.bullets.push({
    id: 'b_' + (nextBulletId++),
    ownerId: ent.id,
    ownerType,
    x: bx,
    y: by,
    vx: cosA * bSpeed + (ent.vx || 0) * 0.12,
    vy: sinA * bSpeed + (ent.vy || 0) * 0.12,
    radius: 6.8 * gs,
    damage: bDamage,
    initialDamage: bDamage,
    penetration: bPen,
    pierceHits: 0,
    hitCooldowns: new Map(),
    life: rangeLife,
    maxLife: rangeLife,
    team: ent.team || null,
    color: ent.color
  });
}

function updateAuto3Turrets(room, ent, ownerType) {
  if (!ent || ent.tankClass !== 'auto_3') return;
  if (!Array.isArray(ent.auto3Angles)) ent.auto3Angles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
  if (!Array.isArray(ent.auto3Reloads)) ent.auto3Reloads = [0, 8, 16];
  if (!Array.isArray(ent.auto3Recoils)) ent.auto3Recoils = [0, 0, 0];
  if (!Array.isArray(ent.auto3RecoilVels)) ent.auto3RecoilVels = [0, 0, 0];

  const maxRange = 450;
  const maxSectorDev = 1.35;
  const turretBulletSpd = 3.45 * SPEED_MULT * (1 + (ent.stats.bulletSpeed || 0) * 0.036) * 1.12 * 1.02;

  for (let idx = 0; idx < 3; idx++) {
    if (ent.auto3Reloads[idx] > 0) {
      ent.auto3Reloads[idx] = Math.max(0, ent.auto3Reloads[idx] - STEP_SCALE);
    }

    const mountAngle = ent.angle + (idx * 2 * Math.PI) / 3;
    const curAngle = typeof ent.auto3Angles[idx] === 'number' ? ent.auto3Angles[idx] : mountAngle;
    if (ent.autoPassive === true) {
      const diff = normalizeAngle(mountAngle - curAngle);
      const turnStep = Math.sign(diff) * Math.min(Math.abs(diff), 0.12 * STEP_SCALE);
      ent.auto3Angles[idx] = normalizeAngle(curAngle + turnStep);
      continue;
    }

    const tx = ent.x + Math.cos(mountAngle) * (ent.radius * 0.88);
    const ty = ent.y + Math.sin(mountAngle) * (ent.radius * 0.88);

    let target = null;
    let bestEnemyDist = maxRange;

    for (const other of room.players.values()) {
      if (!other || !other.alive || other.hp <= 0 || other.id === ent.id) continue;
      const d = Math.hypot(other.x - tx, other.y - ty);
      if (d < bestEnemyDist) {
        const angToTarget = Math.atan2(other.y - ty, other.x - tx);
        if (Math.abs(normalizeAngle(angToTarget - mountAngle)) <= maxSectorDev) {
          bestEnemyDist = d;
          target = { x: other.x, y: other.y, vx: (other.vx || 0) + (other.recoilVx || 0), vy: (other.vy || 0) + (other.recoilVy || 0) };
        }
      }
    }

    for (let k = 0; k < room.bots.length; k++) {
      const bot = room.bots[k];
      if (!bot || bot.respawnTimer > 0 || bot.hp <= 0 || bot.id === ent.id) continue;
      const d = Math.hypot(bot.x - tx, bot.y - ty);
      if (d < bestEnemyDist) {
        const angToTarget = Math.atan2(bot.y - ty, bot.x - tx);
        if (Math.abs(normalizeAngle(angToTarget - mountAngle)) <= maxSectorDev) {
          bestEnemyDist = d;
          target = { x: bot.x, y: bot.y, vx: (bot.vx || 0) + (bot.recoilVx || 0), vy: (bot.vy || 0) + (bot.recoilVy || 0) };
        }
      }
    }

    if (!target) {
      let bestShapeDist = maxRange;
      for (let j = 0; j < room.shapes.length; j++) {
        const s = room.shapes[j];
        const d = Math.hypot(s.x - tx, s.y - ty);
        if (d < bestShapeDist) {
          const angToTarget = Math.atan2(s.y - ty, s.x - tx);
          if (Math.abs(normalizeAngle(angToTarget - mountAngle)) <= maxSectorDev) {
            bestShapeDist = d;
            target = { x: s.x, y: s.y, vx: s.vx || 0, vy: s.vy || 0 };
          }
        }
      }
    }

    if (target) {
      let desiredAngle = computeLeadAimAngle(tx, ty, target.x, target.y, target.vx, target.vy, turretBulletSpd);
      const dev = normalizeAngle(desiredAngle - mountAngle);
      if (Math.abs(dev) > maxSectorDev) {
        desiredAngle = normalizeAngle(mountAngle + Math.sign(dev) * maxSectorDev);
      }
      const diff = normalizeAngle(desiredAngle - curAngle);
      const turnRate = 0.22 * STEP_SCALE;
      const nextAngle = normalizeAngle(curAngle + Math.sign(diff) * Math.min(Math.abs(diff), Math.max(0.08, Math.abs(diff) * 0.45 + turnRate * 0.15)));
      ent.auto3Angles[idx] = nextAngle;

      if (ent.auto3Reloads[idx] <= 0 && Math.abs(diff) < 0.35) {
        spawnAuto3Bullet(room, ent, tx, ty, nextAngle, ownerType);
        kickArrayBarrel(ent, 'auto3Recoils', 'auto3RecoilVels', idx, 4.8, 2.4, 1.15);
        ent.auto3Reloads[idx] = Math.max(15, Math.round(42 * (1 - (ent.stats.reload || 0) * 0.045)));
      }
    } else {
      const diff = normalizeAngle(mountAngle - curAngle);
      const turnStep = Math.sign(diff) * Math.min(Math.abs(diff), 0.12 * STEP_SCALE);
      ent.auto3Angles[idx] = normalizeAngle(curAngle + turnStep);
    }
  }
}


function spawnHeavy3Bullet(room, ent, tx, ty, angle, ownerType) {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const gs = getGunScaleForPlayer(ent);
  const muzzleDist = 24 * gs;

  const bx = tx + cosA * muzzleDist;
  const by = ty + sinA * muzzleDist;

  const rangeLife = Math.max(4, Math.round(40 * 1.40 * STEP_SCALE));
  const bSpeed = 3.45 * SPEED_MULT * (1 + (ent.stats.bulletSpeed || 0) * 0.036) * 0.98 * 1.02;
  const shooterLvl = getLevelFromScore(ent.score);
  const levelDmgMult = 1 + Math.min(44, Math.max(0, shooterLvl - 1)) * 0.004;
  const bDamage = 15 * (1 + (ent.stats.bulletDamage || 0) * 0.05) * 1.32 * levelDmgMult;
  const bPen = (1 + (ent.stats.bulletPenetration || 0) * 0.08) * 1.28;

  room.bullets.push({
    id: 'b_' + (nextBulletId++),
    ownerId: ent.id,
    ownerType,
    x: bx,
    y: by,
    vx: cosA * bSpeed + (ent.vx || 0) * 0.12,
    vy: sinA * bSpeed + (ent.vy || 0) * 0.12,
    radius: 9.0 * gs,
    damage: bDamage,
    initialDamage: bDamage,
    penetration: bPen,
    pierceHits: 0,
    hitCooldowns: new Map(),
    life: rangeLife,
    maxLife: rangeLife,
    team: ent.team || null,
    color: ent.color
  });
}

function updateHeavy3Turrets(room, ent, ownerType) {
  if (!ent || ent.tankClass !== 'heavy_3') return;
  if (!Array.isArray(ent.heavy3Angles)) ent.heavy3Angles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
  if (!Array.isArray(ent.heavy3Reloads)) ent.heavy3Reloads = [0, 18, 36];
  if (!Array.isArray(ent.heavy3Recoils)) ent.heavy3Recoils = [0, 0, 0];
  if (!Array.isArray(ent.heavy3RecoilVels)) ent.heavy3RecoilVels = [0, 0, 0];

  const maxRange = 470;
  const maxSectorDev = 1.35;
  const turretBulletSpd = 3.45 * SPEED_MULT * (1 + (ent.stats.bulletSpeed || 0) * 0.036) * 0.98 * 1.02;

  for (let idx = 0; idx < 3; idx++) {
    if (ent.heavy3Reloads[idx] > 0) {
      ent.heavy3Reloads[idx] = Math.max(0, ent.heavy3Reloads[idx] - STEP_SCALE);
    }

    const mountAngle = ent.angle + (idx * 2 * Math.PI) / 3;
    const curAngle = typeof ent.heavy3Angles[idx] === 'number' ? ent.heavy3Angles[idx] : mountAngle;
    if (ent.autoPassive === true) {
      const diff = normalizeAngle(mountAngle - curAngle);
      const turnStep = Math.sign(diff) * Math.min(Math.abs(diff), 0.12 * STEP_SCALE);
      ent.heavy3Angles[idx] = normalizeAngle(curAngle + turnStep);
      continue;
    }

    const tx = ent.x + Math.cos(mountAngle) * (ent.radius * 0.88);
    const ty = ent.y + Math.sin(mountAngle) * (ent.radius * 0.88);

    let target = null;
    let bestEnemyDist = maxRange;

    for (const other of room.players.values()) {
      if (!other || !other.alive || other.hp <= 0 || other.id === ent.id) continue;
      const d = Math.hypot(other.x - tx, other.y - ty);
      if (d < bestEnemyDist) {
        const angToTarget = Math.atan2(other.y - ty, other.x - tx);
        if (Math.abs(normalizeAngle(angToTarget - mountAngle)) <= maxSectorDev) {
          bestEnemyDist = d;
          target = { x: other.x, y: other.y, vx: (other.vx || 0) + (other.recoilVx || 0), vy: (other.vy || 0) + (other.recoilVy || 0) };
        }
      }
    }

    for (let k = 0; k < room.bots.length; k++) {
      const bot = room.bots[k];
      if (!bot || bot.respawnTimer > 0 || bot.hp <= 0 || bot.id === ent.id) continue;
      const d = Math.hypot(bot.x - tx, bot.y - ty);
      if (d < bestEnemyDist) {
        const angToTarget = Math.atan2(bot.y - ty, bot.x - tx);
        if (Math.abs(normalizeAngle(angToTarget - mountAngle)) <= maxSectorDev) {
          bestEnemyDist = d;
          target = { x: bot.x, y: bot.y, vx: (bot.vx || 0) + (bot.recoilVx || 0), vy: (bot.vy || 0) + (bot.recoilVy || 0) };
        }
      }
    }

    if (!target) {
      let bestShapeDist = maxRange;
      for (let j = 0; j < room.shapes.length; j++) {
        const s = room.shapes[j];
        const d = Math.hypot(s.x - tx, s.y - ty);
        if (d < bestShapeDist) {
          const angToTarget = Math.atan2(s.y - ty, s.x - tx);
          if (Math.abs(normalizeAngle(angToTarget - mountAngle)) <= maxSectorDev) {
            bestShapeDist = d;
            target = { x: s.x, y: s.y, vx: s.vx || 0, vy: s.vy || 0 };
          }
        }
      }
    }

    if (target) {
      let desiredAngle = computeLeadAimAngle(tx, ty, target.x, target.y, target.vx, target.vy, turretBulletSpd);
      const dev = normalizeAngle(desiredAngle - mountAngle);
      if (Math.abs(dev) > maxSectorDev) {
        desiredAngle = normalizeAngle(mountAngle + Math.sign(dev) * maxSectorDev);
      }
      const diff = normalizeAngle(desiredAngle - curAngle);
      const turnRate = 0.22 * STEP_SCALE;
      const nextAngle = normalizeAngle(curAngle + Math.sign(diff) * Math.min(Math.abs(diff), Math.max(0.08, Math.abs(diff) * 0.45 + turnRate * 0.15)));
      ent.heavy3Angles[idx] = nextAngle;

      if (ent.heavy3Reloads[idx] <= 0 && Math.abs(diff) < 0.35) {
        spawnHeavy3Bullet(room, ent, tx, ty, nextAngle, ownerType);
        kickArrayBarrel(ent, 'heavy3Recoils', 'heavy3RecoilVels', idx, 5.2, 2.8, 1.3);
        ent.heavy3Reloads[idx] = Math.max(28, Math.round(76 * (1 - (ent.stats.reload || 0) * 0.045)));
      }
    } else {
      const diff = normalizeAngle(mountAngle - curAngle);
      const turnStep = Math.sign(diff) * Math.min(Math.abs(diff), 0.12 * STEP_SCALE);
      ent.heavy3Angles[idx] = normalizeAngle(curAngle + turnStep);
    }
  }
}

function updateAuto5Turrets(room, ent, ownerType) {
  if (!ent || ent.tankClass !== 'auto_5') return;
  if (!Array.isArray(ent.auto5Angles)) ent.auto5Angles = [0, 1, 2, 3, 4].map(i => (i * 2 * Math.PI) / 5);
  if (!Array.isArray(ent.auto5Reloads)) ent.auto5Reloads = [0, 8, 16, 24, 32];
  if (!Array.isArray(ent.auto5Recoils)) ent.auto5Recoils = [0, 0, 0, 0, 0];
  if (!Array.isArray(ent.auto5RecoilVels)) ent.auto5RecoilVels = [0, 0, 0, 0, 0];

  const maxRange = 450;
  const maxSectorDev = 1.25;
  const turretBulletSpd = 3.45 * SPEED_MULT * (1 + (ent.stats.bulletSpeed || 0) * 0.036) * 1.12 * 1.02;

  for (let idx = 0; idx < 5; idx++) {
    if (ent.auto5Reloads[idx] > 0) {
      ent.auto5Reloads[idx] = Math.max(0, ent.auto5Reloads[idx] - STEP_SCALE);
    }

    const mountAngle = ent.angle + (idx * 2 * Math.PI) / 5;
    const curAngle = typeof ent.auto5Angles[idx] === 'number' ? ent.auto5Angles[idx] : mountAngle;
    if (ent.autoPassive === true) {
      const diff = normalizeAngle(mountAngle - curAngle);
      const turnStep = Math.sign(diff) * Math.min(Math.abs(diff), 0.12 * STEP_SCALE);
      ent.auto5Angles[idx] = normalizeAngle(curAngle + turnStep);
      continue;
    }

    const tx = ent.x + Math.cos(mountAngle) * (ent.radius * 0.88);
    const ty = ent.y + Math.sin(mountAngle) * (ent.radius * 0.88);

    let target = null;
    let bestEnemyDist = maxRange;

    for (const other of room.players.values()) {
      if (!other || !other.alive || other.hp <= 0 || other.id === ent.id) continue;
      const d = Math.hypot(other.x - tx, other.y - ty);
      if (d < bestEnemyDist) {
        const angToTarget = Math.atan2(other.y - ty, other.x - tx);
        if (Math.abs(normalizeAngle(angToTarget - mountAngle)) <= maxSectorDev) {
          bestEnemyDist = d;
          target = { x: other.x, y: other.y, vx: (other.vx || 0) + (other.recoilVx || 0), vy: (other.vy || 0) + (other.recoilVy || 0) };
        }
      }
    }

    for (let k = 0; k < room.bots.length; k++) {
      const bot = room.bots[k];
      if (!bot || bot.respawnTimer > 0 || bot.hp <= 0 || bot.id === ent.id) continue;
      const d = Math.hypot(bot.x - tx, bot.y - ty);
      if (d < bestEnemyDist) {
        const angToTarget = Math.atan2(bot.y - ty, bot.x - tx);
        if (Math.abs(normalizeAngle(angToTarget - mountAngle)) <= maxSectorDev) {
          bestEnemyDist = d;
          target = { x: bot.x, y: bot.y, vx: (bot.vx || 0) + (bot.recoilVx || 0), vy: (bot.vy || 0) + (bot.recoilVy || 0) };
        }
      }
    }

    if (!target) {
      let bestShapeDist = maxRange;
      for (let j = 0; j < room.shapes.length; j++) {
        const s = room.shapes[j];
        const d = Math.hypot(s.x - tx, s.y - ty);
        if (d < bestShapeDist) {
          const angToTarget = Math.atan2(s.y - ty, s.x - tx);
          if (Math.abs(normalizeAngle(angToTarget - mountAngle)) <= maxSectorDev) {
            bestShapeDist = d;
            target = { x: s.x, y: s.y, vx: s.vx || 0, vy: s.vy || 0 };
          }
        }
      }
    }

    if (target) {
      let desiredAngle = computeLeadAimAngle(tx, ty, target.x, target.y, target.vx, target.vy, turretBulletSpd);
      const dev = normalizeAngle(desiredAngle - mountAngle);
      if (Math.abs(dev) > maxSectorDev) {
        desiredAngle = normalizeAngle(mountAngle + Math.sign(dev) * maxSectorDev);
      }
      const diff = normalizeAngle(desiredAngle - curAngle);
      const turnRate = 0.22 * STEP_SCALE;
      const nextAngle = normalizeAngle(curAngle + Math.sign(diff) * Math.min(Math.abs(diff), Math.max(0.08, Math.abs(diff) * 0.45 + turnRate * 0.15)));
      ent.auto5Angles[idx] = nextAngle;

      if (ent.auto5Reloads[idx] <= 0 && Math.abs(diff) < 0.35) {
        spawnAuto3Bullet(room, ent, tx, ty, nextAngle, ownerType);
        kickArrayBarrel(ent, 'auto5Recoils', 'auto5RecoilVels', idx, 4.8, 2.4, 1.15);
        ent.auto5Reloads[idx] = Math.max(15, Math.round(42 * (1 - (ent.stats.reload || 0) * 0.045)));
      }
    } else {
      const diff = normalizeAngle(mountAngle - curAngle);
      const turnStep = Math.sign(diff) * Math.min(Math.abs(diff), 0.12 * STEP_SCALE);
      ent.auto5Angles[idx] = normalizeAngle(curAngle + turnStep);
    }
  }
}


function spawnRearAutoBullet(room, ent, tx, ty, angle, ownerType) {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const gs = getGunScaleForPlayer(ent);
  const muzzleDist = 20 * gs;

  const bx = tx + cosA * muzzleDist;
  const by = ty + sinA * muzzleDist;

  const rangeLife = Math.max(4, Math.round(36 * 1.40 * STEP_SCALE));
  const bSpeed = 3.45 * SPEED_MULT * (1 + (ent.stats.bulletSpeed || 0) * 0.036) * 1.12 * 1.02;
  const shooterLvl = getLevelFromScore(ent.score);
  const levelDmgMult = 1 + Math.min(44, Math.max(0, shooterLvl - 1)) * 0.004;
  const bDamage = 15 * (1 + (ent.stats.bulletDamage || 0) * 0.05) * 0.46 * levelDmgMult;
  const bPen = (1 + (ent.stats.bulletPenetration || 0) * 0.08) * 0.70;

  room.bullets.push({
    id: 'b_' + (nextBulletId++),
    ownerId: ent.id,
    ownerType,
    x: bx,
    y: by,
    vx: cosA * bSpeed + (ent.vx || 0) * 0.12,
    vy: sinA * bSpeed + (ent.vy || 0) * 0.12,
    radius: 6.8 * gs,
    damage: bDamage,
    initialDamage: bDamage,
    penetration: bPen,
    pierceHits: 0,
    hitCooldowns: new Map(),
    life: rangeLife,
    maxLife: rangeLife,
    team: ent.team || null,
    color: ent.color
  });
}

function updateRearAutoTurrets(room, ent, ownerType) {
  if (!ent || (ent.tankClass !== 'warden' && ent.tankClass !== 'goliath' && ent.tankClass !== 'overwatch')) return;
  if (!Array.isArray(ent.rearAutoAngles)) ent.rearAutoAngles = [ent.angle + 2.45, ent.angle - 2.45];
  if (!Array.isArray(ent.rearAutoReloads)) ent.rearAutoReloads = [0, 14];
  if (!Array.isArray(ent.rearAutoRecoils)) ent.rearAutoRecoils = [0, 0];
  if (!Array.isArray(ent.rearAutoRecoilVels)) ent.rearAutoRecoilVels = [0, 0];

  const mountAngles = [ent.angle + 2.45, ent.angle - 2.45];
  const maxRange = 450;
  const maxSectorDev = 1.35;
  const turretBulletSpd = 3.45 * SPEED_MULT * (1 + (ent.stats.bulletSpeed || 0) * 0.036) * 1.12 * 1.02;

  for (let idx = 0; idx < 2; idx++) {
    if (ent.rearAutoReloads[idx] > 0) {
      ent.rearAutoReloads[idx] = Math.max(0, ent.rearAutoReloads[idx] - STEP_SCALE);
    }

    const mountAngle = mountAngles[idx];
    const curAngle = typeof ent.rearAutoAngles[idx] === 'number' ? ent.rearAutoAngles[idx] : mountAngle;
    if (ent.autoPassive === true) {
      const diff = normalizeAngle(mountAngle - curAngle);
      const turnStep = Math.sign(diff) * Math.min(Math.abs(diff), 0.12 * STEP_SCALE);
      ent.rearAutoAngles[idx] = normalizeAngle(curAngle + turnStep);
      continue;
    }

    const tx = ent.x + Math.cos(mountAngle) * (ent.radius * 0.88);
    const ty = ent.y + Math.sin(mountAngle) * (ent.radius * 0.88);

    let target = null;
    let bestEnemyDist = maxRange;

    for (const other of room.players.values()) {
      if (!other || !other.alive || other.hp <= 0 || other.id === ent.id) continue;
      const d = Math.hypot(other.x - tx, other.y - ty);
      if (d < bestEnemyDist) {
        const angToTarget = Math.atan2(other.y - ty, other.x - tx);
        if (Math.abs(normalizeAngle(angToTarget - mountAngle)) <= maxSectorDev) {
          bestEnemyDist = d;
          target = { x: other.x, y: other.y, vx: (other.vx || 0) + (other.recoilVx || 0), vy: (other.vy || 0) + (other.recoilVy || 0) };
        }
      }
    }

    for (let k = 0; k < room.bots.length; k++) {
      const bot = room.bots[k];
      if (!bot || bot.respawnTimer > 0 || bot.hp <= 0 || bot.id === ent.id) continue;
      const d = Math.hypot(bot.x - tx, bot.y - ty);
      if (d < bestEnemyDist) {
        const angToTarget = Math.atan2(bot.y - ty, bot.x - tx);
        if (Math.abs(normalizeAngle(angToTarget - mountAngle)) <= maxSectorDev) {
          bestEnemyDist = d;
          target = { x: bot.x, y: bot.y, vx: (bot.vx || 0) + (bot.recoilVx || 0), vy: (bot.vy || 0) + (bot.recoilVy || 0) };
        }
      }
    }

    if (!target) {
      let bestShapeDist = maxRange;
      for (let j = 0; j < room.shapes.length; j++) {
        const s = room.shapes[j];
        const d = Math.hypot(s.x - tx, s.y - ty);
        if (d < bestShapeDist) {
          const angToTarget = Math.atan2(s.y - ty, s.x - tx);
          if (Math.abs(normalizeAngle(angToTarget - mountAngle)) <= maxSectorDev) {
            bestShapeDist = d;
            target = { x: s.x, y: s.y, vx: s.vx || 0, vy: s.vy || 0 };
          }
        }
      }
    }

    if (target) {
      let desiredAngle = computeLeadAimAngle(tx, ty, target.x, target.y, target.vx, target.vy, turretBulletSpd);
      const dev = normalizeAngle(desiredAngle - mountAngle);
      if (Math.abs(dev) > maxSectorDev) {
        desiredAngle = normalizeAngle(mountAngle + Math.sign(dev) * maxSectorDev);
      }
      const diff = normalizeAngle(desiredAngle - curAngle);
      const turnRate = 0.22 * STEP_SCALE;
      const nextAngle = normalizeAngle(curAngle + Math.sign(diff) * Math.min(Math.abs(diff), Math.max(0.08, Math.abs(diff) * 0.45 + turnRate * 0.15)));
      ent.rearAutoAngles[idx] = nextAngle;

      if (ent.rearAutoReloads[idx] <= 0 && Math.abs(diff) < 0.35) {
        spawnRearAutoBullet(room, ent, tx, ty, nextAngle, ownerType);
        kickArrayBarrel(ent, 'rearAutoRecoils', 'rearAutoRecoilVels', idx, 4.8, 2.4, 1.15);
        ent.rearAutoReloads[idx] = Math.max(15, Math.round(44 * (1 - (ent.stats.reload || 0) * 0.045)));
      }
    } else {
      const diff = normalizeAngle(mountAngle - curAngle);
      const turnStep = Math.sign(diff) * Math.min(Math.abs(diff), 0.12 * STEP_SCALE);
      ent.rearAutoAngles[idx] = normalizeAngle(curAngle + turnStep);
    }
  }
}

function replaceDestroyedShape(room, ws, destroyedShape, fallbackOwnerId = null, fallbackOwnerType = null) {
  awardServerShapeScoreByDamage(room, destroyedShape, fallbackOwnerId, fallbackOwnerType);
  if (destroyedShape && destroyedShape.sides === 4 && destroyedShape.is3d === true && Math.random() < 0.01) {
    const penta = createShapeForWorld(ws, 5, true, room);
    penta.x = destroyedShape.x;
    penta.y = destroyedShape.y;
    penta.radius = 54;
    penta.hp = 275000;
    penta.maxHp = 275000;
    penta.score = 755000;
    penta.mass = 150;
    penta.color = '#768dfc';
    broadcastRoomEvent(room, { type: 'cube_penta3d_spawn', xp: 755000 });
    return penta;
  }
  return createShapeForWorld(ws, null, false, room);
}

function stepRoomPhysics(room) {
  updateRoomWorldSizeAndShapes(room);
  const ws = room.worldSize;
  const isCustom = room.type === 'custom';
  const isTdm = room.type === '2tdm';

  for (const p of room.players.values()) {
    if (!p.alive) continue;

    if (isCustom) {
      p.upgradePoints = 0;
    } else {
      const lvl = getLevelFromScore(p.score);
      if (lvl > p.lastEarnedLevel) {
        p.upgradePoints += (lvl - p.lastEarnedLevel);
        p.lastEarnedLevel = lvl;
      }
    }

    const lvl = getLevelFromScore(p.score);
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
    applySoftBoundaryInWorld(p, ws);

    if (p.reload > 0) p.reload = Math.max(0, p.reload - STEP_SCALE);
    if (p.tankClass === 'director') {
      const usedOrbitIndices = new Set();
      let activePlayerDrones = 0;
      for (let bi = 0; bi < room.bullets.length; bi++) {
        const bl = room.bullets[bi];
        if (bl.isPlayerDrone === true && bl.ownerId === p.id) {
          activePlayerDrones++;
          if (typeof bl.orbitIndex === 'number') usedOrbitIndices.add(bl.orbitIndex);
        }
      }
      if (activePlayerDrones < 4 && p.reload <= 0) {
        let orbitIndex = 0;
        while (usedOrbitIndices.has(orbitIndex) && orbitIndex < 4) orbitIndex++;
        const gs = getGunScaleForPlayer(p);
        const muzzleDist = 34 * gs;
        const cosA = Math.cos(p.angle);
        const sinA = Math.sin(p.angle);
        const bx = p.x + cosA * muzzleDist;
        const by = p.y + sinA * muzzleDist;
        const launchSpd = 14.5;
        const dmg = 5.5 * (1 + (p.stats.bulletDamage || 0) * 0.05);
        const pen = 0.85 * (1 + (p.stats.bulletPenetration || 0) * 0.08);
        const droneHp = 32 * (1 + (p.stats.bulletPenetration || 0) * 0.14);
        room.bullets.push({
          id: 'b_' + (nextBulletId++),
          ownerId: p.id,
          ownerType: 'player',
          isDrone: true,
          isPlayerDrone: true,
          orbitIndex,
          ejectTicks: 9,
          x: bx,
          y: by,
          vx: Math.cos(p.angle) * launchSpd + p.vx * 0.25,
          vy: Math.sin(p.angle) * launchSpd + p.vy * 0.25,
          radius: 11.5 * gs,
          damage: dmg,
          initialDamage: dmg,
          penetration: pen,
          droneHp,
          maxDroneHp: droneHp,
          pierceHits: 0,
          hitCooldowns: new Map(),
          life: 999999,
          maxLife: 999999,
          team: p.team || 0,
          color: p.color
        });
        kickBarrel(p, 'recoilOffset', 'recoilVel', 5.5, 3.2, 1.4);
        p.recoilVx -= Math.cos(p.angle) * 0.75;
        p.recoilVy -= Math.sin(p.angle) * 0.75;
        p.reload = Math.max(48, Math.round(125 * (1 - (p.stats.reload || 0) * 0.045)));
      }
    } else if (p.tankClass === 'overseer') {
      const usedOrbitIndices = new Set();
      let activePlayerDrones = 0;
      for (let bi = 0; bi < room.bullets.length; bi++) {
        const bl = room.bullets[bi];
        if (bl.isPlayerDrone === true && bl.ownerId === p.id) {
          activePlayerDrones++;
          if (typeof bl.orbitIndex === 'number') usedOrbitIndices.add(bl.orbitIndex);
        }
      }
      if (activePlayerDrones < 8 && p.reload <= 0) {
        let orbitIndex = 0;
        while (usedOrbitIndices.has(orbitIndex) && orbitIndex < 8) orbitIndex++;
        const spawnerToggle = p.droneSpawnerToggle === 0 ? 0 : 1;
        const spawnerAngle = p.angle + (spawnerToggle === 0 ? Math.PI / 2 : -Math.PI / 2);
        p.droneSpawnerToggle = 1 - spawnerToggle;
        if (spawnerToggle === 0) {
          kickBarrel(p, 'droneRecoilA', 'droneRecoilAVel', 5.2, 3.0, 1.35);
        } else {
          kickBarrel(p, 'droneRecoilB', 'droneRecoilBVel', 5.2, 3.0, 1.35);
        }
        const gs = getGunScaleForPlayer(p);
        const muzzleDist = 34 * gs;
        const cosS = Math.cos(spawnerAngle);
        const sinS = Math.sin(spawnerAngle);
        const bx = p.x + cosS * muzzleDist;
        const by = p.y + sinS * muzzleDist;
        const launchSpd = 13.5;
        const dmg = 5.5 * (1 + (p.stats.bulletDamage || 0) * 0.05);
        const pen = 0.85 * (1 + (p.stats.bulletPenetration || 0) * 0.08);
        const droneHp = 32 * (1 + (p.stats.bulletPenetration || 0) * 0.14);
        room.bullets.push({
          id: 'b_' + (nextBulletId++),
          ownerId: p.id,
          ownerType: 'player',
          isDrone: true,
          isPlayerDrone: true,
          orbitIndex,
          ejectTicks: 9,
          x: bx,
          y: by,
          vx: cosS * launchSpd + p.vx * 0.25,
          vy: sinS * launchSpd + p.vy * 0.25,
          radius: 11.5 * gs,
          damage: dmg,
          initialDamage: dmg,
          penetration: pen,
          droneHp,
          maxDroneHp: droneHp,
          pierceHits: 0,
          hitCooldowns: new Map(),
          life: 999999,
          maxLife: 999999,
          team: p.team || 0,
          color: p.color
        });
        p.recoilVx -= cosS * 0.55;
        p.recoilVy -= sinS * 0.55;
        p.reload = Math.max(38, Math.round(98 * (1 - (p.stats.reload || 0) * 0.045)));
      }
    } else if (p.tankClass === 'overguard') {
      if (p.overguardDroneReload > 0) p.overguardDroneReload = Math.max(0, p.overguardDroneReload - STEP_SCALE);
      const usedOrbitIndices = new Set();
      let activePlayerDrones = 0;
      for (let bi = 0; bi < room.bullets.length; bi++) {
        const bl = room.bullets[bi];
        if (bl.isPlayerDrone === true && bl.ownerId === p.id) {
          activePlayerDrones++;
          if (typeof bl.orbitIndex === 'number') usedOrbitIndices.add(bl.orbitIndex);
        }
      }
      if (activePlayerDrones < 6 && (p.overguardDroneReload || 0) <= 0) {
        let orbitIndex = 0;
        while (usedOrbitIndices.has(orbitIndex) && orbitIndex < 6) orbitIndex++;
        const spawnerToggle = p.droneSpawnerToggle === 0 ? 0 : 1;
        const spawnerAngle = p.angle + (spawnerToggle === 0 ? 2.48 : -2.48);
        p.droneSpawnerToggle = 1 - spawnerToggle;
        if (spawnerToggle === 0) {
          kickBarrel(p, 'droneRecoilA', 'droneRecoilAVel', 5.2, 2.8, 1.25);
        } else {
          kickBarrel(p, 'droneRecoilB', 'droneRecoilBVel', 5.2, 2.8, 1.25);
        }
        const gs = getGunScaleForPlayer(p);
        const muzzleDist = 30 * gs;
        const cosS = Math.cos(spawnerAngle);
        const sinS = Math.sin(spawnerAngle);
        const bx = p.x + cosS * muzzleDist;
        const by = p.y + sinS * muzzleDist;
        const launchSpd = 12.0;
        const dmg = 4.4 * (1 + (p.stats.bulletDamage || 0) * 0.05);
        const pen = 0.85 * (1 + (p.stats.bulletPenetration || 0) * 0.08);
        const droneHp = 25 * (1 + (p.stats.bulletPenetration || 0) * 0.14);
        room.bullets.push({
          id: 'b_' + (nextBulletId++),
          ownerId: p.id,
          ownerType: 'player',
          isDrone: true,
          isPlayerDrone: true,
          isOverguardDrone: true,
          orbitIndex,
          ejectTicks: 8,
          x: bx,
          y: by,
          vx: cosS * launchSpd + p.vx * 0.25,
          vy: sinS * launchSpd + p.vy * 0.25,
          radius: 9.8 * gs,
          damage: dmg,
          initialDamage: dmg,
          penetration: pen,
          droneHp,
          maxDroneHp: droneHp,
          pierceHits: 0,
          hitCooldowns: new Map(),
          life: 999999,
          maxLife: 999999,
          team: p.team || 0,
          color: p.color
        });
        p.recoilVx -= cosS * 0.45;
        p.recoilVy -= sinS * 0.45;
        p.overguardDroneReload = Math.max(46, Math.round(115 * (1 - (p.stats.reload || 0) * 0.045)));
      }
      if (p.input.shooting && p.reload <= 0) {
        firePlayerClass(room, p);
      }
    } else if (p.input.shooting && p.reload <= 0) {
      firePlayerClass(room, p);
    }
    processPlayerDelayedShots(room, p);
    updateAutoTurret(room, p, 'player');
    updateAuto3Turrets(room, p, 'player');
    updateHeavy3Turrets(room, p, 'player');
    updateAuto5Turrets(room, p, 'player');
    updateRearAutoTurrets(room, p, 'player');
    updatePlayerBarrelSprings(p);

    let inOwnBase = false;
    if (isTdm && p.team) {
      if (p.team === 'red' && p.x - p.radius < TDM_BASE_WIDTH) {
        p.x = TDM_BASE_WIDTH + p.radius;
        if (p.vx < 0) p.vx = 0;
        if (p.recoilVx < 0) p.recoilVx = 0;
      } else if (p.team === 'blue' && p.x + p.radius > ws - TDM_BASE_WIDTH) {
        p.x = ws - TDM_BASE_WIDTH - p.radius;
        if (p.vx > 0) p.vx = 0;
        if (p.recoilVx > 0) p.recoilVx = 0;
      }
      const inBlueBase = p.x <= TDM_BASE_WIDTH;
      const inRedBase = p.x >= ws - TDM_BASE_WIDTH;
      if ((p.team === 'blue' && inBlueBase) || (p.team === 'red' && inRedBase)) {
        inOwnBase = true;
      }
    }

    if (p.hp < p.maxHp) {
      const baseRegenMult = inOwnBase ? 3.5 : 1.0;
      const regen = 0.04 * STEP_SCALE * (1 + (p.stats.healthRegen || 0) * 0.15) * baseRegenMult;
      p.hp = Math.min(p.maxHp, p.hp + regen);
    }
  }

  for (let i = 0; i < room.bots.length; i++) {
    const bot = room.bots[i];
    updateBotProgression(bot);

    if (bot.shapeDamageCooldowns) {
      for (const [sId, cd] of bot.shapeDamageCooldowns.entries()) {
        if (cd <= STEP_SCALE) bot.shapeDamageCooldowns.delete(sId);
        else bot.shapeDamageCooldowns.set(sId, cd - STEP_SCALE);
      }
    }

    if (bot.respawnTimer > 0) {
      bot.respawnTimer = Math.max(0, bot.respawnTimer - STEP_SCALE);
      if (bot.respawnTimer <= 0) {
        const spawn = (isTdm && bot.team) ? findTdmBaseSpawnPoint(room, bot.team, 26) : findSafeSpawnPointInRoom(room, 26);
        bot.x = spawn.x;
        bot.y = spawn.y;
        bot.vx = 0; bot.vy = 0; bot.recoilVx = 0; bot.recoilVy = 0;
        bot.score = Math.floor(bot.score * 0.25);
        const respawnLvl = getLevelFromScore(bot.score);
        bot.lastEarnedLevel = 1;
        bot.upgradePoints = Math.max(0, respawnLvl - 1);
        for (const k of Object.keys(bot.stats)) bot.stats[k] = 0;
        bot.tankClass = 'tank';
        bot.name = pickUniqueBotNick(room);
        bot.evolutionPath = pickRandomBotEvolutionPath();
        bot.preferredClass = bot.evolutionPath[15] || bot.preferredClass;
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

    let targetEnemy = null;
    let bestEnemyDist = bot.tankClass === 'deadeye' || bot.tankClass === 'longshot' ? 660 : 540;

    for (const p of room.players.values()) {
      if (!p.alive || p.hp <= 0) continue;
      if (isTdm && bot.team && p.team === bot.team) continue;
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

    for (let k = 0; k < room.bots.length; k++) {
      if (k === i) continue;
      const otherBot = room.bots[k];
      if (!otherBot || otherBot.respawnTimer > 0 || otherBot.hp <= 0) continue;
      if (isTdm && bot.team && otherBot.team === bot.team) continue;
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

    let bestShape = null;
    let bestShapeScore = Infinity;
    for (const s of room.shapes) {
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
    const { steerX, steerY, dangerBrake } = computeBotSteering(room, bot, targetEnemy, bestShape, lowHp);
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
    applySoftBoundaryInWorld(bot, ws);

    let desiredAngle = bot.wanderAngle;
    let wantsFire = false;
    const bulletSpd = getBotBulletSpeed(bot);
    const cls = bot.tankClass || 'tank';

    if (lowHp) {
      const escapeAngle = Math.hypot(steerX, steerY) > 0.05
        ? Math.atan2(steerY, steerX)
        : (targetEnemy ? Math.atan2(bot.y - targetEnemy.y, bot.x - targetEnemy.x) : bot.wanderAngle);

      if (cls === 'jet' || cls === 'rocket' || cls === 'wing' || cls === 'rammer' || cls === 'dart' || cls === 'viper' || cls === 'hornet') {
        desiredAngle = escapeAngle;
      } else {
        desiredAngle = normalizeAngle(escapeAngle + Math.PI);
      }
      wantsFire = true;
    } else if (targetEnemy) {
      desiredAngle = computeLeadAimAngle(bot.x, bot.y, targetEnemy.x, targetEnemy.y, targetEnemy.vx, targetEnemy.vy, bulletSpd);
      const maxFireDist = (cls === 'deadeye' || cls === 'longshot' || cls === 'dart') ? 520 : ((cls === 'sniper' || cls === 'repeater' || cls === 'viper') ? 440 : 340);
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
      firePlayerClass(room, bot, 'bot');
      bot.angle = savedAngle;
    }
    processPlayerDelayedShots(room, bot, 'bot');
    updateAutoTurret(room, bot, 'bot');
    updateAuto3Turrets(room, bot, 'bot');
    updateHeavy3Turrets(room, bot, 'bot');
    updateAuto5Turrets(room, bot, 'bot');
    updateRearAutoTurrets(room, bot, 'bot');
    updatePlayerBarrelSprings(bot);

    let botInOwnBase = false;
    if (isTdm && bot.team) {
      if (bot.team === 'red' && bot.x - bot.radius < TDM_BASE_WIDTH) {
        bot.x = TDM_BASE_WIDTH + bot.radius;
        if (bot.vx < 0) bot.vx = 0;
        if (bot.recoilVx < 0) bot.recoilVx = 0;
      } else if (bot.team === 'blue' && bot.x + bot.radius > ws - TDM_BASE_WIDTH) {
        bot.x = ws - TDM_BASE_WIDTH - bot.radius;
        if (bot.vx > 0) bot.vx = 0;
        if (bot.recoilVx > 0) bot.recoilVx = 0;
      }
      const inBlueBase = bot.x <= TDM_BASE_WIDTH;
      const inRedBase = bot.x >= ws - TDM_BASE_WIDTH;
      if ((bot.team === 'blue' && inBlueBase) || (bot.team === 'red' && inRedBase)) {
        botInOwnBase = true;
      }
    }

    if (bot.hp < bot.maxHp) {
      const baseRegenMult = botInOwnBase ? 3.5 : 1.0;
      const regen = 0.035 * STEP_SCALE * (1 + (bot.stats.healthRegen || 0) * 0.15) * baseRegenMult;
      bot.hp = Math.min(bot.maxHp, bot.hp + regen);
    }
  }

  for (let i = 0; i < room.bots.length; i++) {
    const a = room.bots[i];
    if (a.respawnTimer > 0 || a.hp <= 0) continue;
    for (let j = i + 1; j < room.bots.length; j++) {
      const b = room.bots[j];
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
        if (!(isTdm && a.team && a.team === b.team)) {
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
  }

  for (let i = 0; i < room.shapes.length; i++) {
    const a = room.shapes[i];
    for (let j = i + 1; j < room.shapes.length; j++) {
      const b = room.shapes[j];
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

  for (const s of room.shapes) {
    stepServerShapeEvolution(s);
    s.x += s.vx;
    s.y += s.vy;
    const drag = Math.pow(Math.max(0.84, 0.965 - s.mass * 0.0008), STEP_SCALE);
    s.vx *= drag;
    s.vy *= drag;
    s.angle += s.rotSpeed;
    if (s.x < s.radius) { s.x = s.radius; s.vx *= -1; }
    if (s.x > ws - s.radius) { s.x = ws - s.radius; s.vx *= -1; }
    if (s.y < s.radius) { s.y = s.radius; s.vy *= -1; }
    if (s.y > ws - s.radius) { s.y = ws - s.radius; s.vy *= -1; }
  }

  for (let i = 0; i < room.bots.length; i++) {
    const bot = room.bots[i];
    if (bot.respawnTimer > 0 || bot.hp <= 0) continue;
    const botBodyMult = 1 + (bot.stats.bodyDamage || 0) * 0.14;

    for (let j = room.shapes.length - 1; j >= 0; j--) {
      const s = room.shapes[j];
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

        const canPulse = !bot.shapeDamageCooldowns || !bot.shapeDamageCooldowns.has(s.id);
        if (canPulse) {
          const pulseTicks = randInt(6, 24);
          if (bot.shapeDamageCooldowns) bot.shapeDamageCooldowns.set(s.id, pulseTicks);

          const pulseScale = pulseTicks * 0.62;
          const botRamDmg = 0.58 * botBodyMult * ramPower * pulseScale;
          recordServerShapeDamage(s, bot.id, botRamDmg);
          s.hp -= botRamDmg;

          const rawShapeHit = (0.035 + Math.min(0.42, Math.pow(s.mass, 0.45) * 0.025)) * (0.75 + 0.25 * ramPower) * pulseScale;
          bot.hp -= rawShapeHit / Math.max(1, botBodyMult * 0.65);

          if (s.hp <= 0) {
            room.shapes[j] = replaceDestroyedShape(room, ws, s, bot.id, 'bot');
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
    applySoftBoundaryInWorld(bot, ws);
  }

  for (const p of room.players.values()) {
    if (!p.alive || p.hp <= 0) continue;
    const bodyDmgMult = 1 + (p.stats.bodyDamage || 0) * 0.14;

    if (!p.shapeDamageCooldowns) p.shapeDamageCooldowns = new Map();
    for (const [sId, cd] of p.shapeDamageCooldowns.entries()) {
      if (cd <= STEP_SCALE) p.shapeDamageCooldowns.delete(sId);
      else p.shapeDamageCooldowns.set(sId, cd - STEP_SCALE);
    }

    for (let j = room.shapes.length - 1; j >= 0; j--) {
      const s = room.shapes[j];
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

        if (!p.shapeDamageCooldowns.has(s.id)) {
          const pulseTicks = randInt(6, 24);
          p.shapeDamageCooldowns.set(s.id, pulseTicks);

          const pulseScale = pulseTicks * 0.62;
          const spdBonus = 0.85 + Math.min(1.1, Math.hypot(p.vx + p.recoilVx, p.vy + p.recoilVy) * 0.5);
          const ramDmg = 0.55 * bodyDmgMult * spdBonus * pulseScale;
          recordServerShapeDamage(s, p.id, ramDmg);
          s.hp -= ramDmg;

          const rawShapeHit = (0.035 + Math.min(0.42, Math.pow(s.mass, 0.45) * 0.025)) * pulseScale;
          if (p.isDev === true && p.devGodMode === true) {
            p.hp = p.maxHp;
          } else {
            p.hp -= rawShapeHit / Math.max(1, bodyDmgMult * 0.65);
          }

          if (s.hp <= 0) {
            room.shapes[j] = replaceDestroyedShape(room, ws, s, p.id, 'player');
          }
          if (!(p.isDev === true && p.devGodMode === true) && p.hp <= 0) {
            absorbServerTankXpIntoShape(s, p.score);
            killPlayerInRoom(room, p);
            break;
          }
        }
      }
    }
    if (!p.alive) continue;

    for (const bot of room.bots) {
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

        if (isTdm && p.team && p.team === bot.team) continue;

        const botBodyMult = 1 + (bot.stats.bodyDamage || 0) * 0.14;
        const spdBonus = 0.85 + Math.min(1.1, Math.hypot(p.vx + p.recoilVx, p.vy + p.recoilVy) * 0.5);
        bot.hp -= 0.72 * bodyDmgMult * spdBonus * STEP_SCALE;
        bot.aggroTargetId = p.id;
        bot.aggroTimer = Math.round(210 * STEP_SCALE);
        if (p.isDev === true && p.devGodMode === true) {
          p.hp = p.maxHp;
        } else {
          p.hp -= ((0.22 * botBodyMult) / Math.max(1, bodyDmgMult * 0.65)) * STEP_SCALE;
        }

        if (bot.hp <= 0) {
          p.score += Math.max(150, Math.round(bot.score * 0.35));
          bot.respawnTimer = Math.round(240 * STEP_SCALE);
        }
        if (!(p.isDev === true && p.devGodMode === true) && p.hp <= 0) {
          killPlayerInRoom(room, p);
          break;
        }
      }
    }
    if (!p.alive) continue;

    for (const other of room.players.values()) {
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

        if (isTdm && p.team && p.team === other.team) continue;

        const otherBodyMult = 1 + (other.stats.bodyDamage || 0) * 0.14;
        if (other.isDev === true && other.devGodMode === true) {
          other.hp = other.maxHp;
        } else {
          other.hp -= 0.65 * bodyDmgMult * STEP_SCALE;
        }
        if (p.isDev === true && p.devGodMode === true) {
          p.hp = p.maxHp;
        } else {
          p.hp -= 0.65 * otherBodyMult * STEP_SCALE;
        }

        if (!(other.isDev === true && other.devGodMode === true) && other.hp <= 0) {
          p.score += Math.max(200, Math.round(other.score * 0.4));
          killPlayerInRoom(room, other);
        }
        if (!(p.isDev === true && p.devGodMode === true) && p.hp <= 0) {
          other.score += Math.max(200, Math.round(p.score * 0.4));
          killPlayerInRoom(room, p);
          break;
        }
      }
    }
  }

  if (isTdm) {
    if (!room.baseDroneCooldown) room.baseDroneCooldown = { blue: 0, red: 0 };
    for (const team of ['blue', 'red']) {
      if (room.baseDroneCooldown[team] > 0) {
        room.baseDroneCooldown[team] = Math.max(0, room.baseDroneCooldown[team] - STEP_SCALE);
        continue;
      }
      const isBlue = team === 'blue';
      const baseBorderX = isBlue ? TDM_BASE_WIDTH : ws - TDM_BASE_WIDTH;
      let targetObj = null;

      // Цель №1 (приоритет): вражеский игрок или бот противоположной команды в пределах 920 px от границы базы
      let bestDist = 920;
      for (const p of room.players.values()) {
        if (!p.alive || p.hp <= 0) continue;
        if (p.team === team) continue;
        const distFromBorder = isBlue ? (p.x - baseBorderX) : (baseBorderX - p.x);
        if (distFromBorder <= 920 && Math.abs(distFromBorder) < bestDist) {
          bestDist = Math.abs(distFromBorder);
          targetObj = p;
        }
      }
      if (!targetObj) {
        for (let k = 0; k < room.bots.length; k++) {
          const ob = room.bots[k];
          if (!ob || ob.respawnTimer > 0 || ob.hp <= 0) continue;
          if (ob.team === team) continue;
          const distFromBorder = isBlue ? (ob.x - baseBorderX) : (baseBorderX - ob.x);
          if (distFromBorder <= 920 && Math.abs(distFromBorder) < bestDist) {
            bestDist = Math.abs(distFromBorder);
            targetObj = ob;
          }
        }
      }

      // Цель №2 (очистка базы): любая фигура внутри базы или вплотную к ней
      if (!targetObj) {
        for (let si = 0; si < room.shapes.length; si++) {
          const s = room.shapes[si];
          const inBase = isBlue ? (s.x <= TDM_BASE_WIDTH + 90) : (s.x >= ws - TDM_BASE_WIDTH - 90);
          if (inBase) {
            targetObj = s;
            break;
          }
        }
      }

      if (targetObj) {
        let activeCount = 0;
        for (let bi = 0; bi < room.bullets.length; bi++) {
          const bl = room.bullets[bi];
          if (bl.isDrone && bl.team === team) activeCount++;
        }
        if (activeCount < 4) {
          const spawnCount = Math.min(4 - activeCount, Math.random() < 0.5 ? 1 : 2);
          const droneColor = getTeamColor(team);
          for (let dIdx = 0; dIdx < spawnCount; dIdx++) {
            const spawnX = team === 'blue'
              ? 60 + Math.random() * (TDM_BASE_WIDTH - 120)
              : (ws - TDM_BASE_WIDTH + 60) + Math.random() * (TDM_BASE_WIDTH - 120);
            const spawnY = 100 + Math.random() * (ws - 200);
            room.bullets.push({
              id: 'b_' + (nextBulletId++),
              ownerId: 'base_' + team,
              ownerType: 'base',
              isDrone: true,
              homeX: spawnX,
              homeY: spawnY,
              x: spawnX,
              y: spawnY,
              vx: isBlue ? 3.5 : -3.5,
              vy: (Math.random() - 0.5) * 1.5,
              radius: 10.5,
              damage: 8.5,
              initialDamage: 8.5,
              penetration: 1.15,
              pierceHits: 0,
              hitCooldowns: new Map(),
              life: 320,
              maxLife: 320,
              team,
              color: droneColor
            });
          }
        }
      }
      room.baseDroneCooldown[team] = 40;
    }
  }

  for (let i = room.bullets.length - 1; i >= 0; i--) {
    const b = room.bullets[i];
    if (b.isPlayerDrone === true) {
      const owner = room.players.get(b.ownerId);
      if (!owner || !owner.alive || owner.hp <= 0 || (owner.tankClass !== 'director' && owner.tankClass !== 'overseer' && owner.tankClass !== 'overguard')) {
        room.bullets.splice(i, 1);
        continue;
      }
      const droneSpeed = 3.2 * SPEED_MULT * (1 + (owner.stats.bulletSpeed || 0) * 0.04);
      let desiredVx = 0;
      let desiredVy = 0;
      const aimX = Number.isFinite(owner.input.aimX) ? owner.input.aimX : (owner.x + Math.cos(owner.angle) * 240);
      const aimY = Number.isFinite(owner.input.aimY) ? owner.input.aimY : (owner.y + Math.sin(owner.angle) * 240);

      if (owner.tankClass === 'overguard') {
        let target = null;
        if (owner.autoPassive !== true) {
          let bestDist = 430;
          for (const other of room.players.values()) {
            if (!other || !other.alive || other.hp <= 0 || other.id === owner.id) continue;
            if (isTdm && owner.team && other.team === owner.team) continue;
            const d = Math.hypot(other.x - owner.x, other.y - owner.y);
            if (d < bestDist) {
              bestDist = d;
              target = other;
            }
          }
          for (let k = 0; k < room.bots.length; k++) {
            const bot = room.bots[k];
            if (!bot || bot.respawnTimer > 0 || bot.hp <= 0) continue;
            if (isTdm && owner.team && bot.team === owner.team) continue;
            const d = Math.hypot(bot.x - owner.x, bot.y - owner.y);
            if (d < bestDist) {
              bestDist = d;
              target = bot;
            }
          }
          if (!target) {
            for (let si = 0; si < room.shapes.length; si++) {
              const s = room.shapes[si];
              const d = Math.hypot(s.x - owner.x, s.y - owner.y);
              if (d < bestDist) {
                bestDist = d;
                target = s;
              }
            }
          }
        }
        if (owner.input.shooting && !target) {
          const dx = aimX - b.x;
          const dy = aimY - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 6) {
            desiredVx = (dx / dist) * droneSpeed;
            desiredVy = (dy / dist) * droneSpeed;
          }
        } else if (target) {
          const dx = target.x - b.x;
          const dy = target.y - b.y;
          const dist = Math.hypot(dx, dy) || 1;
          desiredVx = (dx / dist) * droneSpeed;
          desiredVy = (dy / dist) * droneSpeed;
        } else if (owner.input.shooting) {
          const dx = aimX - b.x;
          const dy = aimY - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 6) {
            desiredVx = (dx / dist) * droneSpeed;
            desiredVy = (dy / dist) * droneSpeed;
          }
        } else {
          const orbitAngle = serverTickCounter * 0.08 + (b.orbitIndex || 0) * ((2 * Math.PI) / 6);
          const orbitX = owner.x + Math.cos(orbitAngle) * 85;
          const orbitY = owner.y + Math.sin(orbitAngle) * 85;
          const dx = orbitX - b.x;
          const dy = orbitY - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 4) {
            const speedScale = Math.min(1, dist / 45);
            desiredVx = (dx / dist) * droneSpeed * speedScale;
            desiredVy = (dy / dist) * droneSpeed * speedScale;
          }
        }
      } else if (owner.input.shooting) {
        const dx = aimX - b.x;
        const dy = aimY - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 6) {
          desiredVx = (dx / dist) * droneSpeed;
          desiredVy = (dy / dist) * droneSpeed;
        }
      } else if (owner.input.repel) {
        const dx = b.x - aimX;
        const dy = b.y - aimY;
        const dist = Math.hypot(dx, dy) || 1;
        desiredVx = (dx / dist) * droneSpeed;
        desiredVy = (dy / dist) * droneSpeed;
      } else {
        let target = null;
        if (owner.autoPassive !== true) {
          let bestDist = 380;
          for (const other of room.players.values()) {
            if (!other || !other.alive || other.hp <= 0 || other.id === owner.id) continue;
            if (isTdm && owner.team && other.team === owner.team) continue;
            const d = Math.hypot(other.x - owner.x, other.y - owner.y);
            if (d < bestDist) {
              bestDist = d;
              target = other;
            }
          }
          for (let k = 0; k < room.bots.length; k++) {
            const bot = room.bots[k];
            if (!bot || bot.respawnTimer > 0 || bot.hp <= 0) continue;
            if (isTdm && owner.team && bot.team === owner.team) continue;
            const d = Math.hypot(bot.x - owner.x, bot.y - owner.y);
            if (d < bestDist) {
              bestDist = d;
              target = bot;
            }
          }
          if (!target) {
            for (let si = 0; si < room.shapes.length; si++) {
              const s = room.shapes[si];
              const d = Math.hypot(s.x - owner.x, s.y - owner.y);
              if (d < bestDist) {
                bestDist = d;
                target = s;
              }
            }
          }
        }
        if (target) {
          const dx = target.x - b.x;
          const dy = target.y - b.y;
          const dist = Math.hypot(dx, dy) || 1;
          desiredVx = (dx / dist) * droneSpeed;
          desiredVy = (dy / dist) * droneSpeed;
        } else {
          const orbitCount = owner.tankClass === 'overseer' ? 8 : 4;
          const orbitAngle = serverTickCounter * 0.08 + (b.orbitIndex || 0) * ((2 * Math.PI) / orbitCount);
          const orbitX = owner.x + Math.cos(orbitAngle) * 85;
          const orbitY = owner.y + Math.sin(orbitAngle) * 85;
          const dx = orbitX - b.x;
          const dy = orbitY - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 4) {
            const speedScale = Math.min(1, dist / 45);
            desiredVx = (dx / dist) * droneSpeed * speedScale;
            desiredVy = (dy / dist) * droneSpeed * speedScale;
          }
        }
      }

      // Мягкое расталкивание между дронами одного владельца
      for (let j = 0; j < room.bullets.length; j++) {
        if (j === i) continue;
        const other = room.bullets[j];
        if (!other.isPlayerDrone || other.ownerId !== b.ownerId) continue;
        const sx = b.x - other.x;
        const sy = b.y - other.y;
        const sd = Math.hypot(sx, sy);
        if (sd > 0 && sd < 38) {
          const push = ((38 - sd) / 38) * 2.2;
          desiredVx += (sx / sd) * push;
          desiredVy += (sy / sd) * push;
        }
      }

      if (b.ejectTicks > 0) {
        b.ejectTicks--;
        b.vx *= 0.86;
        b.vy *= 0.86;
      } else {
        b.vx += (desiredVx - b.vx) * 0.24;
        b.vy += (desiredVy - b.vy) * 0.24;
      }
      b.x += b.vx;
      b.y += b.vy;
      if (b.x < b.radius) { b.x = b.radius; if (b.vx < 0) b.vx *= -0.4; }
      if (b.x > ws - b.radius) { b.x = ws - b.radius; if (b.vx > 0) b.vx *= -0.4; }
      if (b.y < b.radius) { b.y = b.radius; if (b.vy < 0) b.vy *= -0.4; }
      if (b.y > ws - b.radius) { b.y = ws - b.radius; if (b.vy > 0) b.vy *= -0.4; }
    } else if (b.isDrone) {
      const isBlueDrone = b.team === 'blue';
      const baseBorderX = isBlueDrone ? TDM_BASE_WIDTH : ws - TDM_BASE_WIDTH;
      let target = null;
      let bestDist = Infinity;
      for (const p of room.players.values()) {
        if (!p.alive || p.hp <= 0) continue;
        if (b.team && p.team === b.team) continue;
        const distFromBorder = isBlueDrone ? (p.x - baseBorderX) : (baseBorderX - p.x);
        if (distFromBorder > 950) continue;
        const d = Math.hypot(p.x - b.x, p.y - b.y);
        if (d < bestDist) {
          bestDist = d;
          target = p;
        }
      }
      for (let k = 0; k < room.bots.length; k++) {
        const ob = room.bots[k];
        if (!ob || ob.respawnTimer > 0 || ob.hp <= 0) continue;
        if (b.team && ob.team === b.team) continue;
        const distFromBorder = isBlueDrone ? (ob.x - baseBorderX) : (baseBorderX - ob.x);
        if (distFromBorder > 950) continue;
        const d = Math.hypot(ob.x - b.x, ob.y - b.y);
        if (d < bestDist) {
          bestDist = d;
          target = ob;
        }
      }
      if (!target) {
        for (let si = 0; si < room.shapes.length; si++) {
          const s = room.shapes[si];
          const inBase = isBlueDrone ? (s.x <= TDM_BASE_WIDTH + 90) : (s.x >= ws - TDM_BASE_WIDTH - 90);
          if (!inBase) continue;
          const d = Math.hypot(s.x - b.x, s.y - b.y);
          if (d < bestDist) {
            bestDist = d;
            target = s;
          }
        }
      }
      if (target) {
        const dx = target.x - b.x;
        const dy = target.y - b.y;
        const dist = Math.hypot(dx, dy) || 1;
        const targetSpeed = 6.4;
        let dvx = (dx / dist) * targetSpeed;
        let dvy = (dy / dist) * targetSpeed;
        for (let j = 0; j < room.bullets.length; j++) {
          if (j === i) continue;
          const other = room.bullets[j];
          if (!other.isDrone || other.ownerId !== b.ownerId) continue;
          const sx = b.x - other.x;
          const sy = b.y - other.y;
          const sd = Math.hypot(sx, sy);
          if (sd > 0 && sd < 34) {
            const push = (34 - sd) / 34 * 1.2;
            dvx += (sx / sd) * push;
            dvy += (sy / sd) * push;
          }
        }
        b.vx += (dvx - b.vx) * 0.22;
        b.vy += (dvy - b.vy) * 0.22;
      } else {
        const hdx = b.homeX - b.x;
        const hdy = b.homeY - b.y;
        const hdist = Math.hypot(hdx, hdy);
        if (hdist < 55) {
          room.bullets.splice(i, 1);
          continue;
        }
        const returnSpeed = 6.4;
        const rvx = (hdx / (hdist || 1)) * returnSpeed;
        const rvy = (hdy / (hdist || 1)) * returnSpeed;
        b.vx += (rvx - b.vx) * 0.25;
        b.vy += (rvy - b.vy) * 0.25;
      }
      b.x += b.vx;
      b.y += b.vy;
    } else {
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= Math.pow(0.978, STEP_SCALE);
      b.vy *= Math.pow(0.978, STEP_SCALE);
    }
    b.life -= STEP_SCALE;
    if (b.life <= 0 || b.damage <= 0.4) {
      room.bullets.splice(i, 1);
      continue;
    }
    if (isTdm && b.team) {
      if ((b.team === 'red' && b.x - b.radius < TDM_BASE_WIDTH) || (b.team === 'blue' && b.x + b.radius > ws - TDM_BASE_WIDTH)) {
        room.bullets.splice(i, 1);
        continue;
      }
    }

    let removed = false;

    if (b.hitCooldowns) {
      for (const [k, cd] of b.hitCooldowns.entries()) {
        if (cd <= STEP_SCALE) b.hitCooldowns.delete(k);
        else b.hitCooldowns.set(k, cd - STEP_SCALE);
      }
    }

    for (let j = room.shapes.length - 1; j >= 0; j--) {
      const s = room.shapes[j];
      const sKey = 'shape_' + s.id;
      if (b.hitCooldowns && b.hitCooldowns.has(sKey)) continue;
      const sDx = b.x - s.x;
      const sDy = b.y - s.y;
      const sDist = Math.hypot(sDx, sDy);
      if (sDist < b.radius + s.radius) {
        if (b.isDrone === true && sDist > 0.0001) {
          const nx = sDx / sDist;
          const ny = sDy / sDist;
          const overlap = (b.radius + s.radius) - sDist;
          b.x += nx * (overlap + 1.5);
          b.y += ny * (overlap + 1.5);
          b.vx = nx * 4.8;
          b.vy = ny * 4.8;
        }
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
        if (b.isPlayerDrone === true) {
          const shapeRetaliation = (6 + Math.pow(s.mass || 4, 0.45) * 2.2) * STEP_SCALE * 0.35;
          b.droneHp = (b.droneHp !== undefined ? b.droneHp : 32) - shapeRetaliation;
        }
        if (b.hitCooldowns) b.hitCooldowns.set(sKey, (b.isPlayerDrone === true ? 8 : 6) * STEP_SCALE);

        if (s.hp <= 0) {
          if (b.isDrone) {
            room.shapes[j] = createShapeForWorld(ws, null, false, room);
          } else {
            room.shapes[j] = replaceDestroyedShape(room, ws, s, b.ownerId, b.ownerType);
          }
        }
        if (b.damage <= 0.35 || b.life <= 0 || (b.isPlayerDrone === true && b.droneHp <= 0)) {
          room.bullets.splice(i, 1);
          removed = true;
          break;
        }
      }
    }
    if (removed) continue;

    for (const bot of room.bots) {
      if (bot.respawnTimer > 0 || bot.hp <= 0) continue;
      if (b.ownerType === 'bot' && b.ownerId === bot.id) continue;
      if (isTdm && b.team && bot.team === b.team) continue;
      const botKey = 'bot_' + bot.id;
      if (b.hitCooldowns && b.hitCooldowns.has(botKey)) continue;
      const bDx = b.x - bot.x;
      const bDy = b.y - bot.y;
      const bDist = Math.hypot(bDx, bDy);
      if (bDist < b.radius + bot.radius) {
        if (b.isDrone === true && bDist > 0.0001) {
          const nx = bDx / bDist;
          const ny = bDy / bDist;
          const overlap = (b.radius + bot.radius) - bDist;
          b.x += nx * (overlap + 1.5);
          b.y += ny * (overlap + 1.5);
          b.vx = nx * 4.8;
          b.vy = ny * 4.8;
        }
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
        if (b.isPlayerDrone === true) {
          const botBodyDmg = 10 * (1 + ((bot.stats && bot.stats.bodyDamage) || 0) * 0.14);
          b.droneHp = (b.droneHp !== undefined ? b.droneHp : 32) - botBodyDmg;
        }
        if (b.hitCooldowns) b.hitCooldowns.set(botKey, (b.isPlayerDrone === true ? 8 : 6) * STEP_SCALE);

        if (bot.hp <= 0) {
          if (b.ownerType === 'player') {
            const owner = room.players.get(b.ownerId) || players.get(b.ownerId);
            if (owner) owner.score += Math.max(150, Math.round(bot.score * 0.35));
          } else if (b.ownerType === 'bot') {
            const ownerBot = room.bots.find(w => w.id === b.ownerId);
            if (ownerBot) ownerBot.score += Math.max(100, Math.round(bot.score * 0.3));
          }
          bot.respawnTimer = Math.round(240 * STEP_SCALE);
        }
        if (b.damage <= 0.4 || b.life <= 0 || (b.isPlayerDrone === true && b.droneHp <= 0)) {
          room.bullets.splice(i, 1);
          removed = true;
        }
        break;
      }
    }
    if (removed) continue;

    for (const p of room.players.values()) {
      if (!p.alive || p.hp <= 0 || (b.ownerType === 'player' && b.ownerId === p.id)) continue;
      if (isTdm && b.team && p.team === b.team) continue;
      const pKey = 'p_' + p.id;
      if (b.hitCooldowns && b.hitCooldowns.has(pKey)) continue;
      const pDx = b.x - p.x;
      const pDy = b.y - p.y;
      const pDist = Math.hypot(pDx, pDy);
      if (pDist < b.radius + p.radius) {
        if (b.isDrone === true && pDist > 0.0001) {
          const nx = pDx / pDist;
          const ny = pDy / pDist;
          const overlap = (b.radius + p.radius) - pDist;
          b.x += nx * (overlap + 1.5);
          b.y += ny * (overlap + 1.5);
          b.vx = nx * 4.8;
          b.vy = ny * 4.8;
        }
        const dealt = b.damage * (b.penetration || 1) * (b.pierceHits > 0 ? 0.22 : 0.42) * STEP_SCALE;
        if (p.isDev === true && p.devGodMode === true) {
          p.hp = p.maxHp;
        } else {
          p.hp -= dealt;
        }
        p.recoilVx += b.vx * 0.06;
        p.recoilVy += b.vy * 0.06;
        b.pierceHits++;
        b.damage *= Math.pow(0.74, STEP_SCALE);
        b.vx *= Math.pow(0.94, STEP_SCALE);
        b.vy *= Math.pow(0.94, STEP_SCALE);
        b.life = Math.max(0, b.life - 4 * STEP_SCALE);
        if (b.isPlayerDrone === true) {
          const playerBodyDmg = 10 * (1 + ((p.stats && p.stats.bodyDamage) || 0) * 0.14);
          b.droneHp = (b.droneHp !== undefined ? b.droneHp : 32) - playerBodyDmg;
        }
        if (b.hitCooldowns) b.hitCooldowns.set(pKey, (b.isPlayerDrone === true ? 8 : 6) * STEP_SCALE);

        if (!(p.isDev === true && p.devGodMode === true) && p.hp <= 0) {
          if (b.ownerType === 'player') {
            const owner = room.players.get(b.ownerId) || players.get(b.ownerId);
            if (owner) owner.score += Math.max(200, Math.round(p.score * 0.4));
          } else if (b.ownerType === 'bot') {
            const ownerBot = room.bots.find(w => w.id === b.ownerId);
            if (ownerBot) {
              ownerBot.score += Math.max(150, Math.round(p.score * 0.35));
              ownerBot.aggroTargetId = p.id;
              ownerBot.aggroTimer = Math.round(210 * STEP_SCALE);
            }
          }
          killPlayerInRoom(room, p);
        }
        if (b.damage <= 0.4 || b.life <= 0 || (b.isPlayerDrone === true && b.droneHp <= 0)) {
          room.bullets.splice(i, 1);
          removed = true;
        }
        break;
      }
    }
  }
}

function stepPhysics() {
  for (const room of rooms.values()) {
    if (room.type === '2tdm' && room.players.size === 0) continue;
    stepRoomPhysics(room);
  }
  worldSize = ffaRoom.worldSize;
}


function applySandboxLevelUp(room, player) {
  if (!player || player.alive !== true) return false;
  if (!room || room.id === 'ffa' || !isFreeSandboxRoom(room)) return false;

  const curScore = Math.max(0, Math.floor(Number(player.score) || 0));
  const curLevel = Math.min(MAX_LEVEL, Math.max(1, getLevelFromScore(curScore)));
  if (curLevel >= MAX_LEVEL) return false;

  const nextLevel = curLevel + 1;
  const nextLevelScore = getScoreForLevel(nextLevel);
  const deltaScore = Math.max(1, nextLevelScore - curScore);

  player.score = curScore + deltaScore;
  const updatedLevel = Math.min(MAX_LEVEL, Math.max(1, getLevelFromScore(player.score)));

  if (room.type === 'custom') {
    player.upgradePoints = 0;
  } else {
    if (updatedLevel > player.lastEarnedLevel) {
      player.upgradePoints += (updatedLevel - player.lastEarnedLevel);
      player.lastEarnedLevel = updatedLevel;
    } else if (player.upgradePoints < updatedLevel - 1) {
      player.upgradePoints = updatedLevel - 1;
    }
  }

  const sizeScale = 1 + (updatedLevel - 1) * 0.01;
  player.radius = Math.round(26 * sizeScale * 100) / 100;
  return true;
}

function spawnPlayerIntoRoom(player, room, nick, mode) {
  removePlayerFromCurrentRoom(player, false);
  let cleanNick = String(nick || 'Tank').trim().slice(0, 18) || 'Tank';
  if (!player.isDev) {
    cleanNick = cleanNick.replace(/\[dev\]\s*/ig, '').trim().slice(0, 18) || 'Tank';
    player.devGodMode = false;
  }
  player.name = cleanNick;
  player.mode = mode;
  player.roomId = room.id;
  room.players.set(player.id, player);

  let startLvl = 1;
  if (mode === '2tdm') {
    if (!player.tdmTeam) {
      player.tdmTeam = Math.random() < 0.5 ? 'blue' : 'red';
    }
    player.team = player.tdmTeam;
    player.color = getTeamColor(player.tdmTeam);
    const startScore = Math.floor((player.lastTdmDeathScore || 0) * 0.5);
    player.lastTdmDeathScore = 0;
    player.score = startScore;
    startLvl = getLevelFromScore(startScore);
    player.lastEarnedLevel = startLvl;
    player.upgradePoints = Math.max(0, startLvl - 1);
  } else if (mode === 'ffa') {
    player.team = null;
    player.color = '#00b2e1';
    const startScore = Math.floor((player.lastDeathScore || 0) * 0.5);
    player.lastDeathScore = 0;
    player.score = startScore;
    startLvl = getLevelFromScore(startScore);
    player.lastEarnedLevel = startLvl;
    player.upgradePoints = Math.max(0, startLvl - 1);
  } else {
    player.team = null;
    player.color = '#00b2e1';
    player.lastDeathScore = 0;
    player.score = 0;
    player.lastEarnedLevel = 1;
    player.upgradePoints = 0;
  }

  player.tankClass = 'tank';
  player.autoPassive = false;
  player.radius = Math.round(26 * (1 + (Math.min(45, Math.max(1, startLvl)) - 1) * 0.01) * 100) / 100;
  const spawn = (mode === '2tdm' && player.tdmTeam)
    ? findTdmBaseSpawnPoint(room, player.tdmTeam, player.radius)
    : findSafeSpawnPointInRoom(room, player.radius);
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
  player.statsDirty = true;
}

const server = http.createServer((req, res) => {
  if (req.url && req.url.startsWith('/info')) {
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Content-Type': 'application/json; charset=utf-8'
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }
    const activePlayersCount = getActivePlayersCount();
    res.writeHead(200, corsHeaders);
    res.end(JSON.stringify({
      ok: true,
      players: activePlayersCount,
      maxPlayers: MAX_SERVER_PLAYERS,
      customRooms: getActiveCustomRooms().length
    }));
    return;
  }
  const reqPath = (req.url || '/').split('?')[0];
  const staticEntry = Object.prototype.hasOwnProperty.call(STATIC_FILES, reqPath)
    ? STATIC_FILES[reqPath]
    : null;
  if (staticEntry) {
    const filePath = path.join(__dirname, staticEntry.file);
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(err.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`Failed to load ${staticEntry.file}`);
        return;
      }
      res.writeHead(200, { 'Content-Type': staticEntry.contentType });
      res.end(data);
    });
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

const wss = new WebSocketServer({ server, perMessageDeflate: true });

wss.on('connection', (ws) => {
  const id = 'p_' + (nextPlayerId++);
  const initialSpawn = findSafeSpawnPointInRoom(ffaRoom, 26);
  const player = {
    id,
    ws,
    name: 'Tank',
    mode: null,
    roomId: null,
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
    tdmTeam: null,
    lastTdmDeathScore: 0,
    team: null,
    lastEarnedLevel: 1,
    upgradePoints: 0,
    tankClass: 'tank',
    autoPassive: false,
    reload: 0,
    alive: false,
    lastJoinTime: 0,
    isDev: false,
    devGodMode: false,
    devFailCount: 0,
    devLockUntil: 0,
    chatMessages: [],
    lastChatTime: 0,
    lastSandboxSpawn3dTime: 0,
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
    statsDirty: true,
    input: { moveX: 0, moveY: 0, angle: 0, shooting: false }
  };
  initPlayerBarrelState(player);

  players.set(id, player);
  ws.send(JSON.stringify({ type: 'welcome', id, worldSize: Math.round(ffaRoom.worldSize) }));
  sendRoomsListToClient(ws);

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'get_rooms') {
      if (player.alive === false && player.roomId) {
        const curRoom = rooms.get(player.roomId);
        if (curRoom && curRoom.type === 'custom') {
          const hadRoom = Boolean(player.roomId);
          player.input = { moveX: 0, moveY: 0, angle: player.angle, shooting: false };
          player.pendingShots = [];
          removePlayerFromCurrentRoom(player, true);
          if (hadRoom) {
            broadcastRoomsList();
          }
        }
      }
      sendRoomsListToClient(ws);
    } else if (msg.type === 'create_custom_room') {
      if (!player.alive && getActivePlayersCount() >= MAX_SERVER_PLAYERS) {
        try {
          ws.send(JSON.stringify({ type: 'custom_error', message: 'Server is full' }));
        } catch {}
        return;
      }
      const customRoomsCount = getActiveCustomRooms().length;
      if (customRoomsCount >= MAX_CUSTOM_ROOMS) {
        try {
          ws.send(JSON.stringify({ type: 'custom_error', message: 'Room limit reached (3/3)' }));
        } catch {}
        return;
      }

      const roomId = 'custom_' + (nextCustomRoomId++);
      const newRoom = createCustomRoomObject(roomId, msg.name, msg.maxPlayers, msg.password, player.id);
      rooms.set(roomId, newRoom);
      spawnPlayerIntoRoom(player, newRoom, msg.nick, 'custom');
      broadcastRoomsList();
    } else if (msg.type === 'join_custom_room') {
      if (!player.alive && getActivePlayersCount() >= MAX_SERVER_PLAYERS) {
        try {
          ws.send(JSON.stringify({ type: 'custom_error', message: 'Server is full' }));
        } catch {}
        return;
      }
      const targetRoomId = String(msg.roomId || '');
      const targetRoom = rooms.get(targetRoomId);
      if (!targetRoom || targetRoom.type !== 'custom') {
        try {
          ws.send(JSON.stringify({ type: 'custom_error', message: 'Room not found' }));
        } catch {}
        return;
      }

      const alreadyInThisRoom = targetRoom.players.has(player.id);
      const effectiveCount = alreadyInThisRoom ? targetRoom.players.size : (targetRoom.players.size + 1);
      if (!alreadyInThisRoom && targetRoom.players.size >= targetRoom.maxPlayers) {
        try {
          ws.send(JSON.stringify({ type: 'custom_error', message: 'Room is full' }));
        } catch {}
        return;
      }

      if (targetRoom.password && targetRoom.password.length > 0) {
        const providedPassword = msg.password != null ? String(msg.password) : '';
        if (providedPassword !== targetRoom.password) {
          try {
            ws.send(JSON.stringify({ type: 'custom_error', message: 'Wrong password' }));
          } catch {}
          return;
        }
      }

      if (effectiveCount > targetRoom.maxPlayers) {
        try {
          ws.send(JSON.stringify({ type: 'custom_error', message: 'Room is full' }));
        } catch {}
        return;
      }

      spawnPlayerIntoRoom(player, targetRoom, msg.nick, 'custom');
      broadcastRoomsList();
    } else if (msg.type === 'update_room_settings') {
      const room = player.roomId ? rooms.get(player.roomId) : null;
      if (!room || room.type !== 'custom' || room.ownerId !== player.id) return;

      const requestedMax = Math.max(1, Math.min(5, Math.floor(Number(msg.maxPlayers) || room.maxPlayers)));
      const minAllowed = Math.max(1, room.players.size);
      room.maxPlayers = Math.max(minAllowed, Math.min(5, requestedMax));

      if (typeof msg.password === 'string') {
        room.password = msg.password;
      } else if (msg.password === null || msg.password === undefined) {
        room.password = '';
      } else {
        room.password = String(msg.password);
      }

      broadcastRoomsList();
    } else if (msg.type === 'leave_room') {
      const hadRoom = Boolean(player.roomId);
      player.alive = false;
      player.chatMessages = [];
      player.hp = 0;
      player.input = { moveX: 0, moveY: 0, angle: player.angle, shooting: false };
      player.pendingShots = [];
      removePlayerFromCurrentRoom(player, true);
      if (hadRoom) {
        broadcastRoomsList();
      }
    } else if (msg.type === 'join') {
      const now = Date.now();
      if (player.alive && (now - (player.lastJoinTime || 0)) < 1500) return;
      if (!player.alive && getActivePlayersCount() >= MAX_SERVER_PLAYERS) {
        try {
          ws.send(JSON.stringify({ type: 'custom_error', message: 'Server is full' }));
        } catch {}
        return;
      }
      player.lastJoinTime = now;

      const rawMode = String(msg.mode || 'ffa').toLowerCase();
      const requestedMode = rawMode === 'sandbox' ? 'sandbox' : (rawMode === '2tdm' ? '2tdm' : 'ffa');
      if (requestedMode === 'sandbox') {
        const sbRoomId = 'sandbox_' + player.id;
        let sbRoom = rooms.get(sbRoomId);
        if (!sbRoom) {
          sbRoom = createSandboxRoom(sbRoomId);
          rooms.set(sbRoomId, sbRoom);
        }
        spawnPlayerIntoRoom(player, sbRoom, msg.nick, 'sandbox');
      } else if (requestedMode === '2tdm') {
        spawnPlayerIntoRoom(player, tdmRoom, msg.nick, '2tdm');
      } else {
        spawnPlayerIntoRoom(player, ffaRoom, msg.nick, 'ffa');
      }

      const rawNick = String(msg.nick || '').trim();
      if (/\[dev\]/i.test(rawNick)) {
        const providedCode = String(msg.devCode || '').trim();
        const unlocked = Date.now() >= (player.devLockUntil || 0);
        if (unlocked && DEV_SECRET_CODE.length > 0 && providedCode === DEV_SECRET_CODE) {
          player.isDev = true;
          player.devGodMode = false;
          player.devFailCount = 0;
          player.devLockUntil = 0;
          const restNick = rawNick.replace(/\[dev\]\s*/ig, '').trim().slice(0, 14) || 'Dev';
          player.name = ('[DEV] ' + restNick).slice(0, 18);
          try { ws.send(JSON.stringify({ type: 'dev_auth', ok: true, cleanNick: player.name })); } catch {}
        } else {
          player.isDev = false;
          player.devGodMode = false;
          player.devFailCount = (player.devFailCount || 0) + 1;
          if (player.devFailCount >= 4) {
            player.devLockUntil = Date.now() + 60000;
          }
          const cleanedNick = rawNick.replace(/\[dev\]\s*/ig, '').trim().slice(0, 18) || 'Tank';
          player.name = cleanedNick;
          try { ws.send(JSON.stringify({ type: 'dev_auth', ok: false, cleanNick: player.name })); } catch {}
        }
      } else {
        player.isDev = false;
        player.devGodMode = false;
      }

      broadcastRoomsList();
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
      player.input.aimX = Number.isFinite(Number(msg.aimX)) ? Number(msg.aimX) : (player.x + Math.cos(player.angle) * 240);
      player.input.aimY = Number.isFinite(Number(msg.aimY)) ? Number(msg.aimY) : (player.y + Math.sin(player.angle) * 240);
      player.input.repel = Boolean(msg.repel);
      player.autoPassive = Boolean(msg.autoPassive);
    } else if (msg.type === 'upgrade_stat') {
      const st = String(msg.statId || '');
      if (!Object.prototype.hasOwnProperty.call(player.stats, st) || player.stats[st] >= 10) return;
      const room = player.roomId ? rooms.get(player.roomId) : null;
      const freeUpgrade = isFreeSandboxRoom(room);

      if (freeUpgrade || player.upgradePoints > 0) {
        player.stats[st]++;
        if (!freeUpgrade && player.upgradePoints > 0) {
          player.upgradePoints--;
        }
        if (st === 'maxHealth') {
          player.maxHp = 100 + player.stats.maxHealth * 12;
          player.hp = Math.min(player.maxHp, player.hp + 12);
        }
        player.statsDirty = true;
      }
    } else if (msg.type === 'select_class') {
      const cls = String(msg.classId || 'tank');
      if (canSelectClassForPlayer(player, cls)) {
        if ((player.tankClass === 'director' || player.tankClass === 'overseer' || player.tankClass === 'overguard') && cls !== 'director' && cls !== 'overseer' && cls !== 'overguard') {
          const curRoom = player.roomId ? rooms.get(player.roomId) : null;
          if (curRoom && Array.isArray(curRoom.bullets)) {
            for (let bi = curRoom.bullets.length - 1; bi >= 0; bi--) {
              const bl = curRoom.bullets[bi];
              if (bl.isPlayerDrone === true && bl.ownerId === player.id) {
                curRoom.bullets.splice(bi, 1);
              }
            }
          }
        }
        player.tankClass = cls;
        player.pendingShots = [];
      }
    } else if (msg.type === 'level_up') {
      if (player.alive !== true) return;
      const room = player.roomId ? rooms.get(player.roomId) : null;
      if (!room) return;
      if (room.id === 'ffa') {
        if (player.isDev !== true) return;
        const curScore = Math.max(0, Math.floor(Number(player.score) || 0));
        const curLevel = Math.min(MAX_LEVEL, Math.max(1, getLevelFromScore(curScore)));
        if (curLevel >= MAX_LEVEL) return;
        const nextLevel = curLevel + 1;
        const nextLevelScore = getScoreForLevel(nextLevel);
        player.score = Math.max(curScore + 1, nextLevelScore);
        const updatedLevel = Math.min(MAX_LEVEL, Math.max(1, getLevelFromScore(player.score)));
        if (updatedLevel > player.lastEarnedLevel) {
          player.upgradePoints += (updatedLevel - player.lastEarnedLevel);
          player.lastEarnedLevel = updatedLevel;
        } else {
          player.upgradePoints += 1;
          player.lastEarnedLevel = updatedLevel;
        }
        player.radius = Math.round(26 * (1 + (updatedLevel - 1) * 0.01) * 100) / 100;
        return;
      }
      if (!isFreeSandboxRoom(room)) return;
      applySandboxLevelUp(room, player);
    } else if (msg.type === 'dev_cmd') {
      if (player.isDev !== true || player.alive !== true) return;
      const room = player.roomId ? rooms.get(player.roomId) : null;
      if (!room) return;
      const cmd = String(msg.cmd || '');
      if (cmd === 'toggle_god') {
        player.devGodMode = !player.devGodMode;
        if (player.devGodMode) {
          player.hp = player.maxHp;
        }
      } else if (cmd === 'max_level') {
        player.score = getScoreForLevel(45);
        player.lastEarnedLevel = 45;
        player.upgradePoints = 44;
        player.radius = Math.round(26 * (1 + (45 - 1) * 0.01) * 100) / 100;
      } else if (cmd === 'spawn_3d') {
        const sidesList = [3, 4, 5];
        const chosenSides = sidesList[Math.floor(Math.random() * sidesList.length)];
        const shape3d = createShapeForWorld(room.worldSize, chosenSides, true, room);
        const ang = Math.random() * Math.PI * 2;
        const dist = 120 + Math.random() * 90;
        shape3d.x = Math.max(shape3d.radius, Math.min(room.worldSize - shape3d.radius, player.x + Math.cos(ang) * dist));
        shape3d.y = Math.max(shape3d.radius, Math.min(room.worldSize - shape3d.radius, player.y + Math.sin(ang) * dist));
        room.shapes.push(shape3d);
      } else if (cmd === 'heal') {
        player.hp = player.maxHp;
      }
    } else if (msg.type === 'sandbox_spawn_3d') {
      if (player.alive !== true) return;
      const room = player.roomId ? rooms.get(player.roomId) : null;
      if (!room || room.type !== 'sandbox') return;
      const now = Date.now();
      if ((now - (player.lastSandboxSpawn3dTime || 0)) < 500) return;
      if (room.shapes.length >= 25) return;
      player.lastSandboxSpawn3dTime = now;
      const sidesList = [3, 4, 5];
      const chosenSides = sidesList[Math.floor(Math.random() * sidesList.length)];
      const shape3d = createShapeForWorld(room.worldSize, chosenSides, true, room);
      const ang = Math.random() * Math.PI * 2;
      const dist = 120 + Math.random() * 90;
      shape3d.x = Math.max(shape3d.radius, Math.min(room.worldSize - shape3d.radius, player.x + Math.cos(ang) * dist));
      shape3d.y = Math.max(shape3d.radius, Math.min(room.worldSize - shape3d.radius, player.y + Math.sin(ang) * dist));
      room.shapes.push(shape3d);
    } else if (msg.type === 'chat') {
      if (player.alive !== true) return;
      const now = Date.now();
      if (!Array.isArray(player.chatMessages)) {
        player.chatMessages = [];
      }
      player.chatMessages = player.chatMessages.filter(m => m && m.expireAt > now);

      const tooSoon = (now - (player.lastChatTime || 0)) < 1100;
      const tooManyRecent = player.chatMessages.length >= 4 && (now - (player.chatMessages[0].createdAt || (player.chatMessages[0].expireAt - 8000))) < 4000;
      if (tooSoon || tooManyRecent) {
        try {
          ws.send(JSON.stringify({ type: 'chat_warn', message: 'Please slow down!' }));
        } catch {}
        return;
      }

      const cleanText = String(msg.text || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 60);
      if (!cleanText) return;

      player.lastChatTime = now;
      player.chatMessages.push({
        id: 'c_' + now + '_' + Math.random().toString(36).slice(2, 6),
        text: cleanText,
        createdAt: now,
        expireAt: now + 8000
      });
      while (player.chatMessages.length > 4) {
        player.chatMessages.shift();
      }
    }
  });

  ws.on('close', () => {
    const hadRoom = Boolean(player.roomId);
    removePlayerFromCurrentRoom(player, true);
    players.delete(id);
    if (hadRoom) {
      broadcastRoomsList();
    }
  });
});

function serializeRoomWorld(room) {
  const publicPlayers = Array.from(room.players.values()).filter(p => p.alive).map(p => {
    const rVx = Math.round(p.vx * 1000) / 1000;
    const rVy = Math.round(p.vy * 1000) / 1000;
    const rRecoilVx = Math.round(p.recoilVx * 1000) / 1000;
    const rRecoilVy = Math.round(p.recoilVy * 1000) / 1000;
    const rRecoil = Math.round(p.recoil * 10) / 10;
    return {
      id: p.id,
      name: p.name,
      x: Math.round(p.x),
      y: Math.round(p.y),
      ...(rVx !== 0 ? { vx: rVx } : {}),
      ...(rVy !== 0 ? { vy: rVy } : {}),
      ...(rRecoilVx !== 0 ? { recoilVx: rRecoilVx } : {}),
      ...(rRecoilVy !== 0 ? { recoilVy: rRecoilVy } : {}),
      angle: Math.round(p.angle * 10) / 10,
      radius: p.radius,
      ...(room.type === '2tdm' ? { team: p.team || p.tdmTeam || null } : {}),
      color: room.type === '2tdm' ? getTeamColor(p.team || p.tdmTeam) : (p.color || '#fc7677'),
      hp: Math.round(p.hp),
      maxHp: Math.round(p.maxHp),
      score: Math.floor(p.score),
      tankClass: p.tankClass,
      ...(rRecoil !== 0 ? { recoil: rRecoil } : {}),
      ...((p.tankClass === 'auto_tank' || p.tankClass === 'twin_auto' || p.tankClass === 'trio_auto') ? { autoTurretAngle: Math.round((p.autoTurretAngle || 0) * 100) / 100 } : {}),
      ...(p.tankClass === 'auto_3' ? { auto3Angles: (p.auto3Angles || [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]).map(a => Math.round(a * 100) / 100) } : {}),
      ...(p.tankClass === 'heavy_3' ? { heavy3Angles: (p.heavy3Angles || [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]).map(a => Math.round(a * 100) / 100) } : {}),
      ...(p.tankClass === 'auto_5' ? { auto5Angles: (p.auto5Angles || [0, 1, 2, 3, 4].map(i => (i * 2 * Math.PI) / 5)).map(a => Math.round(a * 100) / 100) } : {}),
      ...((p.tankClass === 'warden' || p.tankClass === 'goliath' || p.tankClass === 'overwatch') ? { rearAutoAngles: (p.rearAutoAngles || [p.angle + 2.45, p.angle - 2.45]).map(a => Math.round(a * 100) / 100) } : {}),
      ...(hasActiveBarrelRecoil(p) ? { barrelState: buildBarrelStateSnapshot(p) } : {}),
      ...(p.upgradePoints > 0 ? { upgradePoints: p.upgradePoints } : {}),
      alive: p.alive,
      ...(p.isDev ? { isDev: true } : {}),
      ...(p.devGodMode ? { devGodMode: true } : {}),
      ...(p.chatMessages && p.chatMessages.length > 0 ? { chatMessages: p.chatMessages.map(m => ({ id: m.id, text: m.text })) } : {})
    };
  });

  const publicBots = room.bots.filter(b => b.respawnTimer <= 0 && b.hp > 0).map(b => {
    const rRecoil = Math.round((b.recoil || 0) * 10) / 10;
    return {
      id: b.id,
      name: b.name,
      x: Math.round(b.x),
      y: Math.round(b.y),
      angle: Math.round(b.angle * 10) / 10,
      radius: b.radius,
      ...(room.type === '2tdm' ? { team: b.team || null } : {}),
      color: room.type === '2tdm' ? getTeamColor(b.team) : b.color,
      hp: Math.round(b.hp),
      maxHp: Math.round(b.maxHp),
      score: Math.floor(b.score),
      tankClass: b.tankClass,
      ...(rRecoil !== 0 ? { recoil: rRecoil } : {}),
      ...((b.tankClass === 'auto_tank' || b.tankClass === 'twin_auto' || b.tankClass === 'trio_auto') ? { autoTurretAngle: Math.round((b.autoTurretAngle || 0) * 100) / 100 } : {}),
      ...(b.tankClass === 'auto_3' ? { auto3Angles: (b.auto3Angles || [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]).map(a => Math.round(a * 100) / 100) } : {}),
      ...(b.tankClass === 'heavy_3' ? { heavy3Angles: (b.heavy3Angles || [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]).map(a => Math.round(a * 100) / 100) } : {}),
      ...(b.tankClass === 'auto_5' ? { auto5Angles: (b.auto5Angles || [0, 1, 2, 3, 4].map(i => (i * 2 * Math.PI) / 5)).map(a => Math.round(a * 100) / 100) } : {}),
      ...((b.tankClass === 'warden' || b.tankClass === 'goliath' || b.tankClass === 'overwatch') ? { rearAutoAngles: (b.rearAutoAngles || [b.angle + 2.45, b.angle - 2.45]).map(a => Math.round(a * 100) / 100) } : {}),
      ...(hasActiveBarrelRecoil(b) ? { barrelState: buildBarrelStateSnapshot(b) } : {})
    };
  });

  const publicShapes = room.shapes.map(s => [
    s.id,
    Math.round(s.x),
    Math.round(s.y),
    s.sides,
    Math.round(s.radius),
    Math.round(s.hp),
    Math.round(s.maxHp),
    Math.round(s.angle * 10) / 10,
    s.is3d ? 1 : 0
  ]);

  const publicBullets = room.bullets.map(b => [
    b.id,
    Math.round(b.x),
    Math.round(b.y),
    Math.round(b.radius * 10) / 10,
    b.ownerId,
    b.team || 0,
    Math.max(0, Math.round(b.life)),
    Math.max(1, Math.round(b.maxLife || 35)),
    b.isDrone ? 1 : 0
  ]);

  return {
    worldSize: Math.round(room.worldSize),
    players: publicPlayers,
    bots: publicBots,
    shapes: publicShapes,
    bullets: publicBullets
  };
}

let serverTickCounter = 0;

setInterval(() => {
  if (wss.clients.size === 0 || getActivePlayersCount() === 0) return;
  const tickStart = performance.now();
  stepPhysics();
  const serverTickMs = Math.max(1, Math.round((performance.now() - tickStart) * 10) / 10);
  const now = Date.now();
  for (const p of players.values()) {
    if (p.alive === true && Array.isArray(p.chatMessages) && p.chatMessages.length > 0) {
      p.chatMessages = p.chatMessages.filter(m => m.expireAt > now);
    } else if (p.alive !== true && Array.isArray(p.chatMessages) && p.chatMessages.length > 0) {
      p.chatMessages = [];
    }
  }
  serverTickCounter++;
  const sendAliveTick = (serverTickCounter % 3 === 0);
  const sendDebugStats = (serverTickCounter % 15 === 0);

  const roomSnapshots = new Map();
  for (const room of rooms.values()) {
    if (room.players.size > 0 || room.id === 'ffa') {
      roomSnapshots.set(room.id, serializeRoomWorld(room));
    }
  }

  for (const room of rooms.values()) {
    if (room.players.size === 0) continue;

    const snap = roomSnapshots.get(room.id) || serializeRoomWorld(room);
    const serverObjCount = room.shapes.length + room.bullets.length + room.bots.length + room.players.size;
    const isCustomRoom = room.type === 'custom';

    for (const p of room.players.values()) {
      if (p.ws.readyState !== 1) continue;
      if (p.alive && !sendAliveTick) continue;
      if (!p.alive) continue;

      const isRoomOwner = isCustomRoom ? (room.ownerId === p.id) : false;
      const selfVx = Math.round(p.vx * 1000) / 1000;
      const selfVy = Math.round(p.vy * 1000) / 1000;
      const selfRecoilVx = Math.round(p.recoilVx * 1000) / 1000;
      const selfRecoilVy = Math.round(p.recoilVy * 1000) / 1000;
      const selfRecoil = Math.round(p.recoil * 10) / 10;
      const sendStats = p.statsDirty === true;
      const selfSnapshot = {
        id: p.id,
        name: p.name,
        x: Math.round(p.x),
        y: Math.round(p.y),
        ...(selfVx !== 0 ? { vx: selfVx } : {}),
        ...(selfVy !== 0 ? { vy: selfVy } : {}),
        ...(selfRecoilVx !== 0 ? { recoilVx: selfRecoilVx } : {}),
        ...(selfRecoilVy !== 0 ? { recoilVy: selfRecoilVy } : {}),
        angle: Math.round(p.angle * 100) / 100,
        radius: p.radius,
        ...(room.type === '2tdm' ? { team: p.team || p.tdmTeam || null } : {}),
        color: room.type === '2tdm' ? getTeamColor(p.team || p.tdmTeam) : '#00b2e1',
        hp: Math.round(p.hp),
        maxHp: Math.round(p.maxHp),
        score: Math.floor(p.score),
        tankClass: p.tankClass,
        ...(selfRecoil !== 0 ? { recoil: selfRecoil } : {}),
        ...((p.tankClass === 'auto_tank' || p.tankClass === 'twin_auto' || p.tankClass === 'trio_auto') ? { autoTurretAngle: Math.round((p.autoTurretAngle || 0) * 100) / 100 } : {}),
        ...(p.tankClass === 'auto_3' ? { auto3Angles: (p.auto3Angles || [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]).map(a => Math.round(a * 100) / 100) } : {}),
        ...(p.tankClass === 'heavy_3' ? { heavy3Angles: (p.heavy3Angles || [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]).map(a => Math.round(a * 100) / 100) } : {}),
        ...(p.tankClass === 'auto_5' ? { auto5Angles: (p.auto5Angles || [0, 1, 2, 3, 4].map(i => (i * 2 * Math.PI) / 5)).map(a => Math.round(a * 100) / 100) } : {}),
        ...((p.tankClass === 'warden' || p.tankClass === 'goliath' || p.tankClass === 'overwatch') ? { rearAutoAngles: (p.rearAutoAngles || [p.angle + 2.45, p.angle - 2.45]).map(a => Math.round(a * 100) / 100) } : {}),
        ...(hasActiveBarrelRecoil(p) ? { barrelState: buildBarrelStateSnapshot(p) } : {}),
        ...(p.upgradePoints > 0 ? { upgradePoints: p.upgradePoints } : {}),
        ...(sendStats ? { stats: p.stats } : {}),
        respawnScore: room.type === '2tdm'
          ? Math.floor((p.lastTdmDeathScore || 0) * 0.5)
          : (room.type === 'ffa' ? Math.floor((p.lastDeathScore || 0) * 0.5) : 0),
        respawnLevel: room.type === '2tdm'
          ? getLevelFromScore(Math.floor((p.lastTdmDeathScore || 0) * 0.5))
          : (room.type === 'ffa' ? getLevelFromScore(Math.floor((p.lastDeathScore || 0) * 0.5)) : 1),
        alive: p.alive,
        ...(p.isDev ? { isDev: true } : {}),
        ...(p.devGodMode ? { devGodMode: true } : {}),
        ...(p.chatMessages && p.chatMessages.length > 0 ? { chatMessages: p.chatMessages.map(m => ({ id: m.id, text: m.text })) } : {}),
        ...((isCustomRoom && p.alive === true && p.roomId === room.id) ? {
          roomId: room.id,
          isRoomOwner,
          roomMaxPlayers: room.maxPlayers,
          ...(isRoomOwner ? { roomPassword: room.password } : {})
        } : {})
      };
      if (sendStats) p.statsDirty = false;

      const includeCustomRoomId = isCustomRoom && p.alive === true && p.roomId === room.id;
      const isSniperView = ['sniper', 'longshot', 'deadeye', 'dart'].includes(p.tankClass);
      const viewHalfW = isSniperView ? 1520 : 1020;
      const viewHalfH = isSniperView ? 920 : 620;
      const camX = p.x;
      const camY = p.y;
      const visibleShapes = snap.shapes.filter(obj => Math.abs(obj[1] - camX) <= viewHalfW && Math.abs(obj[2] - camY) <= viewHalfH);
      const visibleBullets = snap.bullets.filter(obj => Math.abs(obj[1] - camX) <= viewHalfW && Math.abs(obj[2] - camY) <= viewHalfH);
      const compactEnt = (ent) => {
        if (Math.abs(ent.x - camX) > viewHalfW || Math.abs(ent.y - camY) > viewHalfH) {
          return {
            id: ent.id,
            nick: ent.name,
            name: ent.name,
            x: ent.x,
            y: ent.y,
            score: ent.score,
            level: getLevelFromScore(ent.score || 0),
            ...(ent.team ? { team: ent.team } : {}),
            ...(ent.color ? { color: ent.color } : {}),
            tankClass: ent.tankClass,
            alive: ent.alive !== undefined ? ent.alive : true
          };
        }
        return ent;
      };
      const scopedPlayers = snap.players.map(compactEnt);
      const scopedBots = snap.bots.map(compactEnt);
      try {
        p.ws.send(JSON.stringify({
          type: 'state',
          selfId: p.id,
          worldSize: snap.worldSize,
          ...(includeCustomRoomId ? { roomId: room.id } : {}),
          self: selfSnapshot,
          players: scopedPlayers,
          bots: scopedBots,
          shapes: visibleShapes,
          bullets: visibleBullets,
          ...(sendDebugStats ? { serverObjCount, serverTickMs } : {})
        }));
      } catch {}
    }
  }

}, 1000 / TICK_RATE);

server.listen(PORT, () => {
  console.log(`Tflanks.io server listening on http://localhost:${PORT}`);
});


// --- ФИЗИЧЕСКИЕ ХИТБОКСЫ ДРОНОВ (РАСТАЛКИВАНИЕ РОЯ И ПЕРЕХВАТ ВРАЖЕСКИХ ПУЛЬ) ---
const DRONE_HITBOX_RADIUS = 12.5;
function stepRoomDronePhysics(room) {
  if (!room || !Array.isArray(room.bullets) || room.bullets.length === 0) return;
  const bs = room.bullets;
  for (let i = 0; i < bs.length; i++) {
    const b1 = bs[i];
    if (!b1 || !b1.isDrone) continue;
    if (!b1.radius || b1.radius < DRONE_HITBOX_RADIUS) b1.radius = DRONE_HITBOX_RADIUS;
    for (let j = i + 1; j < bs.length; j++) {
      const b2 = bs[j];
      if (!b2 || !b2.isDrone) continue;
      if (!b2.radius || b2.radius < DRONE_HITBOX_RADIUS) b2.radius = DRONE_HITBOX_RADIUS;
      const dx = b2.x - b1.x;
      const dy = b2.y - b1.y;
      const dist = Math.hypot(dx, dy);
      const minDist = b1.radius + b2.radius;
      if (dist < minDist && dist > 0.0001) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) * 0.5;
        b1.x -= nx * overlap;
        b1.y -= ny * overlap;
        b2.x += nx * overlap;
        b2.y += ny * overlap;
        b1.vx = (b1.vx || 0) - nx * 0.35;
        b1.vy = (b1.vy || 0) - ny * 0.35;
        b2.vx = (b2.vx || 0) + nx * 0.35;
        b2.vy = (b2.vy || 0) + ny * 0.35;
      }
    }
  }
  for (let i = bs.length - 1; i >= 0; i--) {
    const drone = bs[i];
    if (!drone || !drone.isDrone) continue;
    for (let j = bs.length - 1; j >= 0; j--) {
      if (i === j) continue;
      const other = bs[j];
      if (!other || other.isDrone) continue;
      const sameOwner = other.ownerId && other.ownerId === drone.ownerId;
      const sameTeam = room.type === '2tdm' && other.team && drone.team && other.team === drone.team;
      if (sameOwner || sameTeam) continue;
      const dx = other.x - drone.x;
      const dy = other.y - drone.y;
      const dist = Math.hypot(dx, dy);
      const minDist = (drone.radius || DRONE_HITBOX_RADIUS) + (other.radius || 8);
      if (dist < minDist && dist > 0.0001) {
        const nx = dx / dist;
        const ny = dy / dist;
        const dPen = drone.penetration || 1;
        const oPen = other.penetration || 1;
        const dDmg = (drone.damage || 12) * dPen;
        const oDmg = (other.damage || 10) * oPen;
        if (drone.isPlayerDrone === true) {
          drone.droneHp = (drone.droneHp !== undefined ? drone.droneHp : 32) - oDmg;
        } else {
          drone.damage = (drone.damage || 12) - oDmg * 0.5;
          drone.life = (drone.life || 1) - Math.max(1, Math.round(oDmg * 0.25));
        }
        other.damage = (other.damage || 10) - dDmg * 0.5;
        other.life = (other.life || 1) - Math.max(1, Math.round(dDmg * 0.25));
        drone.vx = (drone.vx || 0) - nx * 1.4;
        drone.vy = (drone.vy || 0) - ny * 1.4;
        other.vx = (other.vx || 0) + nx * 1.4;
        other.vy = (other.vy || 0) + ny * 1.4;
        if (other.damage <= 0.35 || other.life <= 0) {
          bs.splice(j, 1);
          if (j < i) i--;
        }
        if (drone.damage <= 0.35 || drone.life <= 0 || (drone.isPlayerDrone === true && drone.droneHp <= 0)) {
          bs.splice(i, 1);
          break;
        }
      }
    }
  }
}

const _origStepRoomPhysics = typeof stepRoomPhysics === 'function' ? stepRoomPhysics : null;
if (_origStepRoomPhysics) {
  stepRoomPhysics = function(room, dt) {
    const res = _origStepRoomPhysics.call(this, room, dt);
    stepRoomDronePhysics(room);
    return res;
  };
}
