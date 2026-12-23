function darkenColor(hex, percent = 28) {
    if (typeof hex !== 'string') return '#000000';
    let clean = hex.trim().replace(/^#/, '');
    if (clean.length === 3) {
        clean = clean.split('').map(ch => ch + ch).join('');
    }
    if (clean.length !== 6) return hex;
    const num = parseInt(clean, 16);
    if (Number.isNaN(num)) return hex;
    const factor = Math.max(0, Math.min(1, 1 - percent / 100));
    const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 255) * factor)));
    const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 255) * factor)));
    const b = Math.max(0, Math.min(255, Math.round((num & 255) * factor)));
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

function drawOverguardSpawner(ctx, recoilOffset = 0, scaleMult = 1.0, strokeWidth = 5, outlineDarken = 30) {
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, outlineDarken);
const recoil = (Number(recoilOffset) || 0) * scaleMult;
ctx.save();
ctx.beginPath();
ctx.moveTo((0 - recoil) * scaleMult, -7.2 * scaleMult);
ctx.lineTo((35 - recoil) * scaleMult, -11.5 * scaleMult);
ctx.lineTo((35 - recoil) * scaleMult, 11.5 * scaleMult);
ctx.lineTo((0 - recoil) * scaleMult, 7.2 * scaleMult);
ctx.closePath();
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.lineJoin = 'round';
ctx.stroke();
ctx.restore();
}

function drawDirectorSpawner(ctx, recoilOffset = 0, scaleMult = 1.0, strokeWidth = 5, outlineDarken = 30) {
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, outlineDarken);
const recoil = (Number(recoilOffset) || 0) * scaleMult;
ctx.save();
ctx.beginPath();
ctx.moveTo((0 - recoil) * scaleMult, -8.5 * scaleMult);
ctx.lineTo((40 - recoil) * scaleMult, -13.5 * scaleMult);
ctx.lineTo((40 - recoil) * scaleMult, 13.5 * scaleMult);
ctx.lineTo((0 - recoil) * scaleMult, 8.5 * scaleMult);
ctx.closePath();
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.lineJoin = 'round';
ctx.stroke();
ctx.restore();
}

function drawTaperedBarrel(ctx, xStart, length, widthBase, widthTip, cornerRadius, fillColor, strokeColor, lineWidth = 5) {
const halfBase = widthBase * 0.5;
const halfTip = widthTip * 0.5;
const x0 = xStart;
const x1 = xStart + length;
const r = Math.max(0.5, Math.min(cornerRadius, length * 0.25, halfTip * 0.6));
ctx.save();
ctx.beginPath();
ctx.moveTo(x0, -halfBase);
ctx.lineTo(x1 - r, -halfTip);
ctx.quadraticCurveTo(x1, -halfTip, x1, -halfTip + r);
ctx.lineTo(x1, halfTip - r);
ctx.quadraticCurveTo(x1, halfTip, x1 - r, halfTip);
ctx.lineTo(x0, halfBase);
ctx.closePath();
ctx.fillStyle = fillColor;
ctx.fill();
ctx.lineWidth = lineWidth;
ctx.strokeStyle = strokeColor;
ctx.lineJoin = 'round';
ctx.stroke();
ctx.restore();
}
function drawMachineGunBarrels(ctx, recoilOffset, scaleMult = 1.0, strokeWidth = 5, outlineDarken = 30) {
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, outlineDarken);
const kick = Math.max(0, Number(recoilOffset) || 0) * 0.72;
drawTaperedBarrel(
ctx,
(-kick * 0.35) * scaleMult,
42 * scaleMult,
18 * scaleMult,
30 * scaleMult,
2.6 * scaleMult,
barrelColor,
barrelStroke,
strokeWidth
);
}
function drawSprayerBarrels(ctx, recoilOffset, subRecoilOffset, scaleMult = 1.0, strokeWidth = 5, outlineDarken = 30) {
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, outlineDarken);
const subKick = Math.max(0, Number(subRecoilOffset) || 0) * 0.72;
const mainKick = Math.max(0, Number(recoilOffset) || 0) * 0.72;
// 1. Длинный узкий передний ствол (реагирует на repeaterSubRecoil)
ctx.save();
ctx.beginPath();
ctx.roundRect(
(-subKick * 0.35) * scaleMult,
(-13 * 0.5) * scaleMult,
50 * scaleMult,
13 * scaleMult,
2.2 * scaleMult
);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.stroke();
ctx.restore();
// 2. Трапециевидный ствол как у Machine Gun поверх него (реагирует на recoilOffset)
drawTaperedBarrel(
ctx,
(-mainKick * 0.35) * scaleMult,
42 * scaleMult,
18 * scaleMult,
30 * scaleMult,
2.6 * scaleMult,
barrelColor,
barrelStroke,
strokeWidth
);
}
function drawStreamlinerBarrels(ctx, recoilOffset, scaleMult = 1.0, strokeWidth = 5, outlineDarken = 30) {
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, outlineDarken);
const kick = Math.max(0, Number(recoilOffset) || 0) * 0.72;
const lengths = [72, 65, 58, 51, 44];
const width = 24;
const x0 = (-kick * 0.35) * scaleMult;
const w = width * scaleMult;
const r = Math.min(2.6 * scaleMult, w * 0.25);
for (let i = 0; i < lengths.length; i++) {
const len = lengths[i] * scaleMult;
ctx.save();
ctx.beginPath();
ctx.roundRect(x0, -w * 0.5, len, w, r);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.lineJoin = 'round';
ctx.stroke();
ctx.restore();
}
}
function drawAutoTurret(ctx, turretAngle, recoilOffset = 0, fillColor = '#00b2e1', scaleMult = 1.0, strokeWidth = 4.2, domeStrokeWidth = 4.2) {
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, 30);
const kick = Math.max(0, Number(recoilOffset) || 0) * 0.72;
const r = 26 * scaleMult;
const barrelLen = r * 0.92;
const barrelW = r * 0.44;
const domeR = r * 0.48;
ctx.save();
ctx.rotate(turretAngle);
// Небольшой прямоугольный ствол авто-турели с учётом отката
ctx.beginPath();
ctx.roundRect((-kick * 0.35) * scaleMult, -barrelW * 0.5, barrelLen, barrelW, 2.2 * scaleMult);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.stroke();
// Серый круглый купол-шайба поверх основания ствола турели
ctx.beginPath();
ctx.arc(0, 0, domeR, 0, Math.PI * 2);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = domeStrokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.stroke();
ctx.restore();
}
function drawHeavy3Turrets(ctx, baseAngle, heavy3Angles, heavy3Recoils, r, strokeWidth = 4.2) {
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, 30);
const angles = Array.isArray(heavy3Angles) && heavy3Angles.length === 3 ? heavy3Angles : [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
const recoils = Array.isArray(heavy3Recoils) && heavy3Recoils.length === 3 ? heavy3Recoils : [0, 0, 0];

for (let idx = 0; idx < 3; idx++) {
const mountAngle = baseAngle + (idx * 2 * Math.PI) / 3;
const turretAngle = typeof angles[idx] === 'number' ? angles[idx] : mountAngle;
const kick = Math.max(0, Number(recoils[idx]) || 0) * 0.72;

const mx = Math.cos(mountAngle) * r * 0.86;
const my = Math.sin(mountAngle) * r * 0.86;

const barrelLen = r * 0.90;
const barrelW = r * 0.64;
const hingeR = r * 0.54;

ctx.save();
ctx.translate(mx, my);
ctx.rotate(turretAngle);

// 1. Нижний слой: широкий серый прямоугольный ствол
ctx.beginPath();
ctx.roundRect(-kick * 0.35, -barrelW * 0.5, barrelLen, barrelW, 2.8);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.lineJoin = 'round';
ctx.stroke();

// 2. Средний слой: массивный серый круглый шарнир
ctx.beginPath();
ctx.arc(0, 0, hingeR, 0, Math.PI * 2);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.stroke();

ctx.restore();
}
}
function drawAuto5Turrets(ctx, baseAngle, auto5Angles, auto5Recoils, r, strokeWidth = 4.2) {
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, 30);
const angles = Array.isArray(auto5Angles) && auto5Angles.length === 5 ? auto5Angles : [0, 1, 2, 3, 4].map(i => (i * 2 * Math.PI) / 5);
const recoils = Array.isArray(auto5Recoils) && auto5Recoils.length === 5 ? auto5Recoils : [0, 0, 0, 0, 0];

for (let idx = 0; idx < 5; idx++) {
const mountAngle = baseAngle + (idx * 2 * Math.PI) / 5;
const turretAngle = typeof angles[idx] === 'number' ? angles[idx] : mountAngle;
const kick = Math.max(0, Number(recoils[idx]) || 0) * 0.72;

const mx = Math.cos(mountAngle) * r * 0.88;
const my = Math.sin(mountAngle) * r * 0.88;

const barrelLen = r * 0.88;
const barrelW = r * 0.44;
const hingeR = r * 0.44;

ctx.save();
ctx.translate(mx, my);
ctx.rotate(turretAngle);

// 1. Нижний слой: серый прямоугольный ствол
ctx.beginPath();
ctx.roundRect(-kick * 0.35, -barrelW * 0.5, barrelLen, barrelW, 2.2);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.lineJoin = 'round';
ctx.stroke();

// 2. Средний слой: серый круглый шарнир
ctx.beginPath();
ctx.arc(0, 0, hingeR, 0, Math.PI * 2);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.stroke();

ctx.restore();
}
}
function drawAuto3Turrets(ctx, baseAngle, auto3Angles, auto3Recoils, r, strokeWidth = 4.2) {
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, 30);
const angles = Array.isArray(auto3Angles) && auto3Angles.length === 3 ? auto3Angles : [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
const recoils = Array.isArray(auto3Recoils) && auto3Recoils.length === 3 ? auto3Recoils : [0, 0, 0];

for (let idx = 0; idx < 3; idx++) {
const mountAngle = baseAngle + (idx * 2 * Math.PI) / 3;
const turretAngle = typeof angles[idx] === 'number' ? angles[idx] : mountAngle;
const kick = Math.max(0, Number(recoils[idx]) || 0) * 0.72;

const mx = Math.cos(mountAngle) * r * 0.88;
const my = Math.sin(mountAngle) * r * 0.88;

const barrelLen = r * 0.88;
const barrelW = r * 0.44;
const hingeR = r * 0.44;

ctx.save();
ctx.translate(mx, my);
ctx.rotate(turretAngle);

// 1. Нижний слой: серый прямоугольный ствол
ctx.beginPath();
ctx.roundRect(-kick * 0.35, -barrelW * 0.5, barrelLen, barrelW, 2.2);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.lineJoin = 'round';
ctx.stroke();

// 2. Средний слой: серый круглый шарнир
ctx.beginPath();
ctx.arc(0, 0, hingeR, 0, Math.PI * 2);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.stroke();

ctx.restore();
}
}
function drawRearAutoTurrets(ctx, baseAngle, rearAngles, rearRecoils, r, strokeWidth = 4.2) {
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, 30);
const mountAngles = [baseAngle + 2.45, baseAngle - 2.45];
const recoils = Array.isArray(rearRecoils) && rearRecoils.length === 2 ? rearRecoils : [0, 0];

for (let idx = 0; idx < 2; idx++) {
const mountAngle = mountAngles[idx];
const turretAngle = (Array.isArray(rearAngles) && typeof rearAngles[idx] === 'number') ? rearAngles[idx] : mountAngle;
const kick = Math.max(0, Number(recoils[idx]) || 0) * 0.72;

const mx = Math.cos(mountAngle) * r * 0.88;
const my = Math.sin(mountAngle) * r * 0.88;

const barrelLen = r * 0.88;
const barrelW = r * 0.44;
const hingeR = r * 0.44;

ctx.save();
ctx.translate(mx, my);
ctx.rotate(turretAngle);

ctx.beginPath();
ctx.roundRect(-kick * 0.35, -barrelW * 0.5, barrelLen, barrelW, 2.2);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.lineJoin = 'round';
ctx.stroke();

ctx.beginPath();
ctx.arc(0, 0, hingeR, 0, Math.PI * 2);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.stroke();

ctx.restore();
}
}

function drawPentaShotBarrels(ctx, recoilOffset, scaleMult = 1.0, strokeWidth = 5, outlineDarken = 30) {
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, outlineDarken);
const kick = Math.max(0, Number(recoilOffset) || 0) * 0.72;
const x0 = (-kick * 0.35) * scaleMult;
const outerAngles = [-0.76, 0.76];
const midAngles = [-0.38, 0.38];
for (const a of outerAngles) {
ctx.save();
ctx.rotate(a);
ctx.beginPath();
ctx.roundRect(x0, (-17 * 0.5) * scaleMult, 36 * scaleMult, 17 * scaleMult, 2.4 * scaleMult);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.stroke();
ctx.restore();
}
for (const a of midAngles) {
ctx.save();
ctx.rotate(a);
ctx.beginPath();
ctx.roundRect(x0, (-18 * 0.5) * scaleMult, 41 * scaleMult, 18 * scaleMult, 2.5 * scaleMult);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.stroke();
ctx.restore();
}
ctx.beginPath();
ctx.roundRect(x0, (-19 * 0.5) * scaleMult, 46 * scaleMult, 19 * scaleMult, 2.6 * scaleMult);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.stroke();
}
function drawSpreadShotBarrels(ctx, recoilOffset, scaleMult = 1.0, strokeWidth = 5, outlineDarken = 30) {
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, outlineDarken);
const kick = Math.max(0, Number(recoilOffset) || 0) * 0.72;
const x0 = (-kick * 0.35) * scaleMult;
const angles = [1.30, 1.04, 0.78, 0.52, 0.26];
const lens = [30, 32, 34, 36, 38];
for (const sign of [-1, 1]) {
for (let i = 0; i < angles.length; i++) {
ctx.save();
ctx.rotate(sign * angles[i]);
ctx.beginPath();
ctx.roundRect(x0, (-11 * 0.5) * scaleMult, lens[i] * scaleMult, 11 * scaleMult, 2.0 * scaleMult);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.stroke();
ctx.restore();
}
}
ctx.beginPath();
ctx.roundRect(x0, (-21 * 0.5) * scaleMult, 46 * scaleMult, 21 * scaleMult, 2.8 * scaleMult);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = barrelStroke;
ctx.stroke();
}

const CLASS_UNLOCK_LEVEL = 15;
const TWIN_EVOLUTION_LEVEL = 30;
const TIER45_EVOLUTION_LEVEL = 45;
const TANK_CLASSES = {
tank: {
id: 'tank', label: 'Tank', tier: 1, zoom: 1.0, reloadMult: 1.0,
card: { cardBg: '#d8d8d8', cardBorder: '#666666', barBg: 'rgba(64, 64, 64, 0.78)' },
evolutions: ['twin', 'sniper', 'heavy', 'flank_guard', 'machine_gun', 'auto_tank', 'director'],
drawBarrels: (ctx, { drawGun }) => drawGun(0 - player.recoilOffset, -11, 44, 22, 3),
drawPreview: (ctx, { drawBarrel }) => drawBarrel(0, -4.5, 22, 9, 1.5),
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => drawMiniBarrel(0, -radius * 0.5, radius * 1.65, radius * 1.0, 1.5),
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 1.0, 10, 36, 1.0, 1.0, 42, 0);
player.recoilVx -= cosA * 0.95;
player.recoilVy -= sinA * 0.95;
player.recoilVel = Math.max(player.recoilVel, 1.45);
player.recoilOffset = Math.min(13, Math.max(player.recoilOffset, 3.5));
},
resetState: () => { player.recoilOffset = 0; player.recoilVel = 0; }
},
twin: {
id: 'twin', label: 'Twin', tier: 15, zoom: 1.0, reloadMult: 0.62,
card: { cardBg: '#7be3f2', cardBorder: '#439aa8', barBg: 'rgba(54, 134, 148, 0.72)' },
evolutions: ['crossfire', 'twin_flank', 'big', 'triple_shot', 'twin_auto', 'trio'],
drawBarrels: (ctx, { drawGun }) => {
drawGun(0 - twinRecoilTop, -18.5, 44, 18.5, 2.5);
drawGun(0 - twinRecoilBot, 0, 44, 18.5, 2.5);
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -9.2, 21, 9.2, 1.5);
drawBarrel(0, 0, 21, 9.2, 1.5);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const thick = radius * 0.88;
drawMiniBarrel(0, -thick, radius * 1.55, thick, 1.2);
drawMiniBarrel(0, 0, radius * 1.55, thick, 1.2);
},
shoot: ({ cosA, sinA }) => {
const isTop = twinSideToggle === 0;
twinSideToggle = 1 - twinSideToggle;
const sideOffset = isTop ? -6.25 : 6.25;
spawnClassBullet(player.angle, 0.98, 7.6, 35, 0.72, 0.86, 42, sideOffset);
if (isTop) {
twinRecoilTopVel = Math.max(twinRecoilTopVel, 1.45);
twinRecoilTop = Math.min(12, Math.max(twinRecoilTop, 3.8));
} else {
twinRecoilBotVel = Math.max(twinRecoilBotVel, 1.45);
twinRecoilBot = Math.min(12, Math.max(twinRecoilBot, 3.8));
}
player.recoilVx -= cosA * 0.52;
player.recoilVy -= sinA * 0.52;
},
resetState: () => { twinSideToggle = 0; twinRecoilTop = 0; twinRecoilTopVel = 0; twinRecoilBot = 0; twinRecoilBotVel = 0;
trioBarrelIndex = 0; trioRecoils = [0, 0, 0]; trioRecoilVels = [0, 0, 0]; }
},
sniper: {
id: 'sniper', label: 'Sniper', tier: 15, zoom: 0.85, reloadMult: 1.32,
card: { cardBg: '#b8ee8c', cardBorder: '#6ea345', barBg: 'rgba(84, 132, 48, 0.72)' },
evolutions: ['big', 'longshot', 'repeater'],
drawBarrels: (ctx, { drawGun }) => drawGun(0 - player.recoilOffset, -9.5, 55, 19, 3),
drawPreview: (ctx, { drawBarrel }) => drawBarrel(0, -3.9, 25, 7.8, 1.5),
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => drawMiniBarrel(0, -radius * 0.42, radius * 2.05, radius * 0.84, 1.4),
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 1.26, 8.6, 48, 1.12, 1.02, 54, 0);
player.recoilVx -= cosA * 1.25;
player.recoilVy -= sinA * 1.25;
player.recoilVel = Math.max(player.recoilVel, 1.75);
player.recoilOffset = Math.min(15, Math.max(player.recoilOffset, 4.5));
},
resetState: () => { player.recoilOffset = 0; player.recoilVel = 0; }
},
heavy: {
id: 'heavy', label: 'Heavy', tier: 15, zoom: 1.0, reloadMult: 1.12,
card: { cardBg: '#f4898a', cardBorder: '#a84748', barBg: 'rgba(138, 52, 54, 0.72)' },
evolutions: ['big'],
drawBarrels: (ctx, { drawGun }) => drawGun(0 - player.recoilOffset, -13.25, 45, 26.5, 3.2),
drawPreview: (ctx, { drawBarrel }) => drawBarrel(0, -5.6, 23, 11.2, 1.7),
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => drawMiniBarrel(0, -radius * 0.62, radius * 1.72, radius * 1.24, 1.5),
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 0.96, 11.6, 38, 1.24, 1.20, 44, 0);
player.recoilVx -= cosA * 1.32;
player.recoilVy -= sinA * 1.32;
player.recoilVel = Math.max(player.recoilVel, 1.72);
player.recoilOffset = Math.min(14.5, Math.max(player.recoilOffset, 4.4));
},
resetState: () => { player.recoilOffset = 0; player.recoilVel = 0; }
},
flank_guard: {
id: 'flank_guard', label: 'Flank Guard', tier: 15, zoom: 1.0, reloadMult: 0.60,
card: { cardBg: '#f7de86', cardBorder: '#a88f38', barBg: 'rgba(136, 112, 36, 0.72)' },
evolutions: ['twin_flank', 'crossfire', 'jet', 'warden', 'overguard'],
drawBarrels: (ctx, { drawGun }) => {
drawGun(0 - player.recoilOffset, -10.5, 43, 21, 3);
drawGun(-39 + flankRecoilBack, -9.5, 39, 19, 3);
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -4.4, 20, 8.8, 1.5);
drawBarrel(-19, -4.0, 19, 8.0, 1.5);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
drawMiniBarrel(0, -radius * 0.48, radius * 1.55, radius * 0.96, 1.4);
drawMiniBarrel(-radius * 1.45, -radius * 0.44, radius * 1.45, radius * 0.88, 1.4);
},
shoot: ({ cosA, sinA }) => {
const isFrontShot = flankSideToggle === 0;
flankSideToggle = 1 - flankSideToggle;
if (isFrontShot) {
spawnClassBullet(player.angle, 1.02, 9.6, 36, 0.95, 0.96, 43, 0);
player.recoilVx -= cosA * 0.95;
player.recoilVy -= sinA * 0.95;
player.recoilVel = Math.max(player.recoilVel, 1.65);
player.recoilOffset = Math.min(14, Math.max(player.recoilOffset, 4.5));
} else {
const backAngle = player.angle + Math.PI;
const backCos = Math.cos(backAngle);
const backSin = Math.sin(backAngle);
spawnClassBullet(backAngle, 0.98, 9.2, 35, 0.90, 0.92, 41, 0);
player.recoilVx -= backCos * 0.95;
player.recoilVy -= backSin * 0.95;
flankRecoilBackVel = Math.max(flankRecoilBackVel, 1.65);
flankRecoilBack = Math.min(14, Math.max(flankRecoilBack, 4.5));
}
},
resetState: () => { flankRecoilBack = 0; flankRecoilBackVel = 0; flankSideToggle = 0; player.recoilOffset = 0; player.recoilVel = 0; }
},
crossfire: {
id: 'crossfire', label: 'Crossfire', tier: 30, zoom: 1.0, reloadMult: 0.96,
card: { cardBg: '#7be3f2', cardBorder: '#439aa8', barBg: 'rgba(54, 134, 148, 0.72)' },
evolutions: ['star', 'triad'],
drawBarrels: (ctx, { drawGun }) => {
drawGun(0 - player.recoilOffset, -10.5, 44, 21, 3);
drawGun(-44 + player.recoilOffset, -10.5, 44, 21, 3);
drawGun(-10.5, -44 + player.recoilOffset, 21, 44, 3);
drawGun(-10.5, 0 - player.recoilOffset, 21, 44, 3);
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(-19, -4.4, 38, 8.8, 1.5);
drawBarrel(-4.4, -19, 8.8, 38, 1.5);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const thick = radius * 0.86;
drawMiniBarrel(-radius * 1.55, -thick * 0.5, radius * 3.1, thick, 1.2);
drawMiniBarrel(-thick * 0.5, -radius * 1.55, thick, radius * 3.1, 1.2);
},
shoot: () => {
for (let k = 0; k < 4; k++) {
const dir = player.angle + (k * Math.PI) / 2;
spawnClassBullet(dir, 0.98, 8.8, 36, 0.78, 0.90, 42, 0);
}
player.recoilVel = Math.max(player.recoilVel, 1.45);
player.recoilOffset = Math.min(13, Math.max(player.recoilOffset, 3.8));
},
resetState: () => { crossfireRecoilSide = 0; crossfireRecoilSideVel = 0; player.recoilOffset = 0; player.recoilVel = 0; }
},
twin_flank: {
id: 'twin_flank', label: 'Twin Flank', tier: 30, zoom: 1.0, reloadMult: 0.95,
card: { cardBg: '#b8ee8c', cardBorder: '#6ea345', barBg: 'rgba(84, 132, 48, 0.72)' },
evolutions: ['triad'],
drawBarrels: (ctx, { drawGun }) => {
drawGun(0 - twinRecoilTop, -18.5, 44, 18.5, 2.5);
drawGun(0 - twinRecoilBot, 0, 44, 18.5, 2.5);
drawGun(-44 + twinFlankRecoilBackTop, -18.5, 44, 18.5, 2.5);
drawGun(-44 + twinFlankRecoilBackBot, 0, 44, 18.5, 2.5);
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -9.0, 20, 9.0, 1.5);
drawBarrel(0, 0, 20, 9.0, 1.5);
drawBarrel(-20, -9.0, 20, 9.0, 1.5);
drawBarrel(-20, 0, 20, 9.0, 1.5);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const thick = radius * 0.88;
drawMiniBarrel(0, -thick, radius * 1.55, thick, 1.2);
drawMiniBarrel(0, 0, radius * 1.55, thick, 1.2);
drawMiniBarrel(-radius * 1.55, -thick, radius * 1.55, thick, 1.2);
drawMiniBarrel(-radius * 1.55, 0, radius * 1.55, thick, 1.2);
},
shoot: () => {
fireTwinFlankBarrel('frontTop');
delayedTankShots.push({ delay: 6, barrel: 'frontBot' });
delayedTankShots.push({ delay: 13, barrel: 'backBoth' });
},
resetState: () => {
twinSideToggle = 0; twinRecoilTop = 0; twinRecoilTopVel = 0; twinRecoilBot = 0; twinRecoilBotVel = 0;
twinFlankRecoilBackTop = 0; twinFlankRecoilBackTopVel = 0; twinFlankRecoilBackBot = 0; twinFlankRecoilBackBotVel = 0;
}
},
big: {
id: 'big', label: 'Big', tier: 30, zoom: 1.0, reloadMult: 1.24,
card: { cardBg: '#f4898a', cardBorder: '#a84748', barBg: 'rgba(138, 52, 54, 0.72)' },
evolutions: ['mega', 'rammer', 'heavy_3', 'goliath'],
drawBarrels: (ctx, { drawGun }) => drawGun(0 - player.recoilOffset, -15.5, 46, 31, 3.5),
drawPreview: (ctx, { drawBarrel }) => drawBarrel(0, -7.8, 22, 15.6, 2.0),
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const thick = radius * 1.52;
drawMiniBarrel(0, -thick * 0.5, radius * 1.7, thick, 1.5);
},
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 0.92, 13.6, 40, 1.45, 1.38, 44, 0);
player.recoilVx -= cosA * 1.45;
player.recoilVy -= sinA * 1.45;
player.recoilVel = Math.max(player.recoilVel, 1.85);
player.recoilOffset = Math.min(15, Math.max(player.recoilOffset, 5.2));
},
resetState: () => { player.recoilOffset = 0; player.recoilVel = 0; }
},
rammer: {
id: 'rammer', label: 'Rammer', tier: 45, zoom: 1.0, reloadMult: 0.72,
card: { cardBg: '#f4a261', cardBorder: '#a86228', barBg: 'rgba(138, 78, 30, 0.72)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => {
drawGun(0 - player.recoilOffset, -15.5, 46, 31, 3.5);
const jetSpread = 0.42;
ctx.save();
ctx.rotate(Math.PI - jetSpread);
drawGun(0 - jetBackRecoilTop, -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + jetSpread);
drawGun(0 - jetBackRecoilBot, -7.8, 40, 15.6, 2.8);
ctx.restore();
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -7.8, 22, 15.6, 2.0);
for (const sign of [-1, 1]) {
ctx.save();
ctx.rotate(Math.PI + sign * 0.42);
drawBarrel(0, -3.5, 19.5, 7.0, 1.4);
ctx.restore();
}
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const thick = radius * 1.52;
drawMiniBarrel(0, -thick * 0.5, radius * 1.7, thick, 1.5);
for (const sign of [-1, 1]) {
ctx.save();
ctx.rotate(Math.PI + sign * 0.42);
drawMiniBarrel(0, -radius * 0.36, radius * 1.5, radius * 0.72, 1.3);
ctx.restore();
}
},
shoot: ({ cosA, sinA }) => {
const jetSpread = 0.42;
const backAngle1 = player.angle + Math.PI - jetSpread;
const backAngle2 = player.angle + Math.PI + jetSpread;
spawnClassBullet(backAngle1, 1.05, 7.2, 31, 0.60, 0.76, 40, 0);
spawnClassBullet(backAngle2, 1.05, 7.2, 31, 0.60, 0.76, 40, 0);
jetBackRecoilTopVel = Math.max(jetBackRecoilTopVel, 1.65);
jetBackRecoilTop = Math.min(13, Math.max(jetBackRecoilTop, 4.4));
jetBackRecoilBotVel = Math.max(jetBackRecoilBotVel, 1.65);
jetBackRecoilBot = Math.min(13, Math.max(jetBackRecoilBot, 4.4));
player.recoilVx += cosA * 1.45;
player.recoilVy += sinA * 1.45;
rammerCycleCount = (rammerCycleCount + 1) % 3;
if (rammerCycleCount === 0) {
spawnClassBullet(player.angle, 0.94, 13.6, 40, 1.45, 1.38, 44, 0);
player.recoilVx -= cosA * 1.15;
player.recoilVy -= sinA * 1.15;
player.recoilVel = Math.max(player.recoilVel, 1.85);
player.recoilOffset = Math.min(15, Math.max(player.recoilOffset, 5.2));
}
},
resetState: () => {
jetBackRecoilTop = 0; jetBackRecoilTopVel = 0;
jetBackRecoilBot = 0; jetBackRecoilBotVel = 0;
player.recoilOffset = 0; player.recoilVel = 0;
rammerCycleCount = 0;
}
},
dart: {
id: 'dart', label: 'Dart', tier: 45, zoom: 0.78, reloadMult: 0.86,
card: { cardBg: '#a8e6cf', cardBorder: '#579e82', barBg: 'rgba(66, 130, 106, 0.74)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => {
drawGun(0 - player.recoilOffset, -11.25, 64, 22.5, 3.2);
const jetSpread = 0.42;
ctx.save();
ctx.rotate(Math.PI - jetSpread);
drawGun(0 - jetBackRecoilTop, -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + jetSpread);
drawGun(0 - jetBackRecoilBot, -7.8, 40, 15.6, 2.8);
ctx.restore();
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -4.6, 29, 9.2, 1.6);
for (const sign of [-1, 1]) {
ctx.save();
ctx.rotate(Math.PI + sign * 0.42);
drawBarrel(0, -3.5, 19.5, 7.0, 1.4);
ctx.restore();
}
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
drawMiniBarrel(0, -radius * 0.50, radius * 2.35, radius * 1.00, 1.5);
for (const sign of [-1, 1]) {
ctx.save();
ctx.rotate(Math.PI + sign * 0.42);
drawMiniBarrel(0, -radius * 0.36, radius * 1.5, radius * 0.72, 1.3);
ctx.restore();
}
},
shoot: ({ cosA, sinA }) => {
const jetSpread = 0.42;
const backAngle1 = player.angle + Math.PI - jetSpread;
const backAngle2 = player.angle + Math.PI + jetSpread;
spawnClassBullet(backAngle1, 1.05, 7.2, 31, 0.60, 0.76, 40, 0);
spawnClassBullet(backAngle2, 1.05, 7.2, 31, 0.60, 0.76, 40, 0);
jetBackRecoilTopVel = Math.max(jetBackRecoilTopVel, 1.65);
jetBackRecoilTop = Math.min(13, Math.max(jetBackRecoilTop, 4.4));
jetBackRecoilBotVel = Math.max(jetBackRecoilBotVel, 1.65);
jetBackRecoilBot = Math.min(13, Math.max(jetBackRecoilBot, 4.4));
player.recoilVx += cosA * 1.45;
player.recoilVy += sinA * 1.45;
dartCycleCount = (dartCycleCount + 1) % 2;
if (dartCycleCount === 0) {
spawnClassBullet(player.angle, 1.48, 9.4, 64, 1.18, 1.10, 63, 0);
player.recoilVx -= cosA * 1.35;
player.recoilVy -= sinA * 1.35;
player.recoilVel = Math.max(player.recoilVel, 1.9);
player.recoilOffset = Math.min(16, Math.max(player.recoilOffset, 5.0));
}
},
resetState: () => {
jetBackRecoilTop = 0; jetBackRecoilTopVel = 0;
jetBackRecoilBot = 0; jetBackRecoilBotVel = 0;
player.recoilOffset = 0; player.recoilVel = 0;
dartCycleCount = 0;
viperCycleCount = 0;
hornetCycleCount = 0;
viperCycleCount = 0;
}
},
viper: {
id: 'viper', label: 'Viper', tier: 45, zoom: 0.85, reloadMult: 0.88,
card: { cardBg: '#6ee7b7', cardBorder: '#2e8f6b', barBg: 'rgba(42, 118, 88, 0.74)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => {
drawGun(24 - repeaterSubRecoil, -8.2, 36, 16.4, 2.8);
drawGun(0 - player.recoilOffset, -9.5, 55, 19, 3);
const jetSpread = 0.42;
ctx.save();
ctx.rotate(Math.PI - jetSpread);
drawGun(0 - jetBackRecoilTop, -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + jetSpread);
drawGun(0 - jetBackRecoilBot, -7.8, 40, 15.6, 2.8);
ctx.restore();
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(10.5, -3.5, 16.5, 7.0, 1.4);
drawBarrel(0, -3.9, 25, 7.8, 1.5);
for (const sign of [-1, 1]) {
ctx.save();
ctx.rotate(Math.PI + sign * 0.42);
drawBarrel(0, -3.5, 19.5, 7.0, 1.4);
ctx.restore();
}
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
drawMiniBarrel(radius * 0.9, -radius * 0.36, radius * 1.35, radius * 0.72, 1.3);
drawMiniBarrel(0, -radius * 0.42, radius * 2.05, radius * 0.84, 1.4);
for (const sign of [-1, 1]) {
ctx.save();
ctx.rotate(Math.PI + sign * 0.42);
drawMiniBarrel(0, -radius * 0.36, radius * 1.5, radius * 0.72, 1.3);
ctx.restore();
}
},
shoot: ({ cosA, sinA }) => {
const jetSpread = 0.42;
const backAngle1 = player.angle + Math.PI - jetSpread;
const backAngle2 = player.angle + Math.PI + jetSpread;
spawnClassBullet(backAngle1, 1.05, 7.2, 31, 0.60, 0.76, 40, 0);
spawnClassBullet(backAngle2, 1.05, 7.2, 31, 0.60, 0.76, 40, 0);
jetBackRecoilTopVel = Math.max(jetBackRecoilTopVel, 1.65);
jetBackRecoilTop = Math.min(13, Math.max(jetBackRecoilTop, 4.4));
jetBackRecoilBotVel = Math.max(jetBackRecoilBotVel, 1.65);
jetBackRecoilBot = Math.min(13, Math.max(jetBackRecoilBot, 4.4));
player.recoilVx += cosA * 1.45;
player.recoilVy += sinA * 1.45;
viperCycleCount = (viperCycleCount + 1) % 2;
if (viperCycleCount === 0) {
spawnClassBullet(player.angle, 1.26, 8.6, 48, 1.04, 0.98, 54, 0);
player.recoilVx -= cosA * 1.1;
player.recoilVy -= sinA * 1.1;
player.recoilVel = Math.max(player.recoilVel, 1.75);
player.recoilOffset = Math.min(15, Math.max(player.recoilOffset, 4.5));
delayedTankShots.push({ delay: 8, barrel: 'viperSub' });
}
},
resetState: () => {
jetBackRecoilTop = 0; jetBackRecoilTopVel = 0;
jetBackRecoilBot = 0; jetBackRecoilBotVel = 0;
repeaterSubRecoil = 0; repeaterSubRecoilVel = 0;
player.recoilOffset = 0; player.recoilVel = 0;
viperCycleCount = 0;
}
},
hornet: {
id: 'hornet', label: 'Hornet', tier: 45, zoom: 1.0, reloadMult: 0.68,
card: { cardBg: '#ffe066', cardBorder: '#a88c24', barBg: 'rgba(138, 114, 28, 0.74)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => {
drawGun(0 - twinRecoilTop, -18.5, 44, 18.5, 2.5);
drawGun(0 - twinRecoilBot, 0, 44, 18.5, 2.5);
const jetSpread = 0.42;
ctx.save();
ctx.rotate(Math.PI - jetSpread);
drawGun(0 - jetBackRecoilTop, -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + jetSpread);
drawGun(0 - jetBackRecoilBot, -7.8, 40, 15.6, 2.8);
ctx.restore();
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -9.2, 21, 9.2, 1.5);
drawBarrel(0, 0, 21, 9.2, 1.5);
for (const sign of [-1, 1]) {
ctx.save();
ctx.rotate(Math.PI + sign * 0.42);
drawBarrel(0, -3.5, 19.5, 7.0, 1.4);
ctx.restore();
}
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const thick = radius * 0.88;
drawMiniBarrel(0, -thick, radius * 1.55, thick, 1.2);
drawMiniBarrel(0, 0, radius * 1.55, thick, 1.2);
for (const sign of [-1, 1]) {
ctx.save();
ctx.rotate(Math.PI + sign * 0.42);
drawMiniBarrel(0, -radius * 0.36, radius * 1.5, radius * 0.72, 1.3);
ctx.restore();
}
},
shoot: ({ cosA, sinA }) => {
const isTop = twinSideToggle === 0;
twinSideToggle = 1 - twinSideToggle;
const sideOffset = isTop ? -6.25 : 6.25;
spawnClassBullet(player.angle, 1.02, 7.6, 36, 0.65, 0.80, 42, sideOffset);
if (isTop) {
twinRecoilTopVel = Math.max(twinRecoilTopVel, 1.45);
twinRecoilTop = Math.min(12, Math.max(twinRecoilTop, 3.8));
} else {
twinRecoilBotVel = Math.max(twinRecoilBotVel, 1.45);
twinRecoilBot = Math.min(12, Math.max(twinRecoilBot, 3.8));
}
player.recoilVx -= cosA * 0.25;
player.recoilVy -= sinA * 0.25;
hornetCycleCount = (hornetCycleCount + 1) % 2;
if (hornetCycleCount === 0) {
const jetSpread = 0.42;
const backAngle1 = player.angle + Math.PI - jetSpread;
const backAngle2 = player.angle + Math.PI + jetSpread;
spawnClassBullet(backAngle1, 1.05, 7.2, 31, 0.60, 0.76, 40, 0);
spawnClassBullet(backAngle2, 1.05, 7.2, 31, 0.60, 0.76, 40, 0);
jetBackRecoilTopVel = Math.max(jetBackRecoilTopVel, 1.65);
jetBackRecoilTop = Math.min(13, Math.max(jetBackRecoilTop, 4.4));
jetBackRecoilBotVel = Math.max(jetBackRecoilBotVel, 1.65);
jetBackRecoilBot = Math.min(13, Math.max(jetBackRecoilBot, 4.4));
player.recoilVx += cosA * 1.45;
player.recoilVy += sinA * 1.45;
}
},
resetState: () => {
twinSideToggle = 0; twinRecoilTop = 0; twinRecoilTopVel = 0; twinRecoilBot = 0; twinRecoilBotVel = 0;
jetBackRecoilTop = 0; jetBackRecoilTopVel = 0;
jetBackRecoilBot = 0; jetBackRecoilBotVel = 0;
hornetCycleCount = 0;
}
},
jet: {
id: 'jet', label: 'Jet', tier: 30, zoom: 1.0, reloadMult: 0.88,
card: { cardBg: '#f7de86', cardBorder: '#a88f38', barBg: 'rgba(136, 112, 36, 0.72)' },
evolutions: ['rocket', 'wing', 'rammer', 'dart', 'viper', 'hornet'],
drawBarrels: (ctx, { drawGun }) => {
drawGun(0 - player.recoilOffset, -10.5, 43, 21, 3);
const jetSpread = 0.42;
ctx.save();
ctx.rotate(Math.PI - jetSpread);
drawGun(0 - jetBackRecoilTop, -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + jetSpread);
drawGun(0 - jetBackRecoilBot, -7.8, 40, 15.6, 2.8);
ctx.restore();
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -4.4, 20.5, 8.8, 1.5);
for (const sign of [-1, 1]) {
ctx.save();
ctx.rotate(Math.PI + sign * 0.42);
drawBarrel(0, -3.5, 19.5, 7.0, 1.4);
ctx.restore();
}
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
drawMiniBarrel(0, -radius * 0.48, radius * 1.65, radius * 0.96, 1.4);
for (const sign of [-1, 1]) {
ctx.save();
ctx.rotate(Math.PI + sign * 0.42);
drawMiniBarrel(0, -radius * 0.36, radius * 1.5, radius * 0.72, 1.3);
ctx.restore();
}
},
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 1.04, 9.6, 36, 0.96, 0.96, 43, 0);
player.recoilVx -= cosA * 0.55;
player.recoilVy -= sinA * 0.55;
player.recoilVel = Math.max(player.recoilVel, 1.65);
player.recoilOffset = Math.min(14, Math.max(player.recoilOffset, 4.5));
delayedTankShots.push({ delay: 6, barrel: 'jetThrusters' });
},
resetState: () => { jetBackRecoilTop = 0; jetBackRecoilTopVel = 0; jetBackRecoilBot = 0; jetBackRecoilBotVel = 0; player.recoilOffset = 0; player.recoilVel = 0; }
},
longshot: {
id: 'longshot', label: 'Longshot', tier: 30, zoom: 0.78, reloadMult: 1.56,
card: { cardBg: '#b8ee8c', cardBorder: '#6ea345', barBg: 'rgba(84, 132, 48, 0.72)' },
evolutions: ['deadeye', 'dart'],
drawBarrels: (ctx, { drawGun }) => drawGun(0 - player.recoilOffset, -11.25, 64, 22.5, 3.2),
drawPreview: (ctx, { drawBarrel }) => drawBarrel(0, -4.6, 29, 9.2, 1.6),
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => drawMiniBarrel(0, -radius * 0.50, radius * 2.35, radius * 1.00, 1.5),
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 1.48, 9.4, 64, 1.22, 1.12, 63, 0);
player.recoilVx -= cosA * 1.45;
player.recoilVy -= sinA * 1.45;
player.recoilVel = Math.max(player.recoilVel, 1.9);
player.recoilOffset = Math.min(16, Math.max(player.recoilOffset, 5.0));
},
resetState: () => { player.recoilOffset = 0; player.recoilVel = 0; }
},
repeater: {
id: 'repeater', label: 'Repeater', tier: 30, zoom: 0.85, reloadMult: 1.42,
card: { cardBg: '#7be3f2', cardBorder: '#439aa8', barBg: 'rgba(54, 134, 148, 0.72)' },
evolutions: ['deadeye', 'viper'],
drawBarrels: (ctx, { drawGun }) => {
drawGun(24 - repeaterSubRecoil, -8.2, 36, 16.4, 2.8);
drawGun(0 - player.recoilOffset, -9.5, 55, 19, 3);
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(10.5, -3.5, 16.5, 7.0, 1.4);
drawBarrel(0, -3.9, 25, 7.8, 1.5);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
drawMiniBarrel(radius * 0.9, -radius * 0.36, radius * 1.35, radius * 0.72, 1.3);
drawMiniBarrel(0, -radius * 0.42, radius * 2.05, radius * 0.84, 1.4);
},
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 1.26, 8.6, 48, 1.10, 1.0, 54, 0);
player.recoilVx -= cosA * 1.2;
player.recoilVy -= sinA * 1.2;
player.recoilVel = Math.max(player.recoilVel, 1.75);
player.recoilOffset = Math.min(15, Math.max(player.recoilOffset, 4.5));
delayedTankShots.push({ delay: 8, barrel: 'repeaterSub' });
},
resetState: () => { repeaterSubRecoil = 0; repeaterSubRecoilVel = 0; player.recoilOffset = 0; player.recoilVel = 0; }
},
star: {
id: 'star', label: 'Star', tier: 45, zoom: 1.0, reloadMult: 0.56,
card: { cardBg: '#f7de86', cardBorder: '#a88f38', barBg: 'rgba(136, 112, 36, 0.72)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => {
for (let d = 0; d < 4; d++) {
ctx.save();
ctx.rotate((Math.PI / 4) + (d * Math.PI) / 2);
drawGun(0 - starDiagRecoil, -10.5, 44, 21, 3);
ctx.restore();
}
for (let s = 0; s < 4; s++) {
ctx.save();
ctx.rotate((s * Math.PI) / 2);
drawGun(0 - starStraightRecoil, -10.5, 44, 21, 3);
ctx.restore();
}
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(-19, -4.2, 38, 8.4, 1.5);
drawBarrel(-4.2, -19, 8.4, 38, 1.5);
ctx.save();
ctx.rotate(Math.PI / 4);
drawBarrel(-19, -4.2, 38, 8.4, 1.5);
drawBarrel(-4.2, -19, 8.4, 38, 1.5);
ctx.restore();
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const thick = radius * 0.84;
drawMiniBarrel(-radius * 1.55, -thick * 0.5, radius * 3.1, thick, 1.2);
drawMiniBarrel(-thick * 0.5, -radius * 1.55, thick, radius * 3.1, 1.2);
ctx.save();
ctx.rotate(Math.PI / 4);
drawMiniBarrel(-radius * 1.55, -thick * 0.5, radius * 3.1, thick, 1.2);
drawMiniBarrel(-thick * 0.5, -radius * 1.55, thick, radius * 3.1, 1.2);
ctx.restore();
},
shoot: () => {
const isStraight = starPhaseToggle === 0;
starPhaseToggle = 1 - starPhaseToggle;
const baseOffset = isStraight ? 0 : (Math.PI / 4);
for (let k = 0; k < 4; k++) {
const dir = player.angle + baseOffset + (k * Math.PI) / 2;
spawnClassBullet(dir, 1.04, 9.2, 39, 0.88, 0.98, 42, 0);
}
if (isStraight) {
starStraightRecoilVel = Math.max(starStraightRecoilVel, 1.55);
starStraightRecoil = Math.min(13, Math.max(starStraightRecoil, 4.0));
} else {
starDiagRecoilVel = Math.max(starDiagRecoilVel, 1.55);
starDiagRecoil = Math.min(13, Math.max(starDiagRecoil, 4.0));
}
},
resetState: () => { starPhaseToggle = 0; starStraightRecoil = 0; starStraightRecoilVel = 0; starDiagRecoil = 0; starDiagRecoilVel = 0; }
},
rocket: {
id: 'rocket', label: 'Rocket', tier: 45, zoom: 1.0, reloadMult: 0.62,
card: { cardBg: '#fc7677', cardBorder: '#a84748', barBg: 'rgba(138, 52, 54, 0.72)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => {
const frontGunLen = 43;
const gunWidth = 21;
drawGun(0 - player.recoilOffset, -gunWidth * 0.5, frontGunLen, gunWidth, 3);
const rocketBarrels = [
{ angleRad: 132 * Math.PI / 180, len: frontGunLen * 0.90, recoilIdx: 0 },
{ angleRad: -132 * Math.PI / 180, len: frontGunLen * 0.90, recoilIdx: 1 },
{ angleRad: 150 * Math.PI / 180, len: frontGunLen * 0.98, recoilIdx: 2 },
{ angleRad: -150 * Math.PI / 180, len: frontGunLen * 0.98, recoilIdx: 3 }
];
for (let i = 0; i < rocketBarrels.length; i++) {
const rb = rocketBarrels[i];
const rIdx = rb.recoilIdx;
ctx.save();
ctx.rotate(rb.angleRad);
drawGun(0 - rocketRearRecoil[rIdx], -gunWidth * 0.5, rb.len, gunWidth, 3);
ctx.restore();
}
},
drawPreview: (ctx, { drawBarrel }) => {
const frontW = 20.5;
const barrelH = 8.8;
drawBarrel(0, -barrelH * 0.5, frontW, barrelH, 1.5);
const rocketPreviewBarrels = [
{ angleRad: 132 * Math.PI / 180, lenMult: 0.90 },
{ angleRad: -132 * Math.PI / 180, lenMult: 0.90 },
{ angleRad: 150 * Math.PI / 180, lenMult: 0.98 },
{ angleRad: -150 * Math.PI / 180, lenMult: 0.98 }
];
for (const rb of rocketPreviewBarrels) {
ctx.save();
ctx.rotate(rb.angleRad);
drawBarrel(0, -barrelH * 0.5, frontW * rb.lenMult, barrelH, 1.5);
ctx.restore();
}
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const frontLen = radius * 1.65;
const barrelThick = radius * 0.96;
drawMiniBarrel(0, -barrelThick * 0.5, frontLen, barrelThick, 1.4);
const rocketMiniBarrels = [
{ angleRad: 132 * Math.PI / 180, lenMult: 0.90 },
{ angleRad: -132 * Math.PI / 180, lenMult: 0.90 },
{ angleRad: 150 * Math.PI / 180, lenMult: 0.98 },
{ angleRad: -150 * Math.PI / 180, lenMult: 0.98 }
];
for (const rb of rocketMiniBarrels) {
ctx.save();
ctx.rotate(rb.angleRad);
drawMiniBarrel(0, -barrelThick * 0.5, frontLen * rb.lenMult, barrelThick, 1.4);
ctx.restore();
}
},
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 1.12, 9.8, 38, 1.02, 1.02, 43, 0);
player.recoilVx -= cosA * 0.35;
player.recoilVy -= sinA * 0.35;
player.recoilVel = Math.max(player.recoilVel, 1.65);
player.recoilOffset = Math.min(14, Math.max(player.recoilOffset, 4.4));
const seqOrder = rocketRearToggle === 0 ? [0, 1, 2, 3] : [3, 2, 1, 0];
rocketRearToggle = 1 - rocketRearToggle;
fireRocketRearBarrel(seqOrder[0]);
delayedTankShots.push({ delay: 4, rocketBarrelIdx: seqOrder[1] });
delayedTankShots.push({ delay: 8, rocketBarrelIdx: seqOrder[2] });
delayedTankShots.push({ delay: 12, rocketBarrelIdx: seqOrder[3] });
},
resetState: () => { rocketRearRecoil = [0, 0, 0, 0]; rocketRearRecoilVel = [0, 0, 0, 0]; rocketRearToggle = 0; player.recoilOffset = 0; player.recoilVel = 0; }
},
wing: {
id: 'wing', label: 'Wing', tier: 45, zoom: 1.0, reloadMult: 0.78,
card: { cardBg: '#7be3f2', cardBorder: '#439aa8', barBg: 'rgba(54, 134, 148, 0.72)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => {
for (const idx of [0, 3]) {
ctx.save();
ctx.rotate(Math.PI + WING_BACK_SPREAD_ANGLES[idx]);
drawGun(0 - wingRearRecoil[idx], -10.5, 42, 21, 3);
ctx.restore();
}
for (const idx of [1, 2]) {
ctx.save();
ctx.rotate(Math.PI + WING_BACK_SPREAD_ANGLES[idx]);
drawGun(0 - wingRearRecoil[idx], -10.5, 42, 21, 3);
ctx.restore();
}
drawGun(0 - player.recoilOffset, -10.5, 43, 21, 3);
},
drawPreview: (ctx, { drawBarrel }) => {
for (const angOff of [WING_BACK_SPREAD_ANGLES[0], WING_BACK_SPREAD_ANGLES[3]]) {
ctx.save();
ctx.rotate(Math.PI + angOff);
drawBarrel(0, -4.4, 20.0, 8.8, 1.5);
ctx.restore();
}
for (const angOff of [WING_BACK_SPREAD_ANGLES[1], WING_BACK_SPREAD_ANGLES[2]]) {
ctx.save();
ctx.rotate(Math.PI + angOff);
drawBarrel(0, -4.4, 20.0, 8.8, 1.5);
ctx.restore();
}
drawBarrel(0, -4.4, 20.5, 8.8, 1.5);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
for (const angOff of [WING_BACK_SPREAD_ANGLES[0], WING_BACK_SPREAD_ANGLES[3]]) {
ctx.save();
ctx.rotate(Math.PI + angOff);
drawMiniBarrel(0, -radius * 0.48, radius * 1.60, radius * 0.96, 1.4);
ctx.restore();
}
for (const angOff of [WING_BACK_SPREAD_ANGLES[1], WING_BACK_SPREAD_ANGLES[2]]) {
ctx.save();
ctx.rotate(Math.PI + angOff);
drawMiniBarrel(0, -radius * 0.48, radius * 1.60, radius * 0.96, 1.4);
ctx.restore();
}
drawMiniBarrel(0, -radius * 0.48, radius * 1.65, radius * 0.96, 1.4);
},
shoot: () => {
const shotAngle = player.angle;
const shotCos = Math.cos(shotAngle);
const shotSin = Math.sin(shotAngle);
spawnClassBullet(shotAngle, 1.10, 10.2, 40, 1.12, 1.08, 43, 0);
player.recoilVx -= shotCos * 0.65;
player.recoilVy -= shotSin * 0.65;
player.recoilVel = Math.max(player.recoilVel, 1.7);
player.recoilOffset = Math.min(14.5, Math.max(player.recoilOffset, 4.6));
fireWingRearPair(0, shotAngle);
delayedTankShots.push({ delay: 7, barrel: 'wingRearB', baseAngle: shotAngle });
},
resetState: () => { wingRearRecoil = [0, 0, 0, 0]; wingRearRecoilVel = [0, 0, 0, 0]; wingRearToggle = 0; player.recoilOffset = 0; player.recoilVel = 0; }
},
triad: {
id: 'triad', label: 'Triad', tier: 45, zoom: 1.0, reloadMult: 0.68,
card: { cardBg: '#b8ee8c', cardBorder: '#6ea345', barBg: 'rgba(84, 132, 48, 0.72)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => {
for (let bIdx = 0; bIdx < TRIAD_BRANCH_ANGLES.length; bIdx++) {
ctx.save();
ctx.rotate(TRIAD_BRANCH_ANGLES[bIdx]);
drawGun(0 - triadRecoilTop[bIdx], -18.5, 44, 18.5, 2.5);
drawGun(0 - triadRecoilBot[bIdx], 0, 44, 18.5, 2.5);
ctx.restore();
}
},
drawPreview: (ctx, { drawBarrel }) => {
const thick = 7.4;
const len = 17.5;
for (const branchAngle of TRIAD_BRANCH_ANGLES) {
ctx.save();
ctx.rotate(branchAngle);
drawBarrel(0, -thick, len, thick, 1.4);
drawBarrel(0, 0, len, thick, 1.4);
ctx.restore();
}
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const thick = radius * 0.78;
const len = radius * 1.45;
for (const branchAngle of TRIAD_BRANCH_ANGLES) {
ctx.save();
ctx.rotate(branchAngle);
drawMiniBarrel(0, -thick, len, thick, 1.2);
drawMiniBarrel(0, 0, len, thick, 1.2);
ctx.restore();
}
},
shoot: () => {
fireTriadAllBranchesStep(player.angle);
delayedTankShots.push({ delay: 7, barrel: 'triadNextPair' });
},
resetState: () => {
triadBranchToggles = [0, 0, 0];
triadRecoilTop = [0, 0, 0]; triadRecoilTopVel = [0, 0, 0];
triadRecoilBot = [0, 0, 0]; triadRecoilBotVel = [0, 0, 0];
}
},
mega: {
id: 'mega', label: 'Mega', tier: 45, zoom: 1.0, reloadMult: 2.05,
card: { cardBg: '#fc7677', cardBorder: '#9e3638', barBg: 'rgba(138, 46, 48, 0.76)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => drawGun(0 - player.recoilOffset, -19.0, 52, 38, 4.2),
drawPreview: (ctx, { drawBarrel }) => drawBarrel(0, -9.6, 25.2, 19.2, 2.4),
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const thick = radius * 1.88;
drawMiniBarrel(0, -thick * 0.5, radius * 1.92, thick, 1.8);
},
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 0.84, 17.5, 44, 2.35, 2.15, 51, 0);
player.recoilVx -= cosA * 2.55;
player.recoilVy -= sinA * 2.55;
player.recoilVel = Math.max(player.recoilVel, 2.35);
player.recoilOffset = Math.min(16, Math.max(player.recoilOffset, 6.8));
},
resetState: () => { player.recoilOffset = 0; player.recoilVel = 0; }
},
machine_gun: {
id: 'machine_gun', label: 'Machine Gun', tier: 15, zoom: 1.0, reloadMult: 0.36,
card: { cardBg: '#ffad78', cardBorder: '#b56534', barBg: 'rgba(150, 78, 36, 0.74)' },
evolutions: ['sprayer'],
drawBarrels: (ctx) => {
const gs = (player.radius > 0 ? player.radius : 26) / 26;
drawMachineGunBarrels(ctx, player.recoilOffset, gs, 5, 30);
},
drawPreview: (ctx) => {
drawMachineGunBarrels(ctx, 0, 0.52, 2.1, 30);
},
drawMiniIcon: (ctx, radius) => {
drawMachineGunBarrels(ctx, 0, radius / 26 * 0.85, 1.85, 30);
},
shoot: ({ cosA, sinA }) => {
if (isLocalSandboxActive()) {
const count = Math.random() < 0.5 ? 1 : 2;
let recoilCosSum = 0;
let recoilSinSum = 0;
for (let i = 0; i < count; i++) {
const spread = (Math.random() * 2 - 1) * 0.26;
const shotAngle = player.angle + spread;
spawnClassBullet(shotAngle, 1.14, 6.2, 50, 0.28, 0.84, 41, 0);
recoilCosSum += Math.cos(shotAngle);
recoilSinSum += Math.sin(shotAngle);
}
player.recoilVx -= (recoilCosSum / count) * 0.45;
player.recoilVy -= (recoilSinSum / count) * 0.45;
player.recoilVel = Math.max(player.recoilVel, 1.35);
player.recoilOffset = Math.min(12.5, Math.max(player.recoilOffset, 3.4));
} else {
const spread = (Math.random() - 0.5) * 0.24;
const shotAngle = player.angle + spread;
spawnClassBullet(shotAngle, 0.98, 8.8, 34, 0.66, 0.84, 41, 0);
player.recoilVx -= Math.cos(shotAngle) * 0.52;
player.recoilVy -= Math.sin(shotAngle) * 0.52;
player.recoilVel = Math.max(player.recoilVel, 1.35);
player.recoilOffset = Math.min(12.5, Math.max(player.recoilOffset, 3.4));
}
},
resetState: () => { player.recoilOffset = 0; player.recoilVel = 0; }
},
sprayer: {
id: 'sprayer', label: 'Sprayer', tier: 30, zoom: 1.0, reloadMult: 0.28,
card: { cardBg: '#ff8a80', cardBorder: '#b0473e', barBg: 'rgba(148, 54, 48, 0.74)' },
evolutions: ['streamliner'],
drawBarrels: (ctx) => {
const gs = (player.radius > 0 ? player.radius : 26) / 26;
drawSprayerBarrels(ctx, player.recoilOffset, repeaterSubRecoil, gs, 5, 30);
},
drawPreview: (ctx) => {
drawSprayerBarrels(ctx, 0, 0, 0.50, 2.1, 30);
},
drawMiniIcon: (ctx, radius) => {
drawSprayerBarrels(ctx, 0, 0, radius / 26 * 0.82, 1.85, 30);
},
shoot: ({ cosA, sinA }) => {
if (isLocalSandboxActive()) {
for (let i = 0; i < 2; i++) {
const spread = (Math.random() * 2 - 1) * 0.32;
const shotAngle = player.angle + spread;
spawnClassBullet(shotAngle, 1.20, 5.6, 56, 0.22, 0.84, 41, 0);
}
mgSideToggle = (mgSideToggle + 1) % 3;
if (mgSideToggle === 0) {
spawnClassBullet(player.angle, 1.24, 10.2, 58, 0.62, 0.85, 49, 0);
repeaterSubRecoilVel = Math.max(repeaterSubRecoilVel, 1.45);
repeaterSubRecoil = Math.min(12.5, Math.max(repeaterSubRecoil, 3.5));
}
player.recoilVx -= cosA * 0.44;
player.recoilVy -= sinA * 0.44;
player.recoilVel = Math.max(player.recoilVel, 1.35);
player.recoilOffset = Math.min(12.5, Math.max(player.recoilOffset, 3.4));
} else {
const isSub = mgSideToggle === 1;
mgSideToggle = 1 - mgSideToggle;
const spread = (Math.random() - 0.5) * (isSub ? 0.14 : 0.24);
const shotAngle = player.angle + spread;
if (isSub) {
spawnClassBullet(shotAngle, 1.18, 6.6, 38, 0.58, 0.82, 49, 0);
repeaterSubRecoilVel = Math.max(repeaterSubRecoilVel, 1.45);
repeaterSubRecoil = Math.min(12.5, Math.max(repeaterSubRecoil, 3.5));
} else {
spawnClassBullet(shotAngle, 0.98, 9.0, 34, 0.68, 0.88, 41, 0);
player.recoilVx -= Math.cos(shotAngle) * 0.48;
player.recoilVy -= Math.sin(shotAngle) * 0.48;
player.recoilVel = Math.max(player.recoilVel, 1.35);
player.recoilOffset = Math.min(12.5, Math.max(player.recoilOffset, 3.4));
}
}
},
resetState: () => { mgSideToggle = 0; repeaterSubRecoil = 0; repeaterSubRecoilVel = 0; player.recoilOffset = 0; player.recoilVel = 0; }
},
streamliner: {
id: 'streamliner', label: 'Streamliner', tier: 45, zoom: 1.0, reloadMult: 1.65,
card: { cardBg: '#66dfd5', cardBorder: '#358f88', barBg: 'rgba(42, 118, 112, 0.74)' },
evolutions: [],
drawBarrels: (ctx) => {
const gs = (player.radius > 0 ? player.radius : 26) / 26;
drawStreamlinerBarrels(ctx, player.recoilOffset, gs, 5, 30);
},
drawPreview: (ctx) => {
drawStreamlinerBarrels(ctx, 0, 0.52, 2.1, 30);
},
drawMiniIcon: (ctx, radius) => {
drawStreamlinerBarrels(ctx, 0, radius / 26 * 0.88, 1.85, 30);
},
shoot: ({ cosA, sinA }) => {
const isSandbox = isLocalSandboxActive();
const speedMult = isSandbox ? 1.32 : 1.24;
const life = isSandbox ? 72 : 56;
const damageMult = 0.34;
const spread = (Math.random() - 0.5) * 0.08;
const shotAngle = player.angle + spread;
spawnClassBullet(shotAngle, speedMult, 7.2, life, damageMult, 0.86, 59, 0);
player.recoilVx -= Math.cos(shotAngle) * 0.32;
player.recoilVy -= Math.sin(shotAngle) * 0.32;
player.recoilVel = Math.max(player.recoilVel, 1.25);
player.recoilOffset = Math.min(11.5, Math.max(player.recoilOffset, 3.0));
if (isSandbox) {
for (let bIdx = 1; bIdx <= 4; bIdx++) {
delayedTankShots.push({ delay: bIdx * 3, barrel: 'streamlinerBurst' });
}
}
},
resetState: () => { player.recoilOffset = 0; player.recoilVel = 0; }
},
deadeye: {
id: 'deadeye', label: 'Deadeye', tier: 45, zoom: 0.70, reloadMult: 1.78,
card: { cardBg: '#9ee874', cardBorder: '#578c35', barBg: 'rgba(66, 112, 36, 0.76)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => drawGun(0 - player.recoilOffset, -12.77, 74.56, 25.54, 3.4),
drawPreview: (ctx, { drawBarrel }) => drawBarrel(0, -5.22, 33.8, 10.44, 1.7),
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => drawMiniBarrel(0, -radius * 0.5675, radius * 2.738, radius * 1.135, 1.6),
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 1.813, 10.6, 72, 1.72, 1.56, 73, 0);
player.recoilVx -= cosA * 1.75;
player.recoilVy -= sinA * 1.75;
player.recoilVel = Math.max(player.recoilVel, 2.15);
player.recoilOffset = Math.min(17, Math.max(player.recoilOffset, 5.6));
},
resetState: () => { player.recoilOffset = 0; player.recoilVel = 0; }
},
auto_tank: {
id: 'auto_tank', label: 'Auto-Tank', tier: 15, zoom: 1.0, reloadMult: 1.0,
card: { cardBg: '#c5d6e8', cardBorder: '#5f7b99', barBg: 'rgba(66, 86, 108, 0.76)' },
evolutions: ['auto_3', 'warden', 'twin_auto'],
drawBarrels: (ctx, { drawGun }) => drawGun(0 - player.recoilOffset, -11, 44, 22, 3),
drawPreview: (ctx, { drawBarrel }) => drawBarrel(0, -4.5, 22, 9, 1.5),
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => drawMiniBarrel(0, -radius * 0.5, radius * 1.65, radius * 1.0, 1.5),
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 1.0, 10, 36, 0.92, 0.95, 42, 0);
player.recoilVx -= cosA * 0.92;
player.recoilVy -= sinA * 0.92;
player.recoilVel = Math.max(player.recoilVel, 1.42);
player.recoilOffset = Math.min(13, Math.max(player.recoilOffset, 3.5));
},
resetState: () => {
player.recoilOffset = 0;
player.recoilVel = 0;
player.autoTurretRecoil = 0;
player.autoTurretRecoilVel = 0;
player.autoTurretReload = 0;
}
},
auto_3: {
id: 'auto_3', label: 'Auto-3', tier: 30, zoom: 1.0, reloadMult: 1.0,
card: { cardBg: '#a9c8e8', cardBorder: '#4f7399', barBg: 'rgba(56, 80, 108, 0.78)' },
evolutions: ['heavy_3', 'auto_5'],
drawBarrels: () => {},
drawPreview: (ctx) => {
const baseAngles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
drawAuto3Turrets(ctx, 0, baseAngles, [0, 0, 0], 10.5, 1.9);
},
drawMiniIcon: (ctx, radius) => {
const baseAngles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
drawAuto3Turrets(ctx, 0, baseAngles, [0, 0, 0], radius, 1.5);
},
shoot: () => {},
resetState: () => {
player.auto3Angles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
player.auto3Recoils = [0, 0, 0];
player.auto3RecoilVels = [0, 0, 0];
player.auto3Reloads = [0, 0, 0];
}
},
heavy_3: {
id: 'heavy_3', label: 'Heavy-3', tier: 45, zoom: 1.0, reloadMult: 1.0,
card: { cardBg: '#f4898a', cardBorder: '#a84748', barBg: 'rgba(138, 52, 54, 0.78)' },
evolutions: [],
drawBarrels: () => {},
drawPreview: (ctx) => {
const baseAngles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
drawHeavy3Turrets(ctx, 0, baseAngles, [0, 0, 0], 10.5, 1.9);
},
drawMiniIcon: (ctx, radius) => {
const baseAngles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
drawHeavy3Turrets(ctx, 0, baseAngles, [0, 0, 0], radius, 1.5);
},
shoot: () => {},
resetState: () => {
player.heavy3Angles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
player.heavy3Recoils = [0, 0, 0];
player.heavy3RecoilVels = [0, 0, 0];
player.heavy3Reloads = [0, 0, 0];
}
},
auto_5: {
id: 'auto_5', label: 'Auto-5', tier: 45, zoom: 1.0, reloadMult: 1.0,
card: { cardBg: '#a9c8e8', cardBorder: '#4f7399', barBg: 'rgba(56, 80, 108, 0.78)' },
evolutions: [],
drawBarrels: () => {},
drawPreview: (ctx) => {
const baseAngles = [0, 1, 2, 3, 4].map(i => (i * 2 * Math.PI) / 5);
drawAuto5Turrets(ctx, 0, baseAngles, [0, 0, 0, 0, 0], 10.5, 1.9);
},
drawMiniIcon: (ctx, radius) => {
const baseAngles = [0, 1, 2, 3, 4].map(i => (i * 2 * Math.PI) / 5);
drawAuto5Turrets(ctx, 0, baseAngles, [0, 0, 0, 0, 0], radius, 1.5);
},
shoot: () => {},
resetState: () => {
player.auto5Angles = [0, 1, 2, 3, 4].map(i => (i * 2 * Math.PI) / 5);
player.auto5Recoils = [0, 0, 0, 0, 0];
player.auto5RecoilVels = [0, 0, 0, 0, 0];
player.auto5Reloads = [0, 0, 0, 0, 0];
}
},
warden: {
id: 'warden', label: 'Warden', tier: 30, zoom: 1.0, reloadMult: 1.0,
card: { cardBg: '#c5d6e8', cardBorder: '#5f7b99', barBg: 'rgba(66, 86, 108, 0.78)' },
evolutions: ['goliath', 'overwatch'],
drawBarrels: (ctx, { drawGun }) => drawGun(0 - player.recoilOffset, -11, 44, 22, 3),
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -4.5, 22, 9, 1.5);
drawRearAutoTurrets(ctx, 0, [2.45, -2.45], [0, 0], 10.5, 1.9);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
drawMiniBarrel(0, -radius * 0.5, radius * 1.65, radius * 1.0, 1.5);
drawRearAutoTurrets(ctx, 0, [2.45, -2.45], [0, 0], radius, 1.5);
},
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 1.0, 10, 36, 0.96, 0.96, 42, 0);
player.recoilVx -= cosA * 0.95;
player.recoilVy -= sinA * 0.95;
player.recoilVel = Math.max(player.recoilVel, 1.45);
player.recoilOffset = Math.min(13, Math.max(player.recoilOffset, 3.5));
},
resetState: () => {
player.recoilOffset = 0;
player.recoilVel = 0;
player.rearAutoAngles = [2.45, -2.45];
player.rearAutoRecoils = [0, 0];
player.rearAutoRecoilVels = [0, 0];
player.rearAutoReloads = [0, 0];
}
},
goliath: {
id: 'goliath', label: 'Goliath', tier: 45, zoom: 1.0, reloadMult: 1.48,
card: { cardBg: '#f4898a', cardBorder: '#a84748', barBg: 'rgba(138, 52, 54, 0.78)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => drawGun(0 - player.recoilOffset, -15.5, 46, 31, 3.5),
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -7.8, 22, 15.6, 2.0);
drawRearAutoTurrets(ctx, 0, [2.45, -2.45], [0, 0], 10.5, 1.9);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const thick = radius * 1.52;
drawMiniBarrel(0, -thick * 0.5, radius * 1.7, thick, 1.5);
drawRearAutoTurrets(ctx, 0, [2.45, -2.45], [0, 0], radius, 1.5);
},
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 0.95, 14.5, 42, 1.42, 1.36, 44, 0);
player.recoilVx -= cosA * 1.48;
player.recoilVy -= sinA * 1.48;
player.recoilVel = Math.max(player.recoilVel, 1.85);
player.recoilOffset = Math.min(15, Math.max(player.recoilOffset, 5.2));
},
resetState: () => {
player.recoilOffset = 0;
player.recoilVel = 0;
player.rearAutoAngles = [2.45, -2.45];
player.rearAutoRecoils = [0, 0];
player.rearAutoRecoilVels = [0, 0];
player.rearAutoReloads = [0, 0];
}
},
triple_shot: {
id: 'triple_shot', label: 'Triple Shot', tier: 30, zoom: 1.0, reloadMult: 1.18,
card: { cardBg: '#7be3f2', cardBorder: '#439aa8', barBg: 'rgba(54, 134, 148, 0.72)' },
evolutions: ['penta_shot', 'spread_shot'],
drawBarrels: (ctx, { drawGun }) => {
const spread = 0.65;
for (const a of [-spread, spread]) {
ctx.save();
ctx.rotate(a);
drawGun(0 - player.recoilOffset, -9.5, 43, 19, 2.5);
ctx.restore();
}
drawGun(0 - player.recoilOffset, -9.5, 43, 19, 2.5);
},
drawPreview: (ctx, { drawBarrel }) => {
const spread = 0.65;
for (const a of [-spread, spread]) {
ctx.save();
ctx.rotate(a);
drawBarrel(0, -4.2, 20.5, 8.4, 1.4);
ctx.restore();
}
drawBarrel(0, -4.2, 20.5, 8.4, 1.4);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const spread = 0.65;
const thick = radius * 0.86;
for (const a of [-spread, spread]) {
ctx.save();
ctx.rotate(a);
drawMiniBarrel(0, -thick * 0.5, radius * 1.6, thick, 1.2);
ctx.restore();
}
drawMiniBarrel(0, -thick * 0.5, radius * 1.6, thick, 1.2);
},
shoot: ({ cosA, sinA }) => {
const spread = 0.65;
for (const offset of [-spread, 0, spread]) {
spawnClassBullet(player.angle + offset, 1.0, 8.5, 36, 0.68, 0.84, 42, 0);
}
player.recoilVx -= cosA * 0.68;
player.recoilVy -= sinA * 0.68;
player.recoilVel = Math.max(player.recoilVel, 1.45);
player.recoilOffset = Math.min(13, Math.max(player.recoilOffset, 3.8));
},
resetState: () => { player.recoilOffset = 0; player.recoilVel = 0; }
},
twin_auto: {
id: 'twin_auto', label: 'Twin-Auto', tier: 30, zoom: 1.0, reloadMult: 0.92,
card: { cardBg: '#c5d6e8', cardBorder: '#5f7b99', barBg: 'rgba(66, 86, 108, 0.76)' },
evolutions: ['trio_auto', 'overwatch'],
drawBarrels: (ctx, { drawGun }) => {
drawGun(0 - twinRecoilTop, -18.5, 44, 18.5, 2.5);
drawGun(0 - twinRecoilBot, 0, 44, 18.5, 2.5);
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -9.2, 21, 9.2, 1.5);
drawBarrel(0, 0, 21, 9.2, 1.5);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const thick = radius * 0.88;
drawMiniBarrel(0, -thick, radius * 1.55, thick, 1.2);
drawMiniBarrel(0, 0, radius * 1.55, thick, 1.2);
},
shoot: ({ cosA, sinA }) => {
const isTop = twinSideToggle === 0;
twinSideToggle = 1 - twinSideToggle;
const sideOffset = isTop ? -6.25 : 6.25;
spawnClassBullet(player.angle, 0.98, 7.6, 35, 0.68, 0.84, 42, sideOffset);
if (isTop) {
twinRecoilTopVel = Math.max(twinRecoilTopVel, 1.45);
twinRecoilTop = Math.min(12, Math.max(twinRecoilTop, 3.8));
} else {
twinRecoilBotVel = Math.max(twinRecoilBotVel, 1.45);
twinRecoilBot = Math.min(12, Math.max(twinRecoilBot, 3.8));
}
player.recoilVx -= cosA * 0.48;
player.recoilVy -= sinA * 0.48;
},
resetState: () => {
twinSideToggle = 0; twinRecoilTop = 0; twinRecoilTopVel = 0; twinRecoilBot = 0; twinRecoilBotVel = 0;
player.autoTurretRecoil = 0;
player.autoTurretRecoilVel = 0;
player.autoTurretReload = 0;
}
},
trio: {
id: 'trio', label: 'Trio', tier: 30, zoom: 1.0, reloadMult: 0.46,
card: { cardBg: '#7be3f2', cardBorder: '#439aa8', barBg: 'rgba(54, 134, 148, 0.72)' },
evolutions: ['rearplet', 'trio_auto'],
drawBarrels: (ctx, { drawGun }) => {
drawGun(0 - trioRecoils[0], -18.5, 42, 16, 2.5);
drawGun(0 - trioRecoils[1], 2.5, 42, 16, 2.5);
drawGun(0 - trioRecoils[2], -8.5, 49, 17, 2.5);
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -8.8, 19.5, 7.4, 1.4);
drawBarrel(0, 1.4, 19.5, 7.4, 1.4);
drawBarrel(0, -4.0, 23, 8.0, 1.4);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const sideThick = radius * 0.72;
const midThick = radius * 0.78;
drawMiniBarrel(0, -radius * 0.84, radius * 1.5, sideThick, 1.1);
drawMiniBarrel(0, radius * 0.12, radius * 1.5, sideThick, 1.1);
drawMiniBarrel(0, -midThick * 0.5, radius * 1.82, midThick, 1.2);
},
shoot: ({ cosA, sinA }) => {
const idx = trioBarrelIndex;
const sideOffset = idx === 0 ? -7.5 : (idx === 1 ? 7.5 : 0);
const muzzleDist = idx === 2 ? 49 : 42;
spawnClassBullet(player.angle, 1.02, 7.8, 37, 0.56, 0.78, muzzleDist, sideOffset);
trioRecoilVels[idx] = Math.max(trioRecoilVels[idx], 1.55);
trioRecoils[idx] = Math.min(13, Math.max(trioRecoils[idx], 4.0));
player.recoilVx -= cosA * 0.28;
player.recoilVy -= sinA * 0.28;
trioBarrelIndex = (trioBarrelIndex + 1) % 3;
},
resetState: () => {
trioBarrelIndex = 0;
trioRecoils = [0, 0, 0];
trioRecoilVels = [0, 0, 0];
player.recoilOffset = 0; player.recoilVel = 0;
}
},
penta_shot: {
id: 'penta_shot', label: 'Penta Shot', tier: 45, zoom: 1.0, reloadMult: 1.15,
card: { cardBg: '#7be3f2', cardBorder: '#439aa8', barBg: 'rgba(54, 134, 148, 0.72)' },
evolutions: [],
drawBarrels: (ctx) => {
const gs = (player.radius > 0 ? player.radius : 26) / 26;
drawPentaShotBarrels(ctx, player.recoilOffset, gs, 5, 30);
},
drawPreview: (ctx) => {
drawPentaShotBarrels(ctx, 0, 0.52, 2.1, 30);
},
drawMiniIcon: (ctx, radius) => {
drawPentaShotBarrels(ctx, 0, (radius / 26) * 0.85, 1.85, 30);
},
shoot: ({ cosA, sinA }) => {
const baseAngle = player.angle;
spawnClassBullet(baseAngle, 1.02, 8.2, 38, 0.56, 0.78, 46, 0);
if (isLocalSandboxActive()) {
delayedTankShots.push({ delay: 2, barrel: 'pentaCascade', baseAngle, angles: [-0.38, 0.38], dists: [41, 41], speedMult: 1.02, radius: 8.2, life: 38, damageMult: 0.56, penMult: 0.78 });
delayedTankShots.push({ delay: 4, barrel: 'pentaCascade', baseAngle, angles: [-0.76, 0.76], dists: [36, 36], speedMult: 1.02, radius: 8.2, life: 38, damageMult: 0.56, penMult: 0.78 });
} else {
const angles = [-0.76, -0.38, 0.38, 0.76];
const dists = [36, 41, 41, 36];
for (let i = 0; i < angles.length; i++) {
spawnClassBullet(baseAngle + angles[i], 1.02, 8.2, 38, 0.56, 0.78, dists[i], 0);
}
}
player.recoilVx -= cosA * 1.45;
player.recoilVy -= sinA * 1.45;
player.recoilVel = Math.max(player.recoilVel, 1.85);
player.recoilOffset = Math.min(15, Math.max(player.recoilOffset, 4.8));
},
resetState: () => { player.recoilOffset = 0; player.recoilVel = 0; }
},
spread_shot: {
id: 'spread_shot', label: 'Spread Shot', tier: 45, zoom: 1.0, reloadMult: 1.32,
card: { cardBg: '#7be3f2', cardBorder: '#439aa8', barBg: 'rgba(54, 134, 148, 0.72)' },
evolutions: [],
drawBarrels: (ctx) => {
const gs = (player.radius > 0 ? player.radius : 26) / 26;
drawSpreadShotBarrels(ctx, player.recoilOffset, gs, 5, 30);
},
drawPreview: (ctx) => {
drawSpreadShotBarrels(ctx, 0, 0.52, 2.1, 30);
},
drawMiniIcon: (ctx, radius) => {
drawSpreadShotBarrels(ctx, 0, (radius / 26) * 0.85, 1.85, 30);
},
shoot: ({ cosA, sinA }) => {
const baseAngle = player.angle;
const isSandbox = isLocalSandboxActive();
spawnClassBullet(baseAngle, isSandbox ? 1.02 : 1.08, isSandbox ? 10.2 : 10.6, 42, 0.92, 0.96, 46, 0);
const angles = [0.26, 0.52, 0.78, 1.04, 1.30];
const lens = [38, 36, 34, 32, 30];
if (isSandbox) {
for (let i = 0; i < angles.length; i++) {
const delay = (i + 1) * 2;
const ang = angles[i];
const dist = lens[i];
delayedTankShots.push({
delay,
barrel: 'spreadCascade',
baseAngle,
angles: [-ang, ang],
dists: [dist, dist],
speedMult: 1.15,
radius: 5.8,
life: 44,
damageMult: 0.28,
penMult: 0.60
});
}
} else {
for (const sign of [-1, 1]) {
for (let i = 0; i < angles.length; i++) {
spawnClassBullet(baseAngle + sign * angles[i], 0.96, 5.8, 34, 0.36, 0.68, lens[i], 0);
}
}
}
player.recoilVx -= cosA * 1.15;
player.recoilVy -= sinA * 1.15;
player.recoilVel = Math.max(player.recoilVel, 1.65);
player.recoilOffset = Math.min(14, Math.max(player.recoilOffset, 4.2));
},
resetState: () => { player.recoilOffset = 0; player.recoilVel = 0; }
},
rearplet: {
id: 'rearplet', label: 'Rearplet', tier: 45, zoom: 1.0, reloadMult: 0.48,
card: { cardBg: '#7be3f2', cardBorder: '#439aa8', barBg: 'rgba(54, 134, 148, 0.72)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => {
drawGun(0 - trioRecoils[0], -18.5, 42, 16, 2.5);
drawGun(0 - trioRecoils[1], 2.5, 42, 16, 2.5);
drawGun(0 - trioRecoils[2], -8.5, 49, 17, 2.5);
ctx.save();
ctx.rotate(Math.PI);
drawGun(0 - flankRecoilBack, -9.5, 39, 19, 3);
ctx.restore();
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -8.8, 19.5, 7.4, 1.4);
drawBarrel(0, 1.4, 19.5, 7.4, 1.4);
drawBarrel(0, -4.0, 23, 8.0, 1.4);
drawBarrel(-19, -4.0, 19, 8.0, 1.4);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const sideThick = radius * 0.72;
const midThick = radius * 0.78;
drawMiniBarrel(0, -radius * 0.84, radius * 1.5, sideThick, 1.1);
drawMiniBarrel(0, radius * 0.12, radius * 1.5, sideThick, 1.1);
drawMiniBarrel(0, -midThick * 0.5, radius * 1.82, midThick, 1.2);
drawMiniBarrel(-radius * 1.45, -radius * 0.44, radius * 1.45, radius * 0.88, 1.4);
},
shoot: ({ cosA, sinA }) => {
const idx = trioBarrelIndex;
const sideOffset = idx === 0 ? -7.5 : (idx === 1 ? 7.5 : 0);
const muzzleDist = idx === 2 ? 49 : 42;
spawnClassBullet(player.angle, 1.02, 7.8, 37, 0.56, 0.78, muzzleDist, sideOffset);
trioRecoilVels[idx] = Math.max(trioRecoilVels[idx], 1.55);
trioRecoils[idx] = Math.min(13, Math.max(trioRecoils[idx], 4.0));
const backAngle = player.angle + Math.PI;
spawnClassBullet(backAngle, 0.98, 8.8, 35, 0.62, 0.80, 39, 0);
flankRecoilBackVel = Math.max(flankRecoilBackVel, 1.55);
flankRecoilBack = Math.min(13, Math.max(flankRecoilBack, 4.0));
player.recoilVx -= cosA * 0.25;
player.recoilVy -= sinA * 0.25;
trioBarrelIndex = (trioBarrelIndex + 1) % 3;
},
resetState: () => {
trioBarrelIndex = 0;
trioRecoils = [0, 0, 0];
trioRecoilVels = [0, 0, 0];
flankRecoilBack = 0;
flankRecoilBackVel = 0;
player.recoilOffset = 0; player.recoilVel = 0;
}
},
trio_auto: {
id: 'trio_auto', label: 'Trio-Auto', tier: 45, zoom: 1.0, reloadMult: 0.48,
card: { cardBg: '#c5d6e8', cardBorder: '#5f7b99', barBg: 'rgba(66, 86, 108, 0.76)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => {
drawGun(0 - trioRecoils[0], -18.5, 42, 16, 2.5);
drawGun(0 - trioRecoils[1], 2.5, 42, 16, 2.5);
drawGun(0 - trioRecoils[2], -8.5, 49, 17, 2.5);
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -8.8, 19.5, 7.4, 1.4);
drawBarrel(0, 1.4, 19.5, 7.4, 1.4);
drawBarrel(0, -4.0, 23, 8.0, 1.4);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const sideThick = radius * 0.72;
const midThick = radius * 0.78;
drawMiniBarrel(0, -radius * 0.84, radius * 1.5, sideThick, 1.1);
drawMiniBarrel(0, radius * 0.12, radius * 1.5, sideThick, 1.1);
drawMiniBarrel(0, -midThick * 0.5, radius * 1.82, midThick, 1.2);
},
shoot: ({ cosA, sinA }) => {
const idx = trioBarrelIndex;
const sideOffset = idx === 0 ? -7.5 : (idx === 1 ? 7.5 : 0);
const muzzleDist = idx === 2 ? 49 : 42;
spawnClassBullet(player.angle, 1.02, 7.8, 37, 0.56, 0.78, muzzleDist, sideOffset);
trioRecoilVels[idx] = Math.max(trioRecoilVels[idx], 1.55);
trioRecoils[idx] = Math.min(13, Math.max(trioRecoils[idx], 4.0));
player.recoilVx -= cosA * 0.28;
player.recoilVy -= sinA * 0.28;
trioBarrelIndex = (trioBarrelIndex + 1) % 3;
},
resetState: () => {
trioBarrelIndex = 0;
trioRecoils = [0, 0, 0];
trioRecoilVels = [0, 0, 0];
player.autoTurretRecoil = 0;
player.autoTurretRecoilVel = 0;
player.autoTurretReload = 0;
}
},
overwatch: {
id: 'overwatch', label: 'Overwatch', tier: 45, zoom: 1.0, reloadMult: 0.68,
card: { cardBg: '#c5d6e8', cardBorder: '#5f7b99', barBg: 'rgba(66, 86, 108, 0.78)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => {
drawGun(0 - twinRecoilTop, -18.5, 44, 18.5, 2.5);
drawGun(0 - twinRecoilBot, 0, 44, 18.5, 2.5);
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -9.2, 21, 9.2, 1.5);
drawBarrel(0, 0, 21, 9.2, 1.5);
drawRearAutoTurrets(ctx, 0, [2.45, -2.45], [0, 0], 10.5, 1.9);
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
const thick = radius * 0.88;
drawMiniBarrel(0, -thick, radius * 1.55, thick, 1.2);
drawMiniBarrel(0, 0, radius * 1.55, thick, 1.2);
drawRearAutoTurrets(ctx, 0, [2.45, -2.45], [0, 0], radius, 1.5);
},
shoot: ({ cosA, sinA }) => {
const isTop = twinSideToggle === 0;
twinSideToggle = 1 - twinSideToggle;
const sideOffset = isTop ? -6.25 : 6.25;
spawnClassBullet(player.angle, 0.98, 7.6, 35, 0.68, 0.84, 42, sideOffset);
if (isTop) {
twinRecoilTopVel = Math.max(twinRecoilTopVel, 1.45);
twinRecoilTop = Math.min(12, Math.max(twinRecoilTop, 3.8));
} else {
twinRecoilBotVel = Math.max(twinRecoilBotVel, 1.45);
twinRecoilBot = Math.min(12, Math.max(twinRecoilBot, 3.8));
}
player.recoilVx -= cosA * 0.48;
player.recoilVy -= sinA * 0.48;
},
resetState: () => {
twinSideToggle = 0; twinRecoilTop = 0; twinRecoilTopVel = 0; twinRecoilBot = 0; twinRecoilBotVel = 0;
player.rearAutoAngles = [2.45, -2.45];
player.rearAutoRecoils = [0, 0];
player.rearAutoRecoilVels = [0, 0];
player.rearAutoReloads = [0, 0];
}
},
director: {
id: 'director', label: 'Director', tier: 15, zoom: 1.0, reloadMult: 1.35,
card: { cardBg: '#c9b3f5', cardBorder: '#7c5fc4', barBg: 'rgba(98, 72, 160, 0.76)' },
evolutions: ['overseer', 'overguard'],
drawBarrels: (ctx) => {
const gs = (player.radius > 0 ? player.radius : 26) / 26;
drawDirectorSpawner(ctx, player.recoilOffset, gs, 5, 30);
},
drawPreview: (ctx) => {
drawDirectorSpawner(ctx, 0, 0.52, 2.1, 30);
},
drawMiniIcon: (ctx, radius) => {
drawDirectorSpawner(ctx, 0, (radius / 26) * 0.85, 1.85, 30);
},
shoot: () => {
if (typeof spawnSandboxDirectorDrone === 'function') spawnSandboxDirectorDrone();
},
resetState: () => { player.recoilOffset = 0; player.recoilVel = 0; }
},
overseer: {
id: 'overseer', label: 'Overseer', tier: 30, zoom: 1.0, reloadMult: 1.85,
card: { cardBg: '#c9b3f5', cardBorder: '#7c5fc4', barBg: 'rgba(98, 72, 160, 0.76)' },
evolutions: [],
drawBarrels: (ctx) => {
const gs = (player.radius > 0 ? player.radius : 26) / 26;
const recA = (typeof player.droneRecoilA === 'number') ? player.droneRecoilA : 0;
const recB = (typeof player.droneRecoilB === 'number') ? player.droneRecoilB : 0;
ctx.save();
ctx.rotate(Math.PI / 2);
drawDirectorSpawner(ctx, recA, gs, 5, 30);
ctx.restore();
ctx.save();
ctx.rotate(-Math.PI / 2);
drawDirectorSpawner(ctx, recB, gs, 5, 30);
ctx.restore();
},
drawPreview: (ctx) => {
ctx.save();
ctx.rotate(Math.PI / 2);
drawDirectorSpawner(ctx, 0, 0.52, 2.1, 30);
ctx.restore();
ctx.save();
ctx.rotate(-Math.PI / 2);
drawDirectorSpawner(ctx, 0, 0.52, 2.1, 30);
ctx.restore();
},
drawMiniIcon: (ctx, radius) => {
const sc = (radius / 26) * 0.85;
ctx.save();
ctx.rotate(Math.PI / 2);
drawDirectorSpawner(ctx, 0, sc, 1.85, 30);
ctx.restore();
ctx.save();
ctx.rotate(-Math.PI / 2);
drawDirectorSpawner(ctx, 0, sc, 1.85, 30);
ctx.restore();
},
shoot: () => {
if (typeof spawnSandboxDirectorDrone === 'function') spawnSandboxDirectorDrone();
},
resetState: () => {
player.recoilOffset = 0;
player.recoilVel = 0;
player.droneRecoilA = 0;
player.droneRecoilB = 0;
}
},
overguard: {
id: 'overguard', label: 'Overguard', tier: 30, zoom: 1.0, reloadMult: 1.0,
card: { cardBg: '#c9b3f5', cardBorder: '#7c5fc4', barBg: 'rgba(98, 72, 160, 0.76)' },
evolutions: [],
drawBarrels: (ctx, { drawGun }) => {
const gs = (player.radius > 0 ? player.radius : 26) / 26;
const recA = (typeof player.droneRecoilA === 'number') ? player.droneRecoilA : 0;
const recB = (typeof player.droneRecoilB === 'number') ? player.droneRecoilB : 0;
drawGun(0 - player.recoilOffset, -11, 44, 22, 3);
ctx.save();
ctx.rotate(2.48);
drawOverguardSpawner(ctx, recA, gs, 5, 30);
ctx.restore();
ctx.save();
ctx.rotate(-2.48);
drawOverguardSpawner(ctx, recB, gs, 5, 30);
ctx.restore();
},
drawPreview: (ctx, { drawBarrel }) => {
drawBarrel(0, -4.5, 22, 9, 1.5);
ctx.save();
ctx.rotate(2.48);
drawOverguardSpawner(ctx, 0, 0.52, 2.1, 30);
ctx.restore();
ctx.save();
ctx.rotate(-2.48);
drawOverguardSpawner(ctx, 0, 0.52, 2.1, 30);
ctx.restore();
},
drawMiniIcon: (ctx, radius, { drawMiniBarrel }) => {
drawMiniBarrel(0, -radius * 0.5, radius * 1.65, radius * 1.0, 1.5);
const sc = (radius / 26) * 0.85;
ctx.save();
ctx.rotate(2.48);
drawOverguardSpawner(ctx, 0, sc, 1.85, 30);
ctx.restore();
ctx.save();
ctx.rotate(-2.48);
drawOverguardSpawner(ctx, 0, sc, 1.85, 30);
ctx.restore();
},
shoot: ({ cosA, sinA }) => {
spawnClassBullet(player.angle, 1.0, 10, 36, 1.0, 1.0, 42, 0);
player.recoilVx -= cosA * 0.95;
player.recoilVy -= sinA * 0.95;
player.recoilVel = Math.max(player.recoilVel, 1.45);
player.recoilOffset = Math.min(13, Math.max(player.recoilOffset, 3.5));
},
resetState: () => {
player.recoilOffset = 0;
player.recoilVel = 0;
player.droneRecoilA = 0;
player.droneRecoilB = 0;
}
},
defender: {
id: 'defender', label: 'Defender', tier: 45, hiddenFromTree: true, zoom: 1.0, reloadMult: 1.0,
card: { cardBg: '#888888', cardBorder: '#444444', barBg: 'rgba(64, 64, 64, 0.78)' },
evolutions: [],
drawBarrels: (ctx, { barrelColor, barrelStroke }) => {
const gs = (player.radius > 0 ? player.radius : 26) / 26;
for (let k = 0; k < 4; k++) {
ctx.save();
ctx.rotate((k * Math.PI) / 2);
ctx.beginPath();
ctx.moveTo(0, -16 * gs);
ctx.lineTo(68 * gs, -9.5 * gs);
ctx.lineTo(68 * gs, 9.5 * gs);
ctx.lineTo(0, 16 * gs);
ctx.closePath();
ctx.fillStyle = barrelColor || '#999999';
ctx.fill();
ctx.lineWidth = 5;
ctx.strokeStyle = barrelStroke || darkenColor('#999999', 30);
ctx.lineJoin = 'round';
ctx.stroke();
ctx.restore();
}
},
drawPreview: (ctx, { barrelColor, barrelStroke }) => {
for (let k = 0; k < 4; k++) {
ctx.save();
ctx.rotate((k * Math.PI) / 2);
ctx.beginPath();
ctx.moveTo(0, -6.5);
ctx.lineTo(24, -3.8);
ctx.lineTo(24, 3.8);
ctx.lineTo(0, 6.5);
ctx.closePath();
ctx.fillStyle = barrelColor || '#999999';
ctx.fill();
ctx.lineWidth = 2.1;
ctx.strokeStyle = barrelStroke || darkenColor('#999999', 30);
ctx.lineJoin = 'round';
ctx.stroke();
ctx.restore();
}
},
drawMiniIcon: (ctx, radius, { barrelColor, barrelStroke }) => {
for (let k = 0; k < 4; k++) {
ctx.save();
ctx.rotate((k * Math.PI) / 2);
ctx.beginPath();
ctx.moveTo(0, -radius * 0.62);
ctx.lineTo(radius * 2.1, -radius * 0.36);
ctx.lineTo(radius * 2.1, radius * 0.36);
ctx.lineTo(0, radius * 0.62);
ctx.closePath();
ctx.fillStyle = barrelColor || '#999999';
ctx.fill();
ctx.lineWidth = 1.85;
ctx.strokeStyle = barrelStroke || darkenColor('#999999', 30);
ctx.lineJoin = 'round';
ctx.stroke();
ctx.restore();
}
},
shoot: () => {},
resetState: () => {}
}
};
function getTankClassDef(classId) {
return TANK_CLASSES[classId] || TANK_CLASSES.tank;
}
function getCameraZoom() {
const classDef = getTankClassDef(selectedTankClass);
const classZoomMult = typeof classDef.zoom === 'number' ? classDef.zoom : 1.0;
const rawLevel = (typeof getLevelState === 'function') ? getLevelState(score).level : 1;
const lvl = Math.min(45, Math.max(1, rawLevel));
const levelZoomMult = 1 / (1 + (lvl - 1) * 0.0032);
const targetMult = classZoomMult * levelZoomMult;
sniperZoomMult += (targetMult - sniperZoomMult) * 0.08;
if (Math.abs(targetMult - sniperZoomMult) < 0.0008) sniperZoomMult = targetMult;
if (width < 900 || height < 560) {
const ref = Math.min(width / 820, height / 540);
return Math.max(0.58, Math.min(0.88, ref)) * sniperZoomMult;
}
return 1.0 * sniperZoomMult;
}
let selectedTankClass = 'tank';
let classChoiceOffered = false;
let classChoiceDismissed = false;
let tier30ChoiceDismissed = false;
let tier45ChoiceDismissed = false;
let classCardsSlideProgress = 0;
let activeCardDefs = [];
const classCardHitboxes = [];
let sandboxPickerOpen = false;
let sandboxBtnHitbox = null;
const sandboxPickerHitboxes = [];
function getTierCardColor(tier) {
if (tier === 1) return '#00b2e1';
if (tier === 15) return '#42d4c8';
if (tier === 30) return '#6ee38a';
if (tier === 45) return '#f14e54';
return '#00b2e1';
}
const SANDBOX_TANK_OPTIONS = Object.values(TANK_CLASSES).filter(cls => !cls.hiddenFromTree).map(cls => ({
id: cls.id,
name: cls.label,
tier: cls.tier,
cardBg: cls.card.cardBg,
cardBorder: cls.card.cardBorder,
barBg: cls.card.barBg
}));
function buildEvolutionCardDefs(evoIds) {
return (evoIds || []).map(evoId => {
const cls = getTankClassDef(evoId);
return {
id: cls.id,
name: cls.label,
tier: cls.tier,
cardBg: cls.card.cardBg,
cardBorder: cls.card.cardBorder,
barBg: cls.card.barBg
};
});
}
let twinSideToggle = 0;
let twinRecoilTop = 0;
let twinRecoilTopVel = 0;
let twinRecoilBot = 0;
let twinRecoilBotVel = 0;
let trioBarrelIndex = 0;
let trioRecoils = [0, 0, 0];
let trioRecoilVels = [0, 0, 0];
let flankRecoilBack = 0;
let flankRecoilBackVel = 0;
let flankSideToggle = 0;
let twinFlankRecoilBackTop = 0;
let twinFlankRecoilBackTopVel = 0;
let twinFlankRecoilBackBot = 0;
let twinFlankRecoilBackBotVel = 0;
let triadBranchToggles = [0, 0, 0];
let triadRecoilTop = [0, 0, 0];
let triadRecoilTopVel = [0, 0, 0];
let triadRecoilBot = [0, 0, 0];
let triadRecoilBotVel = [0, 0, 0];
let crossfireRecoilSide = 0;
let crossfireRecoilSideVel = 0;
let starPhaseToggle = 0;
let starStraightRecoil = 0;
let starStraightRecoilVel = 0;
let starDiagRecoil = 0;
let starDiagRecoilVel = 0;
let rocketRearRecoil = [0, 0, 0, 0];
let rocketRearRecoilVel = [0, 0, 0, 0];
let rocketRearToggle = 0;
let wingRearRecoil = [0, 0, 0, 0];
let wingRearRecoilVel = [0, 0, 0, 0];
let wingRearToggle = 0;
let jetBackRecoilTop = 0;
let jetBackRecoilTopVel = 0;
let jetBackRecoilBot = 0;
let jetBackRecoilBotVel = 0;
let rammerCycleCount = 0;
let dartCycleCount = 0;
let viperCycleCount = 0;
let hornetCycleCount = 0;
let repeaterSubRecoil = 0;
let repeaterSubRecoilVel = 0;
let mgSideToggle = 0;
const delayedTankShots = [];
let smoothBodyRadius = 26;
let smoothGunScale = 1.0;
function getTargetBodyAndGunScale() {
if ((isOnlineFfaActive() || isCustomRoomMode()) && onlineConnected && typeof selfTargetPos.radius === 'number' && selfTargetPos.radius > 0) {
const srvRadius = selfTargetPos.radius;
return { bodyRadius: srvRadius, gunScale: srvRadius / 26 };
}
const { level } = getLevelState(score);
const effectiveLvl = Math.min(45, Math.max(1, level));
const sizeScale = 1 + (effectiveLvl - 1) * 0.01;
const bodyRadius = Math.round(26 * sizeScale * 100) / 100;
return { bodyRadius, gunScale: bodyRadius / 26 };
}
function updateTankScale() {
const { bodyRadius, gunScale } = getTargetBodyAndGunScale();
if ((isOnlineFfaActive() || isCustomRoomMode()) && onlineConnected && typeof selfTargetPos.radius === 'number' && selfTargetPos.radius > 0) {
smoothBodyRadius = bodyRadius;
player.radius = bodyRadius;
smoothGunScale = gunScale;
return;
}
smoothBodyRadius += (bodyRadius - smoothBodyRadius) * 0.1;
if (Math.abs(bodyRadius - smoothBodyRadius) < 0.02) smoothBodyRadius = bodyRadius;
player.radius = smoothBodyRadius;
smoothGunScale += (gunScale - smoothGunScale) * 0.1;
if (Math.abs(gunScale - smoothGunScale) < 0.001) smoothGunScale = gunScale;
}
function resetTankClassState() {
selectedTankClass = 'tank';
sniperZoomMult = 1.0;
classChoiceOffered = false;
classChoiceDismissed = false;
tier30ChoiceDismissed = false;
tier45ChoiceDismissed = false;
starPhaseToggle = 0; starStraightRecoil = 0; starStraightRecoilVel = 0; starDiagRecoil = 0; starDiagRecoilVel = 0;
rocketRearRecoil = [0, 0, 0, 0]; rocketRearRecoilVel = [0, 0, 0, 0]; rocketRearToggle = 0;
wingRearRecoil = [0, 0, 0, 0]; wingRearRecoilVel = [0, 0, 0, 0]; wingRearToggle = 0;
triadBranchToggles = [0, 0, 0];
triadRecoilTop = [0, 0, 0]; triadRecoilTopVel = [0, 0, 0];
triadRecoilBot = [0, 0, 0]; triadRecoilBotVel = [0, 0, 0];
classCardsSlideProgress = 0;
activeCardDefs = [];
sandboxPickerOpen = false;
sandboxBtnHitbox = null;
sandboxPickerHitboxes.length = 0;
twinSideToggle = 0; twinRecoilTop = 0; twinRecoilTopVel = 0; twinRecoilBot = 0; twinRecoilBotVel = 0;
flankRecoilBack = 0; flankRecoilBackVel = 0; flankSideToggle = 0;
twinFlankRecoilBackTop = 0; twinFlankRecoilBackTopVel = 0; twinFlankRecoilBackBot = 0; twinFlankRecoilBackBotVel = 0;
crossfireRecoilSide = 0; crossfireRecoilSideVel = 0;
jetBackRecoilTop = 0; jetBackRecoilTopVel = 0; jetBackRecoilBot = 0; jetBackRecoilBotVel = 0;
rammerCycleCount = 0;
dartCycleCount = 0;
repeaterSubRecoil = 0; repeaterSubRecoilVel = 0;
mgSideToggle = 0;
delayedTankShots.length = 0;
classCardHitboxes.length = 0;
smoothBodyRadius = 26;
smoothGunScale = 1.0;
player.radius = 26;
player.recoilOffset = 0;
player.recoilVel = 0;
for (const cls of Object.values(TANK_CLASSES)) {
if (typeof cls.resetState === 'function') cls.resetState();
}
}
function getCurrentTankLabel() {
return getTankClassDef(selectedTankClass).label;
}
function getDiepTwoToneColors(baseHex) {
const topColor = baseHex || '#7be3f2';
const bottomColor = darkenColor(topColor, 18);
return { topColor, bottomColor };
}
function drawTwoToneSharpCard(ctx, x, y, w, h, baseHex, borderColor = '#222222', lineWidth = 2) {
const radius = 2;
const { topColor, bottomColor } = getDiepTwoToneColors(baseHex);
const splitY = y + h * 0.62;
ctx.save();
ctx.beginPath();
ctx.roundRect(x, y, w, h, radius);
ctx.clip();
ctx.fillStyle = topColor;
ctx.fillRect(x, y, w, Math.max(0, splitY - y));
ctx.fillStyle = bottomColor;
ctx.fillRect(x, splitY, w, Math.max(0, y + h - splitY));
ctx.restore();
ctx.save();
ctx.beginPath();
ctx.roundRect(x, y, w, h, radius);
ctx.lineWidth = lineWidth;
ctx.strokeStyle = borderColor;
ctx.stroke();
ctx.restore();
}
function drawMiniClassPreview(ctx, cx, cy, classId, fillColor, spinAngle = -0.42) {
const cls = getTankClassDef(classId);
ctx.save();
ctx.translate(cx, cy);
ctx.rotate(spinAngle);
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, 30);
function drawBarrel(x, y, w, h, r = 1.5) {
ctx.beginPath();
ctx.roundRect(x, y, w, h, r);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = 2.1;
ctx.strokeStyle = barrelStroke;
ctx.stroke();
}
if (typeof cls.drawPreview === 'function') cls.drawPreview(ctx, { drawBarrel, barrelColor, barrelStroke });
else if (classId === 'falcon') TANK_CLASSES.wing.drawPreview(ctx, { drawBarrel, barrelColor, barrelStroke });
else TANK_CLASSES.tank.drawPreview(ctx, { drawBarrel, barrelColor, barrelStroke });
ctx.beginPath();
ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
ctx.fillStyle = fillColor;
ctx.fill();
ctx.lineWidth = 2.4;
ctx.strokeStyle = darkenColor(fillColor, 28);
ctx.stroke();
if (classId === 'auto_tank' || classId === 'twin_auto' || classId === 'trio_auto') {
drawAutoTurret(ctx, -0.5, 0, fillColor, 0.44, 1.9, 1.9);
}
ctx.restore();
}
function drawMiniTankIcon(ctx, cx, cy, _angle, fillColor, radius = 8.5, classId = 'tank') {
const cls = getTankClassDef(classId);
ctx.save();
ctx.translate(cx, cy);
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, 30);
function drawMiniBarrel(bx, by, bw, bh, br = 1.4) {
ctx.beginPath();
ctx.roundRect(bx, by, bw, bh, br);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = 1.85;
ctx.strokeStyle = barrelStroke;
ctx.stroke();
}
if (typeof cls.drawMiniIcon === 'function') cls.drawMiniIcon(ctx, radius, { drawMiniBarrel, barrelColor, barrelStroke });
else if (classId === 'falcon') TANK_CLASSES.wing.drawMiniIcon(ctx, radius, { drawMiniBarrel, barrelColor, barrelStroke });
else TANK_CLASSES.tank.drawMiniIcon(ctx, radius, { drawMiniBarrel, barrelColor, barrelStroke });
ctx.beginPath();
ctx.arc(0, 0, radius, 0, Math.PI * 2);
ctx.fillStyle = fillColor;
ctx.fill();
ctx.lineWidth = 2.1;
ctx.strokeStyle = darkenColor(fillColor, 28);
ctx.stroke();
if (classId === 'auto_tank' || classId === 'twin_auto' || classId === 'trio_auto') {
drawAutoTurret(ctx, -0.5, 0, fillColor, (radius / 26) * 0.95, 1.5, 1.5);
}
ctx.restore();
}
function getAvailableEvolutionDefs() {
if (inMenu || isGameOver) return null;
const { level } = getLevelState(score);
const curDef = getTankClassDef(selectedTankClass);
if (level >= CLASS_UNLOCK_LEVEL && selectedTankClass === 'tank' && !classChoiceDismissed) {
classChoiceOffered = true;
return buildEvolutionCardDefs(curDef.evolutions);
}
if (level >= TWIN_EVOLUTION_LEVEL && (selectedTankClass === 'twin' || selectedTankClass === 'flank_guard' || selectedTankClass === 'sniper' || selectedTankClass === 'heavy' || selectedTankClass === 'machine_gun' || selectedTankClass === 'auto_tank' || selectedTankClass === 'director') && !tier30ChoiceDismissed) {
return buildEvolutionCardDefs(curDef.evolutions);
}
if (level >= TIER45_EVOLUTION_LEVEL && (selectedTankClass === 'crossfire' || selectedTankClass === 'jet' || selectedTankClass === 'twin_flank' || selectedTankClass === 'big' || selectedTankClass === 'longshot' || selectedTankClass === 'repeater' || selectedTankClass === 'sprayer' || selectedTankClass === 'auto_3' || selectedTankClass === 'warden' || selectedTankClass === 'trio' || selectedTankClass === 'twin_auto' || selectedTankClass === 'triple_shot') && !tier45ChoiceDismissed) {
return buildEvolutionCardDefs(curDef.evolutions);
}
return null;
}
function shouldShowClassCards() {
const defs = getAvailableEvolutionDefs();
if (defs) {
activeCardDefs = defs;
return true;
}
return false;
}
function updateClassCardsAnimation() {
const want = shouldShowClassCards() ? 1 : 0;
const next = classCardsSlideProgress + (want - classCardsSlideProgress) * 0.14;
classCardsSlideProgress = Math.abs(want - next) < 0.002 ? want : next;
}
const classPickerPanelEl = document.getElementById('classPickerPanel');
const classPickerCardItems = [];
let lastRenderedClassSignature = '';
let pickerPhase = 'hidden'; // 'hidden' | 'entering' | 'shown' | 'exiting'
let pickerQueuedItems = null;
let pickerExitTimer = null;
let pickerEnterRaf = null;
let pickerTransitionEndHandler = null;
function areCardListsSame(a, b) {
if (a === b) return true;
if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
for (let i = 0; i < a.length; i++) {
if (a[i].id !== b[i].id || a[i].name !== b[i].name) return false;
}
return true;
}
function clearPickerTimers() {
if (pickerExitTimer !== null) {
clearTimeout(pickerExitTimer);
pickerExitTimer = null;
}
if (pickerEnterRaf !== null) {
cancelAnimationFrame(pickerEnterRaf);
pickerEnterRaf = null;
}
if (classPickerPanelEl && pickerTransitionEndHandler) {
classPickerPanelEl.removeEventListener('transitionend', pickerTransitionEndHandler);
pickerTransitionEndHandler = null;
}
}
function hidePickerImmediate() {
clearPickerTimers();
pickerPhase = 'hidden';
pickerQueuedItems = null;
if (!classPickerPanelEl) return;
classPickerPanelEl.classList.remove('slide-in');
classPickerPanelEl.classList.remove('mounted');
classPickerPanelEl.innerHTML = '';
classPickerCardItems.length = 0;
lastRenderedClassSignature = '';
}
function populatePickerCardsDom(items, isMobileLike) {
const cardSize = 110;
const previewW = 78;
const previewH = 74;
lastRenderedClassSignature = items.map(it => `${it.id}:${selectedTankClass === it.id ? 1 : 0}:${cardSize}`).join('|');
classPickerPanelEl.innerHTML = '';
classPickerCardItems.length = 0;
items.forEach((def, idx) => {
const btn = document.createElement('button');
btn.type = 'button';
btn.className = 'class-choice-card' + (selectedTankClass === def.id ? ' selected-class' : '');
const clsForCard = getTankClassDef(def.id);
const tierBg = def.cardBg || getTierCardColor(clsForCard.tier);
const tierBorder = def.cardBorder || darkenColor(tierBg, 28);
const { topColor, bottomColor } = getDiepTwoToneColors(tierBg);
btn.style.background = `linear-gradient(to bottom, ${topColor} 62%, ${bottomColor} 62%)`;
btn.style.border = `3px solid ${tierBorder}`;
btn.setAttribute('aria-label', def.name);
const pCanvas = document.createElement('canvas');
pCanvas.className = 'class-choice-preview';
pCanvas.width = Math.round(previewW * dpr);
pCanvas.height = Math.round(previewH * dpr);
pCanvas.style.width = `${previewW}px`;
pCanvas.style.height = `${previewH}px`;
const lbl = document.createElement('span');
lbl.className = 'class-choice-label';
lbl.textContent = def.name;
btn.appendChild(pCanvas);
btn.appendChild(lbl);
btn.addEventListener('pointerdown', (e) => {
e.stopPropagation();
});
btn.addEventListener('click', (e) => {
e.stopPropagation();
if (pickerPhase !== 'shown' && pickerPhase !== 'entering') return;
if (sandboxPickerOpen && isSandboxOrCustomRoom()) {
selectedTankClass = def.id;
classChoiceDismissed = true;
tier30ChoiceDismissed = true;
tier45ChoiceDismissed = true;
sandboxPickerOpen = false;
if (isCustomRoomMode() && onlineConnected && onlineSocket && onlineSocket.readyState === 1) {
onlineSocket.send(JSON.stringify({ type: 'select_class', classId: def.id }));
}
syncClassPickerDom(performance.now());
} else {
selectTankClass(def.id);
syncClassPickerDom(performance.now());
}
});
classPickerPanelEl.appendChild(btn);
classPickerCardItems.push({
id: def.id,
idx,
canvas: pCanvas,
w: previewW,
h: previewH
});
});
}
function beginSlideInPicker(items, isMobileLike) {
clearPickerTimers();
pickerPhase = 'entering';
pickerQueuedItems = null;
populatePickerCardsDom(items, isMobileLike);
classPickerPanelEl.classList.remove('slide-in');
classPickerPanelEl.classList.add('mounted');
void classPickerPanelEl.offsetWidth;
const finishEnter = () => {
if (pickerPhase !== 'entering') return;
clearPickerTimers();
pickerPhase = 'shown';
};
pickerTransitionEndHandler = (ev) => {
if (ev.target === classPickerPanelEl && ev.propertyName === 'transform') {
finishEnter();
}
};
classPickerPanelEl.addEventListener('transitionend', pickerTransitionEndHandler);
pickerExitTimer = setTimeout(finishEnter, 400);
pickerEnterRaf = requestAnimationFrame(() => {
pickerEnterRaf = null;
if (pickerPhase === 'entering' && classPickerPanelEl) {
classPickerPanelEl.classList.add('slide-in');
}
});
}
function beginSlideOutPicker(nextItems, isMobileLike) {
if (pickerPhase === 'exiting') {
pickerQueuedItems = nextItems && nextItems.length > 0 ? nextItems : null;
return;
}
clearPickerTimers();
pickerPhase = 'exiting';
pickerQueuedItems = nextItems && nextItems.length > 0 ? nextItems : null;
classPickerPanelEl.classList.remove('slide-in');
const finishExit = () => {
if (pickerPhase !== 'exiting') return;
const queued = pickerQueuedItems;
clearPickerTimers();
if (queued && queued.length > 0 && !inMenu && !isGameOver && player.alive !== false) {
beginSlideInPicker(queued, isMobileLike);
} else {
pickerPhase = 'hidden';
pickerQueuedItems = null;
classPickerPanelEl.classList.remove('mounted');
classPickerPanelEl.innerHTML = '';
classPickerCardItems.length = 0;
lastRenderedClassSignature = '';
}
};
pickerTransitionEndHandler = (ev) => {
if (ev.target === classPickerPanelEl && ev.propertyName === 'transform') {
finishExit();
}
};
classPickerPanelEl.addEventListener('transitionend', pickerTransitionEndHandler);
pickerExitTimer = setTimeout(finishExit, 330);
}
function getActiveLeftClassPickerCards() {
if (inMenu || isGameOver || player.alive === false) return [];
if (sandboxPickerOpen && isSandboxOrCustomRoom()) {
return SANDBOX_TANK_OPTIONS;
}
const evoDefs = getAvailableEvolutionDefs();
if (evoDefs && evoDefs.length > 0) {
return evoDefs;
}
return [];
}
function syncClassPickerDom(nowMs = performance.now()) {
classCardHitboxes.length = 0;
if (!classPickerPanelEl) return;
const items = getActiveLeftClassPickerCards();
const isMobileLike = width < 820;
const panelTop = 16;
const layoutInfo = getSplitUpgradeColumnLayout();
const upgHeaderAndGap = 28;
const upgTopY = height - layoutInfo.bottomMargin - layoutInfo.colHeight - upgHeaderAndGap;
const panelMaxH = Math.max(114, upgTopY - panelTop - 12);
classPickerPanelEl.style.top = `${panelTop}px`;
classPickerPanelEl.style.left = `16px`;
classPickerPanelEl.style.maxHeight = `${panelMaxH}px`;
if (items.length === 0) {
if (pickerPhase === 'shown' || pickerPhase === 'entering') {
beginSlideOutPicker(null, isMobileLike);
} else if (pickerPhase === 'exiting') {
pickerQueuedItems = null;
} else if (pickerPhase === 'hidden' && classPickerPanelEl.classList.contains('mounted')) {
hidePickerImmediate();
}
return;
}
if (pickerPhase === 'hidden') {
beginSlideInPicker(items, isMobileLike);
} else if (pickerPhase === 'exiting') {
pickerQueuedItems = items;
} else if (pickerPhase === 'shown' || pickerPhase === 'entering') {
const currentIds = classPickerCardItems.map(c => c.id);
const nextIds = items.map(it => it.id);
const cardsChanged = currentIds.length !== nextIds.length || currentIds.some((id, idx) => id !== nextIds[idx]);
if (cardsChanged) {
beginSlideOutPicker(items, isMobileLike);
} else {
const cardSize = 110;
const sig = items.map(it => `${it.id}:${selectedTankClass === it.id ? 1 : 0}:${cardSize}`).join('|');
if (sig !== lastRenderedClassSignature) {
lastRenderedClassSignature = sig;
const btns = classPickerPanelEl.querySelectorAll('.class-choice-card');
btns.forEach((btn, idx) => {
const def = items[idx];
if (!def) return;
if (selectedTankClass === def.id) btn.classList.add('selected-class');
else btn.classList.remove('selected-class');
});
}
}
}
const spinBase = (nowMs || performance.now()) * 0.00045;
for (const entry of classPickerCardItems) {
const pCtx = entry.canvas.getContext('2d');
if (!pCtx) continue;
pCtx.save();
pCtx.setTransform(1, 0, 0, 1, 0, 0);
pCtx.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
pCtx.scale(dpr, dpr);
drawTankCombatPreview(pCtx, entry.w / 2, entry.h / 2 + 1, entry.id, '#00b2e1', spinBase + entry.idx * 0.55, 15);
pCtx.restore();
}
}
function drawClassChoiceCards(_ctx) {
classCardHitboxes.length = 0;
}
function selectTankClass(classId) {
const cls = TANK_CLASSES[classId];
if (!cls) return false;
selectedTankClass = cls.id;
if (cls.tier === 15) classChoiceDismissed = true;
else if (cls.tier === 30) tier30ChoiceDismissed = true;
else if (cls.tier === 45) tier45ChoiceDismissed = true;
if (isOnlineFfaActive() && onlineConnected && onlineSocket && onlineSocket.readyState === 1) {
onlineSocket.send(JSON.stringify({ type: 'select_class', classId: cls.id }));
}
return true;
}
function drawSandboxTankButton(ctx) {
sandboxBtnHitbox = null;
positionCustomRoomGearAndPopover();
if (inMenu || isGameOver) return;
if (!isSandboxOrCustomRoom()) return;
const radarSize = width < 820
? Math.min(108, Math.max(84, Math.min(width, height) * 0.21))
: Math.min(138, Math.max(106, Math.min(width, height) * 0.22));
const radarMargin = 16;
const radarRight = radarMargin + radarSize;
const btnSize = width < 820 ? 44 : 50;
const btnX = radarRight + 10;
const btnY = radarMargin;
ctx.save();
ctx.beginPath();
ctx.roundRect(btnX, btnY, btnSize, btnSize, 12);
ctx.fillStyle = sandboxPickerOpen ? '#7c7c7c' : '#666666';
ctx.fill();
ctx.lineWidth = 3;
ctx.strokeStyle = '#3b3b3b';
ctx.stroke();
ctx.save();
ctx.translate(btnX + btnSize / 2, btnY + btnSize / 2);
ctx.rotate(-0.35);
ctx.beginPath();
ctx.roundRect(0, -4.2, btnSize * 0.34, 8.4, 2);
ctx.fillStyle = '#ffffff';
ctx.fill();
ctx.lineWidth = 2.2;
ctx.strokeStyle = '#474747';
ctx.stroke();
ctx.beginPath();
ctx.arc(0, 0, btnSize * 0.21, 0, Math.PI * 2);
ctx.fillStyle = '#ffffff';
ctx.fill();
ctx.lineWidth = 2.4;
ctx.strokeStyle = '#474747';
ctx.stroke();
ctx.restore();
ctx.restore();
sandboxBtnHitbox = { x: btnX, y: btnY, w: btnSize, h: btnSize };
}
function drawSandboxPickerScreen(ctx) {
sandboxPickerHitboxes.length = 0;
return;
if (inMenu || isGameOver || !sandboxPickerOpen) return;
if (!isSandboxOrCustomRoom()) {
sandboxPickerOpen = false;
return;
}
ctx.save();
ctx.fillStyle = 'rgba(32, 32, 32, 0.65)';
ctx.fillRect(0, 0, width, height);
const isMobileLike = width < 820;
const targetSquare = isMobileLike ? 72 : 86;
const gap = 8;
const upgColH = 4 * 18 + 3 * 5;
const upgTopY = height - 14 - upgColH;
const safeTop = isMobileLike ? 66 : 74;
const safeBottom = isMobileLike ? (height - 82) : (upgTopY - 12);
const safeLeft = isMobileLike ? 12 : 210;
const safeRight = isMobileLike ? (width - 12) : (width - 210);
const availW = Math.max(140, safeRight - safeLeft);
const availH = Math.max(120, safeBottom - safeTop);
const maxColsByW = Math.max(2, Math.floor((availW + gap) / (targetSquare + gap)));
const cols = Math.min(SANDBOX_TANK_OPTIONS.length, maxColsByW);
const rows = Math.ceil(SANDBOX_TANK_OPTIONS.length / cols);
const maxCardByW = (availW - gap * (cols - 1)) / cols;
const maxCardByH = (availH - gap * (rows - 1)) / rows;
const cardSize = Math.max(52, Math.min(targetSquare, maxCardByW, maxCardByH));
const cardW = cardSize;
const cardH = cardSize;
const totalW = cols * cardW + (cols - 1) * gap;
const totalH = rows * cardH + (rows - 1) * gap;
const startX = safeLeft + (availW - totalW) / 2;
const startY = safeTop + (availH - totalH) / 2;
const spinBase = (lastFrameTimeMs || performance.now()) * 0.00085;
SANDBOX_TANK_OPTIONS.forEach((opt, idx) => {
const r = Math.floor(idx / cols);
const c = idx % cols;
const x = startX + c * (cardW + gap);
const y = startY + r * (cardH + gap);
const isCurrent = selectedTankClass === opt.id;
const isHovered = lastMouseX !== null && lastMouseY !== null &&
lastMouseX >= x && lastMouseX <= x + cardW && lastMouseY >= y && lastMouseY <= y + cardH;
const labelReserveH = isMobileLike ? 18 : 21;
const previewCenterY = y + (cardH - labelReserveH) * 0.52;
const tankSpinAngle = spinBase + idx * 0.45;
ctx.save();
if (isHovered) {
ctx.filter = 'brightness(1.08)';
}
drawTwoToneSharpCard(ctx, x, y, cardW, cardH, opt.cardBg, isCurrent ? '#ffe869' : '#222222', isCurrent ? 2.5 : 2);
ctx.save();
const previewScale = Math.min(1, (cardSize - 22) / 52);
ctx.translate(x + cardW / 2, previewCenterY);
ctx.scale(previewScale, previewScale);
drawMiniClassPreview(ctx, 0, 0, opt.id, '#00b2e1', tankSpinAngle);
ctx.restore();
ctx.font = isMobileLike
? '700 12px "Ubuntu", sans-serif'
: '700 13px "Ubuntu", sans-serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.lineWidth = 3.2;
ctx.strokeStyle = '#222222';
ctx.lineJoin = 'round';
const labelY = y + cardH - labelReserveH * 0.52;
ctx.strokeText(opt.name, x + cardW / 2, labelY);
ctx.fillStyle = '#ffffff';
ctx.fillText(opt.name, x + cardW / 2, labelY);
ctx.restore();
sandboxPickerHitboxes.push({ classId: opt.id, x, y, w: cardW, h: cardH });
});
ctx.restore();
}
function handleSandboxUiTapOrClick(clientX, clientY) {
if (inMenu || isGameOver) return false;
if (!isSandboxOrCustomRoom()) return false;
if (sandboxBtnHitbox) {
const b = sandboxBtnHitbox;
if (clientX >= b.x && clientX <= b.x + b.w && clientY >= b.y && clientY <= b.y + b.h) {
sandboxPickerOpen = !sandboxPickerOpen;
syncClassPickerDom(performance.now());
return true;
}
}
return false;
}
function handleClassCardTapOrClick(clientX, clientY) {
if (inMenu || isGameOver || classCardsSlideProgress <= 0.02) return false;
for (let i = classCardHitboxes.length - 1; i >= 0; i--) {
const hb = classCardHitboxes[i];
if (clientX >= hb.x && clientX <= hb.x + hb.w && clientY >= hb.y && clientY <= hb.y + hb.h) {
return selectTankClass(hb.classId);
}
}
return false;
}
function drawActiveTankBodyAndBarrels(ctx, cx, cy, angle, classId, fillColor, recoilOff, backRecoilOff) {
const cls = getTankClassDef(classId);
ctx.save();
ctx.translate(cx, cy);
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, 30);
const gs = (player.radius > 0 ? player.radius : 26) / 26;
const barrelLw = gs < 0.85 ? Math.max(1.8, 5 * gs) : 5;
const bodyLw = gs < 0.85 ? Math.max(2.0, 5.5 * gs) : 5.5;
const turretLw = gs < 0.85 ? Math.max(1.6, 4.5 * gs) : 4.5;
const autoLw = gs < 0.85 ? Math.max(1.5, 4.2 * gs) : 4.2;
const barrelKick = Math.max(0, Number(recoilOff) || 0) * 0.72;
function drawGun(gx, gy, gw, gh, r = 3) {
const shiftedX = (gx <= 2 ? gx - barrelKick * 0.25 : gx);
ctx.beginPath();
ctx.roundRect(shiftedX * gs, gy * gs, gw * gs, gh * gs, r * gs);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = barrelLw;
ctx.strokeStyle = barrelStroke;
ctx.stroke();
}
if (classId === 'auto_3') {
drawAuto3Turrets(ctx, angle, player.auto3Angles, player.auto3Recoils, player.radius, turretLw);
} else if (classId === 'heavy_3') {
drawHeavy3Turrets(ctx, angle, player.heavy3Angles, player.heavy3Recoils, player.radius, turretLw);
} else if (classId === 'auto_5') {
drawAuto5Turrets(ctx, angle, player.auto5Angles, player.auto5Recoils, player.radius, turretLw);
} else if (classId === 'warden') {
ctx.save();
ctx.rotate(angle);
drawGun(0 - recoilOff, -11, 44, 22, 3);
ctx.restore();
drawRearAutoTurrets(ctx, angle, player.rearAutoAngles, player.rearAutoRecoils, player.radius, turretLw);
} else if (classId === 'goliath') {
ctx.save();
ctx.rotate(angle);
drawGun(0 - recoilOff, -15.5, 46, 31, 3.5);
ctx.restore();
drawRearAutoTurrets(ctx, angle, player.rearAutoAngles, player.rearAutoRecoils, player.radius, turretLw);
} else if (classId === 'overwatch') {
ctx.save();
ctx.rotate(angle);
drawGun(0 - twinRecoilTop, -18.5, 44, 18.5, 2.5);
drawGun(0 - twinRecoilBot, 0, 44, 18.5, 2.5);
ctx.restore();
drawRearAutoTurrets(ctx, angle, player.rearAutoAngles, player.rearAutoRecoils, player.radius, turretLw);
} else if (classId === 'defender') {
ctx.save();
ctx.rotate(angle);
for (let k = 0; k < 4; k++) {
ctx.save();
ctx.rotate((k * Math.PI) / 2);
ctx.beginPath();
ctx.moveTo(0, -16 * gs);
ctx.lineTo(68 * gs, -9.5 * gs);
ctx.lineTo(68 * gs, 9.5 * gs);
ctx.lineTo(0, 16 * gs);
ctx.closePath();
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = barrelLw;
ctx.strokeStyle = barrelStroke;
ctx.lineJoin = 'round';
ctx.stroke();
ctx.restore();
}
ctx.restore();
} else if (classId === 'director') {
ctx.save();
ctx.rotate(angle);
drawDirectorSpawner(ctx, recoilOff, gs, barrelLw, 30);
ctx.restore();
} else if (classId === 'overseer') {
const recA = (typeof player.droneRecoilA === 'number') ? player.droneRecoilA : 0;
const recB = (typeof player.droneRecoilB === 'number') ? player.droneRecoilB : 0;
ctx.save();
ctx.rotate(angle);
ctx.save();
ctx.rotate(Math.PI / 2);
drawDirectorSpawner(ctx, recA, gs, barrelLw, 30);
ctx.restore();
ctx.save();
ctx.rotate(-Math.PI / 2);
drawDirectorSpawner(ctx, recB, gs, barrelLw, 30);
ctx.restore();
ctx.restore();
} else if (classId === 'overguard') {
const recA = (typeof player.droneRecoilA === 'number') ? player.droneRecoilA : 0;
const recB = (typeof player.droneRecoilB === 'number') ? player.droneRecoilB : 0;
ctx.save();
ctx.rotate(angle);
drawGun(0 - recoilOff, -11, 44, 22, 3);
ctx.save();
ctx.rotate(2.48);
drawOverguardSpawner(ctx, recA, gs, barrelLw, 30);
ctx.restore();
ctx.save();
ctx.rotate(-2.48);
drawOverguardSpawner(ctx, recB, gs, barrelLw, 30);
ctx.restore();
ctx.restore();
} else {
ctx.save();
ctx.rotate(angle);
if (typeof cls.drawBarrels === 'function') cls.drawBarrels(ctx, { drawGun, barrelColor, barrelStroke, recoilOff, backRecoilOff });
else if (classId === 'falcon') TANK_CLASSES.wing.drawBarrels(ctx, { drawGun, barrelColor, barrelStroke, recoilOff, backRecoilOff });
else TANK_CLASSES.tank.drawBarrels(ctx, { drawGun, barrelColor, barrelStroke, recoilOff, backRecoilOff });
ctx.restore();
}
ctx.beginPath();
ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
ctx.fillStyle = fillColor;
ctx.fill();
ctx.lineWidth = bodyLw;
ctx.strokeStyle = darkenColor(fillColor, 28);
ctx.stroke();
if (classId === 'auto_tank' || classId === 'twin_auto' || classId === 'trio_auto') {
drawAutoTurret(ctx, player.autoTurretAngle || 0, player.autoTurretRecoil || 0, fillColor, gs, autoLw, autoLw);
}
ctx.restore();
}

function drawTankCombatPreview(ctx, cx, cy, classId, fillColor = '#00b2e1', angle = -0.61, radius = 15) {
const saved = {
radius: player.radius,
recoilOffset: player.recoilOffset,
autoTurretAngle: player.autoTurretAngle,
autoTurretRecoil: player.autoTurretRecoil,
auto3Angles: player.auto3Angles,
auto3Recoils: player.auto3Recoils,
heavy3Angles: player.heavy3Angles,
heavy3Recoils: player.heavy3Recoils,
auto5Angles: player.auto5Angles,
auto5Recoils: player.auto5Recoils,
rearAutoAngles: player.rearAutoAngles,
rearAutoRecoils: player.rearAutoRecoils,
twinRecoilTop,
twinRecoilBot,
flankRecoilBack,
twinFlankRecoilBackTop,
twinFlankRecoilBackBot,
triadRecoilTop: triadRecoilTop.slice(),
triadRecoilBot: triadRecoilBot.slice(),
crossfireRecoilSide,
starStraightRecoil,
starDiagRecoil,
rocketRearRecoil: rocketRearRecoil.slice(),
wingRearRecoil: wingRearRecoil.slice(),
jetBackRecoilTop,
jetBackRecoilBot,
repeaterSubRecoil,
droneRecoilA: player.droneRecoilA,
droneRecoilB: player.droneRecoilB
};
try {
player.radius = radius;
player.recoilOffset = 0;
player.autoTurretAngle = angle;
player.autoTurretRecoil = 0;
player.auto3Angles = [0, 1, 2].map(i => angle + (i * 2 * Math.PI) / 3);
player.auto3Recoils = [0, 0, 0];
player.heavy3Angles = [0, 1, 2].map(i => angle + (i * 2 * Math.PI) / 3);
player.heavy3Recoils = [0, 0, 0];
player.auto5Angles = [0, 1, 2, 3, 4].map(i => angle + (i * 2 * Math.PI) / 5);
player.auto5Recoils = [0, 0, 0, 0, 0];
player.rearAutoAngles = [angle + 2.45, angle - 2.45];
player.rearAutoRecoils = [0, 0];
twinRecoilTop = 0;
twinRecoilBot = 0;
flankRecoilBack = 0;
twinFlankRecoilBackTop = 0;
twinFlankRecoilBackBot = 0;
triadRecoilTop = [0, 0, 0];
triadRecoilBot = [0, 0, 0];
crossfireRecoilSide = 0;
starStraightRecoil = 0;
starDiagRecoil = 0;
rocketRearRecoil = [0, 0, 0, 0];
wingRearRecoil = [0, 0, 0, 0];
jetBackRecoilTop = 0;
jetBackRecoilBot = 0;
repeaterSubRecoil = 0;
player.droneRecoilA = 0;
player.droneRecoilB = 0;
drawActiveTankBodyAndBarrels(ctx, cx, cy, angle, classId, fillColor, 0, 0);
} finally {
player.radius = saved.radius;
player.recoilOffset = saved.recoilOffset;
player.autoTurretAngle = saved.autoTurretAngle;
player.autoTurretRecoil = saved.autoTurretRecoil;
player.auto3Angles = saved.auto3Angles;
player.auto3Recoils = saved.auto3Recoils;
player.heavy3Angles = saved.heavy3Angles;
player.heavy3Recoils = saved.heavy3Recoils;
player.auto5Angles = saved.auto5Angles;
player.auto5Recoils = saved.auto5Recoils;
player.rearAutoAngles = saved.rearAutoAngles;
player.rearAutoRecoils = saved.rearAutoRecoils;
twinRecoilTop = saved.twinRecoilTop;
twinRecoilBot = saved.twinRecoilBot;
flankRecoilBack = saved.flankRecoilBack;
twinFlankRecoilBackTop = saved.twinFlankRecoilBackTop;
twinFlankRecoilBackBot = saved.twinFlankRecoilBackBot;
triadRecoilTop = saved.triadRecoilTop;
triadRecoilBot = saved.triadRecoilBot;
crossfireRecoilSide = saved.crossfireRecoilSide;
starStraightRecoil = saved.starStraightRecoil;
starDiagRecoil = saved.starDiagRecoil;
rocketRearRecoil = saved.rocketRearRecoil;
wingRearRecoil = saved.wingRearRecoil;
jetBackRecoilTop = saved.jetBackRecoilTop;
jetBackRecoilBot = saved.jetBackRecoilBot;
repeaterSubRecoil = saved.repeaterSubRecoil;
player.droneRecoilA = saved.droneRecoilA;
player.droneRecoilB = saved.droneRecoilB;
}
}

// =============================================================================
// ИНТЕРАКТИВНОЕ ДЕРЕВО КЛАССОВ (клавиша T / KeyT)
// =============================================================================
const CLASS_TREE_STATE = {
open: false,
initialized: false,
overlayEl: null,
canvasEl: null,
closeBtn: null,
zoomInBtn: null,
zoomOutBtn: null,
searchInput: null,
rafId: null,
camX: 0,
camY: 0,
targetCamX: 0,
targetCamY: 0,
zoom: 1.0,
targetZoom: 1.0,
minZoom: 0.22,
maxZoom: 2.40,
dragging: false,
dragMoved: false,
dragStartX: 0,
dragStartY: 0,
camStartX: 0,
camStartY: 0,
searchQuery: '',
matchedIds: new Set(),
nodes: [],
nodeMap: {},
edges: [],
hoveredId: null,
cardW: 112,
cardH: 112
};

function buildClassTreeLayout() {
const cardW = CLASS_TREE_STATE.cardW;
const cardH = CLASS_TREE_STATE.cardH;
const colGap = 132;
const branchGap = 44;
const rowGap = 186;
const topPad = 90;

const tierY = {
1: topPad,
15: topPad + rowGap,
30: topPad + rowGap * 2,
45: topPad + rowGap * 3
};

const nodes = [];
const nodeMap = {};
const edges = [];
let uidCounter = 0;

function createSubtree(classId, depth, parentUid) {
const cls = TANK_CLASSES[classId];
if (!cls) return null;
const uid = `${classId}_${uidCounter++}`;
const evos = Array.isArray(cls.evolutions) ? cls.evolutions.filter(eid => !!TANK_CLASSES[eid]) : [];
const children = [];
for (const evoId of evos) {
const child = createSubtree(evoId, depth + 1, uid);
if (child) children.push(child);
}
const cardBg = (cls.card && cls.card.cardBg) ? cls.card.cardBg : getTierCardColor(cls.tier);
const node = {
uid,
id: classId,
classId,
parentUid,
label: cls.label,
tier: cls.tier,
depth,
x: 0,
y: tierY[cls.tier] || (topPad + depth * rowGap),
w: cardW,
h: cardH,
color: cardBg,
children
};
return node;
}

let cursorX = 0;
let minX = Infinity;
let maxX = -Infinity;

function layoutSubtree(node) {
if (!node.children || node.children.length === 0) {
node.x = cursorX;
cursorX += colGap;
} else {
for (let i = 0; i < node.children.length; i++) {
layoutSubtree(node.children[i]);
if (node.depth === 1 && i < node.children.length - 1) {
cursorX += 20;
}
}
const firstChild = node.children[0];
const lastChild = node.children[node.children.length - 1];
node.x = (firstChild.x + lastChild.x) * 0.5;
}
minX = Math.min(minX, node.x);
maxX = Math.max(maxX, node.x);
nodes.push(node);
if (!nodeMap[node.classId]) nodeMap[node.classId] = node;
for (const child of node.children) {
edges.push({ from: node, to: child });
}
}

const root = createSubtree('tank', 0, null);
if (root) {
for (let i = 0; i < root.children.length; i++) {
layoutSubtree(root.children[i]);
if (i < root.children.length - 1) cursorX += branchGap;
}
if (root.children.length > 0) {
const first = root.children[0];
const last = root.children[root.children.length - 1];
root.x = (first.x + last.x) * 0.5;
} else {
root.x = 0;
}
minX = Math.min(minX, root.x);
maxX = Math.max(maxX, root.x);
nodes.push(root);
if (!nodeMap[root.classId]) nodeMap[root.classId] = root;
for (const child of root.children) {
edges.push({ from: root, to: child });
}
}

const centerShiftX = (Number.isFinite(minX) && Number.isFinite(maxX)) ? (minX + maxX) * 0.5 : 0;
for (const n of nodes) {
n.x -= centerShiftX;
}

CLASS_TREE_STATE.nodes = nodes;
CLASS_TREE_STATE.nodeMap = nodeMap;
CLASS_TREE_STATE.edges = edges;
CLASS_TREE_STATE.tierY = tierY;
}

function canSelectClassFromTree(classId) {
if (!TANK_CLASSES[classId]) return false;
if (typeof isSandboxOrCustomRoom === 'function' && isSandboxOrCustomRoom()) return true;
const evoDefs = (typeof getAvailableEvolutionDefs === 'function') ? getAvailableEvolutionDefs() : null;
if (Array.isArray(evoDefs) && evoDefs.some(d => d.id === classId)) return true;
return false;
}

function ensureClassTreeDom() {
let overlay = document.getElementById('classTreeOverlay');
if (!overlay) {
overlay = document.createElement('div');
overlay.id = 'classTreeOverlay';
overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(255,255,255,0.14);backdrop-filter:none;display:none;opacity:0;transition:opacity 0.22s ease;touch-action:none;user-select:none;';
overlay.innerHTML =
'<div style="position:absolute;top:14px;left:16px;right:16px;display:flex;align-items:center;justify-content:space-between;gap:10px;pointer-events:none;z-index:2;">' +
'<input id="classTreeSearchInput" type="text" placeholder="Поиск класса..." style="pointer-events:auto;padding:8px 12px;border-radius:8px;border:2px solid #444;background:rgba(255,255,255,0.94);color:#111;font:700 14px Ubuntu,sans-serif;outline:none;min-width:170px;" />' +
'<div style="display:flex;gap:8px;pointer-events:auto;">' +
'<button id="classTreeZoomOutBtn" type="button" style="width:36px;height:36px;border-radius:8px;border:2px solid #333;background:#eee;font:700 18px Ubuntu,sans-serif;cursor:pointer;">−</button>' +
'<button id="classTreeZoomInBtn" type="button" style="width:36px;height:36px;border-radius:8px;border:2px solid #333;background:#eee;font:700 18px Ubuntu,sans-serif;cursor:pointer;">+</button>' +
'<button id="classTreeCloseBtn" type="button" style="width:36px;height:36px;border-radius:8px;border:2px solid #333;background:#f14e54;color:#fff;font:700 18px Ubuntu,sans-serif;cursor:pointer;">×</button>' +
'</div></div>';
document.body.appendChild(overlay);
}

let treeCanvas = overlay.querySelector('#classTreeCanvas');
if (!treeCanvas) {
treeCanvas = document.createElement('canvas');
treeCanvas.id = 'classTreeCanvas';
treeCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab;';
overlay.appendChild(treeCanvas);
}

CLASS_TREE_STATE.overlayEl = overlay;
CLASS_TREE_STATE.canvasEl = treeCanvas;
CLASS_TREE_STATE.closeBtn = document.getElementById('classTreeCloseBtn');
CLASS_TREE_STATE.zoomInBtn = document.getElementById('classTreeZoomInBtn');
CLASS_TREE_STATE.zoomOutBtn = document.getElementById('classTreeZoomOutBtn');
CLASS_TREE_STATE.searchInput = document.getElementById('classTreeSearchInput');
overlay.classList.remove('open');
overlay.style.display = 'none';
overlay.style.opacity = '0';
overlay.style.pointerEvents = 'none';
}

function centerTreeCameraOn(classId, instant = false) {
const node = CLASS_TREE_STATE.nodes.find(n => n.classId === classId) || CLASS_TREE_STATE.nodeMap[classId] || CLASS_TREE_STATE.nodeMap.tank;
if (!node) return;
CLASS_TREE_STATE.targetCamX = node.x;
CLASS_TREE_STATE.targetCamY = node.y;
if (instant) {
CLASS_TREE_STATE.camX = node.x;
CLASS_TREE_STATE.camY = node.y;
}
}

function screenToTreeWorld(sx, sy) {
const w = window.innerWidth;
const h = window.innerHeight;
const z = CLASS_TREE_STATE.zoom;
return {
x: (sx - w * 0.5) / z + CLASS_TREE_STATE.camX,
y: (sy - h * 0.5) / z + CLASS_TREE_STATE.camY
};
}

function findTreeNodeAt(sx, sy) {
const p = screenToTreeWorld(sx, sy);
for (let i = CLASS_TREE_STATE.nodes.length - 1; i >= 0; i--) {
const n = CLASS_TREE_STATE.nodes[i];
if (p.x >= n.x - n.w * 0.5 && p.x <= n.x + n.w * 0.5 && p.y >= n.y - n.h * 0.5 && p.y <= n.y + n.h * 0.5) {
return n;
}
}
return null;
}

function drawClassTreeFrame() {
if (typeof inMenu !== 'undefined' && inMenu) {
closeClassTree();
return;
}
if (!CLASS_TREE_STATE.open || !CLASS_TREE_STATE.canvasEl) {
CLASS_TREE_STATE.rafId = null;
return;
}
const c = CLASS_TREE_STATE.canvasEl;
const w = window.innerWidth;
const h = window.innerHeight;
const ratio = window.devicePixelRatio || 1;
if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) {
c.width = Math.round(w * ratio);
c.height = Math.round(h * ratio);
}
const ctx = c.getContext('2d');
if (!ctx) return;

// Smooth camera & zoom interpolation
CLASS_TREE_STATE.camX += (CLASS_TREE_STATE.targetCamX - CLASS_TREE_STATE.camX) * 0.14;
CLASS_TREE_STATE.camY += (CLASS_TREE_STATE.targetCamY - CLASS_TREE_STATE.camY) * 0.14;
CLASS_TREE_STATE.zoom += (CLASS_TREE_STATE.targetZoom - CLASS_TREE_STATE.zoom) * 0.16;

ctx.save();
ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
ctx.clearRect(0, 0, w, h);

ctx.translate(w * 0.5, h * 0.5);
ctx.scale(CLASS_TREE_STATE.zoom, CLASS_TREE_STATE.zoom);
ctx.translate(-CLASS_TREE_STATE.camX, -CLASS_TREE_STATE.camY);

// 1. Draw Tier labels on the left side of each row (Arras.io style)
const tierMeta = [
{ tier: 15, title: 'Tier 1', sub: 'upgrades' },
{ tier: 30, title: 'Tier 2', sub: 'upgrades' },
{ tier: 45, title: 'Tier 3', sub: 'upgrades' }
];
for (const tm of tierMeta) {
const rowNodes = CLASS_TREE_STATE.nodes.filter(n => n.tier === tm.tier);
if (rowNodes.length === 0) continue;
const leftmost = Math.min(...rowNodes.map(n => n.x - n.w * 0.5));
const rowY = rowNodes[0].y;
const labelX = leftmost - 64;
ctx.save();
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.lineJoin = 'round';
ctx.font = '700 22px "Ubuntu", sans-serif';
ctx.lineWidth = 4.5;
ctx.strokeStyle = '#333333';
ctx.strokeText(tm.title, labelX, rowY - 12);
ctx.fillStyle = '#ffffff';
ctx.fillText(tm.title, labelX, rowY - 12);
ctx.font = '700 15px "Ubuntu", sans-serif';
ctx.lineWidth = 3.5;
ctx.strokeText(tm.sub, labelX, rowY + 12);
ctx.fillStyle = '#ffffff';
ctx.fillText(tm.sub, labelX, rowY + 12);
ctx.restore();
}

// 2. Draw strict orthogonal parent -> child lines (Arras.io style, no dashed/crossing lines)
ctx.lineCap = 'square';
ctx.lineJoin = 'miter';
const traceOrthogonal = (edge) => {
const { from, to } = edge;
const x1 = from.x;
const y1 = from.y + from.h * 0.5;
const x2 = to.x;
const y2 = to.y - to.h * 0.5;
const midY = (y1 + y2) * 0.5;
ctx.beginPath();
ctx.moveTo(x1, y1);
ctx.lineTo(x1, midY);
ctx.lineTo(x2, midY);
ctx.lineTo(x2, y2);
};

for (const edge of CLASS_TREE_STATE.edges) {
traceOrthogonal(edge);
ctx.lineWidth = 6.0;
ctx.strokeStyle = '#333333';
ctx.stroke();
}
for (const edge of CLASS_TREE_STATE.edges) {
const isActiveEdge = edge.from.classId === selectedTankClass || edge.to.classId === selectedTankClass;
traceOrthogonal(edge);
ctx.lineWidth = 2.8;
ctx.strokeStyle = isActiveEdge ? '#ffe869' : '#ffffff';
ctx.stroke();
}

// 3. Draw cards with individual cls.card.cardBg colors
const hasSearch = CLASS_TREE_STATE.searchQuery.length > 0;
for (const n of CLASS_TREE_STATE.nodes) {
const isCurrent = n.classId === selectedTankClass;
const isHovered = CLASS_TREE_STATE.hoveredId === n.uid || CLASS_TREE_STATE.hoveredId === n.classId;
const isMatched = !hasSearch || CLASS_TREE_STATE.matchedIds.has(n.classId);
const x = n.x - n.w * 0.5;
const y = n.y - n.h * 0.5;

ctx.save();
ctx.globalAlpha = isMatched ? 1.0 : 0.28;

const borderColor = isCurrent ? '#ffffff' : darkenColor(n.color, 28);
if (isCurrent) {
ctx.shadowColor = 'rgba(255,255,255,0.85)';
ctx.shadowBlur = 14;
} else if (isHovered) {
ctx.filter = 'brightness(1.08)';
}
drawTwoToneSharpCard(ctx, x, y, n.w, n.h, n.color, borderColor, isCurrent ? 4 : 3);
ctx.shadowBlur = 0;
ctx.filter = 'none';

const labelAlpha = Math.max(0, Math.min(1, (CLASS_TREE_STATE.zoom - 0.42) / (0.78 - 0.42)));
const expandT = 1 - labelAlpha;
const modelRadius = 15 + expandT * 7.5;
const modelCenterY = (n.y - 8) + expandT * 8;

drawTankCombatPreview(ctx, n.x, modelCenterY, n.id, '#00b2e1', -0.61, modelRadius);

if (labelAlpha > 0.02) {
ctx.save();
ctx.globalAlpha = (isMatched ? 1.0 : 0.28) * labelAlpha;
ctx.font = '700 13px "Ubuntu", sans-serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.lineWidth = 3.2;
ctx.strokeStyle = '#222222';
ctx.lineJoin = 'round';
ctx.strokeText(n.label, n.x, y + n.h - 15);
ctx.fillStyle = '#ffffff';
ctx.fillText(n.label, n.x, y + n.h - 15);
ctx.restore();
}

ctx.restore();
}

ctx.restore();
CLASS_TREE_STATE.rafId = requestAnimationFrame(drawClassTreeFrame);
}

function openClassTree() {
if (typeof inMenu !== 'undefined' && inMenu) return;
initClassTree();
if (CLASS_TREE_STATE.open) return;
CLASS_TREE_STATE.open = true;
const ov = CLASS_TREE_STATE.overlayEl;
if (ov) {
ov.style.display = 'block';
ov.style.pointerEvents = 'auto';
void ov.offsetWidth;
ov.classList.add('open');
ov.style.opacity = '1';
}
centerTreeCameraOn(selectedTankClass, false);
if (!CLASS_TREE_STATE.rafId) {
CLASS_TREE_STATE.rafId = requestAnimationFrame(drawClassTreeFrame);
}
}

function closeClassTree() {
if (!CLASS_TREE_STATE.open) return;
CLASS_TREE_STATE.open = false;
const ov = CLASS_TREE_STATE.overlayEl;
if (ov) {
ov.classList.remove('open');
ov.style.opacity = '0';
ov.style.pointerEvents = 'none';
setTimeout(() => {
if (!CLASS_TREE_STATE.open && ov) ov.style.display = 'none';
}, 200);
}
if (CLASS_TREE_STATE.rafId) {
cancelAnimationFrame(CLASS_TREE_STATE.rafId);
CLASS_TREE_STATE.rafId = null;
}
}

function toggleClassTree() {
if (typeof inMenu !== 'undefined' && inMenu) {
if (CLASS_TREE_STATE.open) closeClassTree();
return;
}
if (CLASS_TREE_STATE.open) closeClassTree();
else openClassTree();
}

function initClassTree() {
if (CLASS_TREE_STATE.initialized) return;
CLASS_TREE_STATE.initialized = true;
buildClassTreeLayout();
ensureClassTreeDom();
if (CLASS_TREE_STATE.overlayEl) {
const ov = CLASS_TREE_STATE.overlayEl;
ov.classList.remove('open');
ov.style.display = 'none';
ov.style.opacity = '0';
ov.style.pointerEvents = 'none';
}
centerTreeCameraOn(selectedTankClass, true);

if (CLASS_TREE_STATE.closeBtn) {
CLASS_TREE_STATE.closeBtn.addEventListener('click', (e) => {
e.stopPropagation();
closeClassTree();
});
}
if (CLASS_TREE_STATE.zoomInBtn) {
CLASS_TREE_STATE.zoomInBtn.addEventListener('click', (e) => {
e.stopPropagation();
CLASS_TREE_STATE.targetZoom = Math.min(CLASS_TREE_STATE.maxZoom, CLASS_TREE_STATE.targetZoom * 1.18);
});
}
if (CLASS_TREE_STATE.zoomOutBtn) {
CLASS_TREE_STATE.zoomOutBtn.addEventListener('click', (e) => {
e.stopPropagation();
CLASS_TREE_STATE.targetZoom = Math.max(CLASS_TREE_STATE.minZoom, CLASS_TREE_STATE.targetZoom / 1.18);
});
}
if (CLASS_TREE_STATE.searchInput) {
CLASS_TREE_STATE.searchInput.addEventListener('input', (e) => {
const q = (e.target.value || '').trim().toLowerCase();
CLASS_TREE_STATE.searchQuery = q;
CLASS_TREE_STATE.matchedIds.clear();
if (!q) return;
let firstMatch = null;
for (const n of CLASS_TREE_STATE.nodes) {
if (n.label.toLowerCase().includes(q) || n.classId.toLowerCase().includes(q)) {
CLASS_TREE_STATE.matchedIds.add(n.classId);
if (!firstMatch) firstMatch = n;
}
}
if (firstMatch) centerTreeCameraOn(firstMatch.classId, false);
});
}

const c = CLASS_TREE_STATE.canvasEl;
if (c) {
c.addEventListener('pointerdown', (e) => {
CLASS_TREE_STATE.dragging = true;
CLASS_TREE_STATE.dragMoved = false;
CLASS_TREE_STATE.dragStartX = e.clientX;
CLASS_TREE_STATE.dragStartY = e.clientY;
CLASS_TREE_STATE.camStartX = CLASS_TREE_STATE.targetCamX;
CLASS_TREE_STATE.camStartY = CLASS_TREE_STATE.targetCamY;
c.style.cursor = 'grabbing';
c.setPointerCapture(e.pointerId);
});
c.addEventListener('pointermove', (e) => {
if (CLASS_TREE_STATE.dragging) {
const dx = e.clientX - CLASS_TREE_STATE.dragStartX;
const dy = e.clientY - CLASS_TREE_STATE.dragStartY;
if (Math.hypot(dx, dy) > 4) CLASS_TREE_STATE.dragMoved = true;
CLASS_TREE_STATE.targetCamX = CLASS_TREE_STATE.camStartX - dx / CLASS_TREE_STATE.zoom;
CLASS_TREE_STATE.targetCamY = CLASS_TREE_STATE.camStartY - dy / CLASS_TREE_STATE.zoom;
} else {
const hit = findTreeNodeAt(e.clientX, e.clientY);
CLASS_TREE_STATE.hoveredId = hit ? hit.uid : null;
c.style.cursor = hit ? 'pointer' : 'grab';
}
});
const endDrag = (e) => {
if (!CLASS_TREE_STATE.dragging) return;
CLASS_TREE_STATE.dragging = false;
c.style.cursor = 'grab';
if (!CLASS_TREE_STATE.dragMoved) {
const hit = findTreeNodeAt(e.clientX, e.clientY);
if (hit && canSelectClassFromTree(hit.id)) {
if (typeof isSandboxOrCustomRoom === 'function' && isSandboxOrCustomRoom()) {
selectedTankClass = hit.id;
classChoiceDismissed = true;
tier30ChoiceDismissed = true;
tier45ChoiceDismissed = true;
if (typeof isCustomRoomMode === 'function' && isCustomRoomMode() && onlineConnected && onlineSocket && onlineSocket.readyState === 1) {
onlineSocket.send(JSON.stringify({ type: 'select_class', classId: hit.id }));
}
} else {
selectTankClass(hit.id);
}
if (typeof syncClassPickerDom === 'function') syncClassPickerDom(performance.now());
closeClassTree();
}
}
};
c.addEventListener('pointerup', endDrag);
c.addEventListener('pointercancel', endDrag);
c.addEventListener('wheel', (e) => {
e.preventDefault();
const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
CLASS_TREE_STATE.targetZoom = Math.max(CLASS_TREE_STATE.minZoom, Math.min(CLASS_TREE_STATE.maxZoom, CLASS_TREE_STATE.targetZoom * factor));
}, { passive: false });
}
}

window.addEventListener('keydown', (e) => {
const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) {
if (e.code === 'Escape' && CLASS_TREE_STATE.open) closeClassTree();
return;
}
if (e.code === 'KeyT' && !e.repeat) {
e.preventDefault();
toggleClassTree();
} else if (e.code === 'Escape' && CLASS_TREE_STATE.open) {
e.preventDefault();
closeClassTree();
}
});

if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', () => initClassTree());
} else {
initClassTree();
}
