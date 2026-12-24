// hud.js — Боевой интерфейс, стили ников, тосты, чат, лидерборд, прокачка, радар и нижний HUD

function isRainbowNick(name) {
return typeof name === 'string' && name.trim().toLowerCase() === 'tflanks.io';
}
function getRainbowGradient(ctx, text, cx, cy, timeMs = performance.now()) {
const measured = Math.max(60, ctx.measureText(text).width || 80);
const shift = ((timeMs * 0.08) % (measured * 2)) - measured;
const grad = ctx.createLinearGradient(cx - measured * 0.6 + shift, cy, cx + measured * 0.6 + shift, cy);
const stops = ['#ff5252', '#ffb142', '#fffa65', '#33d9b2', '#34ace0', '#a55eea', '#ff5252'];
stops.forEach((col, i) => {
grad.addColorStop(i / (stops.length - 1), col);
});
return grad;
}
function getDevPurpleGradient(ctx, text, cx, cy, timeMs = performance.now()) {
const measured = Math.max(64, ctx.measureText(text).width || 90);
const shift = ((timeMs * 0.075) % (measured * 2)) - measured;
const grad = ctx.createLinearGradient(cx - measured * 0.65 + shift, cy, cx + measured * 0.65 + shift, cy);
const stops = ['#5a189a', '#9d4edd', '#c77dff', '#3c096c', '#5a189a'];
stops.forEach((col, i) => {
grad.addColorStop(i / (stops.length - 1), col);
});
return grad;
}
function drawStyledNickText(ctx, name, x, y, strokeWidth = 3.5, isBot = false, isDev = false) {
if (!name) return;
ctx.save();
ctx.textAlign = 'center';
ctx.lineJoin = 'round';
ctx.miterLimit = 2;
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = '#222222';
ctx.strokeText(name, x, y);
if (!isBot && isDev) {
ctx.fillStyle = getDevPurpleGradient(ctx, name, x, y);
} else if (!isBot && isRainbowNick(name)) {
ctx.fillStyle = getRainbowGradient(ctx, name, x, y);
} else {
ctx.fillStyle = '#ffffff';
}
ctx.fillText(name, x, y);
ctx.restore();
}
const DIEP_CANVAS_FONT = '700 14px "Ubuntu", sans-serif';
const DIEP_TOAST_FONT = '700 15px "Ubuntu", sans-serif';
const DIEP_BIG_NICK_FONT = '700 24px "Ubuntu", sans-serif';
const DIEP_SCORE_FONT = '700 13px "Ubuntu", sans-serif';
const DIEP_LEVEL_FONT = '700 15px "Ubuntu", sans-serif';
let width = window.innerWidth;
let height = window.innerHeight;

let netBytesOutWindow = 0;
let netLastResetMs = performance.now();
let lastNetKbPerSec = 0;
let lastServerObjCount = null;
let lastServerTickMs = null;
let radarHeaderHitbox = { x: 0, y: 0, w: 0, h: 0 };

function recordNetBytesIn(data) {
    const len = typeof data === 'string' ? data.length : (data && data.byteLength ? data.byteLength : 0);
    netBytesInWindow += len;
}
function recordNetBytesOut(data) {
    const len = typeof data === 'string' ? data.length : (data && data.byteLength ? data.byteLength : 0);
    netBytesOutWindow += len;
}
function updateNetUsageMetric(nowMs) {
    const elapsed = nowMs - netLastResetMs;
    if (elapsed >= 1000) {
        const totalBytes = netBytesInWindow + netBytesOutWindow;
        lastNetKbPerSec = (totalBytes / 1024) / (elapsed / 1000);
        netBytesInWindow = 0;
        netBytesOutWindow = 0;
        netLastResetMs = nowMs;
    }
}
function handleRadarHeaderTapOrClick(clientX, clientY) {
    if (inMenu || isGameOver) return false;
    const hb = radarHeaderHitbox;
    if (hb.w > 0 && hb.h > 0 && clientX >= hb.x && clientX <= hb.x + hb.w && clientY >= hb.y && clientY <= hb.y + hb.h) {
        showDebugStats = !showDebugStats;
        return true;
    }
    return false;
}
const TOP_STACK_MAX = 5;
const TOP_STACK_TOP_Y = 14;
const TOP_STACK_PILL_H = 25;
const TOP_STACK_GAP = 3;
const TOP_STACK_LIFE_SEC = 3.0;
const TOP_STACK_FONT = '700 13.5px sans-serif';
const toasts = [];
function pushTopNotification(text) {
if (!text) return;
const item = {
text: String(text),
y: TOP_STACK_TOP_Y,
targetY: TOP_STACK_TOP_Y,
exitY: null,
alpha: 0,
age: 0,
maxAge: TOP_STACK_LIFE_SEC,
exiting: false
};
toasts.unshift(item);
if (toasts.length > TOP_STACK_MAX) {
for (let i = TOP_STACK_MAX; i < toasts.length; i++) {
if (!toasts[i].exiting) {
toasts[i].exiting = true;
toasts[i].exitY = toasts[i].y;
}
}
}
}
function pushToast(text) {
pushTopNotification(text);
}
const menuOverlay = document.getElementById('menuOverlay');
const gamemodeBox = document.getElementById('gamemodeBox');
const modeNameEl = document.getElementById('modeName');

const chatSeenMessageTimes = new Map();
var chatVisualSlots = window.chatVisualSlots || (window.chatVisualSlots = new Map());
function triggerChatWarnBanner(message) {
const text = (typeof message === 'string' && message.trim()) ? message.trim() : 'Please slow down!';
pushTopNotification(text);
}
function trackEntityChatMessages(entityKey, rawMessages, nowMs = performance.now()) {
if (!entityKey) return [];
const list = Array.isArray(rawMessages) ? rawMessages.slice(-CHAT_MAX_BUBBLES) : [];
const activeIds = new Set();
for (const item of list) {
if (!item || typeof item.text !== 'string') continue;
const msgId = item.id !== undefined && item.id !== null ? String(item.id) : `${entityKey}_${item.text}`;
const compositeKey = `${entityKey}::${msgId}`;
activeIds.add(compositeKey);
if (!chatSeenMessageTimes.has(compositeKey)) {
chatSeenMessageTimes.set(compositeKey, nowMs);
}
}
for (const [k, createdAt] of chatSeenMessageTimes.entries()) {
if (k.startsWith(`${entityKey}::`) && !activeIds.has(k) && nowMs - createdAt > CHAT_LIFETIME_MS + 1200) {
chatSeenMessageTimes.delete(k);
}
}
return list.map((item) => {
const msgId = item.id !== undefined && item.id !== null ? String(item.id) : `${entityKey}_${item.text}`;
const compositeKey = `${entityKey}::${msgId}`;
const createdAt = chatSeenMessageTimes.get(compositeKey) || nowMs;
const ageMs = Math.max(0, nowMs - createdAt);
const remainingMs = Math.max(0, CHAT_LIFETIME_MS - ageMs);
const fadeAlpha = remainingMs < 1000 ? Math.max(0, remainingMs / 1000) : 1;
return {
key: compositeKey,
text: item.text.slice(0, 60),
ageMs,
fadeAlpha
};
}).filter(m => m.fadeAlpha > 0.01);
}
function drawPlayerChatBubbles(ctx, entityKey, wx, wy, radius, hasNickAbove, rawMessages, isSelf, nowMs = performance.now(), dtSec = 1 / 60) {
const msgs = trackEntityChatMessages(entityKey, rawMessages, nowMs);
if (!msgs || msgs.length === 0) return;
const bubbleH = 21;
const gapY = 6;
const stepY = bubbleH + gapY;
const cornerRadius = 10.5;
const tankBaseOffsetY = hasNickAbove ? (radius + 26 + 26) : (radius + 26);
let minAllowedOffsetY = tankBaseOffsetY;
if (isSelf && isChatInputFocused() && chatInputWrapper && chatInput) {
const inputRect = chatInput.getBoundingClientRect();
const zoomVal = getAntiCheatCamZoom();
const screenX = width / 2 + (wx - spectatorCam.x) * zoomVal;
const screenY = height / 2 + (wy - spectatorCam.y) * zoomVal;
const padX = 12;
const padY = 8;
const overlapsInputX =
screenX >= inputRect.left - padX &&
screenX <= inputRect.right + padX &&
screenY >= inputRect.top - padY &&
screenY <= inputRect.bottom + padY + 90;
if (overlapsInputX) {
const worldInputTop = spectatorCam.y + (inputRect.top - height / 2) / zoomVal;
const clearAboveInputWorld = (wy - worldInputTop) + 8 / zoomVal;
minAllowedOffsetY = Math.max(tankBaseOffsetY, clearAboveInputWorld);
}
}
const fillColor = isSelf ? 'rgba(45, 148, 172, 0.56)' : 'rgba(195, 85, 88, 0.56)';
const smoothRate = 1 - Math.exp(-16 * Math.max(0.001, Math.min(0.05, dtSec)));
ctx.save();
ctx.font = DIEP_CHAT_BUBBLE_FONT;
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
const count = msgs.length;
for (let i = 0; i < count; i++) {
const m = msgs[i];
const stackSlot = (count - 1) - i;
const targetOffsetY = minAllowedOffsetY + stackSlot * stepY + bubbleH / 2;
let slotState = chatVisualSlots.get(m.key);
if (!slotState) {
slotState = {
offsetY: targetOffsetY + 10,
alpha: 0
};
chatVisualSlots.set(m.key, slotState);
}
slotState.offsetY += (targetOffsetY - slotState.offsetY) * smoothRate;
slotState.alpha += (m.fadeAlpha - slotState.alpha) * smoothRate;
const finalAlpha = Math.max(0, Math.min(1, m.fadeAlpha * Math.min(1, slotState.alpha * 1.35)));
if (finalAlpha <= 0.01) continue;
const textW = ctx.measureText(m.text).width;
const boxW = Math.max(32, Math.ceil(textW + 20));
const boxX = wx - boxW / 2;
const boxY = wy - slotState.offsetY - bubbleH / 2;
ctx.save();
ctx.globalAlpha = finalAlpha;
ctx.beginPath();
ctx.roundRect(boxX, boxY, boxW, bubbleH, cornerRadius);
ctx.fillStyle = fillColor;
ctx.fill();
ctx.lineWidth = 3.2;
ctx.strokeStyle = '#222222';
ctx.strokeText(m.text, wx, boxY + bubbleH / 2 + 0.5);
ctx.fillStyle = '#ffffff';
ctx.fillText(m.text, wx, boxY + bubbleH / 2 + 0.5);
ctx.restore();
}
ctx.restore();
}

function formatCompactScore(val) {
const n = Math.floor(val);
if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
return String(n);
}
function drawLeaderRowBar(ctx, barX, y, barW, barH, ratio, fillColor, label) {
ctx.beginPath();
ctx.roundRect(barX, y, barW, barH, barH / 2);
ctx.fillStyle = 'rgba(48, 48, 48, 0.72)';
ctx.fill();
if (ratio > 0.005) {
const fillW = Math.max(barH - 4, (barW - 4) * ratio);
ctx.beginPath();
ctx.roundRect(barX + 2, y + 2, fillW, barH - 4, (barH - 4) / 2);
ctx.fillStyle = fillColor;
ctx.fill();
}
ctx.beginPath();
ctx.roundRect(barX, y, barW, barH, barH / 2);
ctx.lineWidth = 2.2;
ctx.strokeStyle = 'rgba(34, 34, 34, 0.82)';
ctx.stroke();
ctx.font = DIEP_LEADER_FONT;
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.lineWidth = 2.6;
ctx.strokeStyle = 'rgba(30, 30, 30, 0.88)';
ctx.strokeText(label, barX + barW / 2, y + barH / 2 + 0.5);
const isDevLabel = Boolean(arguments[8]);
ctx.fillStyle = isDevLabel
? getDevPurpleGradient(ctx, label, barX + barW / 2, y + barH / 2 + 0.5)
: ((typeof label === 'string' && label.toLowerCase().startsWith('tflanks.io —'))
? getRainbowGradient(ctx, label, barX + barW / 2, y + barH / 2 + 0.5)
: '#ffffff');
ctx.fillText(label, barX + barW / 2, y + barH / 2 + 0.5);
}
const leaderSmoothRatios = new Map();
function getSmoothLeaderRatio(id, targetRatio) {
const prev = leaderSmoothRatios.has(id) ? leaderSmoothRatios.get(id) : targetRatio;
const next = prev + (targetRatio - prev) * 0.1;
const snapped = Math.abs(targetRatio - next) < 0.0008 ? targetRatio : next;
leaderSmoothRatios.set(id, snapped);
return snapped;
}
function drawLeaderboard(ctx) {
if (inMenu) return;
const is2TdmMode = GAME_MODES[currentModeIndex]?.id === '2tdm';
const playerEntry = {
id: 'player',
name: playerNickname || 'Tank',
score: Math.max(0, Math.floor(score)),
color: is2TdmMode ? (player.color || '#00b2e1') : '#00b2e1',
tankClass: selectedTankClass,
isPlayer: true,
isDev: Boolean(isDevAuthenticated),
angle: 0
};
const isSandbox = GAME_MODES[currentModeIndex]?.id === 'sandbox';
const sourceBots = (isOnlineMatchActive() && onlineConnected) ? onlineBots : worldBots;
const sourceOtherPlayers = (isOnlineMatchActive() && onlineConnected)
? onlinePlayers.filter(p => p.id !== onlineSelfId && p.hp > 0).map(p => ({
id: p.id,
name: p.name || 'Tank',
score: Math.max(0, Math.floor(p.score || 0)),
color: is2TdmMode ? (p.team === 'blue' ? '#00b2e1' : '#fc7677') : '#fc7677',
tankClass: p.tankClass || 'tank',
isPlayer: false,
isDev: Boolean(p.isDev),
angle: 0
}))
: [];
const entries = isSandbox
? [playerEntry]
: [
playerEntry,
...sourceOtherPlayers,
...sourceBots.filter(b => b && !b.isDefender && b.tankClass !== 'defender').map(b => ({
id: b.id,
name: b.name,
score: Math.max(0, Math.floor(b.score || 0)),
color: is2TdmMode ? (b.team === 'blue' ? '#00b2e1' : '#fc7677') : '#fc7677',
tankClass: b.tankClass || 'tank',
isPlayer: false,
angle: 0
}))
];
entries.sort((a, b) => b.score - a.score);
const topLimit = 7;
const topEntries = entries.slice(0, topLimit);
const topScore = Math.max(1, topEntries[0] ? topEntries[0].score : 1);
const playerInTop = topEntries.some(e => e.isPlayer);
const isCompactScreen = width < 820;
const barW = isCompactScreen
? Math.min(144, Math.max(114, width * 0.19))
: Math.min(182, Math.max(138, width * 0.22));
const barH = isCompactScreen ? 15.5 : 19;
const rowGap = isCompactScreen ? 3.5 : 5;
const iconRadius = isCompactScreen ? 6.0 : 7.5;
const iconSlotW = iconRadius * 3.0;
const rightMargin = isCompactScreen ? 10 : 14;
const topMargin = isCompactScreen ? 10 : 14;
ctx.save();
topEntries.forEach((entry, idx) => {
const y = topMargin + idx * (barH + rowGap);
const barX = width - rightMargin - barW;
const iconX = barX - iconSlotW / 2 - 12;
const iconY = y + barH / 2;
drawMiniTankIcon(ctx, iconX, iconY, 0, entry.color, iconRadius, entry.tankClass);
const targetRatio = idx === 0 ? 1 : Math.max(0, Math.min(1, entry.score / topScore));
const ratio = getSmoothLeaderRatio(entry.id, targetRatio);
const label = `${entry.name} — ${formatCompactScore(entry.score)}`;
drawLeaderRowBar(ctx, barX, y, barW, barH, ratio, entry.color, label, Boolean(entry.isDev));
});
if (!playerInTop && !isGameOver) {
const selfY = topMargin + topEntries.length * (barH + rowGap) + 7;
const barX = width - rightMargin - barW;
const iconX = barX - iconSlotW / 2 - 12;
const iconY = selfY + barH / 2;
drawMiniTankIcon(ctx, iconX, iconY, 0, playerEntry.color, iconRadius, playerEntry.tankClass);
const targetSelfRatio = Math.max(0, Math.min(1, playerEntry.score / topScore));
const selfRatio = getSmoothLeaderRatio(playerEntry.id, targetSelfRatio);
const selfLabel = `${playerEntry.name} — ${formatCompactScore(playerEntry.score)}`;
drawLeaderRowBar(ctx, barX, selfY, barW, barH, selfRatio, playerEntry.color, selfLabel, Boolean(playerEntry.isDev));
}
ctx.restore();
}
const DIEP_UPGRADE_FONT = '700 13.5px "Ubuntu", sans-serif';
const DIEP_UPGRADE_HEADER_FONT = '700 14px "Ubuntu", sans-serif';

const STAT_ORDER_1_TO_8 = [
'movementSpeed',
'reload',
'bulletDamage',
'bulletPenetration',
'bulletSpeed',
'bodyDamage',
'maxHealth',
'healthRegen'
];
const STAT_HOTKEY_NUMBER = {
movementSpeed: 1,
reload: 2,
bulletDamage: 3,
bulletPenetration: 4,
bulletSpeed: 5,
bodyDamage: 6,
maxHealth: 7,
healthRegen: 8
};
function getUpgradeBarLayout() {
const isCompact = width < 820;
const barW = isCompact
? Math.min(200, Math.max(162, width * 0.28))
: 225;
const barH = isCompact ? 24 : 25;
const rowGap = isCompact ? 3.5 : 4;
const colHeight = 8 * barH + 7 * rowGap;
const bottomMargin = 10;
const leftX = isCompact ? 12 : 16;
return { isCompact, barW, barH, rowGap, colHeight, bottomMargin, leftX };
}
function canSpendStatPointNow(statId) {
if (inMenu || isGameOver || player.alive !== true) return false;
if (!Object.prototype.hasOwnProperty.call(statLevels, statId)) return false;
if ((statLevels[statId] || 0) >= MAX_STAT_LEVEL) return false;
const isOnlineSandbox = GAME_MODES[currentModeIndex]?.id === 'sandbox' && onlineConnected;
if (isCustomRoomMode() || isLocalSandboxActive() || isOnlineSandbox) return true;
return upgradePoints > 0;
}
const statHotkeyHoldTimers = {};
function stopStatHotkeyHold(code) {
if (code) {
if (statHotkeyHoldTimers[code] !== undefined && statHotkeyHoldTimers[code] !== null) {
clearInterval(statHotkeyHoldTimers[code]);
statHotkeyHoldTimers[code] = null;
}
return;
}
for (const k of Object.keys(statHotkeyHoldTimers)) {
if (statHotkeyHoldTimers[k] !== undefined && statHotkeyHoldTimers[k] !== null) {
clearInterval(statHotkeyHoldTimers[k]);
statHotkeyHoldTimers[k] = null;
}
}
}
function startStatHotkeyHold(code, statId) {
stopStatHotkeyHold(code);
statHotkeyHoldTimers[code] = setInterval(() => {
if (!keys[code] || !canSpendStatPointNow(statId)) {
stopStatHotkeyHold(code);
return;
}
spendUpgradePoint(statId);
}, 85);
}
function getStatIdFromDigitEvent(e) {
const code = e.code || '';
if (code.startsWith('Digit') && code.length === 6) {
const idx = parseInt(code.slice(5), 10) - 1;
if (idx >= 0 && idx < STAT_ORDER_1_TO_8.length) return STAT_ORDER_1_TO_8[idx];
}
if (code.startsWith('Numpad') && code.length === 7) {
const idx = parseInt(code.slice(6), 10) - 1;
if (idx >= 0 && idx < STAT_ORDER_1_TO_8.length) return STAT_ORDER_1_TO_8[idx];
}
const keyNum = parseInt(e.key, 10) - 1;
if (!Number.isNaN(keyNum) && keyNum >= 0 && keyNum < STAT_ORDER_1_TO_8.length) {
return STAT_ORDER_1_TO_8[keyNum];
}
return null;
}
function getSplitUpgradeColumnLayout() {
const isCompact = width < 820;
const barW = isCompact
? Math.min(210, Math.max(165, width * 0.44))
: 245;
const barH = 19;
const rowGap = 3;
const rowsPerCol = 8;
const colHeight = rowsPerCol * barH + (rowsPerCol - 1) * rowGap;
const bottomMargin = 16;
const leftX = 16;
const rightX = width - 16 - barW;
return { isCompact, barW, barH, rowGap, rowsPerCol, colHeight, bottomMargin, leftX, rightX };
}
function drawUpgradeColumn(ctx, statsList, colX, baseY, showAlwaysInSandbox, alpha) {
const { barW, barH, rowGap } = getSplitUpgradeColumnLayout();
const radius = 2;
ctx.save();
ctx.globalAlpha = alpha;
statsList.forEach((st, idx) => {
const y = baseY + idx * (barH + rowGap);
const curLvl = statLevels[st.id] || 0;
const targetFill = curLvl / MAX_STAT_LEVEL;
statSmoothFill[st.id] += (targetFill - statSmoothFill[st.id]) * 0.14;
if (Math.abs(targetFill - statSmoothFill[st.id]) < 0.001) {
statSmoothFill[st.id] = targetFill;
}
const innerPad = 2;
const innerH = barH - innerPad * 2;
const innerMaxW = barW - innerPad * 2;
ctx.beginPath();
ctx.roundRect(colX, y, barW, barH, radius);
ctx.fillStyle = '#3a3a3a';
ctx.fill();
if (statSmoothFill[st.id] > 0.004) {
const fillW = Math.max(2, innerMaxW * statSmoothFill[st.id]);
ctx.beginPath();
ctx.roundRect(colX + innerPad, y + innerPad, fillW, innerH, 1.5);
ctx.fillStyle = st.color;
ctx.fill();
}
ctx.beginPath();
ctx.roundRect(colX, y, barW, barH, radius);
ctx.lineWidth = 1.5;
ctx.strokeStyle = '#222222';
ctx.stroke();
const hkNum = STAT_HOTKEY_NUMBER[st.id] || (idx + 1);
const keyBadgeText = `[${hkNum}]`;
ctx.font = '700 12.5px "Ubuntu", sans-serif';
ctx.textAlign = 'left';
ctx.textBaseline = 'middle';
ctx.lineWidth = 2.8;
ctx.strokeStyle = '#222222';
const textX = colX + 8;
ctx.strokeText(st.label, textX, y + barH / 2 + 0.5);
ctx.fillStyle = '#ffffff';
ctx.fillText(st.label, textX, y + barH / 2 + 0.5);
ctx.textAlign = 'right';
const rightX = colX + barW - 8;
ctx.strokeText(keyBadgeText, rightX, y + barH / 2 + 0.5);
ctx.fillStyle = curLvl < MAX_STAT_LEVEL ? '#ffffff' : '#b8b8b8';
ctx.fillText(keyBadgeText, rightX, y + barH / 2 + 0.5);
const canClick = curLvl < MAX_STAT_LEVEL && (showAlwaysInSandbox || upgradePoints > 0);
if (canClick) {
upgradeHitboxes.push({
statId: st.id,
x: colX,
y,
w: barW,
h: barH
});
}
});
ctx.restore();
}
function drawUpgradeBars(ctx) {
upgradeHitboxes.length = 0;
if (inMenu || isGameOver) return;
const showAlwaysInSandbox = GAME_MODES[currentModeIndex]?.id === 'sandbox' || isLocalSandboxActive() || isCustomRoomMode();
if (!showAlwaysInSandbox && upgradeSlideProgress <= 0.005) return;
const allStats = STAT_ORDER_1_TO_8
.map(id => STAT_DEFS.find(s => s.id === id))
.filter(Boolean);
const { colHeight, bottomMargin, leftX } = getSplitUpgradeColumnLayout();
const effectiveSlide = showAlwaysInSandbox ? 1 : upgradeSlideProgress;
const targetBaseY = height - bottomMargin - colHeight;
const slideOffsetY = (1 - effectiveSlide) * (colHeight + 48);
const baseY = targetBaseY + slideOffsetY;
const colAlpha = showAlwaysInSandbox ? 1 : Math.max(0, Math.min(1, upgradeSlideProgress * 1.15));
ctx.save();
ctx.globalAlpha = colAlpha;
ctx.font = DIEP_UPGRADE_HEADER_FONT;
ctx.textAlign = 'left';
ctx.textBaseline = 'bottom';
ctx.lineWidth = 3;
ctx.strokeStyle = '#222222';
const ptsText = `Points: ${upgradePoints}`;
ctx.strokeText(ptsText, leftX + 2, baseY - 5);
ctx.fillStyle = '#ffffff';
ctx.fillText(ptsText, leftX + 2, baseY - 5);
ctx.restore();
drawUpgradeColumn(ctx, allStats, leftX, baseY, showAlwaysInSandbox, colAlpha);
}
function handleUpgradeTapOrClick(clientX, clientY, isTouch = false) {
if (inMenu || isGameOver || !(GAME_MODES[currentModeIndex]?.id === 'sandbox' || isCustomRoomMode() || isLocalSandboxActive() || upgradePoints > 0)) return false;
const padX = isTouch ? 6 : 0;
const padY = isTouch ? 4 : 0;
for (let i = upgradeHitboxes.length - 1; i >= 0; i--) {
const hb = upgradeHitboxes[i];
if (clientX >= hb.x - padX && clientX <= hb.x + hb.w + padX && clientY >= hb.y - padY && clientY <= hb.y + hb.h + padY) {
return spendUpgradePoint(hb.statId);
}
}
return false;
}

function getRadarWorldSize() {
if (inMenu) {
if (onlineConnected && typeof onlineWorldSize === 'number' && Number.isFinite(onlineWorldSize) && onlineWorldSize > 0) {
return onlineWorldSize;
}
return DEFAULT_WORLD_SIZE;
}
return getWorldSize();
}
function drawRadar(ctx) {
const size = width < 820
? Math.min(108, Math.max(88, Math.min(width, height) * 0.21))
: Math.min(138, Math.max(114, Math.min(width, height) * 0.22));
const margin = 16;
const x = width - margin - size;
const y = height - margin - size;
const cornerRadius = 1.5;
ctx.save();
ctx.beginPath();
ctx.roundRect(x, y, size, size, cornerRadius);
ctx.fillStyle = 'rgba(232, 232, 232, 0.56)';
ctx.fill();
const innerPad = 8;
const innerSize = size - innerPad * 2;
const radarWorldSize = Math.max(1, getRadarWorldSize());
function toRadarCoords(wx, wy) {
const normX = Math.max(0, Math.min(1, wx / radarWorldSize));
const normY = Math.max(0, Math.min(1, wy / radarWorldSize));
return {
rx: x + innerPad + normX * innerSize,
ry: y + innerPad + normY * innerSize
};
}
const is2TdmRadar = GAME_MODES[currentModeIndex]?.id === '2tdm';
if (is2TdmRadar) {
const TDM_BASE_WIDTH = 680;
const baseRatio = Math.min(0.2, TDM_BASE_WIDTH / radarWorldSize);
const basePx = innerSize * baseRatio;
ctx.fillStyle = 'rgba(0, 178, 225, 0.28)';
ctx.fillRect(x + innerPad, y + innerPad, basePx, innerSize);
ctx.fillStyle = 'rgba(252, 118, 119, 0.28)';
ctx.fillRect(x + innerPad + innerSize - basePx, y + innerPad, basePx, innerSize);
}
function drawEnemyRadarDot(wx, wy, ent = null) {
const { rx, ry } = toRadarCoords(wx, wy);
ctx.beginPath();
ctx.arc(rx, ry, 2.25, 0, Math.PI * 2);
if (is2TdmRadar) {
const isBlue = ent && (ent.team === 'blue' || ent.color === '#00b2e1' || ent === 'blue');
const isRed = ent && (ent.team === 'red' || ent.color === '#fc7677' || ent === 'red');
const dotColor = isBlue ? '#00b2e1' : (isRed ? '#fc7677' : '#fc7677');
ctx.fillStyle = dotColor;
} else {
ctx.fillStyle = '#111111';
}
ctx.fill();
}
function drawSelfRadarArrow(wx, wy, angle) {
const { rx, ry } = toRadarCoords(wx, wy);
const len = 7.5;
const halfWidth = 4.2;
ctx.save();
ctx.translate(rx, ry);
ctx.rotate(angle);
ctx.beginPath();
ctx.moveTo(len, 0);
ctx.lineTo(-len * 0.65, -halfWidth);
ctx.lineTo(-len * 0.35, 0);
ctx.lineTo(-len * 0.65, halfWidth);
ctx.closePath();
ctx.fillStyle = '#222222';
ctx.fill();
ctx.restore();
}
const useOnlineRender = (inMenu || isOnlineMatchActive()) && onlineConnected;
if (GAME_MODES[currentModeIndex]?.id === 'ffa' || GAME_MODES[currentModeIndex]?.id === '2tdm' || isCustomRoomMode()) {
const radarBots = (isOnlineMatchActive() && onlineConnected) ? onlineBots : worldBots;
for (const bot of radarBots) {
if (!bot || bot.respawnTimer > 0 || (typeof bot.hp === 'number' && bot.hp <= 0)) continue;
drawEnemyRadarDot(bot.x, bot.y, bot);
}
if (useOnlineRender) {
for (const op of onlinePlayers) {
if (!op || op.id === onlineSelfId || op.hp <= 0 || op.alive === false) continue;
drawEnemyRadarDot(op.x, op.y, op);
}
}
} else if (isLocalSandboxActive()) {
for (const bot of worldBots) {
if (!bot || bot.respawnTimer > 0 || (typeof bot.hp === 'number' && bot.hp <= 0)) continue;
drawEnemyRadarDot(bot.x, bot.y, bot);
}
}
if (!isGameOver && !inMenu && player.alive !== false) {
drawSelfRadarArrow(player.x, player.y, player.angle || 0);
}
ctx.beginPath();
ctx.roundRect(x, y, size, size, cornerRadius);
ctx.lineWidth = 2;
ctx.strokeStyle = '#222222';
ctx.stroke();
const totalPlayers = typeof totalOnlinePlayers === 'number' ? totalOnlinePlayers : getTotalServersOnlineCount();
const playersText = `${totalPlayers} ${totalPlayers === 1 ? 'player' : 'players'}`;
const rightEdge = x + size;
ctx.textAlign = 'right';
ctx.textBaseline = 'alphabetic';
ctx.lineJoin = 'round';

let playersBaselineY = y - 6;
let brandBaselineY = playersBaselineY - 19;

if (showDebugStats) {
    const activeShapesArr = useOnlineRender ? onlineShapes : shapes;
    const activeBulletsArr = useOnlineRender ? onlineBullets : bullets;
    const activeBotsArr = useOnlineRender ? onlineBots : worldBots;
    const activePlayersArr = useOnlineRender ? onlinePlayers : [player];
    const objectCount = (activeShapesArr?.length || 0) + (activeBulletsArr?.length || 0) + (activeBotsArr?.length || 0) + (activePlayersArr?.length || 0);
    const curSrvStatus = (typeof selectedServer !== 'undefined' && selectedServer) ? serverStatuses.get(selectedServer.id) : null;
    const isSandboxLocal = typeof isLocalSandboxActive === 'function' && isLocalSandboxActive();
    const serverObjCountVal = (!isSandboxLocal && typeof lastServerObjCount === 'number' && Number.isFinite(lastServerObjCount))
        ? lastServerObjCount
        : objectCount;
    const serverTickText = (!isSandboxLocal && typeof lastServerTickMs === 'number' && Number.isFinite(lastServerTickMs))
        ? `${Math.round(lastServerTickMs)}ms`
        : '1ms';
    const pingText = isSandboxLocal
        ? 'Sandbox'
        : (curSrvStatus && typeof curSrvStatus.pingMs === 'number' ? `${curSrvStatus.pingMs} ms` : (onlineConnected ? 'local' : '--'));
    const aliveSec = Math.max(0, (performance.now() - spawnTimestampMs) / 1000);
    const aliveMins = Math.floor(aliveSec / 60);
    const aliveRemSec = aliveSec - aliveMins * 60;
    const timeAliveText = aliveMins > 0
        ? `${aliveMins}m ${aliveRemSec.toFixed(2)}s`
        : `${aliveRemSec.toFixed(2)}s`;
    const netText = `${lastNetKbPerSec.toFixed(2)}kb/s`;

    const debugLines = [
        `FPS: ${Math.round(smoothFps)}`,
        `Object Count: ${objectCount}`,
        `Server Object Count: ${serverObjCountVal}`,
        `Server Tick Time: ${serverTickText}`,
        `Network Usage: ${netText}`,
        `Ping: ${pingText}`,
        `Time Alive: ${timeAliveText}`
    ];

    ctx.font = '700 12.5px "Ubuntu", sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#2a2a2a';
    ctx.fillStyle = '#ffffff';
    const lineStep = 15.5;
    let curY = y - 6;
    for (let i = debugLines.length - 1; i >= 0; i--) {
        ctx.strokeText(debugLines[i], rightEdge, curY);
        ctx.fillText(debugLines[i], rightEdge, curY);
        curY -= lineStep;
    }
    playersBaselineY = curY - 4;
    brandBaselineY = playersBaselineY - 19;
}

ctx.font = '700 18px "Ubuntu", sans-serif';
ctx.lineWidth = 3.5;
ctx.strokeStyle = '#2a2a2a';
ctx.strokeText('tflanks.io', rightEdge, brandBaselineY);
ctx.fillStyle = '#ffffff';
ctx.fillText('tflanks.io', rightEdge, brandBaselineY);

ctx.font = '700 13.5px "Ubuntu", sans-serif';
ctx.lineWidth = 3;
ctx.strokeStyle = '#2a2a2a';
ctx.strokeText(playersText, rightEdge, playersBaselineY);
ctx.fillStyle = '#ffffff';
ctx.fillText(playersText, rightEdge, playersBaselineY);

const headerTopY = brandBaselineY - 22;
radarHeaderHitbox = {
    x: x - 20,
    y: headerTopY,
    w: size + 24,
    h: y - headerTopY
};
ctx.restore();
}

function updateAndDrawToasts(ctx, dtSec = 1 / 60) {
if (toasts.length === 0) return;
const clampedDt = Math.max(0.001, Math.min(0.05, dtSec));
const smoothRate = 1 - Math.exp(-18 * clampedDt);
const stepY = TOP_STACK_PILL_H + TOP_STACK_GAP;
let visibleIdx = 0;
for (let i = 0; i < toasts.length; i++) {
const t = toasts[i];
t.age += clampedDt;
if (visibleIdx >= TOP_STACK_MAX || t.age >= t.maxAge - 0.35) {
if (!t.exiting) {
t.exiting = true;
t.exitY = t.y;
}
}
if (!t.exiting) {
t.targetY = TOP_STACK_TOP_Y + visibleIdx * stepY;
t.y += (t.targetY - t.y) * smoothRate;
visibleIdx++;
} else {
if (typeof t.exitY === 'number') {
t.y = t.exitY;
}
}
const fadeIn = Math.min(1, t.age / 0.14);
const fadeOut = t.exiting
? Math.max(0, Math.min(1, (t.maxAge - t.age) / 0.35))
: 1;
const desiredAlpha = Math.max(0, Math.min(1, fadeIn * fadeOut));
if (t.exiting) {
t.alpha = desiredAlpha;
} else {
t.alpha += (desiredAlpha - t.alpha) * smoothRate;
}
if (t.exiting && (t.age >= t.maxAge || t.alpha <= 0.01)) {
toasts.splice(i, 1);
i--;
}
}
ctx.save();
ctx.font = TOP_STACK_FONT;
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
for (let i = toasts.length - 1; i >= 0; i--) {
const t = toasts[i];
if (t.alpha <= 0.01) continue;
const textW = ctx.measureText(t.text).width;
const pillW = Math.ceil(textW + 24);
const pillH = TOP_STACK_PILL_H;
const pillX = width / 2 - pillW / 2;
const pillY = t.y;
ctx.save();
ctx.globalAlpha = t.alpha;
ctx.beginPath();
ctx.roundRect(pillX, pillY, pillW, pillH, 999);
ctx.fillStyle = 'rgba(105, 105, 105, 0.72)';
ctx.fill();
ctx.lineWidth = 2.5;
ctx.strokeStyle = 'rgba(20, 20, 20, 0.9)';
ctx.strokeText(t.text, width / 2, pillY + pillH / 2 + 0.5);
ctx.fillStyle = '#ffffff';
ctx.fillText(t.text, width / 2, pillY + pillH / 2 + 0.5);
ctx.restore();
}
ctx.restore();
}
const BASE_LEVEL_THRESHOLDS = [
0, 500, 550, 625, 700, 825, 950, 1150,
1375, 1625, 1900, 2200, 2550, 2950, 3400, 3900,
4450, 5050, 5700, 6400, 7200, 8100, 9100, 10200,
11400, 12700, 14100, 15600, 17200, 19000, 21000
];
const levelThresholds = [...BASE_LEVEL_THRESHOLDS];
let smoothProgress = 0;
function ensureLevelThresholds(targetIndex) {
while (levelThresholds.length <= targetIndex + 2) {
const idx = levelThresholds.length;
const prev = levelThresholds[idx - 1];
levelThresholds.push(prev + 2000);
}
}

function getLevelState(currentScore) {
let level = 1;
ensureLevelThresholds(level);
while (currentScore >= levelThresholds[level]) {
level++;
ensureLevelThresholds(level);
}
const prevBound = levelThresholds[level - 1];
const nextBound = levelThresholds[level];
const span = Math.max(1, nextBound - prevBound);
const targetProgress = Math.max(0, Math.min(1, (currentScore - prevBound) / span));
return {
level,
prevBound,
nextBound,
targetProgress
};
}
function drawBottomHud(ctx, dtSec = 1 / 60) {
if (inMenu) return;
const { level, targetProgress } = getLevelState(score);
const hudTimeScale = Math.max(0.25, Math.min(2.5, dtSec * 60));
const progAlpha = 1 - Math.pow(1 - 0.24, hudTimeScale);
if (targetProgress + 0.08 < smoothProgress && level > 1) {
smoothProgress += (1.02 - smoothProgress) * Math.min(1, progAlpha * 1.45);
if (smoothProgress >= 0.995) {
smoothProgress = targetProgress * 0.35;
}
} else {
smoothProgress += (targetProgress - smoothProgress) * progAlpha;
}
if (Math.abs(targetProgress - smoothProgress) < 0.0015) {
smoothProgress = targetProgress;
}
const barW = Math.min(320, Math.max(220, width * 0.35));
const centerX = width / 2;
const scoreBarH = 19;
const levelBarH = 22;
const gap = 5;
const bottomMargin = 14;
const levelBarY = height - bottomMargin - levelBarH;
const scoreBarY = levelBarY - gap - scoreBarH;
ctx.save();
const displayNick = playerNickname || 'Tank';
ctx.font = DIEP_BIG_NICK_FONT;
ctx.textAlign = 'center';
ctx.textBaseline = 'bottom';
ctx.lineWidth = 4.5;
ctx.strokeStyle = 'rgba(38, 38, 38, 0.85)';
ctx.strokeText(displayNick, centerX, scoreBarY - 8);
ctx.fillStyle = isDevAuthenticated ? getDevPurpleGradient(ctx, displayNick, centerX, scoreBarY - 20) : (isRainbowNick(displayNick) ? getRainbowGradient(ctx, displayNick, centerX, scoreBarY - 20) : '#ffffff');
ctx.fillText(displayNick, centerX, scoreBarY - 8);
const scoreX = centerX - barW / 2;
ctx.beginPath();
ctx.roundRect(scoreX, scoreBarY, barW, scoreBarH, scoreBarH / 2);
ctx.fillStyle = 'rgba(56, 56, 56, 0.68)';
ctx.fill();
ctx.lineWidth = 2.5;
ctx.strokeStyle = 'rgba(38, 38, 38, 0.78)';
ctx.stroke();
ctx.font = DIEP_SCORE_FONT;
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.lineWidth = 2.8;
ctx.strokeStyle = 'rgba(34, 34, 34, 0.82)';
const scoreLabel = `Score: ${formatNumber(score)}`;
ctx.strokeText(scoreLabel, centerX, scoreBarY + scoreBarH / 2 + 0.5);
ctx.fillStyle = '#ffffff';
ctx.fillText(scoreLabel, centerX, scoreBarY + scoreBarH / 2 + 0.5);
const lvlX = centerX - barW / 2;
ctx.beginPath();
ctx.roundRect(lvlX, levelBarY, barW, levelBarH, levelBarH / 2);
ctx.fillStyle = 'rgba(56, 56, 56, 0.72)';
ctx.fill();
if (smoothProgress > 0.004) {
const fillW = Math.max(levelBarH - 4, (barW - 4) * smoothProgress);
ctx.beginPath();
ctx.roundRect(lvlX + 2, levelBarY + 2, fillW, levelBarH - 4, (levelBarH - 4) / 2);
ctx.fillStyle = '#f5c842';
ctx.fill();
}
ctx.beginPath();
ctx.roundRect(lvlX, levelBarY, barW, levelBarH, levelBarH / 2);
ctx.lineWidth = 2.5;
ctx.strokeStyle = 'rgba(38, 38, 38, 0.78)';
ctx.stroke();
ctx.font = DIEP_LEVEL_FONT;
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.lineWidth = 3.2;
ctx.strokeStyle = 'rgba(42, 42, 42, 0.82)';
const lvlLabel = `Lvl ${level} ${getCurrentTankLabel()}`;
ctx.strokeText(lvlLabel, centerX, levelBarY + levelBarH / 2 + 0.5);
ctx.fillStyle = '#ffffff';
ctx.fillText(lvlLabel, centerX, levelBarY + levelBarH / 2 + 0.5);
ctx.restore();
}
function getWorldSize() {
if (isOnlineMatchActive() && typeof onlineWorldSize === 'number' && Number.isFinite(onlineWorldSize) && onlineWorldSize > 0) {
return onlineWorldSize;
}
if (isCustomRoomMode()) {
return 600;
}
return (GAME_MODES[currentModeIndex] && GAME_MODES[currentModeIndex].worldSize) || DEFAULT_WORLD_SIZE;
}
let score = 0;
let isGameOver = false;
let menuTriggeredOnDeath = false;
let upgradePoints = 0;
let lastEarnedLevel = 1;
const MAX_STAT_LEVEL = 10;
const STAT_DEFS = [
{ id: 'movementSpeed',   side: 'left', label: 'Movement Speed',   color: '#7ec868' },
{ id: 'reload',          side: 'left', label: 'Reload',           color: '#55b2d6' },
{ id: 'bulletDamage',    side: 'left', label: 'Bullet Damage',    color: '#e06c6c' },
{ id: 'bulletPenetration', side: 'left', label: 'Bullet Penetration', color: '#e3c059' },
{ id: 'bulletSpeed',     side: 'left', label: 'Bullet Speed',     color: '#58c2a8' },
{ id: 'bodyDamage',      side: 'left', label: 'Body Damage',      color: '#9e7ad1' },
{ id: 'maxHealth',       side: 'left', label: 'Max Health',       color: '#e69156' },
{ id: 'healthRegen',     side: 'left', label: 'Health Regen',     color: '#6989d6' }
];

