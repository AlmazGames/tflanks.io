const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const INDEX_PATH = path.join(__dirname, 'index.html');
const WORLD_SIZE = 2400;
const TICK_RATE = 30;

const SHAPE_TYPES = [
  { sides: 4, radius: 22, color: '#ffe869', hp: 30,  scoreMin: 20,    scoreMax: 55,    mass: 1.0,  weight: 0.43 },
  { sides: 3, radius: 24, color: '#fc7677', hp: 50,  scoreMin: 110,   scoreMax: 185,   mass: 1.8,  weight: 0.24 },
  { sides: 5, radius: 34, color: '#768dfc', hp: 192, scoreMin: 1450,  scoreMax: 2200,  mass: 4.5,  weight: 0.14 },
  { sides: 6, radius: 42, color: '#6ee38a', hp: 399, scoreMin: 5500,  scoreMax: 7500,  mass: 7.2,  weight: 0.095 },
  { sides: 7, radius: 50, color: '#ff9f5a', hp: 728, scoreMin: 11000, scoreMax: 18500, mass: 10.0, weight: 0.065 },
  { sides: 8, radius: 58, color: '#6b3fa0', hp: 840, scoreMin: 22000, scoreMax: 34000, mass: 13.5, weight: 0.03 }
];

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
    x: Math.random() * (WORLD_SIZE - 140) + 70,
    y: Math.random() * (WORLD_SIZE - 140) + 70,
    vx: (Math.random() - 0.5) * 0.4,
    vy: (Math.random() - 0.5) * 0.4,
    angle: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.015,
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
  { id: 'bot_0', name: '[bot] iajaj', preferredClass: 'twin',        baseSpeed: 4.6, aimJitter: 0.07 },
  { id: 'bot_1', name: '[bot] Vexor', preferredClass: 'flank_guard', baseSpeed: 5.1, aimJitter: 0.12 },
  { id: 'bot_2', name: '[bot] Kiro',  preferredClass: 'heavy',       baseSpeed: 4.5, aimJitter: 0.10 },
  { id: 'bot_3', name: '[bot] Neko',  preferredClass: 'sniper',      baseSpeed: 4.3, aimJitter: 0.05 },
  { id: 'bot_4', name: '[bot] Zorg',  preferredClass: 'twin',        baseSpeed: 4.8, aimJitter: 0.10 },
  { id: 'bot_5', name: '[bot] Mita',  preferredClass: 'flank_guard', baseSpeed: 4.6, aimJitter: 0.09 }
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
    radius: 26,
    angle: ang,
    color: '#fc7677',
    speed: cfg.baseSpeed,
    aimJitter: cfg.aimJitter,
    hp: 100,
    maxHp: 100,
    score: 150 + idx * 90,
    reload: 18 + idx * 4,
    wanderAngle: ang + 0.5,
    decisionTimer: idx * 4,
    respawnTimer: 0
  };
}

const bots = BOT_CONFIGS.map(createBot);
const players = new Map();
const bullets = [];
let nextBulletId = 1;
let nextPlayerId = 1;

function spawnBullet(ownerId, ownerType, x, y, angle, speed, radius, damage, life, color) {
  bullets.push({
    id: 'b_' + (nextBulletId++),
    ownerId,
    ownerType,
    x: x + Math.cos(angle) * 38,
    y: y + Math.sin(angle) * 38,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius,
    damage,
    life,
    color
  });
}

function stepSimulation() {
  for (const p of players.values()) {
    if (!p.alive) continue;
    const speed = 4.7 * (1 + (p.stats.movementSpeed || 0) * 0.045);
    const targetVx = (p.input.moveX || 0) * speed;
    const targetVy = (p.input.moveY || 0) * speed;
    p.vx += (targetVx - p.vx) * 0.25;
    p.vy += (targetVy - p.vy) * 0.25;
    p.x += p.vx;
    p.y += p.vy;
    p.angle = typeof p.input.angle === 'number' ? p.input.angle : p.angle;

    p.x = Math.max(p.radius, Math.min(WORLD_SIZE - p.radius, p.x));
    p.y = Math.max(p.radius, Math.min(WORLD_SIZE - p.radius, p.y));

    if (p.score >= 3900 && p.tankClass === 'tank') {
      p.tankClass = 'twin';
    }

    p.maxHp = 100 + (p.stats.maxHealth || 0) * 14;
    if (p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + 0.08 * (1 + (p.stats.healthRegen || 0) * 0.2));
    }

    if (p.reload > 0) p.reload--;
    if (p.input.shooting && p.reload <= 0) {
      const bSpeed = 9.2 * (1 + (p.stats.bulletSpeed || 0) * 0.04);
      const bDmg = 16 * (1 + (p.stats.bulletDamage || 0) * 0.07);
      const reloadBase = Math.max(8, Math.round(18 * (1 - (p.stats.reload || 0) * 0.05)));
      if (p.tankClass === 'twin') {
        const perpX = -Math.sin(p.angle) * 7;
        const perpY = Math.cos(p.angle) * 7;
        spawnBullet(p.id, 'player', p.x + perpX, p.y + perpY, p.angle, bSpeed, 7.6, bDmg * 0.72, 68, p.color);
        spawnBullet(p.id, 'player', p.x - perpX, p.y - perpY, p.angle, bSpeed, 7.6, bDmg * 0.72, 68, p.color);
        p.reload = Math.max(6, Math.round(reloadBase * 0.75));
      } else {
        spawnBullet(p.id, 'player', p.x, p.y, p.angle, bSpeed, 9.8, bDmg, 70, p.color);
        p.reload = reloadBase;
      }
      p.recoil = 6;
    } else if (p.recoil > 0) {
      p.recoil *= 0.82;
    }
  }

  for (let i = 0; i < bots.length; i++) {
    const b = bots[i];
    if (b.respawnTimer > 0) {
      b.respawnTimer--;
      if (b.respawnTimer <= 0) {
        b.hp = b.maxHp;
        b.x = Math.random() * (WORLD_SIZE - 240) + 120;
        b.y = Math.random() * (WORLD_SIZE - 240) + 120;
        b.score = Math.floor(b.score * 0.35);
      }
      continue;
    }

    b.tankClass = b.score >= 3900 ? b.preferredClass : 'tank';
    b.decisionTimer--;
    if (b.decisionTimer <= 0) {
      b.decisionTimer = 14 + i * 2;
      let nearestShape = null;
      let bestD = 520;
      for (const s of shapes) {
        const d = Math.hypot(s.x - b.x, s.y - b.y);
        if (d < bestD) {
          bestD = d;
          nearestShape = s;
        }
      }
      if (nearestShape) {
        b.wanderAngle = Math.atan2(nearestShape.y - b.y, nearestShape.x - b.x);
        b.angle = b.wanderAngle + (Math.random() - 0.5) * b.aimJitter;
      } else {
        b.wanderAngle += (Math.random() - 0.5) * 1.1;
        b.angle = b.wanderAngle;
      }
      if (b.x < 120) b.wanderAngle = 0;
      if (b.x > WORLD_SIZE - 120) b.wanderAngle = Math.PI;
      if (b.y < 120) b.wanderAngle = Math.PI * 0.5;
      if (b.y > WORLD_SIZE - 120) b.wanderAngle = -Math.PI * 0.5;
    }

    b.vx += (Math.cos(b.wanderAngle) * b.speed - b.vx) * 0.16;
    b.vy += (Math.sin(b.wanderAngle) * b.speed - b.vy) * 0.16;
    b.x = Math.max(b.radius, Math.min(WORLD_SIZE - b.radius, b.x + b.vx));
    b.y = Math.max(b.radius, Math.min(WORLD_SIZE - b.radius, b.y + b.vy));

    if (b.reload > 0) b.reload--;
    if (b.reload <= 0) {
      spawnBullet(b.id, 'bot', b.x, b.y, b.angle, 8.2, 9.0, 12, 65, b.color);
      b.reload = 24;
    }
  }

  while (shapes.length < 65) shapes.push(createShape());
  for (const s of shapes) {
    s.x += s.vx;
    s.y += s.vy;
    s.vx *= 0.98;
    s.vy *= 0.98;
    s.angle += s.rotSpeed;
    if (s.x < s.radius) { s.x = s.radius; s.vx *= -1; }
    if (s.x > WORLD_SIZE - s.radius) { s.x = WORLD_SIZE - s.radius; s.vx *= -1; }
    if (s.y < s.radius) { s.y = s.radius; s.vy *= -1; }
    if (s.y > WORLD_SIZE - s.radius) { s.y = WORLD_SIZE - s.radius; s.vy *= -1; }
  }

  for (let i = bullets.length - 1; i >= 0; i--) {
    const bl = bullets[i];
    bl.x += bl.vx;
    bl.y += bl.vy;
    bl.life--;
    if (bl.life <= 0 || bl.x < 0 || bl.x > WORLD_SIZE || bl.y < 0 || bl.y > WORLD_SIZE) {
      bullets.splice(i, 1);
      continue;
    }

    let hit = false;
    for (let j = shapes.length - 1; j >= 0; j--) {
      const s = shapes[j];
      if (Math.hypot(bl.x - s.x, bl.y - s.y) < bl.radius + s.radius) {
        s.hp -= bl.damage;
        s.vx += bl.vx * 0.08 / Math.pow(s.mass, 0.5);
        s.vy += bl.vy * 0.08 / Math.pow(s.mass, 0.5);
        hit = true;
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
    if (hit) {
      bullets.splice(i, 1);
      continue;
    }

    if (bl.ownerType !== 'bot') {
      for (const botObj of bots) {
        if (botObj.respawnTimer > 0) continue;
        if (Math.hypot(bl.x - botObj.x, bl.y - botObj.y) < bl.radius + botObj.radius) {
          botObj.hp -= bl.damage;
          hit = true;
          if (botObj.hp <= 0) {
            botObj.respawnTimer = 180;
            if (bl.ownerType === 'player' && players.has(bl.ownerId)) {
              players.get(bl.ownerId).score += Math.max(150, Math.round(botObj.score * 0.35));
            }
          }
          break;
        }
      }
    }
    if (hit) {
      bullets.splice(i, 1);
      continue;
    }

    for (const [pid, p] of players.entries()) {
      if (!p.alive || pid === bl.ownerId) continue;
      if (Math.hypot(bl.x - p.x, bl.y - p.y) < bl.radius + p.radius) {
        p.hp -= bl.damage;
        hit = true;
        if (p.hp <= 0) {
          p.alive = false;
          p.hp = 0;
          if (bl.ownerType === 'player' && players.has(bl.ownerId)) {
            players.get(bl.ownerId).score += Math.max(200, Math.round(p.score * 0.4));
          }
          if (p.ws && p.ws.readyState === 1) {
            p.ws.send(JSON.stringify({ type: 'dead' }));
          }
        }
        break;
      }
    }
    if (hit) {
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
    radius: 26,
    angle: 0,
    color: '#00b2e1',
    hp: 100,
    maxHp: 100,
    score: 0,
    tankClass: 'tank',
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
      playerState.x = WORLD_SIZE * 0.5 + (Math.random() - 0.5) * 260;
      playerState.y = WORLD_SIZE * 0.5 + (Math.random() - 0.5) * 260;
    } else if (msg.type === 'input') {
      playerState.input = {
        moveX: Math.max(-1, Math.min(1, Number(msg.moveX) || 0)),
        moveY: Math.max(-1, Math.min(1, Number(msg.moveY) || 0)),
        angle: Number(msg.angle) || 0,
        shooting: Boolean(msg.shooting)
      };
    }
  });

  ws.on('close', () => {
    players.delete(id);
  });
  ws.on('error', () => {
    players.delete(id);
  });
});

setInterval(() => {
  stepSimulation();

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
