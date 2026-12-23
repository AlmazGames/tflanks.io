function isOnlineFfaActive() { return (typeof isOnlineMatchActive === 'function') ? isOnlineMatchActive() : ((GAME_MODES[currentModeIndex]?.id === 'ffa' || GAME_MODES[currentModeIndex]?.id === '2tdm') && Boolean(ONLINE_SERVER_URL)); }
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
let isDevAuthenticated = false;
function hasDevTag(name) {
return typeof name === 'string' && /^\[dev\]/i.test(name.trim());
}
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
let dpr = Math.min(window.devicePixelRatio || 1, 2);
let sniperZoomMult = 1.0;
const BASE_LOGICAL_WIDTH = 1600;
const BASE_LOGICAL_HEIGHT = 900;
const BASE_FOV_MULT = 0.90;
function getAntiCheatCamZoom(classFovMult = null, levelZoomMult = null) {
const physDpr = window.devicePixelRatio || 1;
const physW = Math.max(320, window.innerWidth * physDpr);
const physH = Math.max(320, window.innerHeight * physDpr);
const baseScale = Math.max(physW / 1920, physH / 1080) * 0.90;
const clsMult = (typeof classFovMult === 'number' && Number.isFinite(classFovMult) && classFovMult > 0)
? classFovMult
: (typeof sniperZoomMult === 'number' && Number.isFinite(sniperZoomMult) && sniperZoomMult > 0 ? sniperZoomMult : 1.0);
const lvl = (typeof getLevelState === 'function' && typeof score === 'number')
? getLevelState(score).level
: 1;
const lvlMult = (typeof levelZoomMult === 'number' && Number.isFinite(levelZoomMult) && levelZoomMult > 0)
? levelZoomMult
: Math.max(0.78, 1.0 - (Math.min(45, Math.max(1, lvl)) - 1) * 0.003);
return baseScale * clsMult * lvlMult;
}
function resize() {
const rect = canvas.getBoundingClientRect();
width = Math.max(320, Math.round(rect.width || window.innerWidth));
height = Math.max(320, Math.round(rect.height || window.innerHeight));
dpr = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = Math.round(width * dpr);
canvas.height = Math.round(height * dpr);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));
if (window.visualViewport) {
window.visualViewport.addEventListener('resize', resize);
}
resize();
// --- НАСТРОЙКИ РЕЖИМА И МЕНЮ ---
const GAME_MODES = [
{
id: 'ffa',
name: 'Free For All',
sub: '',
bg: '#e05a5b',
border: '#963839',
worldSize: 4800,
shapeCount: 65,
ramMult: 1.0,
regenMult: 1.0
},
{
id: '2tdm',
name: '2 TDM',
sub: '',
bg: '#52c973',
border: '#328a4b',
worldSize: 4800,
shapeCount: 65,
ramMult: 1.0,
regenMult: 1.0
},
{
id: 'sandbox',
name: 'Sandbox',
sub: '',
bg: '#f2c94c',
border: '#9e7d19',
worldSize: 1350,
shapeCount: 12,
ramMult: 0.0,
regenMult: 2.0
}
];
let currentModeIndex = 0;
let savedRespawnLevel = null;
const respawnHintEl = document.getElementById('respawnHint');
function setRespawnHintLevel(level) {
const lvl = Number(level);
if (Number.isFinite(lvl) && lvl > 1) {
savedRespawnLevel = Math.floor(lvl);
if (respawnHintEl) {
respawnHintEl.textContent = `you will respawn at level ${savedRespawnLevel}`;
respawnHintEl.classList.add('visible');
}
} else {
savedRespawnLevel = null;
if (respawnHintEl) {
respawnHintEl.textContent = '';
respawnHintEl.classList.remove('visible');
}
}
}
let inMenu = true;
let playerNickname = localStorage.getItem('tflanks_nick') || '';
let autofireEnabled = false;
let autospinEnabled = false;
let autoPassiveMode = false;
let showDebugStats = false;
let smoothFps = 60;
let spawnTimestampMs = performance.now();
let netBytesInWindow = 0;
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
const modeSubEl = document.getElementById('modeSub');
const nickInput = document.getElementById('nickInput');
const playBtn = document.getElementById('playBtn');
const changelogTabBtn = document.getElementById('changelogTabBtn');
const keybindsTabBtn = document.getElementById('keybindsTabBtn');
const changelogPanel = document.getElementById('changelogPanel');
const keybindsPanel = document.getElementById('keybindsPanel');
function switchRightTab(tab) {
if (tab === 'keybinds') {
keybindsTabBtn.classList.add('active');
changelogTabBtn.classList.remove('active');
keybindsPanel.classList.add('active');
changelogPanel.classList.add('hidden-tab');
} else {
changelogTabBtn.classList.add('active');
keybindsTabBtn.classList.remove('active');
changelogPanel.classList.remove('hidden-tab');
keybindsPanel.classList.remove('active');
}
}
changelogTabBtn.addEventListener('click', () => switchRightTab('changelog'));
keybindsTabBtn.addEventListener('click', () => switchRightTab('keybinds'));
const changelogModal = document.getElementById('changelogModal');
const openChangelogBtn = document.getElementById('openChangelogBtn');
const closeChangelogBtn = document.getElementById('closeChangelogBtn');
const topLeftBar = document.getElementById('topLeftBar');
function openChangelogModal() {
if (changelogModal) changelogModal.classList.add('open');
}
function closeChangelogModal() {
if (changelogModal) changelogModal.classList.remove('open');
}
if (openChangelogBtn) openChangelogBtn.addEventListener('click', (e) => { e.stopPropagation(); openChangelogModal(); });
if (closeChangelogBtn) closeChangelogBtn.addEventListener('click', closeChangelogModal);
if (changelogModal) {
changelogModal.addEventListener('click', (e) => {
if (e.target === changelogModal) closeChangelogModal();
});
}
const devAuthModal = document.getElementById('devAuthModal');
const closeDevAuthModalBtn = document.getElementById('closeDevAuthModalBtn');
const confirmDevAuthBtn = document.getElementById('confirmDevAuthBtn');
const devCodeInput = document.getElementById('devCodeInput');
const devHudPanel = document.getElementById('devHudPanel');
const devBurgerBtn = document.getElementById('devBurgerBtn');
const devHudMenu = document.getElementById('devHudMenu');
const devGodModeBtn = document.getElementById('devGodModeBtn');
let godModeEnabled = false;
let pendingDevStart = false;
let devModalConfirmedForThisLaunch = false;

function syncGodModeButtonUi() {
if (!devGodModeBtn) return;
devGodModeBtn.textContent = godModeEnabled ? 'God Mode: ON' : 'God Mode: OFF';
devGodModeBtn.classList.toggle('god-active', godModeEnabled);
}

function syncDevNickUi() {
const val = nickInput ? nickInput.value : '';
const showPurple = Boolean(isDevAuthenticated);
if (nickInput) {
nickInput.classList.toggle('dev-nick-active', showPurple);
if (showPurple) {
nickInput.style.background = '';
} else if (isRainbowNick(val)) {
nickInput.style.background = 'linear-gradient(90deg, #ffe3e3, #fff3cd, #d3f9d8, #d0ebff, #f3d9fa)';
} else {
nickInput.style.background = '';
}
}
}

function openDevAuthModal() {
pendingDevStart = true;
if (devAuthModal) {
devAuthModal.classList.add('open');
devAuthModal.style.display = 'flex';
}
if (devCodeInput) {
devCodeInput.value = '';
setTimeout(() => devCodeInput.focus(), 10);
}
}

function cancelDevAuthModalAndStripTag() {
pendingDevStart = false;
devModalConfirmedForThisLaunch = false;
if (nickInput) {
nickInput.value = nickInput.value.replace(/\[dev\]\s*/ig, '').trim();
playerNickname = nickInput.value.slice(0, 18);
localStorage.setItem('tflanks_nick', playerNickname);
}
if (devCodeInput) devCodeInput.value = '';
if (devAuthModal) {
devAuthModal.classList.remove('open');
devAuthModal.style.display = 'none';
}
syncDevNickUi();
}

function closeDevAuthModalOnly() {
pendingDevStart = false;
if (devAuthModal) {
devAuthModal.classList.remove('open');
devAuthModal.style.display = 'none';
}
}

function updateDevHudPanelVisibility() {
if (!devHudPanel) return;
const showDevHud = Boolean(isDevAuthenticated) && !inMenu && !isGameOver && player.alive === true;
devHudPanel.classList.toggle('visible', showDevHud);
if (!showDevHud && devHudMenu) {
devHudMenu.classList.remove('open');
if (devBurgerBtn) devBurgerBtn.setAttribute('aria-expanded', 'false');
}
syncGodModeButtonUi();
syncDevNickUi();
}

nickInput.value = playerNickname;
syncDevNickUi();
nickInput.addEventListener('input', () => {
syncDevNickUi();
});

if (closeDevAuthModalBtn) {
closeDevAuthModalBtn.addEventListener('click', (e) => {
e.stopPropagation();
cancelDevAuthModalAndStripTag();
});
}
if (devAuthModal) {
devAuthModal.addEventListener('click', (e) => {
if (e.target === devAuthModal) cancelDevAuthModalAndStripTag();
});
}
if (confirmDevAuthBtn) {
confirmDevAuthBtn.addEventListener('click', (e) => {
e.stopPropagation();
if (devAuthModal) {
devAuthModal.classList.remove('open');
devAuthModal.style.display = 'none';
}
pendingDevStart = false;
devModalConfirmedForThisLaunch = true;
startGameFromMenu();
});
}
if (devCodeInput) {
devCodeInput.addEventListener('keydown', (e) => {
e.stopPropagation();
if (e.key === 'Enter') {
e.preventDefault();
if (devAuthModal) {
devAuthModal.classList.remove('open');
devAuthModal.style.display = 'none';
}
pendingDevStart = false;
devModalConfirmedForThisLaunch = true;
startGameFromMenu();
} else if (e.key === 'Escape') {
e.preventDefault();
cancelDevAuthModalAndStripTag();
}
});
}
if (devBurgerBtn) {
devBurgerBtn.addEventListener('click', (e) => {
e.stopPropagation();
if (!devHudMenu) return;
const isOpen = devHudMenu.classList.toggle('open');
devBurgerBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
});
}
document.addEventListener('pointerdown', (e) => {
if (devHudMenu && devHudMenu.classList.contains('open')) {
if (!devHudPanel || !devHudPanel.contains(e.target)) {
devHudMenu.classList.remove('open');
if (devBurgerBtn) devBurgerBtn.setAttribute('aria-expanded', 'false');
}
}
});
if (devHudPanel) {
devHudPanel.addEventListener('click', (e) => {
const btn = e.target && e.target.closest ? e.target.closest('[data-dev-cmd]') : null;
if (!btn || !isDevAuthenticated) return;
e.stopPropagation();
const cmd = btn.getAttribute('data-dev-cmd');
if (!cmd) return;
if (cmd === 'toggle_god') {
godModeEnabled = !godModeEnabled;
syncGodModeButtonUi();
}
sendWsMessage({ type: 'dev_cmd', cmd });
});
}
function updateModeUI() {
const mode = GAME_MODES[currentModeIndex];
modeNameEl.textContent = mode.name;
modeSubEl.textContent = mode.sub || '';
modeSubEl.style.display = mode.sub ? '' : 'none';
gamemodeBox.style.background = mode.bg;
gamemodeBox.style.borderColor = mode.border || '#9e3d3e';
}
updateModeUI();
function bindReliableTap(el, handler) {
if (!el) return;
let lastFire = 0;
const run = (e) => {
const now = Date.now();
if (now - lastFire < 180) return;
lastFire = now;
e.stopPropagation();
handler(e);
};
el.addEventListener('pointerup', run);
el.addEventListener('click', run);
}
bindReliableTap(document.getElementById('prevModeBtn'), () => {
currentModeIndex = (currentModeIndex - 1 + GAME_MODES.length) % GAME_MODES.length;
updateModeUI();
});
bindReliableTap(document.getElementById('nextModeBtn'), () => {
currentModeIndex = (currentModeIndex + 1) % GAME_MODES.length;
updateModeUI();
});
nickInput.addEventListener('pointerdown', (e) => {
e.stopPropagation();
setTimeout(() => nickInput.focus(), 0);
});
nickInput.addEventListener('touchstart', (e) => {
e.stopPropagation();
}, { passive: true });
// --- CUSTOM GAMES & CUSTOM ROOM STATE / UI ---
const customRoomState = {
active: false,
roomId: null,
isRoomOwner: false,
roomMaxPlayers: 5,
roomPassword: '',
rooms: [],
maxRooms: 3,
pendingJoinRoomId: null,
settingsOpen: false,
settingsDirty: false,
lastErrorTarget: null
};
const customGamesBtn = document.getElementById('customGamesBtn');
const customGamesModal = document.getElementById('customGamesModal');
const closeCustomGamesBtn = document.getElementById('closeCustomGamesBtn');
const roomsCountBadge = document.getElementById('roomsCountBadge');
const toggleCreateRoomBtn = document.getElementById('toggleCreateRoomBtn');
const refreshRoomsBtn = document.getElementById('refreshRoomsBtn');
const createRoomForm = document.getElementById('createRoomForm');
const newRoomNameInput = document.getElementById('newRoomNameInput');
const newRoomMaxPlayersSelect = document.getElementById('newRoomMaxPlayersSelect');
const newRoomPasswordInput = document.getElementById('newRoomPasswordInput');
const cancelCreateRoomBtn = document.getElementById('cancelCreateRoomBtn');
const createRoomError = document.getElementById('createRoomError');
const roomsListError = document.getElementById('roomsListError');
const customRoomsList = document.getElementById('customRoomsList');
const passwordPromptModal = document.getElementById('passwordPromptModal');
const closePasswordModalBtn = document.getElementById('closePasswordModalBtn');
const passwordPromptForm = document.getElementById('passwordPromptForm');
const joinRoomPasswordInput = document.getElementById('joinRoomPasswordInput');
const passwordPromptError = document.getElementById('passwordPromptError');
const cancelPasswordModalBtn = document.getElementById('cancelPasswordModalBtn');
const customRoomGearBtn = document.getElementById('customRoomGearBtn');
const customRoomSettingsPopover = document.getElementById('customRoomSettingsPopover');
const closeRoomSettingsBtn = document.getElementById('closeRoomSettingsBtn');
const roomSettingsMaxPlayers = document.getElementById('roomSettingsMaxPlayers');
const roomSettingsPassword = document.getElementById('roomSettingsPassword');
const roomSettingsError = document.getElementById('roomSettingsError');
const saveRoomSettingsBtn = document.getElementById('saveRoomSettingsBtn');
function isCustomRoomMode() {
return Boolean(customRoomState.active && customRoomState.roomId && customRoomState.roomId !== 'ffa');
}
function isSandboxOrCustomRoom() {
return GAME_MODES[currentModeIndex]?.id === 'sandbox' || isCustomRoomMode();
}
function sendWsMessage(payload) {
if (!onlineSocket || onlineSocket.readyState !== WebSocket.OPEN) {
connectSpectatorSocket();
return false;
}
onlineSocket.send(JSON.stringify(payload));
return true;
}
function renderCustomRoomsList() {
const rooms = Array.isArray(customRoomState.rooms) ? customRoomState.rooms : [];
const maxRooms = typeof customRoomState.maxRooms === 'number' ? customRoomState.maxRooms : 3;
if (roomsCountBadge) {
roomsCountBadge.textContent = `${rooms.length} / ${maxRooms}`;
}
if (toggleCreateRoomBtn) {
toggleCreateRoomBtn.disabled = rooms.length >= maxRooms;
}
if (!customRoomsList) return;
customRoomsList.innerHTML = '';
if (rooms.length === 0) {
const empty = document.createElement('div');
empty.className = 'flat-empty-msg';
empty.textContent = 'No active rooms';
customRoomsList.appendChild(empty);
return;
}
for (const room of rooms) {
const row = document.createElement('div');
row.className = 'flat-room-row';
const meta = document.createElement('div');
meta.className = 'flat-room-meta';
const nameEl = document.createElement('span');
nameEl.className = 'flat-room-name';
nameEl.textContent = room.name || 'Room';
meta.appendChild(nameEl);
if (room.hasPassword) {
const lockSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
lockSvg.setAttribute('width', '15');
lockSvg.setAttribute('height', '15');
lockSvg.setAttribute('viewBox', '0 0 24 24');
lockSvg.setAttribute('fill', 'none');
lockSvg.setAttribute('stroke', '#383838');
lockSvg.setAttribute('stroke-width', '2.4');
lockSvg.setAttribute('stroke-linecap', 'round');
lockSvg.setAttribute('stroke-linejoin', 'round');
lockSvg.style.flexShrink = '0';
lockSvg.innerHTML = '<rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path>';
meta.appendChild(lockSvg);
}
const countEl = document.createElement('span');
const pCount = Number(room.playersCount) || 0;
const mCount = Number(room.maxPlayers) || 5;
countEl.className = 'flat-room-count';
countEl.textContent = `${pCount} / ${mCount}`;
meta.appendChild(countEl);
const joinBtn = document.createElement('button');
joinBtn.type = 'button';
joinBtn.className = 'flat-btn-join';
joinBtn.textContent = 'Join';
joinBtn.disabled = pCount >= mCount;
joinBtn.addEventListener('click', (e) => {
e.stopPropagation();
if (roomsListError) roomsListError.textContent = '';
const nick = (nickInput && nickInput.value.trim()) || playerNickname || 'Tank';
playerNickname = nick.slice(0, 18);
localStorage.setItem('tflanks_nick', playerNickname);
if (room.hasPassword) {
customRoomState.pendingJoinRoomId = room.id;
if (joinRoomPasswordInput) joinRoomPasswordInput.value = '';
if (passwordPromptError) passwordPromptError.textContent = '';
if (passwordPromptModal) {
passwordPromptModal.classList.add('open');
setTimeout(() => joinRoomPasswordInput && joinRoomPasswordInput.focus(), 0);
}
} else {
exitLocalSandboxState();
sendWsMessage({
type: 'join_custom_room',
roomId: room.id,
password: '',
nick: playerNickname
});
}
});
row.appendChild(meta);
row.appendChild(joinBtn);
customRoomsList.appendChild(row);
}
}
function openCustomGamesModal() {
if (roomsListError) roomsListError.textContent = '';
if (createRoomError) createRoomError.textContent = '';
if (customGamesModal) customGamesModal.classList.add('open');
renderServerSelectors();
pollAllServers(false);
renderCustomRoomsList();
if (onlineSocket && onlineSocket.readyState === WebSocket.OPEN) {
onlineSocket.send(JSON.stringify({ type: 'get_rooms' }));
} else {
connectSpectatorSocket();
if (onlineSocket) {
onlineSocket.addEventListener('open', () => {
if (customGamesModal && customGamesModal.classList.contains('open')) {
onlineSocket.send(JSON.stringify({ type: 'get_rooms' }));
}
}, { once: true });
}
}
}
function closeCustomGamesModal() {
if (customGamesModal) customGamesModal.classList.remove('open');
if (createRoomForm) createRoomForm.classList.remove('open');
if (createRoomError) createRoomError.textContent = '';
if (roomsListError) roomsListError.textContent = '';
}
function closePasswordPromptModal() {
customRoomState.pendingJoinRoomId = null;
if (passwordPromptModal) passwordPromptModal.classList.remove('open');
if (passwordPromptError) passwordPromptError.textContent = '';
}
function closeRoomSettingsPopover() {
customRoomState.settingsOpen = false;
customRoomState.settingsDirty = false;
if (customRoomSettingsPopover) customRoomSettingsPopover.classList.remove('open');
if (customRoomGearBtn) customRoomGearBtn.classList.remove('active');
if (roomSettingsError) roomSettingsError.textContent = '';
}
function syncRoomSettingsInputsFromState() {
if (!customRoomState.settingsDirty) {
if (roomSettingsMaxPlayers) {
const clamped = Math.max(1, Math.min(5, Number(customRoomState.roomMaxPlayers) || 5));
roomSettingsMaxPlayers.value = String(clamped);
}
if (roomSettingsPassword) {
roomSettingsPassword.value = customRoomState.roomPassword || '';
}
}
}
function positionCustomRoomGearAndPopover() {
if (!customRoomGearBtn || !customRoomSettingsPopover) return;
const showGear = !inMenu && !isGameOver && isCustomRoomMode() && Boolean(customRoomState.isRoomOwner);
if (!showGear) {
customRoomGearBtn.style.display = 'none';
closeRoomSettingsPopover();
return;
}
const tankBtnSize = width < 820 ? 44 : 50;
const tankBtnX = 16;
const tankBtnY = 16;
const gearSize = width < 820 ? 40 : 44;
const gearX = tankBtnX + tankBtnSize + 10;
const gearY = tankBtnY + Math.round((tankBtnSize - gearSize) / 2);
customRoomGearBtn.style.display = 'inline-flex';
customRoomGearBtn.style.left = `${gearX}px`;
customRoomGearBtn.style.top = `${gearY}px`;
if (customRoomState.settingsOpen) {
const popW = 248;
const popX = Math.max(12, Math.min(width - popW - 12, gearX));
const popY = Math.min(height - 230, gearY + gearSize + 8);
customRoomSettingsPopover.style.left = `${popX}px`;
customRoomSettingsPopover.style.top = `${popY}px`;
}
}
function updateCustomGamesButtonVisibility() {
const hideInBattle = !inMenu && !isGameOver && player.alive === true;
if (customGamesBtn) {
if (hideInBattle) customGamesBtn.classList.add('hidden-in-battle');
else customGamesBtn.classList.remove('hidden-in-battle');
}
if (topLeftBar) {
if (hideInBattle) topLeftBar.classList.add('hidden-in-battle');
else topLeftBar.classList.remove('hidden-in-battle');
}
updateMobileChatButtonVisibility();
updateDevHudPanelVisibility();
}
function enterCustomRoomSession() {
exitLocalSandboxState();
setRespawnHintLevel(null);
closeCustomGamesModal();
closePasswordPromptModal();
closeRoomSettingsPopover();
customRoomState.active = true;
resetPlayer();
player.alive = true;
player.hp = player.maxHp || 100;
inMenu = false;
menuOverlay.classList.add('hidden');
updateCustomGamesButtonVisibility();
onlineWaitingState = false;
setConnectingOverlay(false);
refreshHudOnJoin();
pushTopNotification('Press N to level up.');
}
function leaveCustomRoomToMenu(sendLeave = true) {
if (sendLeave && onlineSocket && onlineSocket.readyState === WebSocket.OPEN && isCustomRoomMode()) {
onlineSocket.send(JSON.stringify({ type: 'leave_room' }));
}
exitLocalSandboxState();
customRoomState.active = false;
customRoomState.roomId = null;
customRoomState.isRoomOwner = false;
customRoomState.roomPassword = '';
closeRoomSettingsPopover();
positionCustomRoomGearAndPopover();
openMainMenu();
}
if (customGamesBtn) {
customGamesBtn.addEventListener('click', (e) => {
e.stopPropagation();
openCustomGamesModal();
});
}
if (closeCustomGamesBtn) {
closeCustomGamesBtn.addEventListener('click', closeCustomGamesModal);
}
if (customGamesModal) {
customGamesModal.addEventListener('click', (e) => {
if (e.target === customGamesModal) closeCustomGamesModal();
});
}
if (refreshRoomsBtn) {
refreshRoomsBtn.addEventListener('click', () => {
if (roomsListError) roomsListError.textContent = '';
sendWsMessage({ type: 'get_rooms' });
});
}
if (toggleCreateRoomBtn) {
toggleCreateRoomBtn.addEventListener('click', () => {
if (!createRoomForm) return;
createRoomForm.classList.toggle('open');
if (createRoomError) createRoomError.textContent = '';
if (createRoomForm.classList.contains('open') && newRoomNameInput) {
setTimeout(() => newRoomNameInput.focus(), 0);
}
});
}
if (cancelCreateRoomBtn) {
cancelCreateRoomBtn.addEventListener('click', () => {
if (createRoomForm) createRoomForm.classList.remove('open');
if (createRoomError) createRoomError.textContent = '';
});
}
if (createRoomForm) {
createRoomForm.addEventListener('submit', (e) => {
e.preventDefault();
const rName = (newRoomNameInput ? newRoomNameInput.value.trim() : '') || 'Custom Room';
const maxP = Math.max(1, Math.min(5, parseInt(newRoomMaxPlayersSelect ? newRoomMaxPlayersSelect.value : '5', 10) || 5));
const pwd = newRoomPasswordInput ? newRoomPasswordInput.value : '';
const nick = ((nickInput && nickInput.value.trim()) || playerNickname || 'Tank').slice(0, 18);
playerNickname = nick;
localStorage.setItem('tflanks_nick', playerNickname);
if (createRoomError) createRoomError.textContent = '';
exitLocalSandboxState();
sendWsMessage({
type: 'create_custom_room',
name: rName.slice(0, 24),
maxPlayers: maxP,
password: pwd,
nick
});
});
}
if (closePasswordModalBtn) {
closePasswordModalBtn.addEventListener('click', closePasswordPromptModal);
}
if (cancelPasswordModalBtn) {
cancelPasswordModalBtn.addEventListener('click', closePasswordPromptModal);
}
if (passwordPromptModal) {
passwordPromptModal.addEventListener('click', (e) => {
if (e.target === passwordPromptModal) closePasswordPromptModal();
});
}
if (passwordPromptForm) {
passwordPromptForm.addEventListener('submit', (e) => {
e.preventDefault();
if (!customRoomState.pendingJoinRoomId) return;
const pwd = joinRoomPasswordInput ? joinRoomPasswordInput.value : '';
const nick = ((nickInput && nickInput.value.trim()) || playerNickname || 'Tank').slice(0, 18);
playerNickname = nick;
localStorage.setItem('tflanks_nick', playerNickname);
if (passwordPromptError) passwordPromptError.textContent = '';
exitLocalSandboxState();
sendWsMessage({
type: 'join_custom_room',
roomId: customRoomState.pendingJoinRoomId,
password: pwd,
nick
});
});
}
if (customRoomGearBtn) {
customRoomGearBtn.addEventListener('click', (e) => {
e.stopPropagation();
if (!isCustomRoomMode() || !customRoomState.isRoomOwner) return;
customRoomState.settingsOpen = !customRoomState.settingsOpen;
if (customRoomState.settingsOpen) {
customRoomState.settingsDirty = false;
syncRoomSettingsInputsFromState();
if (roomSettingsError) roomSettingsError.textContent = '';
customRoomGearBtn.classList.add('active');
customRoomSettingsPopover.classList.add('open');
positionCustomRoomGearAndPopover();
} else {
closeRoomSettingsPopover();
}
});
}
if (closeRoomSettingsBtn) {
closeRoomSettingsBtn.addEventListener('click', (e) => {
e.stopPropagation();
closeRoomSettingsPopover();
});
}
if (roomSettingsMaxPlayers) {
roomSettingsMaxPlayers.addEventListener('change', () => {
customRoomState.settingsDirty = true;
});
}
if (roomSettingsPassword) {
roomSettingsPassword.addEventListener('input', () => {
customRoomState.settingsDirty = true;
});
}
if (saveRoomSettingsBtn) {
saveRoomSettingsBtn.addEventListener('click', (e) => {
e.stopPropagation();
const maxP = Math.max(1, Math.min(5, parseInt(roomSettingsMaxPlayers ? roomSettingsMaxPlayers.value : '5', 10) || 5));
const pwd = roomSettingsPassword ? roomSettingsPassword.value : '';
if (roomSettingsError) roomSettingsError.textContent = '';
sendWsMessage({
type: 'update_room_settings',
maxPlayers: maxP,
password: pwd
});
customRoomState.settingsDirty = false;
closeRoomSettingsPopover();
});
}
document.addEventListener('pointerdown', (e) => {
if (customRoomState.settingsOpen && customRoomSettingsPopover && customRoomGearBtn) {
if (!customRoomSettingsPopover.contains(e.target) && !customRoomGearBtn.contains(e.target)) {
closeRoomSettingsPopover();
}
}
});
// --- CHAT SYSTEM (PC + MOBILE + BUBBLE STACK + SLOW DOWN BANNER) ---
const CHAT_LIFETIME_MS = 8000;
const CHAT_MAX_BUBBLES = 4;
const DIEP_CHAT_BUBBLE_FONT = 'bold 14px sans-serif';
const mobileChatBtn = document.getElementById('mobileChatBtn');
const chatInputWrapper = document.getElementById('chatInputWrapper');
const chatInput = document.getElementById('chatInput');
const chatSeenMessageTimes = new Map();
const chatVisualSlots = new Map();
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
for (const [k, st] of chatVisualSlots.entries()) {
if (!chatSeenMessageTimes.has(k) && st.alpha < 0.02) {
chatVisualSlots.delete(k);
}
}
ctx.restore();
}
function isChatInputFocused() {
return Boolean(chatInput && document.activeElement === chatInput);
}
function updateMobileChatButtonVisibility() {
if (!mobileChatBtn) return;
const canChat = !inMenu && !isGameOver && player.alive === true;
if (canChat) {
mobileChatBtn.classList.add('visible-in-battle');
const tankBtnSize = width < 820 ? 44 : 50;
const tankBtnX = 16;
const tankBtnY = 16;
const chatBtnSize = 40;
const isOwnerGearVisible = isCustomRoomMode() && Boolean(customRoomState.isRoomOwner);
const gearOffsetX = isOwnerGearVisible ? (tankBtnSize + 10) : 0;
const chatX = tankBtnX + gearOffsetX + tankBtnSize + 10;
const chatY = tankBtnY + Math.round((tankBtnSize - chatBtnSize) / 2);
mobileChatBtn.style.left = `${chatX}px`;
mobileChatBtn.style.top = `${chatY}px`;
} else {
mobileChatBtn.classList.remove('visible-in-battle');
closeChatInput(false);
}
}
function openChatInput() {
if (inMenu || isGameOver || player.alive !== true) return;
if (!chatInputWrapper || !chatInput) return;
keys['KeyW'] = false;
keys['KeyA'] = false;
keys['KeyS'] = false;
keys['KeyD'] = false;
keys['ArrowUp'] = false;
keys['ArrowDown'] = false;
keys['ArrowLeft'] = false;
keys['ArrowRight'] = false;
mouseDown = false;
joysticks.move.active = false;
joysticks.aim.active = false;
chatInput.value = '';
chatInputWrapper.classList.add('open');
setTimeout(() => {
if (chatInput) {
chatInput.focus();
}
}, 0);
}
function closeChatInput(clearValue = true) {
if (clearValue && chatInput) chatInput.value = '';
if (chatInputWrapper) chatInputWrapper.classList.remove('open');
if (chatInput && document.activeElement === chatInput) {
chatInput.blur();
}
}
function submitChatInput() {
if (!chatInput) return;
const trimmed = chatInput.value.trim().slice(0, 60);
if (trimmed.length > 0 && player.alive === true && !inMenu && !isGameOver) {
if (onlineSocket && onlineSocket.readyState === WebSocket.OPEN) {
onlineSocket.send(JSON.stringify({ type: 'chat', text: trimmed }));
}
}
closeChatInput(true);
}
if (mobileChatBtn) {
mobileChatBtn.addEventListener('pointerdown', (e) => {
e.stopPropagation();
});
mobileChatBtn.addEventListener('click', (e) => {
e.stopPropagation();
if (isChatInputFocused()) {
submitChatInput();
} else {
openChatInput();
}
});
}
if (chatInput) {
chatInput.addEventListener('pointerdown', (e) => {
e.stopPropagation();
});
chatInput.addEventListener('keydown', (e) => {
e.stopPropagation();
if (e.key === 'Enter' || e.code === 'Enter') {
e.preventDefault();
submitChatInput();
} else if (e.key === 'Escape' || e.code === 'Escape') {
e.preventDefault();
closeChatInput(true);
}
});
}
// --- ПОДКЛЮЧЕНИЕ К ОНЛАЙН-СЕРВЕРУ FFA (WebSocket) + ИНТЕРПОЛЯЦИЯ ДО 60 FPS ---
const connectingOverlayEl = document.getElementById('connectingOverlay');
const SERVERS = [
{
id: 'eu1',
name: 'Europe #1',
defaultMax: 10,
httpUrl: 'https://tflanks-io-production.up.railway.app',
wsUrl: 'wss://tflanks-io-production.up.railway.app'
},
{
id: 'eu2',
name: 'Europe #2',
defaultMax: 5,
httpUrl: 'https://tflanks-io' + '.fly.dev',
wsUrl: 'wss://tflanks-io' + '.fly.dev'
}
];
const serverStatuses = new Map();
SERVERS.forEach((srv, idx) => {
serverStatuses.set(srv.id, {
...srv,
orderIndex: idx,
online: null,
players: 0,
maxPlayers: srv.defaultMax,
customRooms: 0,
pingMs: null
});
});
function detectInitialServer() {
const host = (location.hostname || '').toLowerCase();
const isGithubPages = host.endsWith('github.io');
if (!isGithubPages && host) {
const directMatch = SERVERS.find(s => {
try {
return new URL(s.httpUrl).hostname.toLowerCase() === host;
} catch {
return false;
}
});
if (directMatch) return directMatch;
if (host === 'localhost' || host === '127.0.0.1') {
return {
id: 'local',
name: 'Localhost',
defaultMax: 10,
httpUrl: `${location.protocol}//${location.host}`,
wsUrl: `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`
};
}
}
return SERVERS[0];
}
let selectedServer = detectInitialServer();
let ONLINE_SERVER_URL = window.TFLANKS_WS_URL || selectedServer.wsUrl;
let hasAutoPickedSortedServer = false;
let serverPollTimer = null;
function getSortedServers() {
const list = SERVERS.map(srv => serverStatuses.get(srv.id));
list.sort((a, b) => {
const aOnline = a.online === true ? 1 : 0;
const bOnline = b.online === true ? 1 : 0;
if (aOnline !== bOnline) return bOnline - aOnline;
if (a.players !== b.players) return b.players - a.players;
return a.orderIndex - b.orderIndex;
});
return list;
}
const menuRegionDropdown = document.getElementById('menuRegionDropdown');
const menuRegionToggle = document.getElementById('menuRegionToggle');
const menuRegionName = document.getElementById('menuRegionName');
const menuRegionCount = document.getElementById('menuRegionCount');
const menuRegionMenu = document.getElementById('menuRegionMenu');
const cgServerSelect = document.getElementById('cgServerSelect');
const newRoomServerSelect = document.getElementById('newRoomServerSelect');
function formatServerOptionText(st) {
if (st.online === false) return `${st.name} (OFFLINE)`;
const countStr = `${st.players}/${st.maxPlayers}`;
const pingStr = typeof st.pingMs === 'number' ? ` · ${st.pingMs}ms` : '';
return `${st.name} (${countStr}${pingStr})`;
}
function renderServerSelectors() {
const sorted = getSortedServers();
const currentStatus = serverStatuses.get(selectedServer.id) || {
name: selectedServer.name,
online: null,
players: 0,
maxPlayers: selectedServer.defaultMax || 10,
pingMs: null
};
if (menuRegionName) menuRegionName.textContent = currentStatus.name;
if (menuRegionCount) {
if (currentStatus.online === false) {
menuRegionCount.textContent = 'OFFLINE';
menuRegionCount.className = 'region-status-offline';
} else {
menuRegionCount.textContent = `${currentStatus.players}/${currentStatus.maxPlayers}`;
menuRegionCount.className = '';
}
}
if (menuRegionMenu) {
menuRegionMenu.innerHTML = '';
for (const st of sorted) {
const btn = document.createElement('button');
btn.type = 'button';
btn.className = 'region-option' + (st.id === selectedServer.id ? ' selected' : '');
btn.setAttribute('role', 'option');
btn.setAttribute('aria-selected', st.id === selectedServer.id ? 'true' : 'false');
const nameSpan = document.createElement('span');
nameSpan.textContent = st.name;
const metaSpan = document.createElement('span');
metaSpan.className = 'region-option-meta';
const countSpan = document.createElement('span');
if (st.online === false) {
countSpan.textContent = 'OFFLINE';
countSpan.className = 'region-status-offline';
} else {
countSpan.textContent = `${st.players}/${st.maxPlayers}`;
}
metaSpan.appendChild(countSpan);
if (st.online !== false && typeof st.pingMs === 'number') {
const pingSpan = document.createElement('span');
pingSpan.className = 'region-ping';
pingSpan.textContent = `${st.pingMs}ms`;
metaSpan.appendChild(pingSpan);
}
btn.appendChild(nameSpan);
btn.appendChild(metaSpan);
btn.addEventListener('click', (e) => {
e.stopPropagation();
closeMenuRegionDropdown();
switchSelectedServer(st.id, true);
});
menuRegionMenu.appendChild(btn);
}
}
[cgServerSelect, newRoomServerSelect].forEach(sel => {
if (!sel) return;
sel.innerHTML = '';
for (const st of sorted) {
const opt = document.createElement('option');
opt.value = st.id;
opt.textContent = formatServerOptionText(st);
if (st.id === selectedServer.id) opt.selected = true;
sel.appendChild(opt);
}
});
}
function closeMenuRegionDropdown() {
if (menuRegionMenu) menuRegionMenu.classList.remove('open');
if (menuRegionToggle) menuRegionToggle.setAttribute('aria-expanded', 'false');
}
function switchSelectedServer(serverId, reconnectNow = true) {
const target = SERVERS.find(s => s.id === serverId);
if (!target) return;
if (selectedServer.id === target.id && onlineSocket && onlineSocket.readyState === WebSocket.OPEN) {
renderServerSelectors();
return;
}
selectedServer = target;
ONLINE_SERVER_URL = target.wsUrl;
renderServerSelectors();
if (reconnectNow) {
if (spectatorReconnectTimer) {
clearTimeout(spectatorReconnectTimer);
spectatorReconnectTimer = null;
}
const oldWs = onlineSocket;
onlineSocket = null;
onlineConnected = false;
onlinePlayers = [];
onlineBots = [];
onlineShapes = [];
onlineBullets = [];
clearInterpolationBuffers();
if (oldWs && (oldWs.readyState === WebSocket.OPEN || oldWs.readyState === WebSocket.CONNECTING)) {
try { oldWs.close(); } catch {}
}
connectSpectatorSocket();
if (customGamesModal && customGamesModal.classList.contains('open')) {
if (roomsListError) roomsListError.textContent = '';
customRoomState.rooms = [];
renderCustomRoomsList();
if (onlineSocket) {
onlineSocket.addEventListener('open', () => {
if (customGamesModal.classList.contains('open')) {
onlineSocket.send(JSON.stringify({ type: 'get_rooms' }));
}
}, { once: true });
}
}
}
}
async function fetchServerInfo(srv) {
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 1200);
const startMs = performance.now();
try {
const res = await fetch(`${srv.httpUrl}/info`, {
method: 'GET',
cache: 'no-store',
signal: controller.signal
});
clearTimeout(timer);
if (!res.ok) throw new Error('HTTP ' + res.status);
const data = await res.json();
const pingMs = Math.max(1, Math.round(performance.now() - startMs));
const cur = serverStatuses.get(srv.id);
serverStatuses.set(srv.id, {
...cur,
online: true,
players: Number(data.players) || 0,
maxPlayers: Math.max(1, Number(data.maxPlayers) || srv.defaultMax),
customRooms: Number(data.customRooms) || 0,
pingMs
});
} catch {
clearTimeout(timer);
const cur = serverStatuses.get(srv.id);
serverStatuses.set(srv.id, {
...cur,
online: false,
players: 0,
maxPlayers: srv.defaultMax,
customRooms: 0,
pingMs: null
});
}
}
let isFetchingOnline = false;
let totalOnlinePlayers = 0;
function recalculateTotalOnlinePlayers() {
totalOnlinePlayers = getTotalServersOnlineCount();
renderServerSelectors();
return totalOnlinePlayers;
}
async function pollAllServers(autoPickOnFirst = false) {
if (isFetchingOnline) return;
isFetchingOnline = true;
try {
await Promise.all(SERVERS.map(srv => fetchServerInfo(srv)));
const sorted = getSortedServers();
totalOnlinePlayers = getTotalServersOnlineCount();
if (autoPickOnFirst && !hasAutoPickedSortedServer) {
hasAutoPickedSortedServer = true;
const firstAvailable = sorted.find(st => st.online === true && st.players < st.maxPlayers) || sorted[0];
if (firstAvailable && firstAvailable.id !== selectedServer.id) {
switchSelectedServer(firstAvailable.id, inMenu);
return;
}
}
renderServerSelectors();
} finally {
isFetchingOnline = false;
}
}
if (menuRegionToggle) {
menuRegionToggle.addEventListener('click', (e) => {
e.stopPropagation();
const willOpen = !menuRegionMenu.classList.contains('open');
if (willOpen) {
renderServerSelectors();
menuRegionMenu.classList.add('open');
menuRegionToggle.setAttribute('aria-expanded', 'true');
pollAllServers(false);
} else {
closeMenuRegionDropdown();
}
});
}
document.addEventListener('pointerdown', (e) => {
if (menuRegionDropdown && !menuRegionDropdown.contains(e.target)) {
closeMenuRegionDropdown();
}
});
if (cgServerSelect) {
cgServerSelect.addEventListener('change', () => {
switchSelectedServer(cgServerSelect.value, true);
});
}
if (newRoomServerSelect) {
newRoomServerSelect.addEventListener('change', () => {
switchSelectedServer(newRoomServerSelect.value, true);
});
}
let lastMatchInfoPollMs = 0;
function getTotalServersOnlineCount() {
let total = 0;
for (const srv of SERVERS) {
const st = serverStatuses.get(srv.id);
if (st && st.online === true) {
total += Math.max(0, Number(st.players) || 0);
}
}
const isPlayingOnline = !inMenu && !isGameOver && player.alive !== false && isOnlineMatchActive() && onlineConnected;
if (isPlayingOnline && total < 1) {
total = 1;
}
return total;
}
function startServerPolling() {
if (serverPollTimer) clearInterval(serverPollTimer);
serverPollTimer = setInterval(() => {
lastMatchInfoPollMs = performance.now();
pollAllServers(false);
}, 500);
}
renderServerSelectors();
let onlineSocket = null;
let onlineConnected = false;
let onlineWaitingState = false;
let onlineSelfId = null;
let onlinePlayers = [];
let onlineBots = [];
let onlineShapes = [];
let onlineBullets = [];
let onlineWorldSize = null;
let targetOnlineWorldSize = null;
let lastInputSendTime = 0;
let lastFrameTimeMs = performance.now();
const DEFAULT_WORLD_SIZE = 4800;
const spectatorCam = {
x: DEFAULT_WORLD_SIZE / 2,
y: DEFAULT_WORLD_SIZE / 2,
zoom: 1.0,
targetId: null,
lastTargetX: DEFAULT_WORLD_SIZE / 2,
lastTargetY: DEFAULT_WORLD_SIZE / 2,
transitionTimer: 0,
transitionDuration: 1.8,
arcStartX: DEFAULT_WORLD_SIZE / 2,
arcStartY: DEFAULT_WORLD_SIZE / 2,
arcControlX: DEFAULT_WORLD_SIZE / 2,
arcControlY: DEFAULT_WORLD_SIZE / 2,
arcInitialized: false,
orbitAngle: Math.random() * Math.PI * 2,
handoverBlend: 0
};
function getSpectatorWorldSize() {
if (onlineConnected && typeof onlineWorldSize === 'number' && Number.isFinite(onlineWorldSize) && onlineWorldSize > 0) {
return onlineWorldSize;
}
return DEFAULT_WORLD_SIZE;
}
function getSpectatorCandidates() {
const useOnline = Boolean(ONLINE_SERVER_URL) && onlineConnected;
const candidates = [];
if (useOnline) {
for (const p of onlinePlayers) {
if (!p || p.id === onlineSelfId) continue;
if (p.alive === false || (typeof p.hp === 'number' && p.hp <= 0)) continue;
candidates.push({
id: p.id,
x: p.x,
y: p.y,
hp: p.hp,
score: p.score || 0
});
}
for (const b of onlineBots) {
if (!b) continue;
if ((typeof b.respawnTimer === 'number' && b.respawnTimer > 0) || (typeof b.hp === 'number' && b.hp <= 0)) continue;
candidates.push({
id: b.id,
x: b.x,
y: b.y,
hp: b.hp,
score: b.score || 0
});
}
} else {
for (const b of worldBots) {
if (!b || b.respawnTimer > 0 || b.hp <= 0) continue;
candidates.push({
id: b.id,
x: b.x,
y: b.y,
hp: b.hp,
score: b.score || 0
});
}
}
return candidates;
}
function pickBestSpectateTarget(candidates, excludeId = null) {
if (!candidates || candidates.length === 0) return null;
const pool = excludeId && candidates.length > 1
? candidates.filter(c => c.id !== excludeId)
: candidates;
let best = pool[0];
let bestScore = typeof best.score === 'number' ? best.score : 0;
for (let i = 1; i < pool.length; i++) {
const c = pool[i];
const sc = typeof c.score === 'number' ? c.score : 0;
if (sc > bestScore) {
bestScore = sc;
best = c;
}
}
return best;
}
function initSpectatorCameraPosition() {
const ws = getSpectatorWorldSize();
const candidates = getSpectatorCandidates();
const best = pickBestSpectateTarget(candidates);
if (best) {
spectatorCam.targetId = best.id;
spectatorCam.x = best.x;
spectatorCam.y = best.y;
spectatorCam.lastTargetX = best.x;
spectatorCam.lastTargetY = best.y;
spectatorCam.zoom = 1.0;
} else {
spectatorCam.targetId = null;
spectatorCam.x = ws / 2;
spectatorCam.y = ws / 2;
spectatorCam.lastTargetX = ws / 2;
spectatorCam.lastTargetY = ws / 2;
spectatorCam.zoom = 0.68;
}
spectatorCam.transitionTimer = 0;
spectatorCam.arcInitialized = false;
}
function updateSpectatorCamera(dtSec) {
const ws = getSpectatorWorldSize();
const halfWorld = ws / 2;
const candidates = getSpectatorCandidates();
const timeScale = Math.max(0.25, Math.min(2.5, dtSec * 60));
if (candidates.length === 0) {
spectatorCam.targetId = null;
spectatorCam.transitionTimer = 0;
spectatorCam.arcInitialized = false;
spectatorCam.orbitAngle += 0.22 * dtSec;
const orbitRadius = ws * 0.22;
const desiredX = halfWorld + Math.cos(spectatorCam.orbitAngle) * orbitRadius;
const desiredY = halfWorld + Math.sin(spectatorCam.orbitAngle) * orbitRadius;
const followAlpha = 1 - Math.pow(1 - 0.04, timeScale);
spectatorCam.x += (desiredX - spectatorCam.x) * followAlpha;
spectatorCam.y += (desiredY - spectatorCam.y) * followAlpha;
const zoomAlpha = 1 - Math.pow(1 - 0.05, timeScale);
spectatorCam.zoom += (0.65 - spectatorCam.zoom) * zoomAlpha;
return;
}
let currentTarget = spectatorCam.targetId
? candidates.find(c => c.id === spectatorCam.targetId)
: null;
if (spectatorCam.transitionTimer > 0) {
spectatorCam.transitionTimer = Math.max(0, spectatorCam.transitionTimer - dtSec);
const elapsed = spectatorCam.transitionDuration - spectatorCam.transitionTimer;
const halfDur = spectatorCam.transitionDuration * 0.5;
if (elapsed <= halfDur) {
const t1 = Math.max(0, Math.min(1, elapsed / halfDur));
const easeOut = 1 - Math.pow(1 - t1, 2.2);
const targetZoomOut = 0.65;
spectatorCam.zoom += (1.0 + (targetZoomOut - 1.0) * easeOut - spectatorCam.zoom) * (1 - Math.pow(1 - 0.14, timeScale));
const slowAlpha = (1 - Math.pow(1 - 0.035, timeScale)) * (1 - t1 * 0.75);
spectatorCam.x += (spectatorCam.lastTargetX - spectatorCam.x) * slowAlpha;
spectatorCam.y += (spectatorCam.lastTargetY - spectatorCam.y) * slowAlpha;
spectatorCam.arcInitialized = false;
} else {
if (!currentTarget) {
currentTarget = pickBestSpectateTarget(candidates, spectatorCam.targetId);
spectatorCam.targetId = currentTarget ? currentTarget.id : null;
}
if (currentTarget) {
spectatorCam.lastTargetX = currentTarget.x;
spectatorCam.lastTargetY = currentTarget.y;
if (!spectatorCam.arcInitialized) {
spectatorCam.arcStartX = spectatorCam.x;
spectatorCam.arcStartY = spectatorCam.y;
const midX = (spectatorCam.arcStartX + currentTarget.x) * 0.5;
const midY = (spectatorCam.arcStartY + currentTarget.y) * 0.5;
const dx = currentTarget.x - spectatorCam.arcStartX;
const dy = currentTarget.y - spectatorCam.arcStartY;
const dist = Math.hypot(dx, dy);
const arcOffset = Math.min(260, dist * 0.28);
const nx = dist > 1 ? -dy / dist : 0;
const ny = dist > 1 ? dx / dist : 0;
spectatorCam.arcControlX = midX + nx * arcOffset;
spectatorCam.arcControlY = midY + ny * arcOffset;
spectatorCam.arcInitialized = true;
}
const t2 = Math.max(0, Math.min(1, (elapsed - halfDur) / halfDur));
const easeInOut = t2 < 0.5
? 2 * t2 * t2
: 1 - Math.pow(-2 * t2 + 2, 2) / 2;
const invT = 1 - easeInOut;
const bezierX = invT * invT * spectatorCam.arcStartX
+ 2 * invT * easeInOut * spectatorCam.arcControlX
+ easeInOut * easeInOut * currentTarget.x;
const bezierY = invT * invT * spectatorCam.arcStartY
+ 2 * invT * easeInOut * spectatorCam.arcControlY
+ easeInOut * easeInOut * currentTarget.y;
const flyAlpha = 1 - Math.pow(1 - 0.16, timeScale);
spectatorCam.x += (bezierX - spectatorCam.x) * flyAlpha;
spectatorCam.y += (bezierY - spectatorCam.y) * flyAlpha;
const desiredZoom = 0.65 + (1.0 - 0.65) * easeInOut;
const zoomAlpha = 1 - Math.pow(1 - 0.12, timeScale);
spectatorCam.zoom += (desiredZoom - spectatorCam.zoom) * zoomAlpha;
}
}
if (spectatorCam.transitionTimer <= 0) {
spectatorCam.arcInitialized = false;
if (!currentTarget) {
currentTarget = pickBestSpectateTarget(candidates, spectatorCam.targetId);
spectatorCam.targetId = currentTarget ? currentTarget.id : null;
}
}
return;
}
if (!currentTarget) {
if (spectatorCam.targetId !== null) {
spectatorCam.transitionTimer = spectatorCam.transitionDuration;
spectatorCam.arcInitialized = false;
return;
}
currentTarget = pickBestSpectateTarget(candidates);
spectatorCam.targetId = currentTarget ? currentTarget.id : null;
}
if (currentTarget) {
spectatorCam.lastTargetX = currentTarget.x;
spectatorCam.lastTargetY = currentTarget.y;
const followAlpha = 1 - Math.pow(1 - 0.08, timeScale);
spectatorCam.x += (currentTarget.x - spectatorCam.x) * followAlpha;
spectatorCam.y += (currentTarget.y - spectatorCam.y) * followAlpha;
const zoomAlpha = 1 - Math.pow(1 - 0.08, timeScale);
spectatorCam.zoom += (1.0 - spectatorCam.zoom) * zoomAlpha;
}
}
const interpMaps = {
players: new Map(),
bots: new Map(),
shapes: new Map(),
bullets: new Map()
};
const dyingDroneEffects = [];
function spawnDyingDroneEffect(drone) {
if (!drone) return;
const radius = typeof drone.radius === 'number' && drone.radius > 0 ? drone.radius : 12.5;
const color = drone.color || player.color || '#00b2e1';
const angle = typeof drone.angle === 'number' ? drone.angle : (typeof drone.renderMoveAngle === 'number' ? drone.renderMoveAngle : 0);
const vx = typeof drone.vx === 'number' ? drone.vx : 0;
const vy = typeof drone.vy === 'number' ? drone.vy : 0;
dyingDroneEffects.push({
x: drone.x,
y: drone.y,
vx,
vy,
radius,
angle,
color,
alpha: 1.0,
scale: 1.0
});
}
function updateAndDrawDyingDroneEffects(ctx, dtSec = 1 / 60, shouldDraw = true) {
const clampedDt = Math.max(0.001, Math.min(0.05, dtSec));
for (let i = dyingDroneEffects.length - 1; i >= 0; i--) {
const ef = dyingDroneEffects[i];
ef.x += ef.vx * 0.35;
ef.y += ef.vy * 0.35;
ef.vx *= 0.9;
ef.vy *= 0.9;
ef.alpha -= clampedDt * 4.2;
ef.scale = 1.0;
if (ef.alpha <= 0) {
dyingDroneEffects.splice(i, 1);
continue;
}
if (shouldDraw && ctx) {
ctx.save();
ctx.globalAlpha = Math.max(0, ef.alpha);
drawRoundedPolygon(ctx, ef.x, ef.y, ef.radius * 1.15, 3, ef.angle, 2.5, ef.color, 4.5);
ctx.restore();
}
}
}
function clearInterpolationBuffers() {
interpMaps.players.clear();
interpMaps.bots.clear();
interpMaps.shapes.clear();
interpMaps.bullets.clear();
}
function lerpAngleShortest(currentAngle, targetAngle, alpha) {
if (typeof targetAngle !== 'number' || Number.isNaN(targetAngle)) return currentAngle;
let diff = targetAngle - currentAngle;
while (diff > Math.PI) diff -= Math.PI * 2;
while (diff < -Math.PI) diff += Math.PI * 2;
if (Math.abs(diff) < 0.0005) return targetAngle;
return currentAngle + diff * alpha;
}
function lerpScalar(currentVal, targetVal, alpha, snapThreshold = 0.01) {
if (typeof targetVal !== 'number' || Number.isNaN(targetVal)) return currentVal;
const next = currentVal + (targetVal - currentVal) * alpha;
return Math.abs(targetVal - next) < snapThreshold ? targetVal : next;
}
function getFrameAlpha(dtSec, rate = 18) {
const clampedDt = Math.max(0.001, Math.min(0.05, dtSec));
return 1 - Math.exp(-rate * clampedDt);
}
function upsertInterpolatedEntities(map, incomingList, options = {}) {
const snapDist = options.snapDist ?? 240;
const seenIds = new Set();
for (const raw of incomingList) {
if (!raw || !raw.id) continue;
seenIds.add(raw.id);
let entry = map.get(raw.id);
if (!entry) {
const initMaxHp = (typeof raw.maxHp === 'number' && raw.maxHp > 0) ? raw.maxHp : 100;
const hasExplicitHp = typeof raw.hp === 'number' && Number.isFinite(raw.hp);
const initHp = hasExplicitHp ? raw.hp : initMaxHp;
entry = {
...raw,
hp: initHp,
maxHp: initMaxHp,
renderX: raw.x,
renderY: raw.y,
renderAngle: typeof raw.angle === 'number' ? raw.angle : 0,
renderMoveAngle: typeof raw.renderMoveAngle === 'number' ? raw.renderMoveAngle : (typeof raw.angle === 'number' ? raw.angle : 0),
renderAutoTurretAngle: typeof raw.autoTurretAngle === 'number' ? raw.autoTurretAngle : (typeof raw.angle === 'number' ? raw.angle : 0),
renderRadius: typeof raw.radius === 'number' ? raw.radius : 20,
renderHp: initHp,
renderAlphaRatio: typeof raw.alphaRatio === 'number' ? raw.alphaRatio : 1,
targetX: raw.x,
targetY: raw.y,
targetAngle: typeof raw.angle === 'number' ? raw.angle : 0,
targetAutoTurretAngle: typeof raw.autoTurretAngle === 'number' ? raw.autoTurretAngle : (typeof raw.angle === 'number' ? raw.angle : 0),
targetRadius: typeof raw.radius === 'number' ? raw.radius : 20,
targetHp: initHp,
targetAlphaRatio: typeof raw.alphaRatio === 'number' ? raw.alphaRatio : 1
};
map.set(raw.id, entry);
} else {
const nextMaxHp = (typeof raw.maxHp === 'number' && raw.maxHp > 0) ? raw.maxHp : (entry.maxHp || 100);
const hasNextHp = typeof raw.hp === 'number' && Number.isFinite(raw.hp);
const resolvedHp = hasNextHp ? raw.hp : nextMaxHp;
const resolvedTeam = (raw.team !== undefined && raw.team !== null && raw.team !== '') ? raw.team : entry.team;
const resolvedColor = (raw.color !== undefined && raw.color !== null && raw.color !== '') ? raw.color : entry.color;
Object.assign(entry, raw, { hp: resolvedHp, maxHp: nextMaxHp, team: resolvedTeam, color: resolvedColor });
entry.targetX = raw.x;
entry.targetY = raw.y;
if (typeof raw.angle === 'number') entry.targetAngle = raw.angle;
if (typeof raw.autoTurretAngle === 'number') entry.targetAutoTurretAngle = raw.autoTurretAngle;
if (typeof raw.radius === 'number') entry.targetRadius = raw.radius;
entry.targetHp = resolvedHp;
if (typeof raw.alphaRatio === 'number') entry.targetAlphaRatio = raw.alphaRatio;
if (Math.hypot(entry.targetX - entry.renderX, entry.targetY - entry.renderY) > snapDist) {
entry.renderX = entry.targetX;
entry.renderY = entry.targetY;
}
}
}
for (const key of map.keys()) {
if (!seenIds.has(key)) {
const removed = map.get(key);
if (removed && removed.isDrone === true) {
const is2TdmMode = GAME_MODES[currentModeIndex]?.id === '2tdm';
const isSelfDrone = removed.ownerId === onlineSelfId || removed.isPlayerDrone === true;
const droneDeathColor = isSelfDrone
? (player.color || '#00b2e1')
: (is2TdmMode ? ((removed.team === 'blue') ? '#00b2e1' : '#fc7677') : (removed.color || '#fc7677'));
spawnDyingDroneEffect({
x: removed.renderX ?? removed.x,
y: removed.renderY ?? removed.y,
vx: removed.vx ?? ((removed.targetX ?? removed.x) - (removed.renderX ?? removed.x)) * 0.25,
vy: removed.vy ?? ((removed.targetY ?? removed.y) - (removed.renderY ?? removed.y)) * 0.25,
radius: removed.renderRadius ?? removed.radius ?? 12.5,
angle: removed.renderMoveAngle ?? removed.angle ?? 0,
color: droneDeathColor
});
}
map.delete(key);
}
}
}
function stepInterpolatedEntities(map, dtSec, posRate = 18, angleRate = 20, hpRate = 14) {
const posAlpha = getFrameAlpha(dtSec, posRate);
const angAlpha = getFrameAlpha(dtSec, angleRate);
const hpAlpha = getFrameAlpha(dtSec, hpRate);
const out = [];
for (const entry of map.values()) {
const moveDx = entry.targetX - entry.renderX;
const moveDy = entry.targetY - entry.renderY;
if (Math.hypot(moveDx, moveDy) > 0.25) {
const targetMoveAngle = Math.atan2(moveDy, moveDx);
const droneAngAlpha = entry.isDrone ? getFrameAlpha(dtSec, Math.min(8.5, angleRate * 0.45)) : angAlpha;
entry.renderMoveAngle = lerpAngleShortest(entry.renderMoveAngle || 0, targetMoveAngle, droneAngAlpha);
}
entry.renderX = lerpScalar(entry.renderX, entry.targetX, posAlpha, 0.03);
entry.renderY = lerpScalar(entry.renderY, entry.targetY, posAlpha, 0.03);
entry.renderAngle = lerpAngleShortest(entry.renderAngle, entry.targetAngle, angAlpha);
entry.renderAutoTurretAngle = lerpAngleShortest(entry.renderAutoTurretAngle, entry.targetAutoTurretAngle, angAlpha);
entry.renderRadius = lerpScalar(entry.renderRadius, entry.targetRadius, posAlpha, 0.03);
entry.renderHp = lerpScalar(entry.renderHp, entry.targetHp, hpAlpha, 0.05);
entry.renderAlphaRatio = lerpScalar(entry.renderAlphaRatio, entry.targetAlphaRatio, hpAlpha, 0.005);
const resolvedOutHp = (typeof entry.hp === 'number' && Number.isFinite(entry.hp)) ? entry.renderHp : entry.maxHp;
out.push({
...entry,
x: entry.renderX,
y: entry.renderY,
angle: entry.renderAngle,
autoTurretAngle: entry.renderAutoTurretAngle,
radius: entry.renderRadius,
hp: resolvedOutHp,
alphaRatio: entry.renderAlphaRatio
});
}
return out;
}
function setConnectingOverlay(show) {
if (!connectingOverlayEl) return;
if (show) connectingOverlayEl.classList.add('visible');
else connectingOverlayEl.classList.remove('visible');
}
function isOnlineMatchActive() {
const modeId = GAME_MODES[currentModeIndex]?.id;
return (modeId === 'ffa' || modeId === '2tdm' || modeId === 'sandbox' || isCustomRoomMode()) && Boolean(ONLINE_SERVER_URL);
}
function isOnlineFfaActive() {
const modeId = GAME_MODES[currentModeIndex]?.id;
return (modeId === 'ffa' || modeId === '2tdm' || modeId === 'sandbox') && Boolean(ONLINE_SERVER_URL);
}
let selfTargetPos = { x: null, y: null, hp: null, maxHp: null };
function syncClientFromServerState(data) {
onlineSelfId = data.selfId;
if (data.self) {
selfTargetPos.x = data.self.x;
selfTargetPos.y = data.self.y;
selfTargetPos.hp = data.self.hp;
selfTargetPos.maxHp = data.self.maxHp;
if (Math.hypot(data.self.x - player.x, data.self.y - player.y) > 260) {
player.x = data.self.x;
player.y = data.self.y;
}
if (typeof data.self.alive === 'boolean') player.alive = data.self.alive;
if (typeof data.self.color === 'string' && data.self.color) player.color = data.self.color;
player.chatMessages = Array.isArray(data.self.chatMessages) ? data.self.chatMessages : [];
player.hp = data.self.hp;
player.maxHp = data.self.maxHp;
if (typeof data.self.radius === 'number' && data.self.radius > 0) {
selfTargetPos.radius = data.self.radius;
player.radius = data.self.radius;
smoothBodyRadius = data.self.radius;
smoothGunScale = data.self.radius / 26;
}
if (typeof data.self.autoTurretAngle === 'number') {
player.autoTurretAngle = lerpAngleShortest(player.autoTurretAngle || 0, data.self.autoTurretAngle, 0.45);
}
if (data.self.barrelState && typeof data.self.barrelState === 'object') {
const bs = data.self.barrelState;
const snapOrBlend = (cur, target, k = 0.55) => {
if (typeof target !== 'number' || Number.isNaN(target)) return cur;
const next = cur + (target - cur) * k;
return Math.abs(target - next) < 0.01 ? target : next;
};
player.recoilOffset = snapOrBlend(player.recoilOffset, bs.recoilOffset, 0.55);
player.recoilVel = snapOrBlend(player.recoilVel, bs.recoilVel, 0.55);
if (typeof bs.autoTurretRecoil === 'number') {
player.autoTurretRecoil = snapOrBlend(player.autoTurretRecoil, bs.autoTurretRecoil, 0.55);
}
if (typeof bs.droneRecoilA === 'number') {
player.droneRecoilA = snapOrBlend(player.droneRecoilA || 0, bs.droneRecoilA, 0.55);
}
if (typeof bs.droneRecoilB === 'number') {
player.droneRecoilB = snapOrBlend(player.droneRecoilB || 0, bs.droneRecoilB, 0.55);
}
twinRecoilTop = snapOrBlend(twinRecoilTop, bs.twinRecoilTop, 0.55);
twinRecoilTopVel = snapOrBlend(twinRecoilTopVel, bs.twinRecoilTopVel, 0.55);
twinRecoilBot = snapOrBlend(twinRecoilBot, bs.twinRecoilBot, 0.55);
twinRecoilBotVel = snapOrBlend(twinRecoilBotVel, bs.twinRecoilBotVel, 0.55);
flankRecoilBack = snapOrBlend(flankRecoilBack, bs.flankRecoilBack, 0.55);
flankRecoilBackVel = snapOrBlend(flankRecoilBackVel, bs.flankRecoilBackVel, 0.55);
twinFlankRecoilBackTop = snapOrBlend(twinFlankRecoilBackTop, bs.twinFlankRecoilBackTop, 0.55);
twinFlankRecoilBackTopVel = snapOrBlend(twinFlankRecoilBackTopVel, bs.twinFlankRecoilBackTopVel, 0.55);
twinFlankRecoilBackBot = snapOrBlend(twinFlankRecoilBackBot, bs.twinFlankRecoilBackBot, 0.55);
twinFlankRecoilBackBotVel = snapOrBlend(twinFlankRecoilBackBotVel, bs.twinFlankRecoilBackBotVel, 0.55);
jetBackRecoilTop = snapOrBlend(jetBackRecoilTop, bs.jetBackRecoilTop, 0.55);
jetBackRecoilTopVel = snapOrBlend(jetBackRecoilTopVel, bs.jetBackRecoilTopVel, 0.55);
jetBackRecoilBot = snapOrBlend(jetBackRecoilBot, bs.jetBackRecoilBot, 0.55);
jetBackRecoilBotVel = snapOrBlend(jetBackRecoilBotVel, bs.jetBackRecoilBotVel, 0.55);
repeaterSubRecoil = snapOrBlend(repeaterSubRecoil, bs.repeaterSubRecoil, 0.55);
repeaterSubRecoilVel = snapOrBlend(repeaterSubRecoilVel, bs.repeaterSubRecoilVel, 0.55);
starStraightRecoil = snapOrBlend(starStraightRecoil, bs.starStraightRecoil, 0.55);
starStraightRecoilVel = snapOrBlend(starStraightRecoilVel, bs.starStraightRecoilVel, 0.55);
starDiagRecoil = snapOrBlend(starDiagRecoil, bs.starDiagRecoil, 0.55);
starDiagRecoilVel = snapOrBlend(starDiagRecoilVel, bs.starDiagRecoilVel, 0.55);
if (Array.isArray(bs.triadRecoilTop)) {
for (let t = 0; t < 3; t++) {
triadRecoilTop[t] = snapOrBlend(triadRecoilTop[t], bs.triadRecoilTop[t], 0.55);
triadRecoilTopVel[t] = snapOrBlend(triadRecoilTopVel[t], bs.triadRecoilTopVel[t], 0.55);
triadRecoilBot[t] = snapOrBlend(triadRecoilBot[t], bs.triadRecoilBot[t], 0.55);
triadRecoilBotVel[t] = snapOrBlend(triadRecoilBotVel[t], bs.triadRecoilBotVel[t], 0.55);
}
}
if (Array.isArray(bs.rocketRearRecoil)) {
for (let r = 0; r < 4; r++) {
rocketRearRecoil[r] = snapOrBlend(rocketRearRecoil[r], bs.rocketRearRecoil[r], 0.55);
rocketRearRecoilVel[r] = snapOrBlend(rocketRearRecoilVel[r], bs.rocketRearRecoilVel[r], 0.55);
wingRearRecoil[r] = snapOrBlend(wingRearRecoil[r], bs.wingRearRecoil[r], 0.55);
wingRearRecoilVel[r] = snapOrBlend(wingRearRecoilVel[r], bs.wingRearRecoilVel[r], 0.55);
}
}
if (Array.isArray(bs.trioRecoils) && bs.trioRecoils.length === 3) {
for (let i = 0; i < 3; i++) {
trioRecoils[i] = snapOrBlend(trioRecoils[i], bs.trioRecoils[i], 0.55);
if (bs.trioRecoilVels && bs.trioRecoilVels.length === 3) {
trioRecoilVels[i] = snapOrBlend(trioRecoilVels[i], bs.trioRecoilVels[i], 0.55);
}
}
}
if (Array.isArray(bs.auto3Recoils) && bs.auto3Recoils.length === 3) {
for (let i = 0; i < 3; i++) {
player.auto3Recoils[i] = snapOrBlend(player.auto3Recoils[i], bs.auto3Recoils[i], 0.55);
if (bs.auto3RecoilVels && bs.auto3RecoilVels.length === 3) {
player.auto3RecoilVels[i] = snapOrBlend(player.auto3RecoilVels[i], bs.auto3RecoilVels[i], 0.55);
}
}
}
if (Array.isArray(bs.heavy3Recoils) && bs.heavy3Recoils.length === 3) {
for (let i = 0; i < 3; i++) {
player.heavy3Recoils[i] = snapOrBlend(player.heavy3Recoils[i], bs.heavy3Recoils[i], 0.55);
if (bs.heavy3RecoilVels && bs.heavy3RecoilVels.length === 3) {
player.heavy3RecoilVels[i] = snapOrBlend(player.heavy3RecoilVels[i], bs.heavy3RecoilVels[i], 0.55);
}
}
}
if (Array.isArray(bs.auto5Recoils) && bs.auto5Recoils.length === 5) {
for (let i = 0; i < 5; i++) {
player.auto5Recoils[i] = snapOrBlend(player.auto5Recoils[i], bs.auto5Recoils[i], 0.55);
if (bs.auto5RecoilVels && bs.auto5RecoilVels.length === 5) {
player.auto5RecoilVels[i] = snapOrBlend(player.auto5RecoilVels[i], bs.auto5RecoilVels[i], 0.55);
}
}
}
if (Array.isArray(bs.rearAutoRecoils) && bs.rearAutoRecoils.length === 2) {
if (!Array.isArray(player.rearAutoRecoils) || player.rearAutoRecoils.length !== 2) player.rearAutoRecoils = [0, 0];
if (!Array.isArray(player.rearAutoRecoilVels) || player.rearAutoRecoilVels.length !== 2) player.rearAutoRecoilVels = [0, 0];
for (let i = 0; i < 2; i++) {
player.rearAutoRecoils[i] = snapOrBlend(player.rearAutoRecoils[i], bs.rearAutoRecoils[i], 0.55);
if (bs.rearAutoRecoilVels && bs.rearAutoRecoilVels.length === 2) {
player.rearAutoRecoilVels[i] = snapOrBlend(player.rearAutoRecoilVels[i], bs.rearAutoRecoilVels[i], 0.55);
}
}
}
} else if (typeof data.self.recoil === 'number') {
player.recoilOffset += (Math.min(13, data.self.recoil) - player.recoilOffset) * 0.55;
}
if (Array.isArray(data.self.auto3Angles) && data.self.auto3Angles.length === 3) {
for (let i = 0; i < 3; i++) {
player.auto3Angles[i] = lerpAngleShortest(player.auto3Angles[i], data.self.auto3Angles[i], 0.45);
}
}
if (Array.isArray(data.self.heavy3Angles) && data.self.heavy3Angles.length === 3) {
for (let i = 0; i < 3; i++) {
player.heavy3Angles[i] = lerpAngleShortest(player.heavy3Angles[i], data.self.heavy3Angles[i], 0.45);
}
}
if (Array.isArray(data.self.auto5Angles) && data.self.auto5Angles.length === 5) {
for (let i = 0; i < 5; i++) {
player.auto5Angles[i] = lerpAngleShortest(player.auto5Angles[i], data.self.auto5Angles[i], 0.45);
}
}
if (Array.isArray(data.self.rearAutoAngles) && data.self.rearAutoAngles.length === 2) {
if (!Array.isArray(player.rearAutoAngles) || player.rearAutoAngles.length !== 2) player.rearAutoAngles = [2.45, -2.45];
for (let i = 0; i < 2; i++) {
player.rearAutoAngles[i] = lerpAngleShortest(player.rearAutoAngles[i], data.self.rearAutoAngles[i], 0.45);
}
}
score = data.self.score;
checkLevelUpPoints();
updateTankScale();
if (typeof data.self.tankClass === 'string' && data.self.tankClass) {
selectedTankClass = data.self.tankClass;
}
if (typeof data.self.upgradePoints === 'number') {
upgradePoints = data.self.upgradePoints;
}
if (data.self.stats) {
for (const k of Object.keys(data.self.stats)) {
if (Object.prototype.hasOwnProperty.call(statLevels, k)) {
statLevels[k] = data.self.stats[k];
}
}
}
}
const rawPlayers = Array.isArray(data.players) ? data.players : [];
const rawBots = Array.isArray(data.bots) ? data.bots : [];
const rawShapes = Array.isArray(data.shapes) ? data.shapes.map(item => {
if (Array.isArray(item)) {
const sides = item[3];
const is3d = Boolean(item[8]);
const shapeMeta = SHAPE_TYPES.find(t => t.sides === sides);
return {
id: item[0],
x: item[1],
y: item[2],
sides,
radius: item[4],
hp: item[5],
maxHp: item[6],
angle: item[7],
is3d,
shiny: is3d,
color: shapeMeta ? shapeMeta.color : '#ffe869'
};
}
return item;
}) : [];
const rawBullets = Array.isArray(data.bullets) ? data.bullets.map(item => {
if (Array.isArray(item)) {
return {
id: item[0],
x: item[1],
y: item[2],
radius: item[3],
ownerId: item[4],
team: item[5] || 0,
life: typeof item[6] === 'number' ? item[6] : 35,
maxLife: typeof item[7] === 'number' && item[7] > 0 ? item[7] : 35,
isDrone: Boolean(item[8])
};
}
return item;
}) : [];
upsertInterpolatedEntities(interpMaps.players, rawPlayers, { snapDist: 260 });
upsertInterpolatedEntities(interpMaps.bots, rawBots, { snapDist: 260 });
upsertInterpolatedEntities(interpMaps.shapes, rawShapes, { snapDist: 280 });
upsertInterpolatedEntities(interpMaps.bullets, rawBullets, { snapDist: 160 });
if (typeof data.worldSize === 'number' && Number.isFinite(data.worldSize) && data.worldSize > 0) {
targetOnlineWorldSize = data.worldSize;
if (typeof onlineWorldSize !== 'number' || !Number.isFinite(onlineWorldSize) || onlineWorldSize <= 0) {
onlineWorldSize = data.worldSize;
}
}
if (typeof data.serverObjCount === 'number' && Number.isFinite(data.serverObjCount)) {
lastServerObjCount = data.serverObjCount;
}
if (typeof data.serverTickMs === 'number' && Number.isFinite(data.serverTickMs)) {
lastServerTickMs = data.serverTickMs;
}
if (onlinePlayers.length === 0) onlinePlayers = rawPlayers;
if (onlineBots.length === 0) onlineBots = rawBots;
if (onlineShapes.length === 0) onlineShapes = rawShapes;
if (onlineBullets.length === 0) onlineBullets = rawBullets;
}
function stepOnlineInterpolation(dtSec) {
const onlineLive = (inMenu || isOnlineMatchActive()) && onlineConnected;
if (!onlineLive) return;
if (typeof targetOnlineWorldSize === 'number' && Number.isFinite(targetOnlineWorldSize) && targetOnlineWorldSize > 0) {
if (typeof onlineWorldSize !== 'number' || !Number.isFinite(onlineWorldSize) || onlineWorldSize <= 0) {
onlineWorldSize = targetOnlineWorldSize;
} else {
const wsAlpha = 1 - Math.exp(-dtSec * 11);
onlineWorldSize = lerpScalar(onlineWorldSize, targetOnlineWorldSize, wsAlpha, 0.05);
}
}
if (typeof selfTargetPos.x === 'number' && typeof selfTargetPos.y === 'number') {
const interpAlpha = 1 - Math.exp(-dtSec * 10);
player.x = lerpScalar(player.x, selfTargetPos.x, interpAlpha, 0.03);
player.y = lerpScalar(player.y, selfTargetPos.y, interpAlpha, 0.03);
}
if (typeof selfTargetPos.hp === 'number') {
const hpAlpha = 1 - Math.exp(-dtSec * 14);
player.displayHp = lerpScalar(player.displayHp, selfTargetPos.hp, hpAlpha, 0.05);
}
onlinePlayers = stepInterpolatedEntities(interpMaps.players, dtSec, 8.5, 8.5, 8.5);
onlineBots = stepInterpolatedEntities(interpMaps.bots, dtSec, 8.5, 8.5, 8.5);
onlineShapes = stepInterpolatedEntities(interpMaps.shapes, dtSec, 8.5, 8.5, 8.5);
onlineBullets = stepInterpolatedEntities(interpMaps.bullets, dtSec, 8.5, 8.5, 8.5);
}
let spectatorReconnectTimer = null;
function connectSpectatorSocket() {
if (!ONLINE_SERVER_URL) return;
if (onlineSocket && (onlineSocket.readyState === WebSocket.OPEN || onlineSocket.readyState === WebSocket.CONNECTING)) {
return;
}
if (spectatorReconnectTimer) {
clearTimeout(spectatorReconnectTimer);
spectatorReconnectTimer = null;
}
const ws = new WebSocket(ONLINE_SERVER_URL);
const _origWsSend = ws.send.bind(ws);
ws.send = function(data) {
    recordNetBytesOut(data);
    return _origWsSend(data);
};
onlineSocket = ws;
ws.addEventListener('open', () => {
if (onlineSocket !== ws) return;
onlineConnected = true;
if (!inMenu && isOnlineMatchActive()) {
const modeId = GAME_MODES[currentModeIndex]?.id || 'ffa';
sendJoinPayload(ws, playerNickname || 'Tank', modeId);
}
});
ws.addEventListener('message', (ev) => {
if (onlineSocket !== ws) return;
recordNetBytesIn(ev.data);
let data;
try { data = JSON.parse(ev.data); } catch { return; }
if (!data || !data.type) return;
if (data.type === 'welcome') {
onlineSelfId = data.id;
onlineConnected = true;
if (typeof data.worldSize === 'number' && Number.isFinite(data.worldSize) && data.worldSize > 0) {
onlineWorldSize = data.worldSize;
targetOnlineWorldSize = data.worldSize;
}
if (!inMenu && isOnlineMatchActive()) {
const modeId = GAME_MODES[currentModeIndex]?.id || 'ffa';
sendJoinPayload(ws, playerNickname || 'Tank', modeId);
}
} else if (data.type === 'rooms_list') {
customRoomState.rooms = Array.isArray(data.rooms) ? data.rooms : [];
if (typeof data.maxRooms === 'number') {
customRoomState.maxRooms = data.maxRooms;
}
renderCustomRoomsList();
} else if (data.type === 'custom_error') {
const errMsg = data.message || 'Custom room error';
if (passwordPromptModal && passwordPromptModal.classList.contains('open')) {
if (passwordPromptError) passwordPromptError.textContent = errMsg;
} else if (createRoomForm && createRoomForm.classList.contains('open')) {
if (createRoomError) createRoomError.textContent = errMsg;
} else if (customRoomState.settingsOpen) {
if (roomSettingsError) roomSettingsError.textContent = errMsg;
} else if (roomsListError) {
roomsListError.textContent = errMsg;
}
} else if (data.type === 'state') {
if (localSandboxActive && !inMenu && !isCustomRoomMode()) {
return;
}
onlineConnected = true;
const prevRoomId = customRoomState.roomId;
const srcMeta = data.self || data;
const isSelfAlive = Boolean(data.self && data.self.alive === true && (typeof data.self.hp !== 'number' || data.self.hp > 0));
const isSelfDead = Boolean(data.self && (data.self.alive === false || data.self.hp <= 0));
const rawNextRoomId = (typeof srcMeta.roomId === 'string' && srcMeta.roomId)
? srcMeta.roomId
: (typeof data.roomId === 'string' && data.roomId ? data.roomId : null);
const nextRoomId = isSelfDead ? null : rawNextRoomId;
if (nextRoomId && nextRoomId.startsWith('custom_') && isSelfAlive) {
localSandboxActive = false;
if (typeof data.worldSize === 'number' && Number.isFinite(data.worldSize) && data.worldSize > 0) {
onlineWorldSize = data.worldSize;
targetOnlineWorldSize = data.worldSize;
}
customRoomState.roomId = nextRoomId;
customRoomState.isRoomOwner = Boolean(srcMeta.isRoomOwner ?? data.isRoomOwner);
if (typeof (srcMeta.roomMaxPlayers ?? data.roomMaxPlayers) === 'number') {
customRoomState.roomMaxPlayers = srcMeta.roomMaxPlayers ?? data.roomMaxPlayers;
}
if (typeof (srcMeta.roomPassword ?? data.roomPassword) === 'string') {
customRoomState.roomPassword = srcMeta.roomPassword ?? data.roomPassword;
}
syncRoomSettingsInputsFromState();
if (!customRoomState.active || prevRoomId !== nextRoomId || inMenu) {
enterCustomRoomSession();
}
} else if (nextRoomId && nextRoomId.startsWith('sandbox_')) {
customRoomState.active = false;
customRoomState.roomId = null;
customRoomState.isRoomOwner = false;
closeRoomSettingsPopover();
const sandboxIdx = GAME_MODES.findIndex(m => m.id === 'sandbox');
if (sandboxIdx !== -1 && currentModeIndex !== sandboxIdx) {
currentModeIndex = sandboxIdx;
if (typeof updateModeUI === 'function') updateModeUI();
}
if (typeof data.worldSize === 'number' && Number.isFinite(data.worldSize) && data.worldSize > 0) {
onlineWorldSize = data.worldSize;
targetOnlineWorldSize = data.worldSize;
}
} else {
customRoomState.roomId = null;
customRoomState.isRoomOwner = false;
customRoomState.active = false;
closeRoomSettingsPopover();
}
if (inMenu && data.self && Number(data.self.respawnLevel) > 1) {
setRespawnHintLevel(data.self.respawnLevel);
}
if (!inMenu && isOnlineMatchActive() && isSelfAlive) {
onlineWaitingState = false;
setConnectingOverlay(false);
}
if (!inMenu && isSelfDead) {
setRespawnHintLevel(data.respawnLevel);
player.hp = 0;
player.displayHp = 0;
selfTargetPos.hp = 0;
isGameOver = true;
menuTriggeredOnDeath = false;
initSpectatorCameraPosition();
openMainMenu();
return;
}
syncClientFromServerState(data);
} else if (data.type === 'shape_3d_spawn') {
const label = data.label || '3D фигура';
const xpVal = Number(data.xp || 0);
pushToast(xpVal > 0 ? `🎲 Появилась ${label} (${xpVal.toLocaleString('ru-RU')} XP)!` : `🎲 Появилась ${label}!`);
} else if (data.type === 'cube_penta3d_spawn') {
const xpVal = Number(data.xp || 755000);
pushToast(`🎲 Из 3D Куба выпал легендарный 3D Пятиугольник (${xpVal.toLocaleString('ru-RU')} XP)!`);
} else if (data.type === 'dev_auth') {
isDevAuthenticated = Boolean(data.ok);
if (!isDevAuthenticated) {
godModeEnabled = false;
if (typeof data.cleanNick === 'string') {
playerNickname = data.cleanNick.slice(0, 18);
localStorage.setItem('tflanks_nick', playerNickname);
if (nickInput) nickInput.value = playerNickname;
}
pushToast('❌ Неверный пароль [DEV] — тег снят');
} else {
pushToast('🛠️ Доступ разработчика подтверждён');
}
updateDevHudPanelVisibility();
} else if (data.type === 'chat_warn') {
triggerChatWarnBanner(data.message);
} else if (data.type === 'dead') {
setRespawnHintLevel(data.respawnLevel);
if (!inMenu) {
player.hp = 0;
player.displayHp = 0;
selfTargetPos.hp = 0;
isGameOver = true;
menuTriggeredOnDeath = false;
}
}
});
ws.addEventListener('close', () => {
onlineConnected = false;
if (!inMenu && isOnlineMatchActive()) {
onlineWaitingState = true;
setConnectingOverlay(true);
}
if (!spectatorReconnectTimer) {
spectatorReconnectTimer = setTimeout(() => {
spectatorReconnectTimer = null;
if (inMenu || isOnlineMatchActive()) {
connectSpectatorSocket();
}
}, 1500);
}
});
ws.addEventListener('error', () => {
onlineConnected = false;
if (!inMenu && isOnlineMatchActive()) {
onlineWaitingState = true;
setConnectingOverlay(true);
}
});
}
function sendJoinPayload(ws, nick, modeId) {
if (!ws || ws.readyState !== WebSocket.OPEN) return;
const devCodeVal = devCodeInput ? devCodeInput.value : '';
ws.send(JSON.stringify({ type: 'join', nick: nick || 'Tank', mode: modeId, devCode: devCodeVal }));
}
function refreshHudOnJoin() {
checkLevelUpPoints();
updateTankScale();
smoothProgress = getLevelState(score).targetProgress;
}
function connectOnlineFfa(nick) {
if (!ONLINE_SERVER_URL) return;
exitLocalSandboxState();
selfTargetPos = { x: null, y: null, hp: null, maxHp: null };
const modeId = GAME_MODES[currentModeIndex]?.id || 'ffa';
const joinNick = nick || 'Tank';
if (onlineSocket && onlineSocket.readyState === WebSocket.OPEN) {
onlineConnected = true;
inMenu = false;
isGameOver = false;
player.alive = true;
if (menuOverlay) menuOverlay.classList.add('hidden');
updateCustomGamesButtonVisibility();
onlineWaitingState = false;
setConnectingOverlay(false);
sendJoinPayload(onlineSocket, joinNick, modeId);
refreshHudOnJoin();
return;
}
if (onlineSocket && onlineSocket.readyState === WebSocket.CONNECTING) {
const pendingWs = onlineSocket;
inMenu = false;
isGameOver = false;
player.alive = true;
if (menuOverlay) menuOverlay.classList.add('hidden');
updateCustomGamesButtonVisibility();
onlineWaitingState = true;
setConnectingOverlay(true);
pendingWs.addEventListener('open', () => {
if (onlineSocket !== pendingWs || pendingWs.readyState !== WebSocket.OPEN) return;
onlineConnected = true;
if (!inMenu && isOnlineMatchActive()) {
sendJoinPayload(pendingWs, joinNick, modeId);
refreshHudOnJoin();
onlineWaitingState = false;
setConnectingOverlay(false);
}
}, { once: true });
return;
}
clearInterpolationBuffers();
onlineConnected = false;
inMenu = false;
isGameOver = false;
player.alive = true;
if (menuOverlay) menuOverlay.classList.add('hidden');
onlineWaitingState = true;
setConnectingOverlay(true);
connectSpectatorSocket();
}
let lastSentInputState = { moveX: 0, moveY: 0, angle: 0, shooting: false, autoPassive: false, repel: false, aimX: 0, aimY: 0 };
function sendOnlineInput(moveX, moveY, angle, shooting) {
if (!onlineConnected || !onlineSocket || onlineSocket.readyState !== 1) return;
const repel = Boolean(rightMouseDown || keys['ShiftLeft']);
const camZoom = (typeof getAntiCheatCamZoom === 'function') ? (getAntiCheatCamZoom() || 1) : 1;
let aimWorldX;
let aimWorldY;
if (typeof lastMouseX === 'number' && typeof lastMouseY === 'number' && !joysticks.aim.active) {
aimWorldX = player.x + (lastMouseX - width / 2) / camZoom;
aimWorldY = player.y + (lastMouseY - height / 2) / camZoom;
} else {
aimWorldX = player.x + Math.cos(angle) * 280;
aimWorldY = player.y + Math.sin(angle) * 280;
}
const aimX = Math.round(aimWorldX);
const aimY = Math.round(aimWorldY);
const now = performance.now();
let angleDiff = Math.abs(angle - lastSentInputState.angle);
if (angleDiff > Math.PI) angleDiff = Math.PI * 2 - angleDiff;
const buttonsChanged = (
moveX !== lastSentInputState.moveX ||
moveY !== lastSentInputState.moveY ||
shooting !== lastSentInputState.shooting ||
autoPassiveMode !== lastSentInputState.autoPassive ||
repel !== lastSentInputState.repel ||
Math.abs(aimX - lastSentInputState.aimX) > 12 ||
Math.abs(aimY - lastSentInputState.aimY) > 12
);
const angleChanged = angleDiff > 0.065;
if (!buttonsChanged && !angleChanged && (now - lastInputSendTime < 90)) return;
lastInputSendTime = now;
lastSentInputState.moveX = moveX;
lastSentInputState.moveY = moveY;
lastSentInputState.angle = angle;
lastSentInputState.shooting = shooting;
lastSentInputState.autoPassive = autoPassiveMode;
lastSentInputState.repel = repel;
lastSentInputState.aimX = aimX;
lastSentInputState.aimY = aimY;
onlineSocket.send(JSON.stringify({
type: 'input',
moveX,
moveY,
angle,
shooting,
aimX,
aimY,
repel,
autoPassive: autoPassiveMode
}));
}
function startGameFromMenu(skipDevModal = false) {
const rawNick = (nickInput ? nickInput.value : playerNickname) || '';
if (!skipDevModal && /\[dev\]/i.test(rawNick) && !devModalConfirmedForThisLaunch) {
if (devAuthModal) {
devAuthModal.classList.add('open');
devAuthModal.style.display = 'flex';
}
if (devCodeInput) {
setTimeout(() => devCodeInput.focus(), 10);
}
return;
}
setRespawnHintLevel(null);
const prevCamX = spectatorCam.x;
const prevCamY = spectatorCam.y;
const prevCamZoom = spectatorCam.zoom;
playerNickname = nickInput.value.trim().slice(0, 18);
localStorage.setItem('tflanks_nick', playerNickname);
autofireEnabled = false;
autospinEnabled = false;
autoPassiveMode = false;
toasts.length = 0;
selfTargetPos = { x: null, y: null, hp: null, maxHp: null };
const isLocalSandboxStart = !isOnlineMatchActive() && !isCustomRoomMode() && GAME_MODES[currentModeIndex]?.id === 'sandbox';
if (isLocalSandboxStart) {
localSandboxActive = true;
customRoomState.active = false;
customRoomState.roomId = null;
customRoomState.isRoomOwner = false;
onlineWorldSize = 1350;
targetOnlineWorldSize = 1350;
clearInterpolationBuffers();
shapes.length = 0;
for (let i = 0; i < 12; i++) spawnShape();
bullets.length = 0;
botBullets.length = 0;
delayedTankShots.length = 0;
resetPlayer();
const safeCenter = 1350 / 2;
const offsetX = (Math.random() * 2 - 1) * 80;
const offsetY = (Math.random() * 2 - 1) * 80;
player.x = Math.max(200, Math.min(1350 - 200, safeCenter + offsetX));
player.y = Math.max(200, Math.min(1350 - 200, safeCenter + offsetY));
player.vx = 0;
player.vy = 0;
player.recoilVx = 0;
player.recoilVy = 0;
spectatorCam.x = player.x;
spectatorCam.y = player.y;
} else if (!isOnlineMatchActive()) {
localSandboxActive = false;
clearInterpolationBuffers();
rebuildWorldShapes();
resetLeaderboardBots();
resetPlayer();
} else {
exitLocalSandboxState();
resetPlayer();
}
// Плавный переход камеры из режима наблюдателя на танк игрока
spectatorCam.targetId = null;
spectatorCam.transitionTimer = 0;
spectatorCam.arcInitialized = false;
if (!isLocalSandboxStart) {
spectatorCam.x = prevCamX;
spectatorCam.y = prevCamY;
}
spectatorCam.zoom = prevCamZoom;
spectatorCam.handoverBlend = 0;
inMenu = false;
isGameOver = false;
player.alive = true;
player.hp = player.maxHp || 100;
if (menuOverlay) menuOverlay.classList.add('hidden');
if (isOnlineMatchActive()) {
connectOnlineFfa(playerNickname);
} else {
updateCustomGamesButtonVisibility();
onlineWaitingState = false;
setConnectingOverlay(false);
refreshHudOnJoin();
if (isSandboxOrCustomRoom()) {
pushTopNotification('Press N to level up.');
}
}
devModalConfirmedForThisLaunch = false;
}
function openMainMenu() {
if (inMenu) return;
exitLocalSandboxState();
inMenu = true;
onlineWaitingState = false;
setConnectingOverlay(false);
autofireEnabled = false;
autospinEnabled = false;
autoPassiveMode = false;
joysticks.move.active = false;
joysticks.aim.active = false;
mouseDown = false;
spectatorCam.handoverBlend = 0;
spectatorCam.targetId = null;
spectatorCam.transitionTimer = 0;
spectatorCam.arcInitialized = false;
sandboxPickerOpen = false;
menuOverlay.classList.remove('hidden');
updateCustomGamesButtonVisibility();
syncClassPickerDom(performance.now());
connectSpectatorSocket();
}
bindReliableTap(playBtn, startGameFromMenu);
bindReliableTap(changelogTabBtn, () => switchRightTab('changelog'));
bindReliableTap(keybindsTabBtn, () => switchRightTab('keybinds'));
nickInput.addEventListener('keydown', (e) => {
if (e.key === 'Enter') {
startGameFromMenu();
}
});
// --- УТИЛИТЫ ДЛЯ ЦВЕТА И ГЕОМЕТРИИ ---
function parseHex(hex) {
const clean = hex.replace('#', '');
const num = parseInt(clean, 16);
return {
r: (num >> 16) & 0xff,
g: (num >> 8) & 0xff,
b: num & 0xff
};
}
function toHex(r, g, b) {
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
return '#' + ((1 << 24) + (clamp(r) << 16) + (clamp(g) << 8) + clamp(b)).toString(16).slice(1);
}
function darkenColor(hex, percent) {
const { r, g, b } = parseHex(hex);
const amt = Math.round(2.55 * percent);
return toHex(r - amt, g - amt, b - amt);
}
function blendHexColor(baseHex, targetHex, t) {
const clampedT = Math.max(0, Math.min(1, t));
const a = parseHex(baseHex);
const b = parseHex(targetHex);
return toHex(
a.r + (b.r - a.r) * clampedT,
a.g + (b.g - a.g) * clampedT,
a.b + (b.b - a.b) * clampedT
);
}
function randInt(min, max) {
return Math.floor(Math.random() * (max - min + 1)) + min;
}
function formatNumber(val) {
return Math.floor(val).toLocaleString('ru-RU').replace(/ /g, ' ');
}
function drawRoundedPolygon(ctx, x, y, radius, sides, angle, cornerRadius, fillColor, strokeWidth = 5) {
ctx.save();
ctx.translate(x, y);
ctx.rotate(angle);
const points = [];
for (let i = 0; i < sides; i++) {
const a = (i * 2 * Math.PI) / sides;
points.push({
x: Math.cos(a) * radius,
y: Math.sin(a) * radius
});
}
ctx.beginPath();
for (let i = 0; i < sides; i++) {
const p1 = points[i];
const p2 = points[(i + 1) % sides];
const p0 = points[(i - 1 + sides) % sides];
const v1 = { x: p0.x - p1.x, y: p0.y - p1.y };
const v2 = { x: p2.x - p1.x, y: p2.y - p1.y };
const len1 = Math.hypot(v1.x, v1.y);
const len2 = Math.hypot(v2.x, v2.y);
const r = Math.min(cornerRadius, len1 / 2, len2 / 2);
const startX = p1.x + (v1.x / len1) * r;
const startY = p1.y + (v1.y / len1) * r;
const endX = p1.x + (v2.x / len2) * r;
const endY = p1.y + (v2.y / len2) * r;
if (i === 0) ctx.moveTo(startX, startY);
else ctx.lineTo(startX, startY);
ctx.arcTo(p1.x, p1.y, endX, endY, r);
}
ctx.closePath();
ctx.fillStyle = fillColor;
ctx.fill();
ctx.lineWidth = strokeWidth;
ctx.strokeStyle = darkenColor(fillColor, 28);
ctx.lineJoin = 'round';
ctx.stroke();
ctx.restore();
}
// --- 3D МНОГОГРАННИКИ (ИЗ 3d-shapes-test.html, БЕЗ shadowBlur) ---
function shadeColorPercent3D(hex, percent) {
const { r, g, b } = parseHex(hex);
const factor = Math.max(0, Math.min(1.5, 1 + percent / 100));
return `rgb(${Math.max(0, Math.min(255, Math.round(r * factor)))}, ${Math.max(0, Math.min(255, Math.round(g * factor)))}, ${Math.max(0, Math.min(255, Math.round(b * factor)))})`;
}
function uniquePermutationsSigned3D(coords) {
const set = new Map();
const perms = [
[0, 1, 2], [0, 2, 1], [1, 0, 2],
[1, 2, 0], [2, 0, 1], [2, 1, 0]
];
for (const p of perms) {
const base = [coords[p[0]], coords[p[1]], coords[p[2]]];
const signs = [
[1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1],
[-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1]
];
for (const s of signs) {
const x = base[0] * s[0];
const y = base[1] * s[1];
const z = base[2] * s[2];
const key = `${x.toFixed(6)},${y.toFixed(6)},${z.toFixed(6)}`;
if (!set.has(key)) {
set.set(key, [x, y, z]);
}
}
}
return Array.from(set.values());
}
function buildArchimedeanFaces3D(vertices, faceSpecs) {
const faces = [];
const eps = 1e-3;
for (const spec of faceSpecs) {
const nVec = spec.normal;
const nLen = Math.hypot(nVec[0], nVec[1], nVec[2]) || 1;
const nx = nVec[0] / nLen, ny = nVec[1] / nLen, nz = nVec[2] / nLen;
const dists = vertices.map((v) => v[0] * nx + v[1] * ny + v[2] * nz);
const maxD = Math.max(...dists);
const candidates = [];
for (let i = 0; i < vertices.length; i++) {
if (Math.abs(dists[i] - maxD) < eps) candidates.push(i);
}
if (candidates.length < 3) continue;
let cx = 0, cy = 0, cz = 0;
for (const idx of candidates) {
cx += vertices[idx][0]; cy += vertices[idx][1]; cz += vertices[idx][2];
}
cx /= candidates.length; cy /= candidates.length; cz /= candidates.length;
const ref = Math.abs(nx) < 0.8 ? [1, 0, 0] : [0, 1, 0];
let ux = ref[1] * nz - ref[2] * ny;
let uy = ref[2] * nx - ref[0] * nz;
let uz = ref[0] * ny - ref[1] * nx;
const uLen = Math.hypot(ux, uy, uz) || 1;
ux /= uLen; uy /= uLen; uz /= uLen;
const vx = ny * uz - nz * uy;
const vy = nz * ux - nx * uz;
const vz = nx * uy - ny * ux;
candidates.sort((a, b) => {
const da = [vertices[a][0] - cx, vertices[a][1] - cy, vertices[a][2] - cz];
const db = [vertices[b][0] - cx, vertices[b][1] - cy, vertices[b][2] - cz];
const angA = Math.atan2(da[0] * vx + da[1] * vy + da[2] * vz, da[0] * ux + da[1] * uy + da[2] * uz);
const angB = Math.atan2(db[0] * vx + db[1] * vy + db[2] * vz, db[0] * ux + db[1] * uy + db[2] * uz);
return angA - angB;
});
faces.push({ indices: candidates, kind: spec.kind });
}
return faces;
}
function normalizeVertices3D(rawVerts, targetRadius = 1.0) {
let maxR = 0;
for (const v of rawVerts) {
const r = Math.hypot(v[0], v[1], v[2]);
if (r > maxR) maxR = r;
}
const s = targetRadius / (maxR || 1);
return rawVerts.map(([x, y, z]) => [x * s, y * s, z * s]);
}
function buildTetrahedron3D() {
const s = 1 / Math.sqrt(3);
const vertices = [[s, s, s], [-s, -s, s], [-s, s, -s], [s, -s, -s]];
const faces = [
{ indices: [0, 1, 2], kind: 'tri' },
{ indices: [0, 3, 1], kind: 'tri' },
{ indices: [0, 2, 3], kind: 'tri' },
{ indices: [1, 3, 2], kind: 'tri' }
];
return { vertices, faces };
}
function buildCube3D() {
const h = 0.72;
const vertices = [
[-h, -h, -h], [h, -h, -h], [h, h, -h], [-h, h, -h],
[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]
];
const faces = [
{ indices: [0, 1, 2, 3], kind: 'quad' },
{ indices: [5, 4, 7, 6], kind: 'quad' },
{ indices: [4, 0, 3, 7], kind: 'quad' },
{ indices: [1, 5, 6, 2], kind: 'quad' },
{ indices: [4, 5, 1, 0], kind: 'quad' },
{ indices: [3, 2, 6, 7], kind: 'quad' }
];
return { vertices, faces };
}
function buildDodecahedron3D() {
const t = (1 + Math.sqrt(5)) / 2;
const invT = 1 / t;
const raw = [
[-1, -1, -1], [-1, -1, 1], [-1, 1, -1], [-1, 1, 1],
[1, -1, -1], [1, -1, 1], [1, 1, -1], [1, 1, 1],
[0, -invT, -t], [0, -invT, t], [0, invT, -t], [0, invT, t],
[-invT, -t, 0], [-invT, t, 0], [invT, -t, 0], [invT, t, 0],
[-t, 0, -invT], [-t, 0, invT], [t, 0, -invT], [t, 0, invT]
];
const scale = 0.52;
const vertices = raw.map(([x, y, z]) => [x * scale, y * scale, z * scale]);
const idxFaces = [
[0, 8, 10, 2, 16], [0, 16, 17, 1, 12], [0, 12, 14, 4, 8],
[1, 17, 3, 11, 9], [1, 9, 5, 14, 12], [2, 10, 6, 15, 13],
[2, 13, 3, 17, 16], [3, 13, 15, 7, 11], [4, 14, 5, 19, 18],
[4, 18, 6, 10, 8], [5, 9, 11, 7, 19], [6, 18, 19, 7, 15]
];
const faces = idxFaces.map((indices) => ({ indices, kind: 'pent' }));
return { vertices, faces };
}
function buildIcosahedron3D() {
const t = (1 + Math.sqrt(5)) / 2;
const raw = [
[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
[0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
[t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]
];
const scale = 0.62;
const vertices = raw.map(([x, y, z]) => [x * scale, y * scale, z * scale]);
const idxFaces = [
[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
[1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
[3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
[4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
];
const faces = idxFaces.map((indices) => ({ indices, kind: 'tri' }));
return { vertices, faces };
}
function buildTruncatedOctahedron3D() {
const raw = uniquePermutationsSigned3D([0, 1, 2]);
const vertices = normalizeVertices3D(raw, 1.0);
const specs = [];
for (const s of [-1, 1]) {
specs.push({ normal: [s, 0, 0], kind: 'quad' });
specs.push({ normal: [0, s, 0], kind: 'quad' });
specs.push({ normal: [0, 0, s], kind: 'quad' });
}
for (const sx of [-1, 1]) {
for (const sy of [-1, 1]) {
for (const sz of [-1, 1]) specs.push({ normal: [sx, sy, sz], kind: 'hex' });
}
}
return { vertices, faces: buildArchimedeanFaces3D(vertices, specs) };
}
function buildRhombicuboctahedron3D() {
const k = 1 + Math.SQRT2;
const raw = uniquePermutationsSigned3D([1, 1, k]);
const vertices = normalizeVertices3D(raw, 1.0);
const specs = [];
for (const s of [-1, 1]) {
specs.push({ normal: [s, 0, 0], kind: 'quad' });
specs.push({ normal: [0, s, 0], kind: 'quad' });
specs.push({ normal: [0, 0, s], kind: 'quad' });
}
const diag2 = [
[1, 1, 0], [1, -1, 0], [-1, 1, 0], [-1, -1, 0],
[1, 0, 1], [1, 0, -1], [-1, 0, 1], [-1, 0, -1],
[0, 1, 1], [0, 1, -1], [0, -1, 1], [0, -1, -1]
];
for (const n of diag2) specs.push({ normal: n, kind: 'quad' });
for (const sx of [-1, 1]) {
for (const sy of [-1, 1]) {
for (const sz of [-1, 1]) specs.push({ normal: [sx, sy, sz], kind: 'tri' });
}
}
return { vertices, faces: buildArchimedeanFaces3D(vertices, specs) };
}
function buildIcosidodecahedron3D() {
const t = (1 + Math.sqrt(5)) / 2;
const raw = [
[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
[0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
[t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]
];
const scale = 0.62;
const icoVerts = raw.map(([x, y, z]) => [x * scale, y * scale, z * scale]);
const icoFaces = [
[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
[1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
[3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
[4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
];
const edgeToMid = new Map();
const vertices = [];
const vertexEdges = Array.from({ length: icoVerts.length }, () => []);
const targetRadius = 0.92;
function midIndex(a, b) {
const key = a < b ? `${a}_${b}` : `${b}_${a}`;
if (!edgeToMid.has(key)) {
const idx = vertices.length;
edgeToMid.set(key, idx);
const va = icoVerts[a], vb = icoVerts[b];
const mx = (va[0] + vb[0]) * 0.5, my = (va[1] + vb[1]) * 0.5, mz = (va[2] + vb[2]) * 0.5;
const len = Math.hypot(mx, my, mz) || 1;
vertices.push([(mx / len) * targetRadius, (my / len) * targetRadius, (mz / len) * targetRadius]);
}
return edgeToMid.get(key);
}
const faces = [];
for (const [v0, v1, v2] of icoFaces) {
const m01 = midIndex(v0, v1), m12 = midIndex(v1, v2), m20 = midIndex(v2, v0);
for (const [v, m] of [[v0, m01], [v1, m01], [v1, m12], [v2, m12], [v2, m20], [v0, m20]]) {
if (!vertexEdges[v].includes(m)) vertexEdges[v].push(m);
}
faces.push({ indices: [m01, m12, m20], kind: 'tri' });
}
for (let vIdx = 0; vIdx < icoVerts.length; vIdx++) {
const v = icoVerts[vIdx];
const mids = vertexEdges[vIdx];
const vLen = Math.hypot(v[0], v[1], v[2]) || 1;
const nx = v[0] / vLen, ny = v[1] / vLen, nz = v[2] / vLen;
const ref = Math.abs(nx) < 0.8 ? [1, 0, 0] : [0, 1, 0];
let ux = ref[1] * nz - ref[2] * ny, uy = ref[2] * nx - ref[0] * nz, uz = ref[0] * ny - ref[1] * nx;
const uLen = Math.hypot(ux, uy, uz) || 1;
ux /= uLen; uy /= uLen; uz /= uLen;
const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
let cx = 0, cy = 0, cz = 0;
for (const m of mids) { cx += vertices[m][0]; cy += vertices[m][1]; cz += vertices[m][2]; }
cx /= mids.length; cy /= mids.length; cz /= mids.length;
const ordered = [...mids].sort((a, b) => {
const da = [vertices[a][0] - cx, vertices[a][1] - cy, vertices[a][2] - cz];
const db = [vertices[b][0] - cx, vertices[b][1] - cy, vertices[b][2] - cz];
const angA = Math.atan2(da[0] * vx + da[1] * vy + da[2] * vz, da[0] * ux + da[1] * uy + da[2] * uz);
const angB = Math.atan2(db[0] * vx + db[1] * vy + db[2] * vz, db[0] * ux + db[1] * uy + db[2] * uz);
return angA - angB;
});
faces.push({ indices: ordered, kind: 'pent' });
}
return { vertices, faces };
}
function normalizeMesh3D(mesh) {
const { vertices, faces } = mesh;
for (const face of faces) {
const idx = face.indices;
if (!idx || idx.length < 3) continue;
let cx = 0, cy = 0, cz = 0;
for (const i of idx) { const v = vertices[i]; cx += v[0]; cy += v[1]; cz += v[2]; }
cx /= idx.length; cy /= idx.length; cz /= idx.length;
const v0 = vertices[idx[0]], v1 = vertices[idx[1]], v2 = vertices[idx[2]];
const ax = v1[0] - v0[0], ay = v1[1] - v0[1], az = v1[2] - v0[2];
const bx = v2[0] - v0[0], by = v2[1] - v0[1], bz = v2[2] - v0[2];
const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
if (nx * cx + ny * cy + nz * cz < 0) idx.reverse();
}
return mesh;
}
const POLY_3D_CACHE = new Map();
function getCachedPolyhedronMesh(sides) {
const s = Math.max(3, Math.min(9, Number(sides) || 4));
if (POLY_3D_CACHE.has(s)) return POLY_3D_CACHE.get(s);
let builder = buildCube3D;
if (s === 3) builder = buildTetrahedron3D;
else if (s === 4) builder = buildCube3D;
else if (s === 5) builder = buildDodecahedron3D;
else if (s === 6) builder = buildIcosahedron3D;
else if (s === 7) builder = buildTruncatedOctahedron3D;
else if (s === 8) builder = buildRhombicuboctahedron3D;
else if (s === 9) builder = buildIcosidodecahedron3D;
const mesh = normalizeMesh3D(builder());
POLY_3D_CACHE.set(s, mesh);
return mesh;
}
(function preload3DMeshesOnce() {
for (let s = 3; s <= 9; s++) getCachedPolyhedronMesh(s);
})();
const LIGHT_3D = (() => {
const lx = -0.45, ly = -0.7, lz = 0.75;
const len = Math.hypot(lx, ly, lz);
return { x: lx / len, y: ly / len, z: lz / len };
})();
function rotateVertex3D(v, rx, ry, rz) {
let [x, y, z] = v;
const cy = Math.cos(ry), sy = Math.sin(ry);
const x1 = x * cy + z * sy;
const z1 = -x * sy + z * cy;
x = x1; z = z1;
const cx = Math.cos(rx), sx = Math.sin(rx);
const y2 = y * cx - z * sx;
const z2 = y * sx + z * cx;
y = y2; z = z2;
const cz = Math.cos(rz), sz = Math.sin(rz);
const x3 = x * cz - y * sz;
const y3 = x * sz + y * cz;
return { x: x3, y: y3, z: z2 };
}
function computeFaceNormal3D(p0, p1, p2) {
const ax = p1.x - p0.x, ay = p1.y - p0.y, az = p1.z - p0.z;
const bx = p2.x - p0.x, by = p2.y - p0.y, bz = p2.z - p0.z;
const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
const len = Math.hypot(nx, ny, nz) || 1;
return { x: nx / len, y: ny / len, z: nz / len };
}
function draw3DPolyhedronShape(ctx, x, y, radius, sides, angle, fillColor, timeSec = performance.now() / 1000) {
const mesh = getCachedPolyhedronMesh(sides);
if (!mesh) return;
radius = radius * 1.12;
ctx.save();
ctx.shadowBlur = 0;
const fov = 4.6;
const rx = 0.56 + Math.sin(timeSec * 1.1 + sides) * 0.12;
const rz = Math.cos(timeSec * 0.85 + sides) * 0.08;
const ry = angle;
const rotated = mesh.vertices.map((v) => rotateVertex3D(v, rx, ry, rz));
const projected = rotated.map((v) => {
const scale = fov / (fov - v.z);
return { x: x + v.x * radius * scale, y: y + v.y * radius * scale, z: v.z };
});
const facesToDraw = [];
for (const face of mesh.faces) {
const indices = face.indices;
const normal = computeFaceNormal3D(rotated[indices[0]], rotated[indices[1]], rotated[indices[2]]);
let cx = 0, cy = 0, cz = 0;
for (const idx of indices) { cx += rotated[idx].x; cy += rotated[idx].y; cz += rotated[idx].z; }
cx /= indices.length; cy /= indices.length; cz /= indices.length;
if (normal.x * cx + normal.y * cy + normal.z * cz < 0) {
normal.x = -normal.x; normal.y = -normal.y; normal.z = -normal.z;
}
if (sides !== 9 && normal.z <= -0.05) continue;
facesToDraw.push({ indices, avgZ: cz, normal });
}
facesToDraw.sort((a, b) => a.avgZ - b.avgZ);
const edgeStroke = darkenColor(fillColor, 28);
ctx.lineJoin = 'round';
ctx.lineCap = 'round';
for (const f of facesToDraw) {
ctx.beginPath();
const first = projected[f.indices[0]];
ctx.moveTo(first.x, first.y);
for (let i = 1; i < f.indices.length; i++) {
const p = projected[f.indices[i]];
ctx.lineTo(p.x, p.y);
}
ctx.closePath();
const rawDot = f.normal.x * LIGHT_3D.x + f.normal.y * LIGHT_3D.y + f.normal.z * LIGHT_3D.z;
const dot = sides === 9 ? Math.abs(rawDot) : rawDot;
const t = Math.max(0, Math.min(1, dot * 0.5 + 0.5));
const shadePercent = -12 + t * 22;
ctx.fillStyle = shadeColorPercent3D(fillColor, shadePercent);
ctx.fill();
ctx.strokeStyle = edgeStroke;
ctx.lineWidth = 3;
ctx.stroke();
}
ctx.restore();
}

function drawHealthBar(ctx, x, y, width, height, hp, maxHp, color) {
if (hp >= maxHp - 0.1 || hp <= 0.05) return;
const ratio = Math.max(0, Math.min(1, hp / maxHp));
const r = height / 2;
const barColor = color;
ctx.save();
ctx.beginPath();
ctx.roundRect(x - width / 2, y, width, height, r);
ctx.fillStyle = 'rgba(40, 40, 40, 0.5)';
ctx.fill();
if (ratio > 0) {
ctx.beginPath();
ctx.roundRect(x - width / 2 + 1.5, y + 1.5, Math.max(height - 3, (width - 3) * ratio), height - 3, r);
ctx.fillStyle = barColor;
ctx.fill();
}
ctx.restore();
}
const WING_BACK_SPREAD_ANGLES = [-65 * Math.PI / 180, -35 * Math.PI / 180, 35 * Math.PI / 180, 65 * Math.PI / 180];
function getWingRearBarrelWorldAngles(baseFacingAngle) {
return WING_BACK_SPREAD_ANGLES.map(offset => baseFacingAngle + Math.PI + offset);
}
const TRIAD_BRANCH_ANGLES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
const DIEP_LEADER_FONT = '700 12px "Ubuntu", sans-serif';
const BOT_ROSTER_CONFIG = [
{ id: 'bot_0', name: '[bot] iajaj', style: 'strafer', preferredClass: 'twin',        baseSpeed: 1.62, aimJitter: 0.06, skill: 1.25 },
{ id: 'bot_1', name: '[bot] Vexor', style: 'rammer',  preferredClass: 'flank_guard', baseSpeed: 1.78, aimJitter: 0.12, skill: 1.20 },
{ id: 'bot_2', name: '[bot] Kiro',  style: 'rusher',  preferredClass: 'heavy',       baseSpeed: 1.62, aimJitter: 0.10, skill: 1.15 },
{ id: 'bot_3', name: '[bot] Neko',  style: 'spinner', preferredClass: 'sniper',      baseSpeed: 1.54, aimJitter: 0.05, skill: 1.18 },
{ id: 'bot_4', name: '[bot] Zorg',  style: 'rammer',  preferredClass: 'twin',        baseSpeed: 1.72, aimJitter: 0.10, skill: 1.10 },
{ id: 'bot_5', name: '[bot] Mita',  style: 'strafer', preferredClass: 'flank_guard', baseSpeed: 1.60, aimJitter: 0.09, skill: 1.12 },
{ id: 'bot_6', name: '[bot] Lex',   style: 'rusher',  preferredClass: 'tank',        baseSpeed: 1.66, aimJitter: 0.08, skill: 1.08 },
{ id: 'bot_7', name: '[bot] Rex',   style: 'spinner', preferredClass: 'tank',        baseSpeed: 1.58, aimJitter: 0.11, skill: 1.05 }
];
const botBullets = [];
function createFreshBotState(cfg, idx) {
const ws = GAME_MODES[0].worldSize;
const angleSpread = (idx / BOT_ROSTER_CONFIG.length) * Math.PI * 2;
const distFromCenter = ws * (0.14 + 0.16 * ((idx % 3) / 2));
return {
id: cfg.id,
name: cfg.name,
style: cfg.style || 'strafer',
preferredClass: cfg.preferredClass,
tankClass: 'tank',
x: Math.max(80, Math.min(ws - 80, ws / 2 + Math.cos(angleSpread) * distFromCenter)),
y: Math.max(80, Math.min(ws - 80, ws / 2 + Math.sin(angleSpread) * distFromCenter)),
vx: 0,
vy: 0,
recoilVx: 0,
recoilVy: 0,
radius: 26,
angle: angleSpread,
color: '#fc7677',
speed: cfg.baseSpeed,
aimJitter: cfg.aimJitter,
skill: cfg.skill,
hp: 100,
displayHp: 100,
maxHp: 100,
score: 180 + idx * 120,
aggroTimer: 0,
aggroTargetId: null,
orbitDir: idx % 2 === 0 ? 1 : -1,
dashCooldown: 40 + idx * 15,
reloadTimer: 10 + idx * 5,
recoilOffset: 0,
recoilVel: 0,
backRecoilOffset: 0,
backRecoilVel: 0,
sideToggle: 0,
respawnTimer: 0,
aiDecisionTimer: idx * 3,
wanderAngle: angleSpread + 0.6,
targetShapeId: null,
fillRatio: 0
};
}
const worldBots = BOT_ROSTER_CONFIG.map((cfg, idx) => createFreshBotState(cfg, idx));
function ensureWorldBotsInitialized() {
if (!Array.isArray(worldBots) || worldBots.length !== BOT_ROSTER_CONFIG.length) return;
for (let i = 0; i < BOT_ROSTER_CONFIG.length; i++) {
if (!worldBots[i]) worldBots[i] = createFreshBotState(BOT_ROSTER_CONFIG[i], i);
}
}
function resetLeaderboardBots() {
ensureWorldBotsInitialized();
}
function getBotLevel(botScore) {
return getLevelState(Math.max(0, botScore || 0)).level;
}
function syncBotStatsAndClass(bot) {
const lvl = getBotLevel(bot.score);
const effectiveBotLvl = Math.min(45, Math.max(1, lvl));
bot.radius = Math.round(26 * (1 + (effectiveBotLvl - 1) * 0.01) * 100) / 100;
const tierBonus = Math.min(28, (lvl - 1) * 1.4);
bot.maxHp = 100 + tierBonus * 2.2;
if (bot.hp > bot.maxHp) bot.hp = bot.maxHp;
if (lvl >= CLASS_UNLOCK_LEVEL) bot.tankClass = bot.preferredClass;
else bot.tankClass = 'tank';
}
function spawnBotBullet(bot, angle, speedMult, radius, life, damageMult, muzzleDist) {
const cosA = Math.cos(angle);
const sinA = Math.sin(angle);
const rangeLife = Math.max(8, Math.round(life * 0.76));
const baseSpeed = (3.1 + Math.min(1.15, (getBotLevel(bot.score) - 1) * 0.04)) * speedMult * 1.02;
const baseDmg = (11.5 + Math.min(18, (getBotLevel(bot.score) - 1) * 0.7)) * damageMult;
botBullets.push({
ownerId: bot.id,
ownerName: bot.name,
x: bot.x + cosA * muzzleDist,
y: bot.y + sinA * muzzleDist,
vx: cosA * baseSpeed + bot.vx * 0.08,
vy: sinA * baseSpeed + bot.vy * 0.08,
radius,
color: bot.color,
life: rangeLife,
maxLife: rangeLife,
damage: baseDmg,
hitCooldowns: new Map(),
piercePower: 1.5
});
}
function fireBotWeapon(bot) {
const cosA = Math.cos(bot.angle);
const sinA = Math.sin(bot.angle);
const jitter = (Math.random() - 0.5) * bot.aimJitter;
const shotAngle = bot.angle + jitter;
if (bot.tankClass === 'twin') {
const isTop = bot.sideToggle === 0;
bot.sideToggle = 1 - bot.sideToggle;
const perpX = -sinA * (isTop ? -6.25 : 6.25);
const perpY = cosA * (isTop ? -6.25 : 6.25);
const bSpd = 2.62;
const bDmg = 8.4 + Math.min(12, (getBotLevel(bot.score) - 1) * 0.45);
botBullets.push({
ownerId: bot.id,
ownerName: bot.name,
x: bot.x + cosA * 42 + perpX,
y: bot.y + sinA * 42 + perpY,
vx: cosA * bSpd,
vy: sinA * bSpd,
radius: 7.4,
color: bot.color,
life: 34,
maxLife: 34,
damage: bDmg
});
bot.recoilOffset = Math.min(10, bot.recoilOffset + 3.2);
bot.recoilVx -= cosA * 0.35;
bot.recoilVy -= sinA * 0.35;
bot.reloadTimer = 34;
} else if (bot.tankClass === 'sniper') {
spawnBotBullet(bot, shotAngle, 1.38, 8.6, 52, 1.35, 54);
bot.recoilOffset = Math.min(13, bot.recoilOffset + 4.2);
bot.recoilVx -= cosA * 0.9;
bot.recoilVy -= sinA * 0.9;
bot.reloadTimer = 68;
} else if (bot.tankClass === 'heavy') {
spawnBotBullet(bot, shotAngle, 0.96, 11.4, 37, 1.24, 44);
bot.recoilOffset = Math.min(14, bot.recoilOffset + 4.4);
bot.recoilVx -= cosA * 1.15;
bot.recoilVy -= sinA * 1.15;
bot.reloadTimer = 60;
} else if (bot.tankClass === 'flank_guard') {
const isFront = bot.sideToggle === 0;
bot.sideToggle = 1 - bot.sideToggle;
if (isFront) {
spawnBotBullet(bot, shotAngle, 1.0, 9.2, 35, 0.92, 42);
bot.recoilOffset = Math.min(12, bot.recoilOffset + 3.8);
} else {
const backA = bot.angle + Math.PI;
spawnBotBullet(bot, backA + jitter * 0.5, 0.96, 8.8, 34, 0.88, 40);
bot.backRecoilOffset = Math.min(12, bot.backRecoilOffset + 3.8);
}
bot.reloadTimer = 35;
} else {
spawnBotBullet(bot, shotAngle, 1.0, 9.6, 35, 1.0, 42);
bot.recoilOffset = Math.min(12, bot.recoilOffset + 3.5);
bot.recoilVx -= cosA * 0.7;
bot.recoilVy -= sinA * 0.7;
bot.reloadTimer = 54;
}
}
function awardBotScore(bot, pts) {
if (!bot || pts <= 0) return;
bot.score += pts;
syncBotStatsAndClass(bot);
}
function killBot(bot) {
if (!bot || bot.respawnTimer > 0) return;
bot.hp = 0;
bot.displayHp = 0;
bot.respawnTimer = 240;
}
function updateWorldBotsAndBullets() {
ensureWorldBotsInitialized();
const ffaMode = GAME_MODES[0];
const ws = getWorldSize();
for (let i = 0; i < worldBots.length; i++) {
const bot = worldBots[i];
syncBotStatsAndClass(bot);
if (bot.respawnTimer > 0) {
bot.respawnTimer--;
if (bot.respawnTimer <= 0) {
const ang = Math.random() * Math.PI * 2;
bot.x = Math.max(80, Math.min(ws - 80, ws * 0.5 + Math.cos(ang) * ws * 0.25));
bot.y = Math.max(80, Math.min(ws - 80, ws * 0.5 + Math.sin(ang) * ws * 0.25));
bot.vx = 0;
bot.vy = 0;
bot.recoilVx = 0;
bot.recoilVy = 0;
bot.hp = bot.maxHp;
bot.displayHp = bot.maxHp;
bot.score = Math.floor(bot.score * 0.25);
syncBotStatsAndClass(bot);
}
continue;
}
if (bot.aggroTimer > 0) bot.aggroTimer--;
if (bot.dashCooldown > 0) bot.dashCooldown--;
const lowHp = bot.hp < bot.maxHp * 0.35;
bot.aiDecisionTimer--;
if (bot.aiDecisionTimer <= 0) {
bot.aiDecisionTimer = 9 + ((i * 3) % 8);
if (Math.random() < 0.25) bot.orbitDir *= -1;
let bestEnemy = null;
let bestEnemyDist = 520;
if (!inMenu && !isGameOver && GAME_MODES[currentModeIndex]?.id === 'ffa') {
const dP = Math.hypot(player.x - bot.x, player.y - bot.y);
const aggroBonus = (bot.aggroTargetId === 'player' && bot.aggroTimer > 0) ? 260 : 0;
if (dP < bestEnemyDist + aggroBonus) {
bestEnemyDist = dP;
bestEnemy = { x: player.x, y: player.y, isPlayer: true, id: 'player' };
}
}
for (let k = 0; k < worldBots.length; k++) {
if (k === i) continue;
const other = worldBots[k];
if (!other || other.respawnTimer > 0) continue;
const dB = Math.hypot(other.x - bot.x, other.y - bot.y);
const aggroBonus = (bot.aggroTargetId === other.id && bot.aggroTimer > 0) ? 240 : 0;
if (dB < bestEnemyDist + aggroBonus) {
bestEnemyDist = dB;
bestEnemy = { x: other.x, y: other.y, isPlayer: false, id: other.id };
}
}
if (bestEnemy) {
bot.combatTarget = bestEnemy;
bot.targetShapeId = null;
const toEnemy = Math.atan2(bestEnemy.y - bot.y, bestEnemy.x - bot.x);
if (lowHp) {
bot.wanderAngle = toEnemy + Math.PI + bot.orbitDir * 0.45;
} else if (bot.style === 'rammer') {
bot.wanderAngle = toEnemy + Math.sin(performance.now() * 0.008 + i) * 0.18;
if (bestEnemyDist < 260 && bot.dashCooldown <= 0) {
bot.vx += Math.cos(toEnemy) * 2.4;
bot.vy += Math.sin(toEnemy) * 2.4;
bot.dashCooldown = 75;
}
} else if (bot.style === 'spinner') {
bot.wanderAngle = toEnemy + bot.orbitDir * (bestEnemyDist > 190 ? 0.65 : 1.35);
} else if (bot.style === 'rusher') {
if (bestEnemyDist > 165) {
bot.wanderAngle = toEnemy + bot.orbitDir * 0.22;
} else {
bot.wanderAngle = toEnemy + bot.orbitDir * 1.45;
}
} else {
if (bestEnemyDist > 210) {
bot.wanderAngle = toEnemy + bot.orbitDir * 0.35;
} else if (bestEnemyDist < 110) {
bot.wanderAngle = toEnemy + Math.PI - bot.orbitDir * 0.55;
} else {
bot.wanderAngle = toEnemy + bot.orbitDir * 1.25;
}
}
} else {
bot.combatTarget = null;
let bestShape = null;
let bestScore = Infinity;
const activeRenderShapes = (isOnlineMatchActive() && onlineConnected) ? onlineShapes : shapes;
for (const s of activeRenderShapes) {
if (s.dying) continue;
const d = Math.hypot(s.x - bot.x, s.y - bot.y);
if (d < 640) {
const weight = d / (1 + Math.sqrt(s.mass));
if (weight < bestScore) {
bestScore = weight;
bestShape = s;
}
}
}
if (bestShape) {
bot.targetShapeId = bestShape;
const toAngle = Math.atan2(bestShape.y - bot.y, bestShape.x - bot.x);
const dist = Math.hypot(bestShape.x - bot.x, bestShape.y - bot.y);
if (dist > 110) {
bot.wanderAngle = toAngle;
} else {
bot.wanderAngle = toAngle + bot.orbitDir * 1.35;
}
} else {
bot.targetShapeId = null;
bot.wanderAngle += (Math.random() - 0.5) * 1.45;
}
}
const margin = 110;
if (bot.x < margin) bot.wanderAngle = 0;
else if (bot.x > ws - margin) bot.wanderAngle = Math.PI;
if (bot.y < margin) bot.wanderAngle = Math.PI * 0.5;
else if (bot.y > ws - margin) bot.wanderAngle = -Math.PI * 0.5;
}
const speedMultBot = lowHp ? 1.25 : (bot.style === 'rammer' ? 1.22 : 1.05);
const moveAcc = bot.speed * 0.095 * speedMultBot;
bot.vx += Math.cos(bot.wanderAngle) * moveAcc;
bot.vy += Math.sin(bot.wanderAngle) * moveAcc;
bot.vx *= 0.915;
bot.vy *= 0.915;
bot.recoilVx *= 0.965;
bot.recoilVy *= 0.965;
bot.x += bot.vx + bot.recoilVx;
bot.y += bot.vy + bot.recoilVy;
if (bot.x < bot.radius) { bot.x = bot.radius; bot.vx = Math.abs(bot.vx) * 0.6; bot.recoilVx = Math.abs(bot.recoilVx) * 0.6; }
if (bot.x > ws - bot.radius) { bot.x = ws - bot.radius; bot.vx = -Math.abs(bot.vx) * 0.6; bot.recoilVx = -Math.abs(bot.recoilVx) * 0.6; }
if (bot.y < bot.radius) { bot.y = bot.radius; bot.vy = Math.abs(bot.vy) * 0.6; bot.recoilVy = Math.abs(bot.recoilVy) * 0.6; }
if (bot.y > ws - bot.radius) { bot.y = ws - bot.radius; bot.vy = -Math.abs(bot.vy) * 0.6; bot.recoilVy = -Math.abs(bot.recoilVy) * 0.6; }
for (let cPass = 0; cPass < 2; cPass++) {
for (let j = 0; j < shapes.length; j++) {
const s = shapes[j];
if (s.dying) continue;
const dx = bot.x - s.x;
const dy = bot.y - s.y;
const dist = Math.hypot(dx, dy);
const minDist = bot.radius + s.radius;
if (dist < minDist) {
const nx = dist > 0.0001 ? dx / dist : Math.cos(bot.angle);
const ny = dist > 0.0001 ? dy / dist : Math.sin(bot.angle);
const pen = minDist - dist;
bot.x += nx * pen * 0.7;
bot.y += ny * pen * 0.7;
s.x -= nx * pen * 0.3;
s.y -= ny * pen * 0.3;
}
}
}
let desiredAngle = bot.wanderAngle;
let wantsFire = false;
let liveEnemy = null;
let liveEnemyDist = 520;
if (!inMenu && !isGameOver && GAME_MODES[currentModeIndex]?.id === 'ffa') {
const dP = Math.hypot(player.x - bot.x, player.y - bot.y);
if (dP < liveEnemyDist) {
liveEnemyDist = dP;
liveEnemy = { x: player.x, y: player.y };
}
}
for (let k = 0; k < worldBots.length; k++) {
if (k === i) continue;
const other = worldBots[k];
if (!other || other.respawnTimer > 0) continue;
const dB = Math.hypot(other.x - bot.x, other.y - bot.y);
if (dB < liveEnemyDist) {
liveEnemyDist = dB;
liveEnemy = { x: other.x, y: other.y };
}
}
if (liveEnemy) {
desiredAngle = Math.atan2(liveEnemy.y - bot.y, liveEnemy.x - bot.x);
wantsFire = (!lowHp || bot.aggroTimer > 0) && liveEnemyDist < 360;
} else if (bot.targetShapeId && !bot.targetShapeId.dying) {
const distToShape = Math.hypot(bot.targetShapeId.x - bot.x, bot.targetShapeId.y - bot.y);
if (distToShape < 420) {
desiredAngle = Math.atan2(bot.targetShapeId.y - bot.y, bot.targetShapeId.x - bot.x);
wantsFire = distToShape < 290;
}
}
let diffAngle = desiredAngle - bot.angle;
while (diffAngle > Math.PI) diffAngle -= Math.PI * 2;
while (diffAngle < -Math.PI) diffAngle += Math.PI * 2;
const turnRate = bot.style === 'spinner' ? 0.14 : 0.105;
bot.angle += diffAngle * (turnRate * bot.skill);
if (bot.reloadTimer > 0) bot.reloadTimer--;
if (wantsFire && bot.reloadTimer <= 0) {
fireBotWeapon(bot);
}
bot.recoilOffset *= 0.88;
bot.backRecoilOffset *= 0.88;
if (bot.hp < bot.maxHp) {
bot.hp = Math.min(bot.maxHp, bot.hp + 0.035);
}
for (let j = 0; j < shapes.length; j++) {
const s = shapes[j];
if (s.dying) continue;
const dx = bot.x - s.x;
const dy = bot.y - s.y;
const dist = Math.hypot(dx, dy);
const minDist = bot.radius + s.radius;
if (dist < minDist) {
const nx = dist > 0.0001 ? dx / dist : Math.cos(bot.angle);
const ny = dist > 0.0001 ? dy / dist : Math.sin(bot.angle);
const overlap = dist > 0.0001 ? (minDist - dist) : minDist;
const botMass = 2.5;
const totalMass = botMass + s.mass;
const botShare = s.mass / totalMass;
const shapeShare = botMass / totalMass;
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
if (bot.vx * nx + bot.vy * ny < 0) bot.vx *= 0.72;
if (bot.vy * nx + bot.vy * ny < 0) bot.vy *= 0.72;
s.vx -= nx * (overlap * 0.065 * shapeShare + approachSpeed * 0.14 * shapeShare) / Math.pow(s.mass, 0.35);
s.vy -= ny * (overlap * 0.065 * shapeShare + approachSpeed * 0.14 * shapeShare) / Math.pow(s.mass, 0.35);
const botRamDmg = 0.78 * ramPower;
recordShapeDamage(s, bot.id, botRamDmg);
s.hp = Math.max(0, s.hp - botRamDmg);
bot.hp = Math.max(0, bot.hp - (0.14 + s.mass * 0.018) * (0.75 + 0.25 * ramPower));
pulseShapeGlow(s, 0.45);
if (s.hp <= 0) {
beginShapeDeath(s, bot.id);
}
if (bot.hp <= 0) {
absorbTankXpIntoShape(s, bot.score);
killBot(bot);
break;
}
}
}
if (bot.respawnTimer > 0) continue;
if (!inMenu && !isGameOver && GAME_MODES[currentModeIndex]?.id === 'ffa') {
const dxP = player.x - bot.x;
const dyP = player.y - bot.y;
const distP = Math.hypot(dxP, dyP);
const minDistP = player.radius + bot.radius;
if (distP < minDistP && distP > 0) {
const overlapP = minDistP - distP;
const nxP = dxP / distP;
const nyP = dyP / distP;
player.recoilVx += nxP * overlapP * 0.016;
player.recoilVy += nyP * overlapP * 0.016;
bot.recoilVx -= nxP * overlapP * 0.016;
bot.recoilVy -= nyP * overlapP * 0.016;
player.hp = Math.max(0, player.hp - 0.28);
bot.hp = Math.max(0, bot.hp - (0.26 * getEffectiveBodyDamageMult()));
if (bot.hp <= 0) {
addScore(Math.max(150, Math.round(bot.score * 0.35)));
killBot(bot);
}
if (player.hp <= 0) {
isGameOver = true;
menuTriggeredOnDeath = false;
autofireEnabled = false;
autospinEnabled = false;
joysticks.move.active = false;
joysticks.aim.active = false;
mouseDown = false;
}
}
}
bot.displayHp += (bot.hp - bot.displayHp) * 0.16;
if (Math.abs(bot.hp - bot.displayHp) < 0.05) bot.displayHp = bot.hp;
}
for (let i = 0; i < worldBots.length; i++) {
const a = worldBots[i];
if (a.respawnTimer > 0) continue;
for (let j = i + 1; j < worldBots.length; j++) {
const b = worldBots[j];
if (b.respawnTimer > 0) continue;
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
if (a.hp <= 0) {
awardBotScore(b, Math.max(80, Math.round(a.score * 0.25)));
killBot(a);
}
if (b.hp <= 0) {
awardBotScore(a, Math.max(80, Math.round(b.score * 0.25)));
killBot(b);
}
}
}
}
for (let i = botBullets.length - 1; i >= 0; i--) {
const bb = botBullets[i];
bb.x += bb.vx;
bb.y += bb.vy;
bb.vx *= 0.95;
bb.vy *= 0.95;
bb.life--;
if (bb.life <= 0) {
botBullets.splice(i, 1);
continue;
}
const shooterBot = worldBots.find(w => w.id === bb.ownerId) || null;
let hitSomething = false;
for (let j = 0; j < shapes.length; j++) {
const s = shapes[j];
if (s.dying) continue;
if (Math.hypot(bb.x - s.x, bb.y - s.y) < bb.radius + s.radius) {
recordShapeDamage(s, bb.ownerId, bb.damage);
s.hp = Math.max(0, s.hp - bb.damage);
pulseShapeGlow(s, 0.45);
s.vx += bb.vx * (0.045 / Math.pow(s.mass, 0.72));
s.vy += bb.vy * (0.045 / Math.pow(s.mass, 0.72));
hitSomething = true;
if (s.hp <= 0) {
beginShapeDeath(s, bb.ownerId);
}
break;
}
}
if (!inMenu && !isGameOver && GAME_MODES[currentModeIndex]?.id === 'ffa') {
for (let pIdx = bullets.length - 1; pIdx >= 0; pIdx--) {
const pb = bullets[pIdx];
if (Math.hypot(bb.x - pb.x, bb.y - pb.y) < bb.radius + pb.radius) {
const pDmg = pb.damage * (pb.penetration || 1) * 0.55;
const bDmg = bb.damage * 0.55;
bb.damage -= pDmg;
pb.damage -= bDmg;
bb.vx *= 0.84;
bb.vy *= 0.84;
pb.vx *= 0.84;
pb.vy *= 0.84;
if (pb.damage <= 0.4) {
bullets.splice(pIdx, 1);
}
if (bb.damage <= 0.35) {
hitSomething = true;
break;
}
}
}
}
if (!hitSomething && !inMenu && !isGameOver && GAME_MODES[currentModeIndex]?.id === 'ffa') {
if (Math.hypot(bb.x - player.x, bb.y - player.y) < bb.radius + player.radius) {
player.hp = Math.max(0, player.hp - bb.damage * 0.65);
player.recoilVx += bb.vx * 0.08;
player.recoilVy += bb.vy * 0.08;
hitSomething = true;
if (player.hp <= 0) {
isGameOver = true;
menuTriggeredOnDeath = false;
autofireEnabled = false;
autospinEnabled = false;
joysticks.move.active = false;
joysticks.aim.active = false;
mouseDown = false;
}
}
}
if (!hitSomething) {
for (const other of worldBots) {
if (other.id === bb.ownerId || other.respawnTimer > 0) continue;
if (Math.hypot(bb.x - other.x, bb.y - other.y) < bb.radius + other.radius) {
other.hp = Math.max(0, other.hp - bb.damage);
other.aggroTargetId = bb.ownerId;
other.aggroTimer = 210;
other.recoilVx += bb.vx * 0.07;
other.recoilVy += bb.vy * 0.07;
hitSomething = true;
if (other.hp <= 0) {
awardBotScore(shooterBot, Math.max(100, Math.round(other.score * 0.3)));
killBot(other);
}
break;
}
}
}
if (hitSomething) {
botBullets.splice(i, 1);
}
}
}
function updateLeaderboardBots() {
if (isOnlineMatchActive()) return;
updateWorldBotsAndBullets();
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
const prevStep = idx >= 2 ? (levelThresholds[idx - 1] - levelThresholds[idx - 2]) : 500;
const step = Math.round(prevStep * 1.24 + 140 + idx * 28);
levelThresholds.push(prev + step);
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
const statLevels = {
reload: 0,
bulletSpeed: 0,
bulletDamage: 0,
bulletPenetration: 0,
movementSpeed: 0,
bodyDamage: 0,
healthRegen: 0,
maxHealth: 0
};
const statSmoothFill = {
reload: 0,
bulletSpeed: 0,
bulletDamage: 0,
bulletPenetration: 0,
movementSpeed: 0,
bodyDamage: 0,
healthRegen: 0,
maxHealth: 0
};
const upgradeHitboxes = [];
function resetUpgrades() {
upgradePoints = 0;
lastEarnedLevel = 1;
upgradeSlideProgress = 0;
for (const st of STAT_DEFS) {
statLevels[st.id] = 0;
statSmoothFill[st.id] = 0;
statSmoothLevel[st.id] = 0;
}
upgradeHitboxes.length = 0;
}
const statSmoothLevel = {
reload: 0,
bulletSpeed: 0,
bulletDamage: 0,
bulletPenetration: 0,
movementSpeed: 0,
bodyDamage: 0,
healthRegen: 0,
maxHealth: 0
};
let upgradeSlideProgress = 0;
function updateSmoothStatLevels() {
for (const st of STAT_DEFS) {
const target = statLevels[st.id] || 0;
const cur = statSmoothLevel[st.id] || 0;
const next = cur + (target - cur) * 0.12;
statSmoothLevel[st.id] = Math.abs(target - next) < 0.002 ? target : next;
}
const wantVisible = (!inMenu && !isGameOver && (GAME_MODES[currentModeIndex]?.id === 'sandbox' || isCustomRoomMode() || isLocalSandboxActive() || upgradePoints > 0)) ? 1 : 0;
const nextSlide = upgradeSlideProgress + (wantVisible - upgradeSlideProgress) * 0.14;
upgradeSlideProgress = Math.abs(wantVisible - nextSlide) < 0.002 ? wantVisible : nextSlide;
}
function getEffectiveReloadTime() {
const isStreamlinerSandbox = isLocalSandboxActive() && selectedTankClass === 'streamliner';
const lvl = isStreamlinerSandbox ? (statSmoothLevel.reload * 0.33) : statSmoothLevel.reload;
return Math.max(32, Math.round(58 * (1 - lvl * 0.045)));
}
function getEffectiveBulletSpeed() {
const lvl = statSmoothLevel.bulletSpeed;
return 2.9 * (1 + lvl * 0.033);
}
function getEffectiveBulletDamage() {
const lvl = statSmoothLevel.bulletDamage;
return 15 * (1 + lvl * 0.05);
}
function getEffectiveBulletPenetration() {
const lvl = statSmoothLevel.bulletPenetration;
return 1 + lvl * 0.08;
}
function getEffectiveMoveSpeed() {
const lvl = statSmoothLevel.movementSpeed;
return 1.55 * (1 + lvl * 0.04);
}
function getEffectiveBodyDamageMult() {
const lvl = statSmoothLevel.bodyDamage;
return 1 + lvl * 0.06;
}
function getEffectiveRegenPerTick() {
const lvl = statSmoothLevel.healthRegen;
return 0.04 * (1 + lvl * 0.15);
}
function getEffectiveMaxHp() {
const lvl = statSmoothLevel.maxHealth;
return 100 + lvl * 12;
}
function spendUpgradePoint(statId) {
if (inMenu || isGameOver) return false;
const isOnlineSandbox = GAME_MODES[currentModeIndex]?.id === 'sandbox' && onlineConnected;
const freeCustomUpgrade = isCustomRoomMode() || isOnlineSandbox;
if (!freeCustomUpgrade && upgradePoints <= 0) return false;
const cur = statLevels[statId] || 0;
if (cur >= MAX_STAT_LEVEL) return false;
const prevMaxHp = getEffectiveMaxHp();
statLevels[statId] = cur + 1;
if (!freeCustomUpgrade && upgradePoints > 0) {
upgradePoints--;
}
const newMaxHp = getEffectiveMaxHp();
if (newMaxHp > prevMaxHp) {
const diff = newMaxHp - prevMaxHp;
player.maxHp = newMaxHp;
player.hp = Math.min(player.maxHp, player.hp + diff);
}
player.reloadTime = getEffectiveReloadTime();
if (isOnlineMatchActive() && onlineConnected && onlineSocket && onlineSocket.readyState === 1) {
onlineSocket.send(JSON.stringify({ type: 'upgrade_stat', statId }));
}
return true;
}
const MAX_LEVEL_UP_CAP = 45;
const LEVEL_UP_HOLD_INTERVAL_MS = 95;
let levelUpHoldTimer = null;
function isFfaModeSelected() {
return GAME_MODES[currentModeIndex]?.id === 'ffa';
}
let localSandboxActive = false;
function exitLocalSandboxState() {
localSandboxActive = false;
sandboxPickerOpen = false;
if (typeof stopLevelUpHoldTimer === 'function') stopLevelUpHoldTimer();
if (typeof stopStatHotkeyHold === 'function') stopStatHotkeyHold();
if (GAME_MODES[currentModeIndex]?.id === 'sandbox') {
currentModeIndex = 0;
if (typeof updateModeUI === 'function') updateModeUI();
}
if (Array.isArray(shapes)) shapes.length = 0;
if (Array.isArray(bullets)) bullets.length = 0;
if (Array.isArray(botBullets)) botBullets.length = 0;
if (Array.isArray(delayedTankShots)) delayedTankShots.length = 0;
selfTargetPos = { x: null, y: null, hp: null, maxHp: null };
onlineWaitingState = false;
}
function isLocalSandboxActive() {
return localSandboxActive && !inMenu && !isGameOver && player.alive === true && !isCustomRoomMode();
}
function canUseLevelUpKeyN() {
if (inMenu || isGameOver || player.alive !== true) return false;
if (isDevAuthenticated) return true;
const isCustom = isCustomRoomMode();
const isSandboxMode = isLocalSandboxActive();
const isOnlineSandbox = GAME_MODES[currentModeIndex]?.id === 'sandbox' && onlineConnected;
if (!isCustom && !isSandboxMode && !isOnlineSandbox) return false;
if (!isCustom && !isOnlineSandbox && isFfaModeSelected()) return false;
return true;
}
function advanceOfflineSandboxOneLevel() {
const curState = getLevelState(score);
if (curState.level >= MAX_LEVEL_UP_CAP) {
return false;
}
const targetLevel = Math.min(MAX_LEVEL_UP_CAP, curState.level + 1);
ensureLevelThresholds(targetLevel);
const nextThreshold = levelThresholds[targetLevel];
if (typeof nextThreshold === 'number' && nextThreshold > score) {
score = nextThreshold;
} else {
score += 500;
}
checkLevelUpPoints();
updateTankScale();
syncClassPickerDom(performance.now());
return true;
}
function triggerLevelUpStep() {
if (!canUseLevelUpKeyN()) {
stopLevelUpHoldTimer();
return false;
}
const { level } = getLevelState(score);
if (level >= MAX_LEVEL_UP_CAP) {
stopLevelUpHoldTimer();
return false;
}
if (isLocalSandboxActive()) {
const progressed = advanceOfflineSandboxOneLevel();
if (!progressed) stopLevelUpHoldTimer();
return progressed;
}
const wsOpen = Boolean(onlineSocket && onlineSocket.readyState === WebSocket.OPEN);
const isOnlineSandbox = GAME_MODES[currentModeIndex]?.id === 'sandbox' && onlineConnected;
if (wsOpen && (isCustomRoomMode() || isOnlineSandbox || isDevAuthenticated)) {
onlineSocket.send(JSON.stringify({ type: 'level_up' }));
return true;
}
return false;
}
function startLevelUpHoldTimer() {
if (levelUpHoldTimer !== null) return;
levelUpHoldTimer = setInterval(() => {
if (!keys['KeyN'] || !canUseLevelUpKeyN()) {
stopLevelUpHoldTimer();
return;
}
triggerLevelUpStep();
}, LEVEL_UP_HOLD_INTERVAL_MS);
}
function stopLevelUpHoldTimer() {
if (levelUpHoldTimer !== null) {
clearInterval(levelUpHoldTimer);
levelUpHoldTimer = null;
}
}
function checkLevelUpPoints() {
if (inMenu || isGameOver) return;
const { level } = getLevelState(score);
if (level > lastEarnedLevel) {
const gained = level - lastEarnedLevel;
lastEarnedLevel = level;
upgradePoints += gained;
}
}
function spawnClassBullet(angle, speedMult, radius, life, damageMult, penMult, muzzleDist, sideOffset = 0) {
const cosA = Math.cos(angle);
const sinA = Math.sin(angle);
const perpX = -sinA;
const perpY = cosA;
const gs = smoothGunScale;
const bx = player.x + cosA * (muzzleDist * gs) + perpX * (sideOffset * gs);
const by = player.y + sinA * (muzzleDist * gs) + perpY * (sideOffset * gs);
const rangeLife = Math.max(8, Math.round(life * 0.90));
const bSpeed = getEffectiveBulletSpeed() * speedMult * 1.02;
const bDamage = getEffectiveBulletDamage() * damageMult;
const bPen = getEffectiveBulletPenetration() * penMult;
bullets.push({
x: bx,
y: by,
vx: cosA * bSpeed + player.vx * 0.12,
vy: sinA * bSpeed + player.vy * 0.12,
radius: radius * gs,
color: player.color,
life: rangeLife,
maxLife: rangeLife,
damage: bDamage,
initialDamage: bDamage,
penetration: bPen,
hitCooldowns: new Map(),
piercePower: Math.max(1.4, bPen * 1.45)
});
}
function fireTwinFlankBarrel(barrelCode) {
const a = player.angle;
const cosA = Math.cos(a);
const sinA = Math.sin(a);
if (barrelCode === 'frontTop') {
spawnClassBullet(a, 0.98, 7.6, 35, 0.68, 0.84, 42, -6.25);
twinRecoilTopVel = Math.max(twinRecoilTopVel, 1.45);
twinRecoilTop = Math.min(12, Math.max(twinRecoilTop, 3.8));
player.recoilVx -= cosA * 0.38;
player.recoilVy -= sinA * 0.38;
} else if (barrelCode === 'frontBot') {
spawnClassBullet(a, 0.98, 7.6, 35, 0.68, 0.84, 42, 6.25);
twinRecoilBotVel = Math.max(twinRecoilBotVel, 1.45);
twinRecoilBot = Math.min(12, Math.max(twinRecoilBot, 3.8));
player.recoilVx -= cosA * 0.38;
player.recoilVy -= sinA * 0.38;
} else if (barrelCode === 'backBoth') {
const backA = a + Math.PI;
const bCos = Math.cos(backA);
const bSin = Math.sin(backA);
spawnClassBullet(backA, 0.96, 7.6, 34, 0.66, 0.82, 42, -6.25);
spawnClassBullet(backA, 0.96, 7.6, 34, 0.66, 0.82, 42, 6.25);
twinFlankRecoilBackTopVel = Math.max(twinFlankRecoilBackTopVel, 1.45);
twinFlankRecoilBackTop = Math.min(12, Math.max(twinFlankRecoilBackTop, 3.8));
twinFlankRecoilBackBotVel = Math.max(twinFlankRecoilBackBotVel, 1.45);
twinFlankRecoilBackBot = Math.min(12, Math.max(twinFlankRecoilBackBot, 3.8));
player.recoilVx -= bCos * 0.72;
player.recoilVy -= bSin * 0.72;
}
}
function fireTriadAllBranchesStep(shotBaseAngle = player.angle) {
for (let bIdx = 0; bIdx < TRIAD_BRANCH_ANGLES.length; bIdx++) {
const dir = shotBaseAngle + TRIAD_BRANCH_ANGLES[bIdx];
const isTop = triadBranchToggles[bIdx] === 0;
triadBranchToggles[bIdx] = 1 - triadBranchToggles[bIdx];
const sideOffset = isTop ? -6.25 : 6.25;
spawnClassBullet(dir, 1.06, 8.6, 39, 0.84, 0.96, 42, sideOffset);
if (isTop) {
triadRecoilTopVel[bIdx] = Math.max(triadRecoilTopVel[bIdx], 1.5);
triadRecoilTop[bIdx] = Math.min(12, Math.max(triadRecoilTop[bIdx], 3.8));
} else {
triadRecoilBotVel[bIdx] = Math.max(triadRecoilBotVel[bIdx], 1.5);
triadRecoilBot[bIdx] = Math.min(12, Math.max(triadRecoilBot[bIdx], 3.8));
}
player.recoilVx -= Math.cos(dir) * 0.24;
player.recoilVy -= Math.sin(dir) * 0.24;
}
}
function fireJetThrusters() {
const a = player.angle;
const cosA = Math.cos(a);
const sinA = Math.sin(a);
const jetSpread = 0.42;
const backAngle1 = a + Math.PI - jetSpread;
const backAngle2 = a + Math.PI + jetSpread;
spawnClassBullet(backAngle1, 1.05, 7.2, 31, 0.62, 0.78, 40, 0);
spawnClassBullet(backAngle2, 1.05, 7.2, 31, 0.62, 0.78, 40, 0);
jetBackRecoilTopVel = Math.max(jetBackRecoilTopVel, 1.65);
jetBackRecoilTop = Math.min(13, Math.max(jetBackRecoilTop, 4.4));
jetBackRecoilBotVel = Math.max(jetBackRecoilBotVel, 1.65);
jetBackRecoilBot = Math.min(13, Math.max(jetBackRecoilBot, 4.4));
player.recoilVx += cosA * 1.45;
player.recoilVy += sinA * 1.45;
}
function fireRocketRearBarrel(idx) {
const frontGunLen = 43;
const rocketBarrels = [
{ angleOffset: 132 * Math.PI / 180, len: frontGunLen * 0.90 },
{ angleOffset: -132 * Math.PI / 180, len: frontGunLen * 0.90 },
{ angleOffset: 150 * Math.PI / 180, len: frontGunLen * 0.98 },
{ angleOffset: -150 * Math.PI / 180, len: frontGunLen * 0.98 }
];
const rb = rocketBarrels[idx];
const barrelAngle = player.angle + rb.angleOffset;
const cosB = Math.cos(barrelAngle);
const sinB = Math.sin(barrelAngle);
const gs = smoothGunScale;
const tipX = player.x + cosB * (rb.len * gs);
const tipY = player.y + sinB * (rb.len * gs);
const rangeLife = Math.max(8, Math.round(30 * 0.78));
const bSpeed = getEffectiveBulletSpeed() * 1.18 * 1.02;
const bDamage = getEffectiveBulletDamage() * 0.56;
const bPen = getEffectiveBulletPenetration() * 0.78;
bullets.push({
x: tipX,
y: tipY,
vx: cosB * bSpeed + player.vx * 0.1,
vy: sinB * bSpeed + player.vy * 0.1,
radius: 9.2 * gs,
color: player.color,
life: rangeLife,
maxLife: rangeLife,
damage: bDamage,
penetration: bPen,
hitCooldowns: new Map(),
piercePower: Math.max(1.2, bPen * 1.35)
});
rocketRearRecoilVel[idx] = Math.max(rocketRearRecoilVel[idx], 1.25);
rocketRearRecoil[idx] = Math.min(6.5, Math.max(rocketRearRecoil[idx], 3.2));
const forwardX = Math.cos(player.angle);
const forwardY = Math.sin(player.angle);
player.recoilVx += forwardX * 0.92;
player.recoilVy += forwardY * 0.92;
}
function fireWingRearPair(pairIdx, shotBaseAngle = player.angle) {
const worldAngles = getWingRearBarrelWorldAngles(shotBaseAngle);
const indices = pairIdx === 0 ? [1, 2] : [0, 3];
for (const idx of indices) {
const dir = worldAngles[idx];
spawnClassBullet(dir, 1.06, 9.2, 39, 0.94, 0.98, 42, 0);
wingRearRecoilVel[idx] = Math.max(wingRearRecoilVel[idx], 1.65);
wingRearRecoil[idx] = Math.min(13, Math.max(wingRearRecoil[idx], 4.2));
player.recoilVx -= Math.cos(dir) * 0.62;
player.recoilVy -= Math.sin(dir) * 0.62;
}
}
const player = {
x: getWorldSize() / 2,
y: getWorldSize() / 2,
vx: 0,
vy: 0,
recoilVx: 0,
recoilVy: 0,
radius: 26,
angle: 0,
color: '#00b2e1',
speed: 1.55,
hp: 100,
displayHp: 100,
maxHp: 100,
reloadTimer: 0,
reloadTime: 58,
recoilOffset: 0,
recoilVel: 0,
autoTurretAngle: -0.5,
autoTurretRecoil: 0,
autoTurretRecoilVel: 0,
autoTurretReload: 0,
auto3Angles: [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3],
auto3Recoils: [0, 0, 0],
auto3RecoilVels: [0, 0, 0],
auto3Reloads: [0, 0, 0],
heavy3Angles: [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3],
heavy3Recoils: [0, 0, 0],
heavy3RecoilVels: [0, 0, 0],
heavy3Reloads: [0, 0, 0],
auto5Angles: [0, 1, 2, 3, 4].map(i => (i * 2 * Math.PI) / 5),
auto5Recoils: [0, 0, 0, 0, 0],
auto5RecoilVels: [0, 0, 0, 0, 0],
auto5Reloads: [0, 0, 0, 0, 0],
rearAutoAngles: [2.45, -2.45],
rearAutoRecoils: [0, 0],
rearAutoRecoilVels: [0, 0],
rearAutoReloads: [0, 0],
deathAlpha: 1
};
const bullets = [];
const shapes = [];
const SHAPE_TYPES = [
{ sides: 4, radius: 22,  color: '#ffe869', hp: 30,        scoreMin: 20,    scoreMax: 55,    corner: 2.5, mass: 4.0,   weight: 0.4225 },
{ sides: 3, radius: 24,  color: '#fc7677', hp: 50,        scoreMin: 110,   scoreMax: 185,   corner: 3.0, mass: 9.0,   weight: 0.24 },
{ sides: 5, radius: 34,  color: '#768dfc', hp: 120 * 1.6, scoreMin: 1450,  scoreMax: 2200,  corner: 3.5, mass: 28.0,  weight: 0.14 },
{ sides: 6, radius: 42,  color: '#6ee38a', hp: 190 * 2.1, scoreMin: 5500,  scoreMax: 7500,  corner: 4.0, mass: 55.0,  weight: 0.095 },
{ sides: 7, radius: 50,  color: '#ff9f5a', hp: 280 * 2.6, scoreMin: 11000, scoreMax: 18500, corner: 4.5, mass: 95.0,  weight: 0.065 },
{ sides: 8, radius: 58,  color: '#6b3fa0', hp: 280 * 3.0, scoreMin: 22000, scoreMax: 34000, corner: 5.0, mass: 150.0, weight: 0.03 },
{ sides: 9, radius: 174, color: '#ff6eb4', hp: 840 * 4.0, scoreMin: 44000, scoreMax: 68000, corner: 5.5, mass: 450.0, weight: 0.0075 }
];
function addScore(amount) {
if (isGameOver || inMenu) return;
score += amount;
}
function pulseShapeGlow(shape, strength = 0.55) {
shape.glowVel = Math.min(0.06, Math.max(shape.glowVel, strength * 0.045));
shape.glowIntensity = Math.min(0.65, Math.max(shape.glowIntensity, strength * 0.25));
}
const SHAPE_EVO_STEP_TICKS = 9;
function getShapeTypeForScore(targetScore) {
let chosen = SHAPE_TYPES[0];
for (const t of SHAPE_TYPES) {
const mid = (t.scoreMin + t.scoreMax) * 0.5;
if (targetScore >= mid * 0.85) {
chosen = t;
}
}
return chosen;
}
function recordShapeDamage(shape, sourceKey, amount) {
if (!shape || shape.dying || amount <= 0) return;
if (!shape.damageBySource) shape.damageBySource = new Map();
const prev = shape.damageBySource.get(sourceKey) || 0;
shape.damageBySource.set(sourceKey, prev + amount);
shape.totalDamageTaken = (shape.totalDamageTaken || 0) + amount;
}
function distributeShapeScoreByDamage(shape, killerSourceKey = null) {
const totalPool = Math.max(0, Math.round(shape.score || 0));
if (totalPool <= 0) return;
const map = shape.damageBySource;
const totalDmg = shape.totalDamageTaken || 0;
if (!map || map.size === 0 || totalDmg <= 0) {
if (killerSourceKey === 'player') addScore(totalPool);
else if (killerSourceKey && killerSourceKey.startsWith('bot_')) {
const b = worldBots.find(w => w.id === killerSourceKey);
if (b) awardBotScore(b, totalPool);
}
return;
}
let awardedSum = 0;
const entries = Array.from(map.entries());
for (let i = 0; i < entries.length; i++) {
const [srcKey, dmg] = entries[i];
const share = dmg / totalDmg;
const pts = (i === entries.length - 1)
? Math.max(0, totalPool - awardedSum)
: Math.floor(totalPool * share);
awardedSum += pts;
if (pts > 0) {
if (srcKey === 'player') {
addScore(pts);
} else if (srcKey.startsWith('bot_')) {
const b = worldBots.find(w => w.id === srcKey);
if (b) awardBotScore(b, pts);
}
}
}
}
function absorbTankXpIntoShape(shape, tankScore) {
if (!shape || shape.dying) return;
const gainedXp = Math.floor((Math.max(0, tankScore) || 0) * 0.10);
if (gainedXp <= 0) return;
shape.score = (shape.score || 0) + gainedXp;
const targetType = getShapeTypeForScore(shape.score);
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
function stepShapeEvolution(shape) {
if (!shape || shape.dying || !Array.isArray(shape.evoQueue) || shape.evoQueue.length === 0) {
return;
}
if (!shape.evoTimer || shape.evoTimer <= 0) {
shape.evoTimer = SHAPE_EVO_STEP_TICKS;
}
shape.evoTimer--;
const nextType = shape.evoQueue[0];
shape.radius += (nextType.radius - shape.radius) * 0.28;
shape.color = blendHexColor(shape.color, nextType.color, 0.25);
if (shape.evoTimer <= 0) {
shape.sides = nextType.sides;
shape.radius = nextType.radius;
shape.color = nextType.color;
shape.corner = nextType.corner;
shape.mass = nextType.mass;
const hpRatio = shape.maxHp > 0 ? Math.max(0.25, shape.hp / shape.maxHp) : 1;
shape.maxHp = Math.max(shape.maxHp, nextType.hp);
shape.hp = Math.min(shape.maxHp, nextType.hp * hpRatio);
shape.displayHp = shape.hp;
shape.evoQueue.shift();
if (shape.evoQueue.length > 0) {
shape.evoTimer = SHAPE_EVO_STEP_TICKS;
} else {
shape.evoTimer = 0;
}
pulseShapeGlow(shape, 0.5);
}
}
function spawnSandbox3DShape(sides, x, y, fromCubeDrop = false) {
const statsMap = {
4: { radius: 34, hp: 25000, score: 75000, color: '#ffe869', corner: 2.5, mass: 120 },
3: { radius: 38, hp: 75000, score: 175000, color: '#fc7677', corner: 3.0, mass: 260 },
5: { radius: 54, hp: 275000, score: 755000, color: '#768dfc', corner: 3.5, mass: 720 }
};
const st = statsMap[sides] || statsMap[4];
shapes.push({
x, y,
vx: (Math.random() - 0.5) * 0.14,
vy: (Math.random() - 0.5) * 0.14,
angle: Math.random() * Math.PI * 2,
rotSpeed: 0.014,
radius: st.radius,
sides,
is3d: true,
shiny: true,
color: st.color,
hp: st.hp,
displayHp: st.hp,
maxHp: st.hp,
score: st.score,
corner: st.corner,
mass: st.mass,
glowIntensity: 0,
glowVel: 0,
dying: false,
deathAlpha: 1,
deathExpand: 0,
damageBySource: new Map(),
totalDamageTaken: 0,
evoQueue: [],
evoTimer: 0
});
if (fromCubeDrop) {
pushToast('🎲 Из 3D Куба выпал легендарный 3D Пятиугольник (755,000 XP)!');
}
}
function beginShapeDeath(shape, killerSourceKey = null) {
if (shape.dying) return;
shape.dying = true;
shape.hp = 0;
shape.deathAlpha = 1;
shape.deathExpand = 0;
distributeShapeScoreByDamage(shape, killerSourceKey);
if (isLocalSandboxActive() && shape.is3d && shape.sides === 4 && Math.random() < 0.01) {
spawnSandbox3DShape(5, shape.x, shape.y, true);
}
spawnShape();
}
function spawnShape() {
if (isLocalSandboxActive()) {
const r3d = Math.random();
const posX = Math.random() * Math.max(120, getWorldSize() - 80) + 40;
const posY = Math.random() * Math.max(120, getWorldSize() - 80) + 40;
if (r3d < 0.0001) {
spawnSandbox3DShape(5, posX, posY, false);
return;
}
if (r3d < 0.0011) {
spawnSandbox3DShape(3, posX, posY, false);
return;
}
if (r3d < 0.0061) {
spawnSandbox3DShape(4, posX, posY, false);
return;
}
}
const rand = Math.random();
let acc = 0;
let type = SHAPE_TYPES[0];
for (const candidate of SHAPE_TYPES) {
acc += candidate.weight;
if (rand <= acc) {
type = candidate;
break;
}
}
shapes.push({
x: Math.random() * Math.max(120, getWorldSize() - type.radius * 2) + type.radius,
y: Math.random() * Math.max(120, getWorldSize() - type.radius * 2) + type.radius,
vx: (Math.random() - 0.5) * 0.14,
vy: (Math.random() - 0.5) * 0.14,
angle: Math.random() * Math.PI * 2,
rotSpeed: (Math.random() - 0.5) * 0.0045,
radius: type.radius,
sides: type.sides,
color: type.color,
hp: type.hp,
displayHp: type.hp,
maxHp: type.hp,
score: randInt(type.scoreMin, type.scoreMax),
corner: type.corner,
mass: type.mass,
glowIntensity: 0,
glowVel: 0,
dying: false,
deathAlpha: 1,
deathExpand: 0,
damageBySource: new Map(),
totalDamageTaken: 0,
evoQueue: [],
evoTimer: 0
});
}
function rebuildWorldShapes() {
shapes.length = 0;
const count = GAME_MODES[currentModeIndex].shapeCount;
for (let i = 0; i < count; i++) spawnShape();
}
function resetPlayer() {
resetUpgrades();
resetTankClassState();
player.x = getWorldSize() / 2;
player.y = getWorldSize() / 2;
player.vx = 0;
player.vy = 0;
player.recoilVx = 0;
player.recoilVy = 0;
player.maxHp = getEffectiveMaxHp();
player.hp = player.maxHp;
player.displayHp = player.maxHp;
player.reloadTime = getEffectiveReloadTime();
player.reloadTimer = 0;
player.recoilOffset = 0;
player.recoilVel = 0;
player.autoTurretAngle = -0.5;
player.autoTurretRecoil = 0;
player.autoTurretRecoilVel = 0;
player.autoTurretReload = 0;
player.auto3Angles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
player.auto3Recoils = [0, 0, 0];
player.auto3RecoilVels = [0, 0, 0];
player.auto3Reloads = [0, 0, 0];
player.heavy3Angles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
player.heavy3Recoils = [0, 0, 0];
player.heavy3RecoilVels = [0, 0, 0];
player.heavy3Reloads = [0, 0, 0];
player.auto5Angles = [0, 1, 2, 3, 4].map(i => (i * 2 * Math.PI) / 5);
player.auto5Recoils = [0, 0, 0, 0, 0];
player.auto5RecoilVels = [0, 0, 0, 0, 0];
player.auto5Reloads = [0, 0, 0, 0, 0];
player.rearAutoAngles = [2.45, -2.45];
player.rearAutoRecoils = [0, 0];
player.rearAutoRecoilVels = [0, 0];
player.rearAutoReloads = [0, 0];
player.deathAlpha = 1;
bullets.length = 0;
score = 0;
smoothProgress = 0;
isGameOver = false;
menuTriggeredOnDeath = false;
spawnTimestampMs = performance.now();
}
rebuildWorldShapes();
const joysticks = {
move: { active: false, id: null, baseX: 0, baseY: 0, stickX: 0, stickY: 0, dx: 0, dy: 0 },
aim:  { active: false, id: null, baseX: 0, baseY: 0, stickX: 0, stickY: 0, dx: 0, dy: 0 }
};
const MAX_JOY_RADIUS = 55;
canvas.addEventListener('touchstart', (e) => {
if (inMenu || isGameOver) return;
const rect = canvas.getBoundingClientRect();
for (let touch of e.changedTouches) {
const tapX = touch.clientX - rect.left;
const tapY = touch.clientY - rect.top;
if (handleRadarHeaderTapOrClick(tapX, tapY) || handleSandboxUiTapOrClick(tapX, tapY) || handleClassCardTapOrClick(tapX, tapY) || handleUpgradeTapOrClick(tapX, tapY, true)) {
e.preventDefault();
return;
}
}
e.preventDefault();
for (let touch of e.changedTouches) {
const radarBottomSafe = Math.max(MAX_JOY_RADIUS + 16, height - 156);
const clampedY = Math.max(height * 0.42, Math.min(radarBottomSafe, touch.clientY));
if (touch.clientX < width / 2 && !joysticks.move.active) {
const bx = Math.max(MAX_JOY_RADIUS + 20, Math.min(width * 0.44, touch.clientX));
joysticks.move.active = true;
joysticks.move.id = touch.identifier;
joysticks.move.baseX = joysticks.move.stickX = bx;
joysticks.move.baseY = joysticks.move.stickY = clampedY;
const diffX = touch.clientX - bx;
const diffY = touch.clientY - clampedY;
const dist = Math.hypot(diffX, diffY);
const clamped = Math.min(dist, MAX_JOY_RADIUS);
const ang = Math.atan2(diffY, diffX);
joysticks.move.stickX = bx + Math.cos(ang) * clamped;
joysticks.move.stickY = clampedY + Math.sin(ang) * clamped;
joysticks.move.dx = (Math.cos(ang) * clamped) / MAX_JOY_RADIUS;
joysticks.move.dy = (Math.sin(ang) * clamped) / MAX_JOY_RADIUS;
} else if (touch.clientX >= width / 2 && !joysticks.aim.active) {
const bx = Math.max(width * 0.56, Math.min(width - MAX_JOY_RADIUS - 20, touch.clientX));
joysticks.aim.active = true;
joysticks.aim.id = touch.identifier;
joysticks.aim.baseX = joysticks.aim.stickX = bx;
joysticks.aim.baseY = joysticks.aim.stickY = clampedY;
const diffX = touch.clientX - bx;
const diffY = touch.clientY - clampedY;
const dist = Math.hypot(diffX, diffY);
const clamped = Math.min(dist, MAX_JOY_RADIUS);
const ang = Math.atan2(diffY, diffX);
joysticks.aim.stickX = bx + Math.cos(ang) * clamped;
joysticks.aim.stickY = clampedY + Math.sin(ang) * clamped;
joysticks.aim.dx = (Math.cos(ang) * clamped) / MAX_JOY_RADIUS;
joysticks.aim.dy = (Math.sin(ang) * clamped) / MAX_JOY_RADIUS;
}
}
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
if (inMenu || isGameOver) return;
e.preventDefault();
for (let touch of e.changedTouches) {
[joysticks.move, joysticks.aim].forEach(joy => {
if (joy.active && joy.id === touch.identifier) {
const diffX = touch.clientX - joy.baseX;
const diffY = touch.clientY - joy.baseY;
const dist = Math.hypot(diffX, diffY);
const clamped = Math.min(dist, MAX_JOY_RADIUS);
const angle = Math.atan2(diffY, diffX);
joy.stickX = joy.baseX + Math.cos(angle) * clamped;
joy.stickY = joy.baseY + Math.sin(angle) * clamped;
joy.dx = (Math.cos(angle) * clamped) / MAX_JOY_RADIUS;
joy.dy = (Math.sin(angle) * clamped) / MAX_JOY_RADIUS;
}
});
}
}, { passive: false });
function endTouch(e) {
for (let touch of e.changedTouches) {
[joysticks.move, joysticks.aim].forEach(joy => {
if (joy.active && joy.id === touch.identifier) {
joy.active = false;
joy.id = null;
joy.dx = 0;
joy.dy = 0;
}
});
}
}
canvas.addEventListener('touchend', endTouch);
canvas.addEventListener('touchcancel', endTouch);
const keys = {};
let mouseDown = false;
let rightMouseDown = false;
let lastMouseX = null;
let lastMouseY = null;
canvas.addEventListener('contextmenu', e => e.preventDefault());
function aimAtLastCursor() {
if (lastMouseX === null || lastMouseY === null) return;
player.angle = Math.atan2(lastMouseY - height / 2, lastMouseX - width / 2);
}
window.addEventListener('keydown', e => {
if (e.code === 'Escape') {
if (devAuthModal && devAuthModal.classList.contains('open')) {
cancelDevAuthModalAndStripTag();
return;
}
if (passwordPromptModal && passwordPromptModal.classList.contains('open')) {
closePasswordPromptModal();
return;
}
if (changelogModal && changelogModal.classList.contains('open')) {
closeChangelogModal();
return;
}
if (customGamesModal && customGamesModal.classList.contains('open')) {
closeCustomGamesModal();
return;
}
if (customRoomState.settingsOpen) {
closeRoomSettingsPopover();
return;
}
if (!inMenu && !isGameOver && isCustomRoomMode()) {
leaveCustomRoomToMenu(true);
return;
}
}
const activeTag = document.activeElement && document.activeElement.tagName;
if (activeTag === 'INPUT' || activeTag === 'SELECT' || activeTag === 'TEXTAREA') {
if (document.activeElement === chatInput) {
e.stopPropagation();
}
return;
}
if ((e.key === 'Enter' || e.code === 'Enter') && !e.repeat && !inMenu && !isGameOver && player.alive === true) {
e.preventDefault();
openChatInput();
return;
}
keys[e.code] = true;
if (inMenu || isGameOver || player.alive !== true) return;
const digitStatId = getStatIdFromDigitEvent(e);
if (digitStatId) {
e.preventDefault();
const holdKey = e.code || e.key;
if (!e.repeat) {
if (canSpendStatPointNow(digitStatId)) {
spendUpgradePoint(digitStatId);
startStatHotkeyHold(holdKey, digitStatId);
}
} else if (!statHotkeyHoldTimers[holdKey] && canSpendStatPointNow(digitStatId)) {
spendUpgradePoint(digitStatId);
}
return;
}
if (e.code === 'KeyE' && !e.repeat) {
autofireEnabled = !autofireEnabled;
pushToast(autofireEnabled ? 'Autofire enabled.' : 'Autofire disabled.');
} else if (e.code === 'KeyN' && canUseLevelUpKeyN()) {
e.preventDefault();
if (!e.repeat) {
triggerLevelUpStep();
startLevelUpHoldTimer();
} else if (!levelUpHoldTimer) {
triggerLevelUpStep();
}
} else if (e.code === 'KeyC' && !e.repeat) {
autospinEnabled = !autospinEnabled;
if (!autospinEnabled && !joysticks.aim.active) aimAtLastCursor();
pushToast(autospinEnabled ? 'Autospin enabled.' : 'Autospin disabled.');
} else if (e.code === 'KeyM' && !e.repeat) {
const isOnlineSandbox = GAME_MODES[currentModeIndex]?.id === 'sandbox' && onlineConnected;
if (isOnlineSandbox && onlineSocket && onlineSocket.readyState === WebSocket.OPEN) {
onlineSocket.send(JSON.stringify({ type: 'sandbox_spawn_3d' }));
} else if (isLocalSandboxActive()) {
const offsetAngle = Math.random() * Math.PI * 2;
const spawnX = Math.max(40, Math.min(getWorldSize() - 40, player.x + Math.cos(offsetAngle) * 110));
const spawnY = Math.max(40, Math.min(getWorldSize() - 40, player.y + Math.sin(offsetAngle) * 110));
spawnSandbox3DShape(4, spawnX, spawnY, false);
pushToast('🎲 Заспавнен тестовый 3D Куб!');
}
} else if (e.code === 'KeyV' && !e.repeat) {
autoPassiveMode = !autoPassiveMode;
pushToast(autoPassiveMode ? 'Passive mode enabled.' : 'Passive mode disabled.');
} else if (e.code === 'KeyT' && !e.repeat) {
const treeOverlay = document.getElementById('classTreeOverlay');
if (treeOverlay) {
const isOpen = treeOverlay.classList.contains('open');
if (isOpen) {
treeOverlay.classList.remove('open');
treeOverlay.classList.add('hidden');
treeOverlay.setAttribute('aria-hidden', 'true');
} else {
treeOverlay.classList.remove('hidden');
treeOverlay.classList.add('open');
treeOverlay.setAttribute('aria-hidden', 'false');
}
}
} else if (e.code === 'KeyL' && !e.repeat) {
showDebugStats = !showDebugStats;
} else if (e.code === 'Escape') {
if (isCustomRoomMode()) {
leaveCustomRoomToMenu(true);
} else {
exitLocalSandboxState();
openMainMenu();
}
}
});
window.addEventListener('keyup', e => {
keys[e.code] = false;
if (e.code === 'KeyN') {
stopLevelUpHoldTimer();
}
if (e.code) stopStatHotkeyHold(e.code);
if (e.key) stopStatHotkeyHold(e.key);
});
window.addEventListener('blur', () => {
stopLevelUpHoldTimer();
stopStatHotkeyHold();
});
canvas.addEventListener('mousemove', e => {
lastMouseX = e.clientX;
lastMouseY = e.clientY;
if (!joysticks.aim.active && !isGameOver && !inMenu && !autospinEnabled) {
player.angle = Math.atan2(e.clientY - height / 2, e.clientX - width / 2);
}
});
canvas.addEventListener('mousedown', (e) => {
if (inMenu || isGameOver) return;
if (e.button === 2) {
rightMouseDown = true;
return;
}
if (e.button !== 0) return;
if (handleRadarHeaderTapOrClick(e.clientX, e.clientY) || handleSandboxUiTapOrClick(e.clientX, e.clientY) || handleClassCardTapOrClick(e.clientX, e.clientY) || handleUpgradeTapOrClick(e.clientX, e.clientY)) return;
mouseDown = true;
});
window.addEventListener('mouseup', (e) => {
if (e.button === 0) mouseDown = false;
if (e.button === 2) rightMouseDown = false;
});
function processDelayedTankShots() {
for (let i = delayedTankShots.length - 1; i >= 0; i--) {
const item = delayedTankShots[i];
item.delay--;
if (item.delay <= 0) {
if (selectedTankClass === 'twin_flank') fireTwinFlankBarrel(item.barrel);
else if (selectedTankClass === 'triad' && item.barrel === 'triadNextPair') fireTriadAllBranchesStep(player.angle);
else if (selectedTankClass === 'streamliner' && item.barrel === 'streamlinerBurst') {
const isSandbox = isLocalSandboxActive();
const speedMult = isSandbox ? 1.32 : 1.24;
const life = isSandbox ? 72 : 56;
const spread = (Math.random() - 0.5) * 0.08;
const shotAngle = player.angle + spread;
spawnClassBullet(shotAngle, speedMult, 7.2, life, 0.34, 0.86, 59, 0);
player.recoilVel = Math.max(player.recoilVel, 1.2);
player.recoilOffset = Math.min(11.5, Math.max(player.recoilOffset, 2.8));
}
else if (item.barrel === 'pentaCascade' && Array.isArray(item.angles)) {
const baseA = typeof item.baseAngle === 'number' ? item.baseAngle : player.angle;
const dists = Array.isArray(item.dists) ? item.dists : [];
for (let k = 0; k < item.angles.length; k++) {
spawnClassBullet(
baseA + item.angles[k],
item.speedMult ?? 1.02,
item.radius ?? 8.2,
item.life ?? 38,
item.damageMult ?? 0.56,
item.penMult ?? 0.78,
dists[k] ?? 40,
0
);
}
}
else if (item.barrel === 'spreadCascade' && Array.isArray(item.angles)) {
const baseA = typeof item.baseAngle === 'number' ? item.baseAngle : player.angle;
const dists = Array.isArray(item.dists) ? item.dists : [];
for (let k = 0; k < item.angles.length; k++) {
spawnClassBullet(
baseA + item.angles[k],
item.speedMult ?? 1.15,
item.radius ?? 5.8,
item.life ?? 44,
item.damageMult ?? 0.28,
item.penMult ?? 0.60,
dists[k] ?? 34,
0
);
}
}
else if (selectedTankClass === 'jet' && item.barrel === 'jetThrusters') fireJetThrusters();
else if (selectedTankClass === 'rocket' && typeof item.rocketBarrelIdx === 'number') fireRocketRearBarrel(item.rocketBarrelIdx);
else if ((selectedTankClass === 'wing' || selectedTankClass === 'falcon') && item.barrel === 'wingRearB') fireWingRearPair(1, item.baseAngle ?? player.angle);
else if (selectedTankClass === 'repeater' && item.barrel === 'repeaterSub') {
const rAngle = player.angle;
const rCos = Math.cos(rAngle);
const rSin = Math.sin(rAngle);
spawnClassBullet(rAngle, 1.26, 8.2, 47, 1.05, 0.98, 59, 0);
repeaterSubRecoilVel = Math.max(repeaterSubRecoilVel, 1.65);
repeaterSubRecoil = Math.min(14, Math.max(repeaterSubRecoil, 4.2));
player.recoilVx -= rCos * 1.1;
player.recoilVy -= rSin * 1.1;
}
else if (selectedTankClass === 'viper' && item.barrel === 'viperSub') {
const vAngle = player.angle;
const vCos = Math.cos(vAngle);
const vSin = Math.sin(vAngle);
spawnClassBullet(vAngle, 1.26, 8.2, 47, 1.00, 0.96, 59, 0);
repeaterSubRecoilVel = Math.max(repeaterSubRecoilVel, 1.65);
repeaterSubRecoil = Math.min(14, Math.max(repeaterSubRecoil, 4.2));
player.recoilVx -= vCos * 1.0;
player.recoilVy -= vSin * 1.0;
}
delayedTankShots.splice(i, 1);
}
}
}
function shoot() {
const cosA = Math.cos(player.angle);
const sinA = Math.sin(player.angle);
const cls = getTankClassDef(selectedTankClass);
if (typeof cls.shoot === 'function') cls.shoot({ cosA, sinA });
else if (selectedTankClass === 'falcon') TANK_CLASSES.wing.shoot({ cosA, sinA });
else TANK_CLASSES.tank.shoot({ cosA, sinA });
}
function applySoftWorldBoundary() {
const maxOvershoot = player.radius * 1.15;
const outPushBase = 0.24;
const outSpring = 0.048;
if (player.x < 0) {
const overX = Math.min(maxOvershoot, -player.x);
const pushRight = outPushBase + overX * outSpring;
player.x = Math.max(-maxOvershoot, player.x);
if (player.vx < 0) player.vx = Math.max(player.vx * 0.15, -0.12);
if (player.recoilVx < 0) player.recoilVx = Math.max(player.recoilVx * 0.15, -0.12);
player.recoilVx += pushRight * 0.85;
player.vx += pushRight * 0.55;
} else if (player.x > getWorldSize()) {
const overX = Math.min(maxOvershoot, player.x - getWorldSize());
const pushLeft = outPushBase + overX * outSpring;
player.x = Math.min(getWorldSize() + maxOvershoot, player.x);
if (player.vx > 0) player.vx = Math.min(player.vx * 0.15, 0.12);
if (player.recoilVx > 0) player.recoilVx = Math.min(player.recoilVx * 0.15, 0.12);
player.recoilVx -= pushLeft * 0.85;
player.vx -= pushLeft * 0.55;
}
if (player.y < 0) {
const overY = Math.min(maxOvershoot, -player.y);
const pushDown = outPushBase + overY * outSpring;
player.y = Math.max(-maxOvershoot, player.y);
if (player.vy < 0) player.vy = Math.max(player.vy * 0.15, -0.12);
if (player.recoilVy < 0) player.recoilVy = Math.max(player.recoilVy * 0.15, -0.12);
player.recoilVy += pushDown * 0.85;
player.vy += pushDown * 0.55;
} else if (player.y > getWorldSize()) {
const overY = Math.min(maxOvershoot, player.y - getWorldSize());
const pushUp = outPushBase + overY * outSpring;
player.y = Math.min(getWorldSize() + maxOvershoot, player.y);
if (player.vy > 0) player.vy = Math.min(player.vy * 0.15, 0.12);
if (player.recoilVy > 0) player.recoilVy = Math.min(player.recoilVy * 0.15, 0.12);
player.recoilVy -= pushUp * 0.85;
player.vy -= pushUp * 0.55;
}
}
function updateAmbientShapes() {
for (let i = 0; i < shapes.length; i++) {
const a = shapes[i];
if (a.dying) continue;
for (let j = i + 1; j < shapes.length; j++) {
const b = shapes[j];
if (b.dying) continue;
const sdx = b.x - a.x;
const sdy = b.y - a.y;
const sdist = Math.hypot(sdx, sdy);
const sminDist = a.radius + b.radius;
if (sdist < sminDist && sdist > 0.0001) {
const soverlap = sminDist - sdist;
const snx = sdx / sdist;
const sny = sdy / sdist;
const totalMass = a.mass + b.mass;
const pushA = soverlap * (b.mass / totalMass) * 0.65;
const pushB = soverlap * (a.mass / totalMass) * 0.65;
a.x -= snx * pushA;
a.y -= sny * pushA;
b.x += snx * pushB;
b.y += sny * pushB;
const imp = soverlap * 0.028;
a.vx -= snx * imp / Math.sqrt(a.mass);
a.vy -= sny * imp / Math.sqrt(a.mass);
b.vx += snx * imp / Math.sqrt(b.mass);
b.vy += sny * imp / Math.sqrt(b.mass);
}
}
}
for (let i = shapes.length - 1; i >= 0; i--) {
const s = shapes[i];
if (s.dying) {
s.deathAlpha -= 0.024;
s.deathExpand += 0.14;
if (s.deathAlpha <= 0) shapes.splice(i, 1);
continue;
}
stepShapeEvolution(s);
s.x += s.vx;
s.y += s.vy;
s.vx *= 0.985;
s.vy *= 0.985;
s.angle += s.rotSpeed;
if (s.x < s.radius) { s.x = s.radius; s.vx *= -1; }
if (s.x > getWorldSize() - s.radius) { s.x = getWorldSize() - s.radius; s.vx *= -1; }
if (s.y < s.radius) { s.y = s.radius; s.vy *= -1; }
if (s.y > getWorldSize() - s.radius) { s.y = getWorldSize() - s.radius; s.vy *= -1; }
}
}

const sandboxDirectorDrones = [];
const SANDBOX_DIRECTOR_RELOAD_MULT = 2.15;
const SANDBOX_DIRECTOR_SPAWN_PAUSE_FRAMES = 120;
let sandboxDirectorSpawnCooldown = 0;
let sandboxDroneSideToggle = 0;
function getSandboxDroneConfig(tankClass) {
if (tankClass === 'overseer') {
return {
maxDrones: 8,
radius: 12.5,
damageMult: 0.36,
hpMult: 1.15,
spawnAngles: [Math.PI / 2, -Math.PI / 2],
ejectSpeed: 9.5,
sectors: 8,
autoAssist: false
};
}
if (tankClass === 'overguard') {
return {
maxDrones: 6,
radius: 9.8,
damageMult: 0.36 * 0.80,
hpMult: 1.15 * 0.80,
spawnAngles: [142 * Math.PI / 180, -142 * Math.PI / 180],
ejectSpeed: 8.2,
sectors: 6,
autoAssist: true
};
}
return {
maxDrones: 4,
radius: 12.5,
damageMult: 0.36,
hpMult: 1.15,
spawnAngles: [0],
ejectSpeed: 9.5,
sectors: 4,
autoAssist: false
};
}
function spawnSandboxDirectorDrone() {
if (!isLocalSandboxActive()) return null;
const cfg = getSandboxDroneConfig(selectedTankClass);
const activeCount = sandboxDirectorDrones.filter(d => d && d.isPlayerDrone === true && d.life > 0).length;
if (activeCount >= cfg.maxDrones) return null;
const usedIndices = new Set(sandboxDirectorDrones.map(d => d.orbitIndex));
let orbitIndex = 0;
while (usedIndices.has(orbitIndex) && orbitIndex < cfg.maxDrones) orbitIndex++;
const sideOffset = cfg.spawnAngles[sandboxDroneSideToggle % cfg.spawnAngles.length];
sandboxDroneSideToggle = (sandboxDroneSideToggle + 1) % cfg.spawnAngles.length;
const spawnAngle = player.angle + sideOffset;
const cosA = Math.cos(spawnAngle);
const sinA = Math.sin(spawnAngle);
const muzzleDist = 34 * smoothGunScale;
const baseDmg = getEffectiveBulletDamage();
const drone = {
isDrone: true,
isPlayerDrone: true,
orbitIndex,
x: player.x + cosA * muzzleDist,
y: player.y + sinA * muzzleDist,
vx: cosA * cfg.ejectSpeed + player.vx * 0.25,
vy: sinA * cfg.ejectSpeed + player.vy * 0.25,
ejectFrames: 22,
radius: cfg.radius,
color: player.color || '#00b2e1',
life: 999999,
maxLife: 999999,
damage: Math.max(3.2, baseDmg * cfg.damageMult),
droneHp: Math.max(14, baseDmg * cfg.hpMult),
hitCooldowns: new Map(),
angle: spawnAngle
};
if (selectedTankClass === 'overseer') {
if (sandboxDroneSideToggle === 1) {
player.droneRecoilA = Math.min(12, (player.droneRecoilA || 0) + 4.5);
} else {
player.droneRecoilB = Math.min(12, (player.droneRecoilB || 0) + 4.5);
}
} else if (selectedTankClass === 'overguard') {
if (sandboxDroneSideToggle === 1) {
player.droneRecoilA = Math.min(10, (player.droneRecoilA || 0) + 3.6);
} else {
player.droneRecoilB = Math.min(10, (player.droneRecoilB || 0) + 3.6);
}
}
player.recoilVx -= cosA * 0.65;
player.recoilVy -= sinA * 0.65;
player.recoilVel = Math.max(player.recoilVel, 1.3);
player.recoilOffset = Math.min(12, Math.max(player.recoilOffset, 3.6));
sandboxDirectorDrones.push(drone);
return drone;
}
function updateSandboxDirectorDrones(dtSec = 1 / 60) {
const isSupportedDroneClass = selectedTankClass === 'director' || selectedTankClass === 'overseer' || selectedTankClass === 'overguard';
if (!isLocalSandboxActive() || !isSupportedDroneClass) {
for (const d of sandboxDirectorDrones) {
if (d && d.life > 0) spawnDyingDroneEffect(d);
}
sandboxDirectorDrones.length = 0;
sandboxDirectorSpawnCooldown = 0;
return;
}
const cfg = getSandboxDroneConfig(selectedTankClass);
let activeDrones = sandboxDirectorDrones.filter(d => d && d.isPlayerDrone === true && d.life > 0);
sandboxDirectorDrones.length = 0;
sandboxDirectorDrones.push(...activeDrones);
if (sandboxDirectorSpawnCooldown > 0) {
sandboxDirectorSpawnCooldown--;
}
if (sandboxDirectorDrones.length < cfg.maxDrones && sandboxDirectorSpawnCooldown <= 0) {
if (Math.random() < 0.10) {
const spawned = spawnSandboxDirectorDrone();
if (spawned) {
const classReloadMult = selectedTankClass === 'overseer' ? 1.45 : (selectedTankClass === 'overguard' ? 1.65 : SANDBOX_DIRECTOR_RELOAD_MULT);
const baseReloadFrames = Math.max(20, Math.round((player.reloadTime || 58) * classReloadMult));
sandboxDirectorSpawnCooldown = Math.max(65, Math.min(SANDBOX_DIRECTOR_SPAWN_PAUSE_FRAMES, baseReloadFrames));
}
}
}
const repel = Boolean(rightMouseDown || keys['ShiftLeft']);
const attacking = Boolean(mouseDown || autofireEnabled || (joysticks.aim.active && Math.hypot(joysticks.aim.dx, joysticks.aim.dy) > 0.15));
const camZoom = (typeof getAntiCheatCamZoom === 'function') ? (getAntiCheatCamZoom() || 1) : 1;
const aimX = (typeof lastMouseX === 'number' && typeof lastMouseY === 'number' && !joysticks.aim.active)
? (player.x + (lastMouseX - width / 2) / camZoom)
: (player.x + Math.cos(player.angle) * 280);
const aimY = (typeof lastMouseX === 'number' && typeof lastMouseY === 'number' && !joysticks.aim.active)
? (player.y + (lastMouseY - height / 2) / camZoom)
: (player.y + Math.sin(player.angle) * 280);

const nowSec = performance.now() * 0.0024;
const centerOffset = (cfg.sectors - 1) / 2;
for (let i = 0; i < sandboxDirectorDrones.length; i++) {
const d = sandboxDirectorDrones[i];
const idx = typeof d.orbitIndex === 'number' ? d.orbitIndex : i;
let targetX = player.x;
let targetY = player.y;
let speed = 3.6;

if (repel && !cfg.autoAssist) {
const fanAngle = Math.atan2(aimY - player.y, aimX - player.x) + (idx - centerOffset) * (Math.PI * 2 / cfg.sectors);
targetX = player.x + Math.cos(fanAngle) * 340;
targetY = player.y + Math.sin(fanAngle) * 340;
speed = 4.2;
} else if (attacking && !cfg.autoAssist) {
const sectorAngle = (idx * Math.PI * 2) / cfg.sectors;
targetX = aimX + Math.cos(sectorAngle) * 32;
targetY = aimY + Math.sin(sectorAngle) * 32;
speed = 4.4;
} else if (!autoPassiveMode) {
let nearestTarget = null;
let bestDist = cfg.autoAssist ? 420 : 360;
for (const bot of worldBots) {
if (!bot || bot.respawnTimer > 0 || bot.hp <= 0) continue;
const dist = Math.hypot(bot.x - player.x, bot.y - player.y);
if (dist < bestDist) {
bestDist = dist;
nearestTarget = bot;
}
}
for (const s of shapes) {
if (!s || s.dying) continue;
const dist = Math.hypot(s.x - player.x, s.y - player.y);
if (dist < bestDist) {
bestDist = dist;
nearestTarget = s;
}
}
if (nearestTarget) {
const sectorAngle = (idx * Math.PI * 2) / cfg.sectors;
targetX = nearestTarget.x + Math.cos(sectorAngle) * 18;
targetY = nearestTarget.y + Math.sin(sectorAngle) * 18;
speed = 4.0;
} else {
const orbitAngle = nowSec + (idx * Math.PI * 2) / cfg.sectors;
targetX = player.x + Math.cos(orbitAngle) * 95;
targetY = player.y + Math.sin(orbitAngle) * 95;
speed = 3.4;
}
} else {
const orbitAngle = nowSec + (idx * Math.PI * 2) / cfg.sectors;
targetX = player.x + Math.cos(orbitAngle) * 95;
targetY = player.y + Math.sin(orbitAngle) * 95;
speed = 3.4;
}

if (d.ejectFrames > 0) {
d.ejectFrames--;
d.vx *= 0.92;
d.vy *= 0.92;
d.x += d.vx;
d.y += d.vy;
const ejectSpd = Math.hypot(d.vx, d.vy);
if (ejectSpd > 0.15) {
d.angle = Math.atan2(d.vy, d.vx);
}
} else {
const dx = targetX - d.x;
const dy = targetY - d.y;
const dist = Math.hypot(dx, dy) || 1;
d.vx += (dx / dist) * 0.35;
d.vy += (dy / dist) * 0.35;
const curSpd = Math.hypot(d.vx, d.vy);
if (curSpd > speed) {
d.vx = (d.vx / curSpd) * speed;
d.vy = (d.vy / curSpd) * speed;
}
d.vx *= 0.94;
d.vy *= 0.94;
d.x += d.vx;
d.y += d.vy;
if (curSpd > 0.15) {
d.angle = Math.atan2(d.vy, d.vx);
}
}
const ws = getWorldSize();
const dr = d.radius || 12.5;
if (d.x < dr) { d.x = dr; d.vx = Math.abs(d.vx) * 0.6; }
else if (d.x > ws - dr) { d.x = ws - dr; d.vx = -Math.abs(d.vx) * 0.6; }
if (d.y < dr) { d.y = dr; d.vy = Math.abs(d.vy) * 0.6; }
else if (d.y > ws - dr) { d.y = ws - dr; d.vy = -Math.abs(d.vy) * 0.6; }

for (const s of shapes) {
if (!s || s.dying) continue;
const dxS = d.x - s.x;
const dyS = d.y - s.y;
const distS = Math.hypot(dxS, dyS);
const minDistS = (d.radius || 12.5) + (s.radius || 20);
if (distS < minDistS) {
const nx = distS > 0.0001 ? dxS / distS : Math.cos(d.angle || 0);
const ny = distS > 0.0001 ? dyS / distS : Math.sin(d.angle || 0);
const overlap = minDistS - distS;
d.x += nx * (overlap + 1.5);
d.y += ny * (overlap + 1.5);
d.vx = nx * 4.5;
d.vy = ny * 4.5;
const dmg = d.damage || Math.max(4, getEffectiveBulletDamage() * 0.36);
recordShapeDamage(s, 'player', dmg);
s.hp = Math.max(0, s.hp - dmg);
d.droneHp = (typeof d.droneHp === 'number' ? d.droneHp : 18) - Math.max(3, (s.mass || 4) * 0.45);
pulseShapeGlow(s, 0.35);
if (s.hp <= 0) beginShapeDeath(s, 'player');
if (d.droneHp <= 0) {
d.life = 0;
spawnDyingDroneEffect({ ...d, color: player.color || '#00b2e1' });
break;
}
}
}
for (const bot of worldBots) {
if (!bot || bot.respawnTimer > 0 || bot.hp <= 0) continue;
const dxB = d.x - bot.x;
const dyB = d.y - bot.y;
const distB = Math.hypot(dxB, dyB);
const minDistB = (d.radius || 12.5) + (bot.radius || 26);
if (distB < minDistB) {
const nx = distB > 0.0001 ? dxB / distB : Math.cos(d.angle || 0);
const ny = distB > 0.0001 ? dyB / distB : Math.sin(d.angle || 0);
const overlap = minDistB - distB;
d.x += nx * (overlap + 1.5);
d.y += ny * (overlap + 1.5);
d.vx = nx * 4.5;
d.vy = ny * 4.5;
const dmgB = d.damage || Math.max(4, getEffectiveBulletDamage() * 0.36);
bot.hp = Math.max(0, bot.hp - dmgB);
d.droneHp = (typeof d.droneHp === 'number' ? d.droneHp : 18) - Math.max(4, dmgB * 0.8);
bot.aggroTargetId = 'player';
bot.aggroTimer = 210;
if (bot.hp <= 0) {
addScore(Math.max(150, Math.round(bot.score * 0.35)));
killBot(bot);
}
if (d.droneHp <= 0) {
d.life = 0;
spawnDyingDroneEffect({ ...d, color: player.color || '#00b2e1' });
break;
}
}
}
}
for (let i = 0; i < sandboxDirectorDrones.length; i++) {
const d1 = sandboxDirectorDrones[i];
if (!d1 || d1.life <= 0) continue;
for (let j = i + 1; j < sandboxDirectorDrones.length; j++) {
const d2 = sandboxDirectorDrones[j];
if (!d2 || d2.life <= 0) continue;
const dx = d2.x - d1.x;
const dy = d2.y - d1.y;
const dist = Math.hypot(dx, dy);
const minDist = (d1.radius || 12.5) + (d2.radius || 12.5);
if (dist < minDist && dist > 0.0001) {
const nx = dx / dist;
const ny = dy / dist;
const overlap = (minDist - dist) * 0.5;
d1.x -= nx * overlap;
d1.y -= ny * overlap;
d2.x += nx * overlap;
d2.y += ny * overlap;
d1.vx -= nx * 0.35;
d1.vy -= ny * 0.35;
d2.vx += nx * 0.35;
d2.vy += ny * 0.35;
}
}
}
for (let i = sandboxDirectorDrones.length - 1; i >= 0; i--) {
const d = sandboxDirectorDrones[i];
if (!d || d.life <= 0) continue;
for (let k = botBullets.length - 1; k >= 0; k--) {
const bb = botBullets[k];
if (!bb || bb.isDrone) continue;
const dx = bb.x - d.x;
const dy = bb.y - d.y;
const dist = Math.hypot(dx, dy);
const minDist = (d.radius || 12.5) + (bb.radius || 8);
if (dist < minDist && dist > 0.0001) {
const nx = dx / dist;
const ny = dy / dist;
const dDmg = (d.damage || 6) * 0.65;
const bDmg = (bb.damage || 10) * 0.65;
bb.damage -= dDmg;
d.droneHp = (typeof d.droneHp === 'number' ? d.droneHp : 18) - bDmg;
d.vx -= nx * 1.4;
d.vy -= ny * 1.4;
bb.vx += nx * 1.4;
bb.vy += ny * 1.4;
if (bb.damage <= 0.35) {
botBullets.splice(k, 1);
}
if (d.droneHp <= 0) {
d.life = 0;
spawnDyingDroneEffect({ ...d, color: player.color || '#00b2e1' });
sandboxDirectorDrones.splice(i, 1);
break;
}
}
}
}
}

function update(dtSec = 1 / 60) {
if (inMenu === true) {
updateAndDrawDyingDroneEffects(null, dtSec, false);
return;
}
if (!onlineConnected) {
updateLeaderboardBots();
}
updateSmoothStatLevels();
updateClassCardsAnimation();
if (sandboxPickerOpen || onlineWaitingState) {
if (!isOnlineMatchActive()) updateAmbientShapes();
else stepOnlineInterpolation(dtSec);
return;
}
if (spectatorCam.handoverBlend > 0) {
const blendAlpha = 1 - Math.pow(1 - 0.12, Math.max(0.25, Math.min(2.5, dtSec * 60)));
spectatorCam.x += (player.x - spectatorCam.x) * blendAlpha;
spectatorCam.y += (player.y - spectatorCam.y) * blendAlpha;
spectatorCam.handoverBlend *= Math.pow(0.86, Math.max(0.25, Math.min(2.5, dtSec * 60)));
if (spectatorCam.handoverBlend < 0.01 && Math.hypot(player.x - spectatorCam.x, player.y - spectatorCam.y) < 1.5) {
spectatorCam.handoverBlend = 0;
}
}
if (isGameOver) {
player.deathAlpha = Math.max(0, player.deathAlpha - 0.022);
player.displayHp += (0 - player.displayHp) * 0.25;
if (!isOnlineMatchActive()) updateAmbientShapes();
else stepOnlineInterpolation(dtSec);
if (!menuTriggeredOnDeath && player.deathAlpha <= 0.2) {
menuTriggeredOnDeath = true;
openMainMenu();
}
return;
}
const activeMode = GAME_MODES[currentModeIndex];
if (isOnlineMatchActive() && onlineConnected) {
checkLevelUpPoints();
updateTankScale();
let netMoveX = joysticks.move.dx;
let netMoveY = joysticks.move.dy;
if (keys['KeyW'] || keys['ArrowUp']) netMoveY -= 1;
if (keys['KeyS'] || keys['ArrowDown']) netMoveY += 1;
if (keys['KeyA'] || keys['ArrowLeft']) netMoveX -= 1;
if (keys['KeyD'] || keys['ArrowRight']) netMoveX += 1;
let netShooting = mouseDown || autofireEnabled;
if (joysticks.aim.active && Math.hypot(joysticks.aim.dx, joysticks.aim.dy) > 0.15) {
player.angle = Math.atan2(joysticks.aim.dy, joysticks.aim.dx);
netShooting = true;
} else if (autospinEnabled) {
player.angle += 0.014;
}
sendOnlineInput(netMoveX, netMoveY, player.angle, netShooting);
bullets.length = 0;
stepOnlineInterpolation(dtSec);
if (autoPassiveMode) {
if (selectedTankClass === 'auto_tank' || selectedTankClass === 'twin_auto' || selectedTankClass === 'trio_auto') {
player.autoTurretAngle = lerpAngleShortest(player.autoTurretAngle || 0, player.angle, 0.16);
} else if (selectedTankClass === 'auto_3' && Array.isArray(player.auto3Angles)) {
for (let idx = 0; idx < 3; idx++) {
const mountAngle = player.angle + (idx * 2 * Math.PI) / 3;
player.auto3Angles[idx] = lerpAngleShortest(player.auto3Angles[idx], mountAngle, 0.14);
}
} else if (selectedTankClass === 'heavy_3' && Array.isArray(player.heavy3Angles)) {
for (let idx = 0; idx < 3; idx++) {
const mountAngle = player.angle + (idx * 2 * Math.PI) / 3;
player.heavy3Angles[idx] = lerpAngleShortest(player.heavy3Angles[idx], mountAngle, 0.14);
}
} else if (selectedTankClass === 'auto_5' && Array.isArray(player.auto5Angles)) {
for (let idx = 0; idx < 5; idx++) {
const mountAngle = player.angle + (idx * 2 * Math.PI) / 5;
player.auto5Angles[idx] = lerpAngleShortest(player.auto5Angles[idx], mountAngle, 0.14);
}
} else if ((selectedTankClass === 'warden' || selectedTankClass === 'goliath' || selectedTankClass === 'overwatch') && Array.isArray(player.rearAutoAngles)) {
const mountAngles = [player.angle + 2.45, player.angle - 2.45];
for (let idx = 0; idx < 2; idx++) {
player.rearAutoAngles[idx] = lerpAngleShortest(player.rearAutoAngles[idx], mountAngles[idx], 0.14);
}
}
}
if (!onlinePlayers.some(p => p.id === onlineSelfId && p.barrelState)) {
player.recoilOffset *= Math.pow(0.92, dtSec * 60);
}
return;
}
let moveX = joysticks.move.dx;
let moveY = joysticks.move.dy;
if (keys['KeyW'] || keys['ArrowUp']) moveY -= 1;
if (keys['KeyS'] || keys['ArrowDown']) moveY += 1;
if (keys['KeyA'] || keys['ArrowLeft']) moveX -= 1;
if (keys['KeyD'] || keys['ArrowRight']) moveX += 1;
const moveMag = Math.hypot(moveX, moveY);
if (moveMag > 1) {
moveX /= moveMag;
moveY /= moveMag;
}
checkLevelUpPoints();
updateTankScale();
processDelayedTankShots();
player.speed = getEffectiveMoveSpeed();
player.maxHp = getEffectiveMaxHp();
player.reloadTime = getEffectiveReloadTime();
player.vx += (moveX * player.speed - player.vx) * 0.065;
player.vy += (moveY * player.speed - player.vy) * 0.065;
player.recoilVx *= 0.972;
player.recoilVy *= 0.972;
player.x += player.vx + player.recoilVx;
player.y += player.vy + player.recoilVy;
applySoftWorldBoundary();
let isShooting = mouseDown || autofireEnabled;
if (joysticks.aim.active && Math.hypot(joysticks.aim.dx, joysticks.aim.dy) > 0.15) {
player.angle = Math.atan2(joysticks.aim.dy, joysticks.aim.dx);
isShooting = true;
} else if (autospinEnabled) {
player.angle += 0.014;
if (player.angle > Math.PI * 2) player.angle -= Math.PI * 2;
}
if (player.reloadTimer > 0) player.reloadTimer--;
player.recoilOffset += player.recoilVel;
if (player.recoilOffset > 13) { player.recoilOffset = 13; player.recoilVel = 0; }
player.recoilVel += (-player.recoilOffset * 0.012);
player.recoilVel *= 0.91;
player.recoilOffset *= 0.965;
twinRecoilTop += twinRecoilTopVel;
if (twinRecoilTop > 12) { twinRecoilTop = 12; twinRecoilTopVel = 0; }
twinRecoilTopVel += (-twinRecoilTop * 0.014);
twinRecoilTopVel *= 0.90;
twinRecoilTop *= 0.962;
if (twinRecoilTop < 0.01 && Math.abs(twinRecoilTopVel) < 0.01) { twinRecoilTop = 0; twinRecoilTopVel = 0; }
twinRecoilBot += twinRecoilBotVel;
if (twinRecoilBot > 12) { twinRecoilBot = 12; twinRecoilBotVel = 0; }
twinRecoilBotVel += (-twinRecoilBot * 0.014);
twinRecoilBotVel *= 0.90;
twinRecoilBot *= 0.962;
if (twinRecoilBot < 0.01 && Math.abs(twinRecoilBotVel) < 0.01) { twinRecoilBot = 0; twinRecoilBotVel = 0; }
for (let i = 0; i < 3; i++) {
trioRecoils[i] += trioRecoilVels[i];
if (trioRecoils[i] > 13) { trioRecoils[i] = 13; trioRecoilVels[i] = 0; }
trioRecoilVels[i] += (-trioRecoils[i] * 0.014);
trioRecoilVels[i] *= 0.90;
trioRecoils[i] *= 0.962;
if (trioRecoils[i] < 0.01 && Math.abs(trioRecoilVels[i]) < 0.01) { trioRecoils[i] = 0; trioRecoilVels[i] = 0; }
}
flankRecoilBack += flankRecoilBackVel;
if (flankRecoilBack > 12) { flankRecoilBack = 12; flankRecoilBackVel = 0; }
flankRecoilBackVel += (-flankRecoilBack * 0.012);
flankRecoilBackVel *= 0.91;
flankRecoilBack *= 0.965;
if (flankRecoilBack < 0.01 && Math.abs(flankRecoilBackVel) < 0.01) { flankRecoilBack = 0; flankRecoilBackVel = 0; }
twinFlankRecoilBackTop += twinFlankRecoilBackTopVel;
if (twinFlankRecoilBackTop > 12) { twinFlankRecoilBackTop = 12; twinFlankRecoilBackTopVel = 0; }
twinFlankRecoilBackTopVel += (-twinFlankRecoilBackTop * 0.014);
twinFlankRecoilBackTopVel *= 0.90;
twinFlankRecoilBackTop *= 0.962;
if (twinFlankRecoilBackTop < 0.01 && Math.abs(twinFlankRecoilBackTopVel) < 0.01) { twinFlankRecoilBackTop = 0; twinFlankRecoilBackTopVel = 0; }
twinFlankRecoilBackBot += twinFlankRecoilBackBotVel;
if (twinFlankRecoilBackBot > 12) { twinFlankRecoilBackBot = 12; twinFlankRecoilBackBotVel = 0; }
twinFlankRecoilBackBotVel += (-twinFlankRecoilBackBot * 0.014);
twinFlankRecoilBackBotVel *= 0.90;
twinFlankRecoilBackBot *= 0.962;
if (twinFlankRecoilBackBot < 0.01 && Math.abs(twinFlankRecoilBackBotVel) < 0.01) { twinFlankRecoilBackBot = 0; twinFlankRecoilBackBotVel = 0; }
for (let tIdx = 0; tIdx < 3; tIdx++) {
triadRecoilTop[tIdx] += triadRecoilTopVel[tIdx];
if (triadRecoilTop[tIdx] > 12) { triadRecoilTop[tIdx] = 12; triadRecoilTopVel[tIdx] = 0; }
triadRecoilTopVel[tIdx] += (-triadRecoilTop[tIdx] * 0.014);
triadRecoilTopVel[tIdx] *= 0.90;
triadRecoilTop[tIdx] *= 0.962;
if (triadRecoilTop[tIdx] < 0.01 && Math.abs(triadRecoilTopVel[tIdx]) < 0.01) { triadRecoilTop[tIdx] = 0; triadRecoilTopVel[tIdx] = 0; }
triadRecoilBot[tIdx] += triadRecoilBotVel[tIdx];
if (triadRecoilBot[tIdx] > 12) { triadRecoilBot[tIdx] = 12; triadRecoilBotVel[tIdx] = 0; }
triadRecoilBotVel[tIdx] += (-triadRecoilBot[tIdx] * 0.014);
triadRecoilBotVel[tIdx] *= 0.90;
triadRecoilBot[tIdx] *= 0.962;
if (triadRecoilBot[tIdx] < 0.01 && Math.abs(triadRecoilBotVel[tIdx]) < 0.01) { triadRecoilBot[tIdx] = 0; triadRecoilBotVel[tIdx] = 0; }
}
jetBackRecoilTop += jetBackRecoilTopVel;
if (jetBackRecoilTop > 13) { jetBackRecoilTop = 13; jetBackRecoilTopVel = 0; }
jetBackRecoilTopVel += (-jetBackRecoilTop * 0.014);
jetBackRecoilTopVel *= 0.90;
jetBackRecoilTop *= 0.962;
if (jetBackRecoilTop < 0.01 && Math.abs(jetBackRecoilTopVel) < 0.01) { jetBackRecoilTop = 0; jetBackRecoilTopVel = 0; }
jetBackRecoilBot += jetBackRecoilBotVel;
if (jetBackRecoilBot > 13) { jetBackRecoilBot = 13; jetBackRecoilBotVel = 0; }
jetBackRecoilBotVel += (-jetBackRecoilBot * 0.014);
jetBackRecoilBotVel *= 0.90;
jetBackRecoilBot *= 0.962;
if (jetBackRecoilBot < 0.01 && Math.abs(jetBackRecoilBotVel) < 0.01) { jetBackRecoilBot = 0; jetBackRecoilBotVel = 0; }
repeaterSubRecoil += repeaterSubRecoilVel;
if (repeaterSubRecoil > 14) { repeaterSubRecoil = 14; repeaterSubRecoilVel = 0; }
repeaterSubRecoilVel += (-repeaterSubRecoil * 0.014);
repeaterSubRecoilVel *= 0.90;
repeaterSubRecoil *= 0.962;
if (repeaterSubRecoil < 0.01 && Math.abs(repeaterSubRecoilVel) < 0.01) { repeaterSubRecoil = 0; repeaterSubRecoilVel = 0; }
starStraightRecoil += starStraightRecoilVel;
if (starStraightRecoil > 13) { starStraightRecoil = 13; starStraightRecoilVel = 0; }
starStraightRecoilVel += (-starStraightRecoil * 0.014);
starStraightRecoilVel *= 0.90;
starStraightRecoil *= 0.962;
if (starStraightRecoil < 0.01 && Math.abs(starStraightRecoilVel) < 0.01) { starStraightRecoil = 0; starStraightRecoilVel = 0; }
starDiagRecoil += starDiagRecoilVel;
if (starDiagRecoil > 13) { starDiagRecoil = 13; starDiagRecoilVel = 0; }
starDiagRecoilVel += (-starDiagRecoil * 0.014);
starDiagRecoilVel *= 0.90;
starDiagRecoil *= 0.962;
if (starDiagRecoil < 0.01 && Math.abs(starDiagRecoilVel) < 0.01) { starDiagRecoil = 0; starDiagRecoilVel = 0; }
for (let rIdx = 0; rIdx < 4; rIdx++) {
rocketRearRecoil[rIdx] += rocketRearRecoilVel[rIdx];
if (rocketRearRecoil[rIdx] > 6.5) { rocketRearRecoil[rIdx] = 6.5; rocketRearRecoilVel[rIdx] = 0; }
rocketRearRecoilVel[rIdx] += (-rocketRearRecoil[rIdx] * 0.014);
rocketRearRecoilVel[rIdx] *= 0.90;
rocketRearRecoil[rIdx] *= 0.962;
if (rocketRearRecoil[rIdx] < 0.01 && Math.abs(rocketRearRecoilVel[rIdx]) < 0.01) { rocketRearRecoil[rIdx] = 0; rocketRearRecoilVel[rIdx] = 0; }
wingRearRecoil[rIdx] += wingRearRecoilVel[rIdx];
if (wingRearRecoil[rIdx] > 13) { wingRearRecoil[rIdx] = 13; wingRearRecoilVel[rIdx] = 0; }
wingRearRecoilVel[rIdx] += (-wingRearRecoil[rIdx] * 0.014);
wingRearRecoilVel[rIdx] *= 0.90;
wingRearRecoil[rIdx] *= 0.962;
if (wingRearRecoil[rIdx] < 0.01 && Math.abs(wingRearRecoilVel[rIdx]) < 0.01) { wingRearRecoil[rIdx] = 0; wingRearRecoilVel[rIdx] = 0; }
}
if (player.recoilOffset < 0.01 && Math.abs(player.recoilVel) < 0.01) {
player.recoilOffset = 0;
player.recoilVel = 0;
}
// Spring recoil for auto-turret
player.autoTurretRecoil += player.autoTurretRecoilVel;
if (player.autoTurretRecoil > 10) { player.autoTurretRecoil = 10; player.autoTurretRecoilVel = 0; }
player.autoTurretRecoilVel += (-player.autoTurretRecoil * 0.018);
player.autoTurretRecoilVel *= 0.89;
player.autoTurretRecoil *= 0.955;
if (player.autoTurretRecoil < 0.01 && Math.abs(player.autoTurretRecoilVel) < 0.01) {
player.autoTurretRecoil = 0;
player.autoTurretRecoilVel = 0;
}
if (player.autoTurretReload > 0) player.autoTurretReload--;
// Independent auto-turret logic in local Sandbox
if (isLocalSandboxActive() && (selectedTankClass === 'auto_tank' || selectedTankClass === 'twin_auto' || selectedTankClass === 'trio_auto')) {
if (autoPassiveMode) {
player.autoTurretAngle = lerpAngleShortest(player.autoTurretAngle || 0, player.angle, 0.16);
} else {
const range = 430;
let nearestTarget = null;
let nearestDist = range;
for (let bi = 0; bi < worldBots.length; bi++) {
const b = worldBots[bi];
if (!b || b.respawnTimer > 0 || b.hp <= 0) continue;
const d = Math.hypot(b.x - player.x, b.y - player.y);
if (d < nearestDist) {
nearestDist = d;
nearestTarget = { x: b.x, y: b.y };
}
}
for (let si = 0; si < shapes.length; si++) {
const s = shapes[si];
if (!s || s.dying) continue;
const d = Math.hypot(s.x - player.x, s.y - player.y);
if (d < nearestDist) {
nearestDist = d;
nearestTarget = { x: s.x, y: s.y };
}
}
if (nearestTarget) {
const targetAngle = Math.atan2(nearestTarget.y - player.y, nearestTarget.x - player.x);
player.autoTurretAngle = lerpAngleShortest(player.autoTurretAngle, targetAngle, 0.16);
if (player.autoTurretReload <= 0) {
spawnClassBullet(player.autoTurretAngle, 1.08, 6.4, 32, 0.42, 0.65, 26, 0);
player.autoTurretRecoilVel = Math.max(player.autoTurretRecoilVel, 1.35);
player.autoTurretRecoil = Math.min(10, Math.max(player.autoTurretRecoil, 3.2));
player.autoTurretReload = Math.max(18, Math.round(player.reloadTime * 0.62));
}
} else {
player.autoTurretAngle += 0.018;
if (player.autoTurretAngle > Math.PI * 2) player.autoTurretAngle -= Math.PI * 2;
}
}
}
// Spring recoil for Auto-3 turrets
if (!Array.isArray(player.auto3Angles) || player.auto3Angles.length !== 3) {
player.auto3Angles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
}
if (!Array.isArray(player.auto3Recoils) || player.auto3Recoils.length !== 3) {
player.auto3Recoils = [0, 0, 0];
}
if (!Array.isArray(player.auto3RecoilVels) || player.auto3RecoilVels.length !== 3) {
player.auto3RecoilVels = [0, 0, 0];
}
if (!Array.isArray(player.auto3Reloads) || player.auto3Reloads.length !== 3) {
player.auto3Reloads = [0, 0, 0];
}
for (let idx = 0; idx < 3; idx++) {
player.auto3Recoils[idx] += player.auto3RecoilVels[idx];
if (player.auto3Recoils[idx] > 10) { player.auto3Recoils[idx] = 10; player.auto3RecoilVels[idx] = 0; }
player.auto3RecoilVels[idx] += (-player.auto3Recoils[idx] * 0.018);
player.auto3RecoilVels[idx] *= 0.89;
player.auto3Recoils[idx] *= 0.955;
if (player.auto3Recoils[idx] < 0.01 && Math.abs(player.auto3RecoilVels[idx]) < 0.01) {
player.auto3Recoils[idx] = 0;
player.auto3RecoilVels[idx] = 0;
}
if (player.auto3Reloads[idx] > 0) player.auto3Reloads[idx]--;
}
// Independent 3 auto-turrets logic in local Sandbox
if (isLocalSandboxActive() && selectedTankClass === 'auto_3') {
if (autoPassiveMode) {
const r = player.radius > 0 ? player.radius : 26;
for (let idx = 0; idx < 3; idx++) {
const mountAngle = player.angle + (idx * 2 * Math.PI) / 3;
player.auto3Angles[idx] = lerpAngleShortest(player.auto3Angles[idx], mountAngle, 0.14);
}
} else {
const range = 450;
const sectorHalf = 1.35;
const r = player.radius > 0 ? player.radius : 26;
for (let idx = 0; idx < 3; idx++) {
const mountAngle = player.angle + (idx * 2 * Math.PI) / 3;
const mx = player.x + Math.cos(mountAngle) * r * 0.88;
const my = player.y + Math.sin(mountAngle) * r * 0.88;
let nearestTarget = null;
let nearestDist = range;
const considerTarget = (tx, ty) => {
const dx = tx - player.x;
const dy = ty - player.y;
const d = Math.hypot(dx, dy);
if (d >= nearestDist) return;
let angDiff = Math.atan2(dy, dx) - mountAngle;
while (angDiff > Math.PI) angDiff -= Math.PI * 2;
while (angDiff < -Math.PI) angDiff += Math.PI * 2;
if (Math.abs(angDiff) <= sectorHalf) {
nearestDist = d;
nearestTarget = { x: tx, y: ty };
}
};
for (let bi = 0; bi < worldBots.length; bi++) {
const b = worldBots[bi];
if (!b || b.respawnTimer > 0 || b.hp <= 0) continue;
considerTarget(b.x, b.y);
}
for (let si = 0; si < shapes.length; si++) {
const s = shapes[si];
if (!s || s.dying) continue;
considerTarget(s.x, s.y);
}
if (nearestTarget) {
const targetAngle = Math.atan2(nearestTarget.y - my, nearestTarget.x - mx);
player.auto3Angles[idx] = lerpAngleShortest(player.auto3Angles[idx], targetAngle, 0.16);
if (player.auto3Reloads[idx] <= 0) {
const shotAngle = player.auto3Angles[idx];
const cosS = Math.cos(shotAngle);
const sinS = Math.sin(shotAngle);
const gs = smoothGunScale;
const muzzleFromMount = r * 0.88;
const bx = mx + cosS * muzzleFromMount;
const by = my + sinS * muzzleFromMount;
const rangeLife = 36;
const bSpeed = getEffectiveBulletSpeed() * 1.12;
const bDamage = getEffectiveBulletDamage() * 0.48;
const bPen = getEffectiveBulletPenetration() * 0.72;
bullets.push({
x: bx,
y: by,
vx: cosS * bSpeed + player.vx * 0.12,
vy: sinS * bSpeed + player.vy * 0.12,
radius: 6.8 * gs,
color: player.color,
life: rangeLife,
maxLife: rangeLife,
damage: bDamage,
initialDamage: bDamage,
penetration: bPen,
hitCooldowns: new Map(),
piercePower: Math.max(1.4, bPen * 1.45)
});
player.auto3RecoilVels[idx] = Math.max(player.auto3RecoilVels[idx], 1.35);
player.auto3Recoils[idx] = Math.min(10, Math.max(player.auto3Recoils[idx], 3.2));
player.auto3Reloads[idx] = Math.max(18, Math.round(player.reloadTime * 0.62));
}
} else {
player.auto3Angles[idx] = lerpAngleShortest(player.auto3Angles[idx], mountAngle, 0.08);
}
}
}
}
// Spring recoil for Heavy-3 turrets
if (!Array.isArray(player.heavy3Angles) || player.heavy3Angles.length !== 3) {
player.heavy3Angles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
}
if (!Array.isArray(player.heavy3Recoils) || player.heavy3Recoils.length !== 3) {
player.heavy3Recoils = [0, 0, 0];
}
if (!Array.isArray(player.heavy3RecoilVels) || player.heavy3RecoilVels.length !== 3) {
player.heavy3RecoilVels = [0, 0, 0];
}
if (!Array.isArray(player.heavy3Reloads) || player.heavy3Reloads.length !== 3) {
player.heavy3Reloads = [0, 0, 0];
}
for (let idx = 0; idx < 3; idx++) {
player.heavy3Recoils[idx] += player.heavy3RecoilVels[idx];
if (player.heavy3Recoils[idx] > 12) { player.heavy3Recoils[idx] = 12; player.heavy3RecoilVels[idx] = 0; }
player.heavy3RecoilVels[idx] += (-player.heavy3Recoils[idx] * 0.018);
player.heavy3RecoilVels[idx] *= 0.89;
player.heavy3Recoils[idx] *= 0.955;
if (player.heavy3Recoils[idx] < 0.01 && Math.abs(player.heavy3RecoilVels[idx]) < 0.01) {
player.heavy3Recoils[idx] = 0;
player.heavy3RecoilVels[idx] = 0;
}
if (player.heavy3Reloads[idx] > 0) player.heavy3Reloads[idx]--;
}
// Independent 3 heavy-turrets logic in local Sandbox
if (isLocalSandboxActive() && selectedTankClass === 'heavy_3') {
if (autoPassiveMode) {
const r = player.radius > 0 ? player.radius : 26;
for (let idx = 0; idx < 3; idx++) {
const mountAngle = player.angle + (idx * 2 * Math.PI) / 3;
player.heavy3Angles[idx] = lerpAngleShortest(player.heavy3Angles[idx], mountAngle, 0.14);
}
} else {
const range = 470;
const sectorHalf = 1.35;
const r = player.radius > 0 ? player.radius : 26;
for (let idx = 0; idx < 3; idx++) {
const mountAngle = player.angle + (idx * 2 * Math.PI) / 3;
const mx = player.x + Math.cos(mountAngle) * r * 0.86;
const my = player.y + Math.sin(mountAngle) * r * 0.86;
let nearestTarget = null;
let nearestDist = range;
const considerTarget = (tx, ty) => {
const dx = tx - player.x;
const dy = ty - player.y;
const d = Math.hypot(dx, dy);
if (d >= nearestDist) return;
let angDiff = Math.atan2(dy, dx) - mountAngle;
while (angDiff > Math.PI) angDiff -= Math.PI * 2;
while (angDiff < -Math.PI) angDiff += Math.PI * 2;
if (Math.abs(angDiff) <= sectorHalf) {
nearestDist = d;
nearestTarget = { x: tx, y: ty };
}
};
for (let bi = 0; bi < worldBots.length; bi++) {
const b = worldBots[bi];
if (!b || b.respawnTimer > 0 || b.hp <= 0) continue;
considerTarget(b.x, b.y);
}
for (let si = 0; si < shapes.length; si++) {
const s = shapes[si];
if (!s || s.dying) continue;
considerTarget(s.x, s.y);
}
if (nearestTarget) {
const targetAngle = Math.atan2(nearestTarget.y - my, nearestTarget.x - mx);
player.heavy3Angles[idx] = lerpAngleShortest(player.heavy3Angles[idx], targetAngle, 0.14);
if (player.heavy3Reloads[idx] <= 0) {
const shotAngle = player.heavy3Angles[idx];
const cosS = Math.cos(shotAngle);
const sinS = Math.sin(shotAngle);
const gs = smoothGunScale;
const muzzleFromMount = r * 0.90;
const bx = mx + cosS * muzzleFromMount;
const by = my + sinS * muzzleFromMount;
const rangeLife = 40;
const bSpeed = getEffectiveBulletSpeed() * 0.98;
const bDamage = getEffectiveBulletDamage() * 1.32;
const bPen = getEffectiveBulletPenetration() * 1.28;
bullets.push({
x: bx,
y: by,
vx: cosS * bSpeed + player.vx * 0.12,
vy: sinS * bSpeed + player.vy * 0.12,
radius: 9.0 * gs,
color: player.color,
life: rangeLife,
maxLife: rangeLife,
damage: bDamage,
initialDamage: bDamage,
penetration: bPen,
hitCooldowns: new Map(),
piercePower: Math.max(1.4, bPen * 1.45)
});
player.heavy3RecoilVels[idx] = Math.max(player.heavy3RecoilVels[idx], 1.65);
player.heavy3Recoils[idx] = Math.min(12, Math.max(player.heavy3Recoils[idx], 4.2));
player.heavy3Reloads[idx] = Math.max(24, Math.round(76 * (player.reloadTime / 58)));
}
} else {
player.heavy3Angles[idx] = lerpAngleShortest(player.heavy3Angles[idx], mountAngle, 0.08);
}
}
}
}
// Spring recoil for Auto-5 turrets
if (!Array.isArray(player.auto5Angles) || player.auto5Angles.length !== 5) {
player.auto5Angles = [0, 1, 2, 3, 4].map(i => (i * 2 * Math.PI) / 5);
}
if (!Array.isArray(player.auto5Recoils) || player.auto5Recoils.length !== 5) {
player.auto5Recoils = [0, 0, 0, 0, 0];
}
if (!Array.isArray(player.auto5RecoilVels) || player.auto5RecoilVels.length !== 5) {
player.auto5RecoilVels = [0, 0, 0, 0, 0];
}
if (!Array.isArray(player.auto5Reloads) || player.auto5Reloads.length !== 5) {
player.auto5Reloads = [0, 0, 0, 0, 0];
}
for (let idx = 0; idx < 5; idx++) {
player.auto5Recoils[idx] += player.auto5RecoilVels[idx];
if (player.auto5Recoils[idx] > 10) { player.auto5Recoils[idx] = 10; player.auto5RecoilVels[idx] = 0; }
player.auto5RecoilVels[idx] += (-player.auto5Recoils[idx] * 0.018);
player.auto5RecoilVels[idx] *= 0.89;
player.auto5Recoils[idx] *= 0.955;
if (player.auto5Recoils[idx] < 0.01 && Math.abs(player.auto5RecoilVels[idx]) < 0.01) {
player.auto5Recoils[idx] = 0;
player.auto5RecoilVels[idx] = 0;
}
if (player.auto5Reloads[idx] > 0) player.auto5Reloads[idx]--;
}
// Independent 5 auto-turrets logic in local Sandbox
if (isLocalSandboxActive() && selectedTankClass === 'auto_5') {
if (autoPassiveMode) {
const r = player.radius > 0 ? player.radius : 26;
for (let idx = 0; idx < 5; idx++) {
const mountAngle = player.angle + (idx * 2 * Math.PI) / 5;
player.auto5Angles[idx] = lerpAngleShortest(player.auto5Angles[idx], mountAngle, 0.14);
}
} else {
const range = 450;
const sectorHalf = 1.25;
const r = player.radius > 0 ? player.radius : 26;
for (let idx = 0; idx < 5; idx++) {
const mountAngle = player.angle + (idx * 2 * Math.PI) / 5;
const mx = player.x + Math.cos(mountAngle) * r * 0.88;
const my = player.y + Math.sin(mountAngle) * r * 0.88;
let nearestTarget = null;
let nearestDist = range;
const considerTarget = (tx, ty) => {
const dx = tx - player.x;
const dy = ty - player.y;
const d = Math.hypot(dx, dy);
if (d >= nearestDist) return;
let angDiff = Math.atan2(dy, dx) - mountAngle;
while (angDiff > Math.PI) angDiff -= Math.PI * 2;
while (angDiff < -Math.PI) angDiff += Math.PI * 2;
if (Math.abs(angDiff) <= sectorHalf) {
nearestDist = d;
nearestTarget = { x: tx, y: ty };
}
};
for (let bi = 0; bi < worldBots.length; bi++) {
const b = worldBots[bi];
if (!b || b.respawnTimer > 0 || b.hp <= 0) continue;
considerTarget(b.x, b.y);
}
for (let si = 0; si < shapes.length; si++) {
const s = shapes[si];
if (!s || s.dying) continue;
considerTarget(s.x, s.y);
}
if (nearestTarget) {
const targetAngle = Math.atan2(nearestTarget.y - my, nearestTarget.x - mx);
player.auto5Angles[idx] = lerpAngleShortest(player.auto5Angles[idx], targetAngle, 0.16);
if (player.auto5Reloads[idx] <= 0) {
const shotAngle = player.auto5Angles[idx];
const cosS = Math.cos(shotAngle);
const sinS = Math.sin(shotAngle);
const gs = smoothGunScale;
const muzzleFromMount = r * 0.88;
const bx = mx + cosS * muzzleFromMount;
const by = my + sinS * muzzleFromMount;
const rangeLife = 36;
const bSpeed = getEffectiveBulletSpeed() * 1.12;
const bDamage = getEffectiveBulletDamage() * 0.48;
const bPen = getEffectiveBulletPenetration() * 0.72;
bullets.push({
x: bx,
y: by,
vx: cosS * bSpeed + player.vx * 0.12,
vy: sinS * bSpeed + player.vy * 0.12,
radius: 6.8 * gs,
color: player.color,
life: rangeLife,
maxLife: rangeLife,
damage: bDamage,
initialDamage: bDamage,
penetration: bPen,
hitCooldowns: new Map(),
piercePower: Math.max(1.4, bPen * 1.45)
});
player.auto5RecoilVels[idx] = Math.max(player.auto5RecoilVels[idx], 1.35);
player.auto5Recoils[idx] = Math.min(10, Math.max(player.auto5Recoils[idx], 3.2));
player.auto5Reloads[idx] = Math.max(16, Math.round(42 * (player.reloadTime / 58)));
}
} else {
player.auto5Angles[idx] = lerpAngleShortest(player.auto5Angles[idx], mountAngle, 0.08);
}
}
}
}
// Spring recoil for Warden / Goliath rear auto-turrets
if (!Array.isArray(player.rearAutoAngles) || player.rearAutoAngles.length !== 2) {
player.rearAutoAngles = [player.angle + 2.45, player.angle - 2.45];
}
if (!Array.isArray(player.rearAutoRecoils) || player.rearAutoRecoils.length !== 2) {
player.rearAutoRecoils = [0, 0];
}
if (!Array.isArray(player.rearAutoRecoilVels) || player.rearAutoRecoilVels.length !== 2) {
player.rearAutoRecoilVels = [0, 0];
}
if (!Array.isArray(player.rearAutoReloads) || player.rearAutoReloads.length !== 2) {
player.rearAutoReloads = [0, 0];
}
for (let idx = 0; idx < 2; idx++) {
player.rearAutoRecoils[idx] += player.rearAutoRecoilVels[idx];
if (player.rearAutoRecoils[idx] > 10) { player.rearAutoRecoils[idx] = 10; player.rearAutoRecoilVels[idx] = 0; }
player.rearAutoRecoilVels[idx] += (-player.rearAutoRecoils[idx] * 0.018);
player.rearAutoRecoilVels[idx] *= 0.89;
player.rearAutoRecoils[idx] *= 0.955;
if (player.rearAutoRecoils[idx] < 0.01 && Math.abs(player.rearAutoRecoilVels[idx]) < 0.01) {
player.rearAutoRecoils[idx] = 0;
player.rearAutoRecoilVels[idx] = 0;
}
if (player.rearAutoReloads[idx] > 0) player.rearAutoReloads[idx]--;
}
// Independent 2 rear auto-turrets logic in local Sandbox for Warden / Goliath
if (isLocalSandboxActive() && (selectedTankClass === 'warden' || selectedTankClass === 'goliath' || selectedTankClass === 'overwatch')) {
const mountAngles = [player.angle + 2.45, player.angle - 2.45];
if (autoPassiveMode) {
for (let idx = 0; idx < 2; idx++) {
player.rearAutoAngles[idx] = lerpAngleShortest(player.rearAutoAngles[idx], mountAngles[idx], 0.14);
}
} else {
const range = 450;
const sectorHalf = 1.35;
const r = player.radius > 0 ? player.radius : 26;
for (let idx = 0; idx < 2; idx++) {
const mountAngle = mountAngles[idx];
const mx = player.x + Math.cos(mountAngle) * r * 0.88;
const my = player.y + Math.sin(mountAngle) * r * 0.88;
let nearestTarget = null;
let nearestDist = range;
const considerTarget = (tx, ty) => {
const dx = tx - player.x;
const dy = ty - player.y;
const d = Math.hypot(dx, dy);
if (d >= nearestDist) return;
let angDiff = Math.atan2(dy, dx) - mountAngle;
while (angDiff > Math.PI) angDiff -= Math.PI * 2;
while (angDiff < -Math.PI) angDiff += Math.PI * 2;
if (Math.abs(angDiff) <= sectorHalf) {
nearestDist = d;
nearestTarget = { x: tx, y: ty };
}
};
for (let bi = 0; bi < worldBots.length; bi++) {
const b = worldBots[bi];
if (!b || b.respawnTimer > 0 || b.hp <= 0) continue;
considerTarget(b.x, b.y);
}
for (let si = 0; si < shapes.length; si++) {
const s = shapes[si];
if (!s || s.dying) continue;
considerTarget(s.x, s.y);
}
if (nearestTarget) {
const targetAngle = Math.atan2(nearestTarget.y - my, nearestTarget.x - mx);
player.rearAutoAngles[idx] = lerpAngleShortest(player.rearAutoAngles[idx], targetAngle, 0.16);
if (player.rearAutoReloads[idx] <= 0) {
const shotAngle = player.rearAutoAngles[idx];
const cosS = Math.cos(shotAngle);
const sinS = Math.sin(shotAngle);
const gs = smoothGunScale;
const muzzleFromMount = r * 0.88;
const bx = mx + cosS * muzzleFromMount;
const by = my + sinS * muzzleFromMount;
const rangeLife = 36;
const bSpeed = getEffectiveBulletSpeed() * 1.12;
const bDamage = getEffectiveBulletDamage() * 0.46;
const bPen = getEffectiveBulletPenetration() * 0.70;
bullets.push({
x: bx,
y: by,
vx: cosS * bSpeed + player.vx * 0.12,
vy: sinS * bSpeed + player.vy * 0.12,
radius: 6.8 * gs,
color: player.color,
life: rangeLife,
maxLife: rangeLife,
damage: bDamage,
initialDamage: bDamage,
penetration: bPen,
hitCooldowns: new Map(),
piercePower: Math.max(1.4, bPen * 1.45)
});
player.rearAutoRecoilVels[idx] = Math.max(player.rearAutoRecoilVels[idx], 1.35);
player.rearAutoRecoils[idx] = Math.min(10, Math.max(player.rearAutoRecoils[idx], 3.2));
player.rearAutoReloads[idx] = Math.max(18, Math.round(player.reloadTime * 0.62));
}
} else {
player.rearAutoAngles[idx] = lerpAngleShortest(player.rearAutoAngles[idx], mountAngle, 0.08);
}
}
}
}
if (isShooting && player.reloadTimer <= 0) {
shoot();
const activeCls = getTankClassDef(selectedTankClass);
const classIntervalMult = (selectedTankClass === 'falcon')
? TANK_CLASSES.wing.reloadMult
: (typeof activeCls.reloadMult === 'number' ? activeCls.reloadMult : 1.0);
let minReloadCap = 16;
if (isLocalSandboxActive() && selectedTankClass === 'machine_gun') {
minReloadCap = 7;
} else if (isLocalSandboxActive() && selectedTankClass === 'sprayer') {
minReloadCap = 6;
} else if (isLocalSandboxActive() && selectedTankClass === 'streamliner') {
minReloadCap = 24;
}
player.reloadTimer = Math.max(minReloadCap, Math.round(player.reloadTime * classIntervalMult));
}
for (let i = bullets.length - 1; i >= 0; i--) {
const b = bullets[i];
b.x += b.vx;
b.y += b.vy;
b.vx *= 0.968;
b.vy *= 0.968;
b.life--;
if (b.hitCooldowns) {
for (const [k, cd] of b.hitCooldowns.entries()) {
if (cd <= 1) b.hitCooldowns.delete(k);
else b.hitCooldowns.set(k, cd - 1);
}
}
if (b.life <= 0 || b.damage <= 0.4) {
bullets.splice(i, 1);
continue;
}
if (GAME_MODES[currentModeIndex]?.id === 'ffa') {
for (let k = botBullets.length - 1; k >= 0; k--) {
const bb = botBullets[k];
const bbKey = 'botBullet_' + k;
if (b.hitCooldowns && b.hitCooldowns.has(bbKey)) continue;
if (Math.hypot(b.x - bb.x, b.y - bb.y) < b.radius + bb.radius) {
const pDmg = b.damage * (b.penetration || 1) * 0.55;
const bDmg = bb.damage * 0.55;
bb.damage -= pDmg;
b.damage -= bDmg;
b.vx *= 0.84;
b.vy *= 0.84;
bb.vx *= 0.84;
bb.vy *= 0.84;
if (b.hitCooldowns) b.hitCooldowns.set(bbKey, 8);
if (bb.damage <= 0.35 || bb.life <= 0) {
botBullets.splice(k, 1);
}
if (b.damage <= 0.4) {
bullets.splice(i, 1);
break;
}
}
}
}
if (i >= bullets.length) continue;
for (let j = 0; j < shapes.length; j++) {
const s = shapes[j];
if (s.dying) continue;
const shapeKey = 'shape_' + j;
if (b.hitCooldowns && b.hitCooldowns.has(shapeKey)) continue;
const dist = Math.hypot(b.x - s.x, b.y - s.y);
if (dist < b.radius + s.radius) {
const tickMult = (b.pierceHits || 0) === 0 ? 0.36 : 0.24;
const dealt = Math.max(1.2, b.damage * (b.penetration || 1) * tickMult);
recordShapeDamage(s, 'player', dealt);
s.hp = Math.max(0, s.hp - dealt);
pulseShapeGlow(s, 0.38);
const pushScale = 0.075 / Math.pow(s.mass, 0.62);
s.vx += b.vx * pushScale;
s.vy += b.vy * pushScale;
b.pierceHits = (b.pierceHits || 0) + 1;
b.damage = b.damage * 0.76;
b.vx *= 0.945;
b.vy *= 0.945;
b.life = Math.max(0, b.life - 4);
if (b.hitCooldowns) b.hitCooldowns.set(shapeKey, 6);
if (s.hp <= 0) beginShapeDeath(s, 'player');
if (b.damage <= 0.35 || b.life <= 0) {
bullets.splice(i, 1);
break;
}
}
}
if (i >= bullets.length) continue;
const curB = bullets[i];
if (GAME_MODES[currentModeIndex]?.id === 'ffa') {
for (const bot of worldBots) {
if (bot.respawnTimer > 0) continue;
const botKey = 'bot_' + bot.id;
if (curB.hitCooldowns && curB.hitCooldowns.has(botKey)) continue;
if (Math.hypot(curB.x - bot.x, curB.y - bot.y) < curB.radius + bot.radius) {
const tickMultBot = (curB.pierceHits || 0) === 0 ? 0.36 : 0.24;
const dealt = Math.max(1.2, curB.damage * (curB.penetration || 1) * tickMultBot);
bot.hp = Math.max(0, bot.hp - dealt);
bot.aggroTargetId = 'player';
bot.aggroTimer = 210;
bot.recoilVx += curB.vx * 0.065;
bot.recoilVy += curB.vy * 0.065;
curB.pierceHits = (curB.pierceHits || 0) + 1;
curB.damage = curB.damage * 0.76;
curB.vx *= 0.945;
curB.vy *= 0.945;
curB.life = Math.max(0, curB.life - 4);
if (curB.hitCooldowns) curB.hitCooldowns.set(botKey, 6);
if (bot.hp <= 0) {
addScore(Math.max(150, Math.round(bot.score * 0.35)));
killBot(bot);
}
if (curB.damage <= 0.35 || curB.life <= 0) {
bullets.splice(i, 1);
break;
}
}
}
}
}
let isRammingAny = false;
for (let i = shapes.length - 1; i >= 0; i--) {
const s = shapes[i];
if (s.dying) {
s.x += s.vx * 0.4;
s.y += s.vy * 0.4;
s.vx *= 0.94;
s.vy *= 0.94;
s.angle += s.rotSpeed * 0.5;
s.deathAlpha -= 0.024;
s.deathExpand += 0.14;
s.displayHp += (0 - s.displayHp) * 0.25;
if (s.deathAlpha <= 0) shapes.splice(i, 1);
continue;
}
stepShapeEvolution(s);
s.x += s.vx;
s.y += s.vy;
const damping = 0.972 + Math.min(0.015, s.mass * 0.0014);
s.vx *= damping;
s.vy *= damping;
s.angle += s.rotSpeed;
s.glowIntensity += s.glowVel;
if (s.glowIntensity > 0.65) { s.glowIntensity = 0.65; s.glowVel = 0; }
s.glowVel += -s.glowIntensity * 0.0022;
s.glowVel *= 0.94;
s.glowIntensity *= 0.972;
if (s.glowIntensity < 0.003 && Math.abs(s.glowVel) < 0.0005) { s.glowIntensity = 0; s.glowVel = 0; }
if (s.x < s.radius) { s.x = s.radius; s.vx *= -1; }
if (s.x > getWorldSize() - s.radius) { s.x = getWorldSize() - s.radius; s.vx *= -1; }
if (s.y < s.radius) { s.y = s.radius; s.vy *= -1; }
if (s.y > getWorldSize() - s.radius) { s.y = getWorldSize() - s.radius; s.vy *= -1; }
const dx = player.x - s.x;
const dy = player.y - s.y;
const dist = Math.hypot(dx, dy);
const minDist = player.radius + s.radius;
if (dist < minDist && dist > 0) {
isRammingAny = true;
const overlap = minDist - dist;
const nx = dx / dist;
const ny = dy / dist;
const playerMass = 2.4;
const totalMass = playerMass + s.mass;
const playerResist = s.mass / totalMass;
const shapePush = playerMass / totalMass;
const playerSpeedMag = Math.hypot(player.vx + player.recoilVx, player.vy + player.recoilVy);
const ramFactor = 0.75 + Math.min(0.9, playerSpeedMag * 0.45);
player.recoilVx += nx * overlap * 0.018 * (0.35 + 0.65 * playerResist);
player.recoilVy += ny * overlap * 0.018 * (0.35 + 0.65 * playerResist);
player.vx *= 0.94;
player.vy *= 0.94;
s.x -= nx * overlap * 0.35 * shapePush;
s.y -= ny * overlap * 0.35 * shapePush;
s.vx -= nx * overlap * 0.055 * shapePush / Math.pow(s.mass, 0.42);
s.vy -= ny * overlap * 0.055 * shapePush / Math.pow(s.mass, 0.42);
const shapeRamDamage = 0.52 * ramFactor * activeMode.ramMult * getEffectiveBodyDamageMult();
const playerRamDamage = (0.22 + s.mass * 0.035) * ramFactor;
recordShapeDamage(s, 'player', shapeRamDamage);
s.hp = Math.max(0, s.hp - shapeRamDamage);
player.hp = Math.max(0, player.hp - playerRamDamage);
s.glowIntensity = Math.min(0.45, Math.max(s.glowIntensity, 0.22));
s.glowVel = Math.max(s.glowVel, 0.006);
if (s.hp <= 0) beginShapeDeath(s, 'player');
if (player.hp <= 0) {
absorbTankXpIntoShape(s, score);
isGameOver = true;
player.recoilOffset = 0;
player.recoilVel = 0;
flankRecoilBack = 0;
flankRecoilBackVel = 0;
menuTriggeredOnDeath = false;
autofireEnabled = false;
autospinEnabled = false;
joysticks.move.active = false;
joysticks.aim.active = false;
mouseDown = false;
break;
}
}
s.displayHp += (s.hp - s.displayHp) * 0.16;
if (Math.abs(s.hp - s.displayHp) < 0.05) s.displayHp = s.hp;
}
if (isGameOver) return;
player.displayHp += (player.hp - player.displayHp) * 0.16;
if (Math.abs(player.hp - player.displayHp) < 0.05) player.displayHp = player.hp;
if (!isRammingAny && player.hp < player.maxHp) {
player.hp = Math.min(player.maxHp, player.hp + getEffectiveRegenPerTick() * activeMode.regenMult);
}
updateSandboxDirectorDrones(dtSec);
}
function draw(dtSec = 1 / 60) {
ctx.fillStyle = '#dcdcdc';
ctx.fillRect(0, 0, canvas.width, canvas.height);
if (inMenu === true) {
return;
}
ctx.save();
ctx.scale(dpr, dpr);
function getActiveArenaWorldSize() {
if (inMenu) {
if (onlineConnected && typeof onlineWorldSize === 'number' && Number.isFinite(onlineWorldSize) && onlineWorldSize > 0) {
return onlineWorldSize;
}
return DEFAULT_WORLD_SIZE;
}
return getWorldSize();
}
ctx.save();
const arenaWorldSize = getActiveArenaWorldSize();
const baseCamZoom = getAntiCheatCamZoom();
const physDpr = window.devicePixelRatio || 1;
const physW = Math.max(320, window.innerWidth * physDpr);
const physH = Math.max(320, window.innerHeight * physDpr);
const fixedBaseScale = Math.max(physW / 1920, physH / 1080) * 0.90;
let camX = player.x;
let camY = player.y;
let camZoom = baseCamZoom;
if (inMenu) {
camX = spectatorCam.x;
camY = spectatorCam.y;
camZoom = fixedBaseScale * spectatorCam.zoom;
} else if (spectatorCam.handoverBlend > 0) {
const b = spectatorCam.handoverBlend;
camX = player.x + (spectatorCam.x - player.x) * b;
camY = player.y + (spectatorCam.y - player.y) * b;
const specZoom = fixedBaseScale * spectatorCam.zoom;
camZoom = baseCamZoom + (specZoom - baseCamZoom) * b;
}
ctx.translate(width / 2, height / 2);
ctx.scale(camZoom, camZoom);
ctx.translate(-camX, -camY);
const viewWorldW = width / camZoom;
const viewWorldH = height / camZoom;
const worldLeft = camX - viewWorldW / 2;
const worldTop = camY - viewWorldH / 2;
const gridSize = 45;
ctx.strokeStyle = 'rgba(0, 0, 0, 0.05)';
ctx.lineWidth = 2;
ctx.beginPath();
for (let x = 0; x <= arenaWorldSize; x += gridSize) {
ctx.moveTo(x, 0);
ctx.lineTo(x, arenaWorldSize);
}
for (let y = 0; y <= arenaWorldSize; y += gridSize) {
ctx.moveTo(0, y);
ctx.lineTo(arenaWorldSize, y);
}
ctx.stroke();
ctx.save();
const outerX = worldLeft - 140;
const outerY = worldTop - 140;
const outerW = viewWorldW + 280;
const outerH = viewWorldH + 280;
ctx.beginPath();
ctx.rect(outerX, outerY, outerW, outerH);
ctx.rect(0, 0, arenaWorldSize, arenaWorldSize);
ctx.fillStyle = 'rgba(26, 26, 26, 0.24)';
ctx.fill('evenodd');
ctx.restore();
if (GAME_MODES[currentModeIndex]?.id === '2tdm') {
const baseW = 680;
ctx.fillStyle = 'rgba(0, 178, 225, 0.16)';
ctx.fillRect(0, 0, baseW, arenaWorldSize);
ctx.fillStyle = 'rgba(0, 178, 225, 0.42)';
ctx.fillRect(baseW - 3, 0, 3, arenaWorldSize);
ctx.fillStyle = 'rgba(252, 118, 119, 0.16)';
ctx.fillRect(arenaWorldSize - baseW, 0, baseW, arenaWorldSize);
ctx.fillStyle = 'rgba(252, 118, 119, 0.42)';
ctx.fillRect(arenaWorldSize - baseW, 0, 3, arenaWorldSize);
}
ctx.strokeStyle = 'rgba(24, 24, 24, 0.45)';
ctx.lineWidth = 10;
ctx.strokeRect(0, 0, arenaWorldSize, arenaWorldSize);
const useOnlineRender = (inMenu || isOnlineMatchActive()) && onlineConnected;
const renderShapes = useOnlineRender ? onlineShapes : shapes;
for (const s of renderShapes) {
const softColor = blendHexColor(s.color, '#ffffff', s.glowIntensity || 0);
ctx.save();
if (s.dying) ctx.globalAlpha = Math.max(0, s.deathAlpha);
const renderRadius = s.radius + (s.dying ? s.deathExpand : 0);
if (s.is3d === true) {
draw3DPolyhedronShape(ctx, s.x, s.y, renderRadius, s.sides, s.angle, softColor, lastFrameTimeMs / 1000);
} else {
drawRoundedPolygon(ctx, s.x, s.y, renderRadius, s.sides, s.angle, s.corner || 3.5, softColor, 5.5);
}
if (!s.dying && typeof s.hp === 'number' && typeof s.maxHp === 'number' && s.maxHp > 0 && s.hp > 0 && s.hp < s.maxHp - 0.1) {
const drawHpVal = useOnlineRender ? s.hp : (s.displayHp ?? s.hp);
if (typeof drawHpVal === 'number' && drawHpVal > 0 && drawHpVal < s.maxHp - 0.1) {
const barY = s.y + s.radius + 12;
drawHealthBar(ctx, s.x, barY, s.radius * 1.8, 8, drawHpVal, s.maxHp, s.color);
}
}
ctx.restore();
}
if (!inMenu) {
if (isLocalSandboxActive() && (selectedTankClass === 'director' || selectedTankClass === 'overseer' || selectedTankClass === 'overguard')) {
for (const d of sandboxDirectorDrones) {
if (!d || d.life <= 0) continue;
ctx.save();
drawRoundedPolygon(ctx, d.x, d.y, d.radius * 1.15, 3, d.angle || 0, 2.5, d.color || player.color || '#00b2e1', 4.5);
ctx.restore();
}
}
updateAndDrawDyingDroneEffects(ctx, dtSec, true);
for (const b of bullets) {
const lifeRatio = Math.max(0, b.life / Math.max(1, b.maxLife));
const dmgRatio = b.initialDamage ? Math.max(0.25, Math.min(1, b.damage / b.initialDamage)) : 1;
const darkness = Math.round((1 - dmgRatio) * 38);
const fillCol = darkenColor(b.color, darkness);
const fadeFactor = Math.max(0, Math.min(1, Math.pow(lifeRatio, 2.2) * 1.35));
ctx.save();
ctx.globalAlpha = fadeFactor;
ctx.beginPath();
ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
ctx.fillStyle = fillCol;
ctx.fill();
ctx.lineWidth = 4.5;
ctx.strokeStyle = darkenColor(fillCol, 28);
ctx.stroke();
ctx.restore();
}
if (!inMenu && player.alive !== false && player.hp > 0) {
const alphaVal = Math.max(0, player.deathAlpha);
if (alphaVal < 0.999) {
const ghostSize = deathGhostCanvas.width;
deathGhostCtx.clearRect(0, 0, ghostSize, ghostSize);
drawActiveTankBodyAndBarrels(deathGhostCtx, ghostSize / 2, ghostSize / 2, player.angle, selectedTankClass, player.color, player.recoilOffset, flankRecoilBack);
ctx.save();
ctx.globalAlpha = alphaVal;
ctx.drawImage(deathGhostCanvas, player.x - ghostSize / 2, player.y - ghostSize / 2);
ctx.restore();
} else {
drawActiveTankBodyAndBarrels(ctx, player.x, player.y, player.angle, selectedTankClass, player.color, player.recoilOffset, flankRecoilBack);
}
if (!isGameOver) {
const selfHpColor = player.color || '#00b2e1';
drawHealthBar(ctx, player.x, player.y + player.radius + 14, 52, 9, player.displayHp, player.maxHp, selfHpColor);
drawPlayerChatBubbles(ctx, 'self_' + (onlineSelfId || 'player'), player.x, player.y, player.radius, false, player.chatMessages, true, lastFrameTimeMs, dtSec);
}
}
}
if (inMenu || GAME_MODES[currentModeIndex]?.id === 'ffa' || GAME_MODES[currentModeIndex]?.id === '2tdm') {
const renderBots = useOnlineRender ? onlineBots : worldBots;
for (const bot of renderBots) {
if (bot.respawnTimer > 0) continue;
const botClass = bot.tankClass || 'tank';
const clsDef = getTankClassDef(botClass);
const bRadius = bot.radius || 26;
const bRecoil = bot.recoilOffset || 0;
const bBackRecoil = bot.backRecoilOffset || 0;
const bAngle = bot.angle || 0;
const bColor = (GAME_MODES[currentModeIndex]?.id === '2tdm' && (bot.team === 'blue' || bot.team === 'red')) ? (bot.team === 'blue' ? '#00b2e1' : '#fc7677') : (bot.color || '#fc7677');
ctx.save();
ctx.translate(bot.x, bot.y);
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, 30);
const bKick = Math.max(0, bRecoil) * 0.72;
function drawBotGun(gx, gy, gw, gh, r = 3) {
const sx = gx <= 2 ? gx - bKick * 0.25 : gx;
ctx.beginPath();
ctx.roundRect(sx, gy, gw, gh, r);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = 5;
ctx.strokeStyle = barrelStroke;
ctx.stroke();
}
ctx.save();
ctx.rotate(bAngle);
const botScale = bRadius / 26;
ctx.scale(botScale, botScale);
const bBs = bot.barrelState || null;
if (botClass === 'defender') {
for (let k = 0; k < 4; k++) {
ctx.save();
ctx.rotate((k * Math.PI) / 2);
ctx.beginPath();
ctx.moveTo(0, -16);
ctx.lineTo(68, -9.5);
ctx.lineTo(68, 9.5);
ctx.lineTo(0, 16);
ctx.closePath();
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = 5;
ctx.strokeStyle = barrelStroke;
ctx.lineJoin = 'round';
ctx.stroke();
ctx.restore();
}
} else if (botClass === 'twin') {
drawBotGun(0 - (bBs ? bBs.twinRecoilTop : bRecoil), -18.5, 44, 18.5, 2.5);
drawBotGun(0 - (bBs ? bBs.twinRecoilBot : bRecoil), 0, 44, 18.5, 2.5);
} else if (botClass === 'sniper') {
drawBotGun(0 - bRecoil, -9.5, 55, 19, 3);
} else if (botClass === 'longshot') {
drawBotGun(0 - bRecoil, -11.25, 64, 22.5, 3.2);
} else if (botClass === 'repeater') {
drawBotGun(24 - (bBs ? bBs.repeaterSubRecoil : bRecoil), -8.2, 36, 16.4, 2.8);
drawBotGun(0 - bRecoil, -9.5, 55, 19, 3);
} else if (botClass === 'deadeye') {
drawBotGun(0 - bRecoil, -12.77, 74.56, 25.54, 3.4);
} else if (botClass === 'heavy') {
drawBotGun(0 - bRecoil, -13.25, 45, 26.5, 3.2);
} else if (botClass === 'big') {
drawBotGun(0 - bRecoil, -15.5, 46, 31, 3.5);
} else if (botClass === 'machine_gun') {
ctx.save();
ctx.scale(botScale, botScale);
drawMachineGunBarrels(ctx, bRecoil, 1.0, 5, 30);
ctx.restore();
} else if (botClass === 'sprayer') {
ctx.save();
ctx.scale(botScale, botScale);
drawSprayerBarrels(ctx, bRecoil, bBs ? bBs.repeaterSubRecoil : bRecoil, 1.0, 5, 30);
ctx.restore();
} else if (botClass === 'streamliner') {
drawStreamlinerBarrels(ctx, bRecoil, 1.0, 5, 30);
} else if (botClass === 'mega') {
drawBotGun(0 - bRecoil, -19.0, 52, 38, 4.2);
} else if (botClass === 'director') {
ctx.beginPath();
ctx.moveTo(0 - bRecoil, -10.5);
ctx.lineTo(35.5 - bRecoil, -16.5);
ctx.lineTo(35.5 - bRecoil, 16.5);
ctx.lineTo(0 - bRecoil, 10.5);
ctx.closePath();
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = 5;
ctx.strokeStyle = barrelStroke;
ctx.lineJoin = 'round';
ctx.stroke();
} else if (botClass === 'flank_guard') {
drawBotGun(0 - bRecoil, -10.5, 43, 21, 3);
drawBotGun(-39 + (bBs ? bBs.flankRecoilBack : bBackRecoil), -9.5, 39, 19, 3);
} else if (botClass === 'twin_flank') {
drawBotGun(0 - (bBs ? bBs.twinRecoilTop : bRecoil), -18.5, 44, 18.5, 2.5);
drawBotGun(0 - (bBs ? bBs.twinRecoilBot : bRecoil), 0, 44, 18.5, 2.5);
drawBotGun(-44 + (bBs ? bBs.twinFlankRecoilBackTop : bRecoil), -18.5, 44, 18.5, 2.5);
drawBotGun(-44 + (bBs ? bBs.twinFlankRecoilBackBot : bRecoil), 0, 44, 18.5, 2.5);
} else if (botClass === 'crossfire') {
drawBotGun(0 - bRecoil, -10.5, 44, 21, 3);
drawBotGun(-44 + bRecoil, -10.5, 44, 21, 3);
drawBotGun(-10.5, -44 + bRecoil, 21, 44, 3);
drawBotGun(-10.5, 0 - bRecoil, 21, 44, 3);
} else if (botClass === 'star') {
const sDiag = bBs ? bBs.starDiagRecoil : bRecoil;
const sStr = bBs ? bBs.starStraightRecoil : bRecoil;
for (let d = 0; d < 4; d++) {
ctx.save();
ctx.rotate((Math.PI / 4) + (d * Math.PI) / 2);
drawBotGun(0 - sDiag, -10.5, 44, 21, 3);
ctx.restore();
}
for (let s = 0; s < 4; s++) {
ctx.save();
ctx.rotate((s * Math.PI) / 2);
drawBotGun(0 - sStr, -10.5, 44, 21, 3);
ctx.restore();
}
} else if (botClass === 'triad') {
for (let tIdx = 0; tIdx < TRIAD_BRANCH_ANGLES.length; tIdx++) {
ctx.save();
ctx.rotate(TRIAD_BRANCH_ANGLES[tIdx]);
drawBotGun(0 - (bBs ? bBs.triadRecoilTop[tIdx] : bRecoil), -18.5, 44, 18.5, 2.5);
drawBotGun(0 - (bBs ? bBs.triadRecoilBot[tIdx] : bRecoil), 0, 44, 18.5, 2.5);
ctx.restore();
}
} else if (botClass === 'jet') {
drawBotGun(0 - bRecoil, -10.5, 43, 21, 3);
ctx.save();
ctx.rotate(Math.PI - 0.42);
drawBotGun(0 - (bBs ? bBs.jetBackRecoilTop : bRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + 0.42);
drawBotGun(0 - (bBs ? bBs.jetBackRecoilBot : bRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
} else if (botClass === 'rammer') {
drawBotGun(0 - bRecoil, -15.5, 46, 31, 3.5);
ctx.save();
ctx.rotate(Math.PI - 0.42);
drawBotGun(0 - (bBs ? bBs.jetBackRecoilTop : bRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + 0.42);
drawBotGun(0 - (bBs ? bBs.jetBackRecoilBot : bRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
} else if (botClass === 'dart') {
drawBotGun(0 - bRecoil, -11.25, 64, 22.5, 3.2);
ctx.save();
ctx.rotate(Math.PI - 0.42);
drawBotGun(0 - (bBs ? bBs.jetBackRecoilTop : bRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + 0.42);
drawBotGun(0 - (bBs ? bBs.jetBackRecoilBot : bRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
} else if (botClass === 'viper') {
drawBotGun(24 - (bBs ? bBs.repeaterSubRecoil : bRecoil), -8.2, 36, 16.4, 2.8);
drawBotGun(0 - bRecoil, -9.5, 55, 19, 3);
ctx.save();
ctx.rotate(Math.PI - 0.42);
drawBotGun(0 - (bBs ? bBs.jetBackRecoilTop : bRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + 0.42);
drawBotGun(0 - (bBs ? bBs.jetBackRecoilBot : bRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
} else if (botClass === 'hornet') {
drawBotGun(0 - (bBs ? bBs.twinRecoilTop : bRecoil), -18.5, 44, 18.5, 2.5);
drawBotGun(0 - (bBs ? bBs.twinRecoilBot : bRecoil), 0, 44, 18.5, 2.5);
ctx.save();
ctx.rotate(Math.PI - 0.42);
drawBotGun(0 - (bBs ? bBs.jetBackRecoilTop : bRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + 0.42);
drawBotGun(0 - (bBs ? bBs.jetBackRecoilBot : bRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
} else if (botClass === 'rocket') {
drawBotGun(0 - bRecoil, -10.5, 43, 21, 3);
const rDefs = [
{ a: 132 * Math.PI / 180, l: 43 * 0.90 },
{ a: -132 * Math.PI / 180, l: 43 * 0.90 },
{ a: 150 * Math.PI / 180, l: 43 * 0.98 },
{ a: -150 * Math.PI / 180, l: 43 * 0.98 }
];
for (let r = 0; r < rDefs.length; r++) {
ctx.save();
ctx.rotate(rDefs[r].a);
drawBotGun(0 - (bBs ? bBs.rocketRearRecoil[r] : bRecoil), -10.5, rDefs[r].l, 21, 3);
ctx.restore();
}
} else if (botClass === 'wing' || botClass === 'falcon') {
for (let w = 0; w < WING_BACK_SPREAD_ANGLES.length; w++) {
ctx.save();
ctx.rotate(Math.PI + WING_BACK_SPREAD_ANGLES[w]);
drawBotGun(0 - (bBs ? bBs.wingRearRecoil[w] : bRecoil), -10.5, 42, 21, 3);
ctx.restore();
}
drawBotGun(0 - bRecoil, -10.5, 43, 21, 3);
} else if (botClass === 'triple_shot') {
const spread = 0.65;
for (const a of [-spread, spread]) {
ctx.save();
ctx.rotate(a);
drawBotGun(0 - bRecoil, -9.5, 43, 19, 2.5);
ctx.restore();
}
drawBotGun(0 - bRecoil, -9.5, 43, 19, 2.5);
} else if (botClass === 'twin_auto' || botClass === 'overwatch') {
drawBotGun(0 - (bBs ? bBs.twinRecoilTop : bRecoil), -18.5, 44, 18.5, 2.5);
drawBotGun(0 - (bBs ? bBs.twinRecoilBot : bRecoil), 0, 44, 18.5, 2.5);
} else if (botClass === 'trio' || botClass === 'trio_auto') {
const tRec = (bBs && Array.isArray(bBs.trioRecoils) && bBs.trioRecoils.length === 3) ? bBs.trioRecoils : [bRecoil, bRecoil, bRecoil];
drawBotGun(0 - tRec[0], -18.5, 42, 16, 2.5);
drawBotGun(0 - tRec[1], 2.5, 42, 16, 2.5);
drawBotGun(0 - tRec[2], -8.5, 49, 17, 2.5);
} else if (botClass === 'rearplet') {
const tRec = (bBs && Array.isArray(bBs.trioRecoils) && bBs.trioRecoils.length === 3) ? bBs.trioRecoils : [bRecoil, bRecoil, bRecoil];
drawBotGun(0 - tRec[0], -18.5, 42, 16, 2.5);
drawBotGun(0 - tRec[1], 2.5, 42, 16, 2.5);
drawBotGun(0 - tRec[2], -8.5, 49, 17, 2.5);
ctx.save();
ctx.rotate(Math.PI);
drawBotGun(0 - (bBs ? bBs.flankRecoilBack : bBackRecoil), -9.5, 39, 19, 3);
ctx.restore();
} else if (botClass === 'penta_shot') {
drawPentaShotBarrels(ctx, bRecoil, 1.0, 5, 30);
} else if (botClass === 'spread_shot') {
drawSpreadShotBarrels(ctx, bRecoil, 1.0, 5, 30);
} else if (botClass === 'auto_3' || botClass === 'heavy_3' || botClass === 'auto_5') {
// Multi-turret class has no front gun; turrets drawn under the body below
} else {
drawBotGun(0 - bRecoil, -11, 44, 22, 3);
}
ctx.restore();
if (botClass === 'auto_3') {
drawAuto3Turrets(ctx, bAngle, bot.auto3Angles, (bBs && bBs.auto3Recoils) || bot.auto3Recoils, bRadius, 4.5);
} else if (botClass === 'heavy_3') {
drawHeavy3Turrets(ctx, bAngle, bot.heavy3Angles, (bBs && bBs.heavy3Recoils) || bot.heavy3Recoils, bRadius, 4.5);
} else if (botClass === 'auto_5') {
drawAuto5Turrets(ctx, bAngle, bot.auto5Angles, (bBs && bBs.auto5Recoils) || bot.auto5Recoils, bRadius, 4.5);
} else if (botClass === 'warden' || botClass === 'goliath' || botClass === 'overwatch') {
drawRearAutoTurrets(ctx, bAngle, bot.rearAutoAngles, (bBs && bBs.rearAutoRecoils) || bot.rearAutoRecoils, bRadius, 4.5);
}
ctx.beginPath();
ctx.arc(0, 0, bRadius, 0, Math.PI * 2);
ctx.fillStyle = bColor;
ctx.fill();
ctx.lineWidth = 5.5;
ctx.strokeStyle = darkenColor(bColor, 28);
ctx.stroke();
if (botClass === 'auto_tank' || botClass === 'twin_auto' || botClass === 'trio_auto') {
const bAutoAng = typeof bot.autoTurretAngle === 'number' ? bot.autoTurretAngle : bAngle;
const bAutoRec = (bBs && typeof bBs.autoTurretRecoil === 'number') ? bBs.autoTurretRecoil : 0;
drawAutoTurret(ctx, bAutoAng, bAutoRec, bColor, botScale, 4.2, 4.2);
}
ctx.font = DIEP_CANVAS_FONT;
ctx.textAlign = 'center';
ctx.textBaseline = 'bottom';
drawStyledNickText(ctx, bot.name, 0, -bRadius - 10, 3.5, true);
ctx.restore();
const botHpColor = GAME_MODES[currentModeIndex]?.id === '2tdm' ? bColor : '#fc7677';
drawHealthBar(ctx, bot.x, bot.y + bRadius + 14, 52, 9, bot.displayHp ?? bot.hp, bot.maxHp, botHpColor);
drawPlayerChatBubbles(ctx, 'bot_' + bot.id, bot.x, bot.y, bRadius, true, bot.chatMessages, false, lastFrameTimeMs, dtSec);
}
const renderNetBullets = useOnlineRender ? onlineBullets : botBullets;
for (const bb of renderNetBullets) {
const lifeRatio = Math.max(0, (bb.life ?? 20) / Math.max(1, bb.maxLife ?? 35));
const fadeFactor = Math.max(0, Math.min(1, Math.pow(lifeRatio, 2.2) * 1.35));
const bCol = (GAME_MODES[currentModeIndex]?.id === '2tdm') ? ((bb.team === 'blue' || bb.color === '#00b2e1') ? '#00b2e1' : '#fc7677') : ((bb.ownerId && bb.ownerId === onlineSelfId) ? (player.color || '#00b2e1') : '#fc7677');
ctx.save();
ctx.globalAlpha = fadeFactor;
if (bb.isDrone === true) {
drawRoundedPolygon(ctx, bb.x, bb.y, (bb.radius || 13) * 1.15, 3, bb.renderMoveAngle || 0, 2.5, bCol, 4.5);
} else {
ctx.beginPath();
ctx.arc(bb.x, bb.y, bb.radius || 9, 0, Math.PI * 2);
ctx.fillStyle = bCol;
ctx.fill();
ctx.lineWidth = 4.5;
ctx.strokeStyle = darkenColor(bCol, 28);
ctx.stroke();
}
ctx.restore();
}
if (isOnlineMatchActive() && onlineConnected) {
for (const op of onlinePlayers) {
if (!op || op.id === onlineSelfId || op.hp <= 0 || op.alive === false) continue;
const opClass = op.tankClass || 'tank';
const opRadius = op.radius || 26;
const opRecoil = op.recoil || 0;
const opAngle = op.angle || 0;
const opColor = (GAME_MODES[currentModeIndex]?.id === '2tdm' && (op.team === 'blue' || op.team === 'red')) ? (op.team === 'blue' ? '#00b2e1' : '#fc7677') : '#fc7677';
ctx.save();
ctx.translate(op.x, op.y);
const barrelColor = '#999999';
const barrelStroke = darkenColor(barrelColor, 30);
const opKick = Math.max(0, opRecoil) * 0.72;
function drawNetGun(gx, gy, gw, gh, r = 3) {
const sx = gx <= 2 ? gx - opKick * 0.25 : gx;
ctx.beginPath();
ctx.roundRect(sx, gy, gw, gh, r);
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = 5;
ctx.strokeStyle = barrelStroke;
ctx.stroke();
}
ctx.save();
ctx.rotate(opAngle);
const opScale = opRadius / 26;
ctx.scale(opScale, opScale);
const opBs = op.barrelState || null;
if (opClass === 'twin') {
drawNetGun(0 - (opBs ? opBs.twinRecoilTop : opRecoil), -18.5, 44, 18.5, 2.5);
drawNetGun(0 - (opBs ? opBs.twinRecoilBot : opRecoil), 0, 44, 18.5, 2.5);
} else if (opClass === 'sniper') {
drawNetGun(0 - opRecoil, -9.5, 55, 19, 3);
} else if (opClass === 'longshot') {
drawNetGun(0 - opRecoil, -11.25, 64, 22.5, 3.2);
} else if (opClass === 'repeater') {
drawNetGun(24 - (opBs ? opBs.repeaterSubRecoil : opRecoil), -8.2, 36, 16.4, 2.8);
drawNetGun(0 - opRecoil, -9.5, 55, 19, 3);
} else if (opClass === 'deadeye') {
drawNetGun(0 - opRecoil, -12.77, 74.56, 25.54, 3.4);
} else if (opClass === 'heavy') {
drawNetGun(0 - opRecoil, -13.25, 45, 26.5, 3.2);
} else if (opClass === 'big') {
drawNetGun(0 - opRecoil, -15.5, 46, 31, 3.5);
} else if (opClass === 'machine_gun') {
ctx.save();
ctx.scale(opScale, opScale);
drawMachineGunBarrels(ctx, opRecoil, 1.0, 5, 30);
ctx.restore();
} else if (opClass === 'sprayer') {
ctx.save();
ctx.scale(opScale, opScale);
drawSprayerBarrels(ctx, opRecoil, opBs ? opBs.repeaterSubRecoil : opRecoil, 1.0, 5, 30);
ctx.restore();
} else if (opClass === 'streamliner') {
drawStreamlinerBarrels(ctx, opRecoil, 1.0, 5, 30);
} else if (opClass === 'mega') {
drawNetGun(0 - opRecoil, -19.0, 52, 38, 4.2);
} else if (opClass === 'director') {
ctx.beginPath();
ctx.moveTo(0 - opRecoil, -10.5);
ctx.lineTo(35.5 - opRecoil, -16.5);
ctx.lineTo(35.5 - opRecoil, 16.5);
ctx.lineTo(0 - opRecoil, 10.5);
ctx.closePath();
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = 5;
ctx.strokeStyle = barrelStroke;
ctx.lineJoin = 'round';
ctx.stroke();
} else if (opClass === 'overseer') {
const recA = (opBs && typeof opBs.droneRecoilA === 'number') ? opBs.droneRecoilA : opRecoil;
const recB = (opBs && typeof opBs.droneRecoilB === 'number') ? opBs.droneRecoilB : opRecoil;
for (const [ang, rec] of [[Math.PI / 2, recA], [-Math.PI / 2, recB]]) {
ctx.save();
ctx.rotate(ang);
ctx.beginPath();
ctx.moveTo(0 - rec, -10.5);
ctx.lineTo(35.5 - rec, -16.5);
ctx.lineTo(35.5 - rec, 16.5);
ctx.lineTo(0 - rec, 10.5);
ctx.closePath();
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = 5;
ctx.strokeStyle = barrelStroke;
ctx.lineJoin = 'round';
ctx.stroke();
ctx.restore();
}
} else if (opClass === 'overguard') {
drawNetGun(0 - opRecoil, -11, 44, 22, 3);
const recA = (opBs && typeof opBs.droneRecoilA === 'number') ? opBs.droneRecoilA : opRecoil;
const recB = (opBs && typeof opBs.droneRecoilB === 'number') ? opBs.droneRecoilB : opRecoil;
for (const [ang, rec] of [[142 * Math.PI / 180, recA], [-142 * Math.PI / 180, recB]]) {
ctx.save();
ctx.rotate(ang);
ctx.beginPath();
ctx.moveTo(0 - rec, -8.2);
ctx.lineTo(28.5 - rec, -13.0);
ctx.lineTo(28.5 - rec, 13.0);
ctx.lineTo(0 - rec, 8.2);
ctx.closePath();
ctx.fillStyle = barrelColor;
ctx.fill();
ctx.lineWidth = 4.5;
ctx.strokeStyle = barrelStroke;
ctx.lineJoin = 'round';
ctx.stroke();
ctx.restore();
}
} else if (opClass === 'flank_guard') {
drawNetGun(0 - opRecoil, -10.5, 43, 21, 3);
drawNetGun(-39 + (opBs ? opBs.flankRecoilBack : opRecoil), -9.5, 39, 19, 3);
} else if (opClass === 'twin_flank') {
drawNetGun(0 - (opBs ? opBs.twinRecoilTop : opRecoil), -18.5, 44, 18.5, 2.5);
drawNetGun(0 - (opBs ? opBs.twinRecoilBot : opRecoil), 0, 44, 18.5, 2.5);
drawNetGun(-44 + (opBs ? opBs.twinFlankRecoilBackTop : opRecoil), -18.5, 44, 18.5, 2.5);
drawNetGun(-44 + (opBs ? opBs.twinFlankRecoilBackBot : opRecoil), 0, 44, 18.5, 2.5);
} else if (opClass === 'crossfire') {
drawNetGun(0 - opRecoil, -10.5, 44, 21, 3);
drawNetGun(-44 + opRecoil, -10.5, 44, 21, 3);
drawNetGun(-10.5, -44 + opRecoil, 21, 44, 3);
drawNetGun(-10.5, 0 - opRecoil, 21, 44, 3);
} else if (opClass === 'star') {
const sDiag = opBs ? opBs.starDiagRecoil : opRecoil;
const sStr = opBs ? opBs.starStraightRecoil : opRecoil;
for (let d = 0; d < 4; d++) {
ctx.save();
ctx.rotate((Math.PI / 4) + (d * Math.PI) / 2);
drawNetGun(0 - sDiag, -10.5, 44, 21, 3);
ctx.restore();
}
for (let s = 0; s < 4; s++) {
ctx.save();
ctx.rotate((s * Math.PI) / 2);
drawNetGun(0 - sStr, -10.5, 44, 21, 3);
ctx.restore();
}
} else if (opClass === 'triad') {
for (let tIdx = 0; tIdx < TRIAD_BRANCH_ANGLES.length; tIdx++) {
ctx.save();
ctx.rotate(TRIAD_BRANCH_ANGLES[tIdx]);
drawNetGun(0 - (opBs ? opBs.triadRecoilTop[tIdx] : opRecoil), -18.5, 44, 18.5, 2.5);
drawNetGun(0 - (opBs ? opBs.triadRecoilBot[tIdx] : opRecoil), 0, 44, 18.5, 2.5);
ctx.restore();
}
} else if (opClass === 'jet') {
drawNetGun(0 - opRecoil, -10.5, 43, 21, 3);
ctx.save();
ctx.rotate(Math.PI - 0.42);
drawNetGun(0 - (opBs ? opBs.jetBackRecoilTop : opRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + 0.42);
drawNetGun(0 - (opBs ? opBs.jetBackRecoilBot : opRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
} else if (opClass === 'rammer') {
drawNetGun(0 - opRecoil, -15.5, 46, 31, 3.5);
ctx.save();
ctx.rotate(Math.PI - 0.42);
drawNetGun(0 - (opBs ? opBs.jetBackRecoilTop : opRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + 0.42);
drawNetGun(0 - (opBs ? opBs.jetBackRecoilBot : opRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
} else if (opClass === 'dart') {
drawNetGun(0 - opRecoil, -11.25, 64, 22.5, 3.2);
ctx.save();
ctx.rotate(Math.PI - 0.42);
drawNetGun(0 - (opBs ? opBs.jetBackRecoilTop : opRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + 0.42);
drawNetGun(0 - (opBs ? opBs.jetBackRecoilBot : opRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
} else if (opClass === 'viper') {
drawNetGun(24 - (opBs ? opBs.repeaterSubRecoil : opRecoil), -8.2, 36, 16.4, 2.8);
drawNetGun(0 - opRecoil, -9.5, 55, 19, 3);
ctx.save();
ctx.rotate(Math.PI - 0.42);
drawNetGun(0 - (opBs ? opBs.jetBackRecoilTop : opRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + 0.42);
drawNetGun(0 - (opBs ? opBs.jetBackRecoilBot : opRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
} else if (opClass === 'hornet') {
drawNetGun(0 - (opBs ? opBs.twinRecoilTop : opRecoil), -18.5, 44, 18.5, 2.5);
drawNetGun(0 - (opBs ? opBs.twinRecoilBot : opRecoil), 0, 44, 18.5, 2.5);
ctx.save();
ctx.rotate(Math.PI - 0.42);
drawNetGun(0 - (opBs ? opBs.jetBackRecoilTop : opRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
ctx.save();
ctx.rotate(Math.PI + 0.42);
drawNetGun(0 - (opBs ? opBs.jetBackRecoilBot : opRecoil), -7.8, 40, 15.6, 2.8);
ctx.restore();
} else if (opClass === 'rocket') {
drawNetGun(0 - opRecoil, -10.5, 43, 21, 3);
const rDefs = [
{ a: 132 * Math.PI / 180, l: 43 * 0.90 },
{ a: -132 * Math.PI / 180, l: 43 * 0.90 },
{ a: 150 * Math.PI / 180, l: 43 * 0.98 },
{ a: -150 * Math.PI / 180, l: 43 * 0.98 }
];
for (let r = 0; r < rDefs.length; r++) {
ctx.save();
ctx.rotate(rDefs[r].a);
drawNetGun(0 - (opBs ? opBs.rocketRearRecoil[r] : opRecoil), -10.5, rDefs[r].l, 21, 3);
ctx.restore();
}
} else if (opClass === 'wing' || opClass === 'falcon') {
for (let w = 0; w < WING_BACK_SPREAD_ANGLES.length; w++) {
ctx.save();
ctx.rotate(Math.PI + WING_BACK_SPREAD_ANGLES[w]);
drawNetGun(0 - (opBs ? opBs.wingRearRecoil[w] : opRecoil), -10.5, 42, 21, 3);
ctx.restore();
}
drawNetGun(0 - opRecoil, -10.5, 43, 21, 3);
} else if (opClass === 'triple_shot') {
const spread = 0.65;
for (const a of [-spread, spread]) {
ctx.save();
ctx.rotate(a);
drawNetGun(0 - opRecoil, -9.5, 43, 19, 2.5);
ctx.restore();
}
drawNetGun(0 - opRecoil, -9.5, 43, 19, 2.5);
} else if (opClass === 'twin_auto' || opClass === 'overwatch') {
drawNetGun(0 - (opBs ? opBs.twinRecoilTop : opRecoil), -18.5, 44, 18.5, 2.5);
drawNetGun(0 - (opBs ? opBs.twinRecoilBot : opRecoil), 0, 44, 18.5, 2.5);
} else if (opClass === 'trio' || opClass === 'trio_auto') {
const tRec = (opBs && Array.isArray(opBs.trioRecoils) && opBs.trioRecoils.length === 3) ? opBs.trioRecoils : [opRecoil, opRecoil, opRecoil];
drawNetGun(0 - tRec[0], -18.5, 42, 16, 2.5);
drawNetGun(0 - tRec[1], 2.5, 42, 16, 2.5);
drawNetGun(0 - tRec[2], -8.5, 49, 17, 2.5);
} else if (opClass === 'rearplet') {
const tRec = (opBs && Array.isArray(opBs.trioRecoils) && opBs.trioRecoils.length === 3) ? opBs.trioRecoils : [opRecoil, opRecoil, opRecoil];
drawNetGun(0 - tRec[0], -18.5, 42, 16, 2.5);
drawNetGun(0 - tRec[1], 2.5, 42, 16, 2.5);
drawNetGun(0 - tRec[2], -8.5, 49, 17, 2.5);
ctx.save();
ctx.rotate(Math.PI);
drawNetGun(0 - (opBs ? opBs.flankRecoilBack : opRecoil), -9.5, 39, 19, 3);
ctx.restore();
} else if (opClass === 'penta_shot') {
drawPentaShotBarrels(ctx, opRecoil, 1.0, 5, 30);
} else if (opClass === 'spread_shot') {
drawSpreadShotBarrels(ctx, opRecoil, 1.0, 5, 30);
} else if (opClass === 'auto_3' || opClass === 'heavy_3' || opClass === 'auto_5') {
// Multi-turret class has no front gun; turrets drawn under the body below
} else {
drawNetGun(0 - opRecoil, -11, 44, 22, 3);
}
ctx.restore();
if (opClass === 'auto_3') {
drawAuto3Turrets(ctx, opAngle, op.auto3Angles, (opBs && opBs.auto3Recoils) || op.auto3Recoils, opRadius, 4.5);
} else if (opClass === 'heavy_3') {
drawHeavy3Turrets(ctx, opAngle, op.heavy3Angles, (opBs && opBs.heavy3Recoils) || op.heavy3Recoils, opRadius, 4.5);
} else if (opClass === 'auto_5') {
drawAuto5Turrets(ctx, opAngle, op.auto5Angles, (opBs && opBs.auto5Recoils) || op.auto5Recoils, opRadius, 4.5);
} else if (opClass === 'warden' || opClass === 'goliath' || opClass === 'overwatch') {
drawRearAutoTurrets(ctx, opAngle, op.rearAutoAngles, (opBs && opBs.rearAutoRecoils) || op.rearAutoRecoils, opRadius, 4.5);
}
ctx.beginPath();
ctx.arc(0, 0, opRadius, 0, Math.PI * 2);
ctx.fillStyle = opColor;
ctx.fill();
ctx.lineWidth = 5.5;
ctx.strokeStyle = darkenColor(opColor, 28);
ctx.stroke();
if (opClass === 'auto_tank' || opClass === 'twin_auto' || opClass === 'trio_auto') {
const opAutoAng = typeof op.autoTurretAngle === 'number' ? op.autoTurretAngle : opAngle;
const opAutoRec = (opBs && typeof opBs.autoTurretRecoil === 'number') ? opBs.autoTurretRecoil : 0;
drawAutoTurret(ctx, opAutoAng, opAutoRec, opColor, opScale, 4.2, 4.2);
}
ctx.font = DIEP_CANVAS_FONT;
ctx.textAlign = 'center';
ctx.textBaseline = 'bottom';
drawStyledNickText(ctx, op.name || 'Tank', 0, -opRadius - 10, 3.5, false, Boolean(op.isDev));
ctx.restore();
const opHpColor = GAME_MODES[currentModeIndex]?.id === '2tdm' ? opColor : '#fc7677';
drawHealthBar(ctx, op.x, op.y + opRadius + 14, 52, 9, op.hp, op.maxHp || 100, opHpColor);
drawPlayerChatBubbles(ctx, 'player_' + op.id, op.x, op.y, opRadius, true, op.chatMessages, false, lastFrameTimeMs, dtSec);
}
}
}
ctx.restore();
if (!inMenu) {
[joysticks.move, joysticks.aim].forEach(joy => {
if (!joy.active) return;
ctx.save();
ctx.beginPath();
ctx.arc(joy.baseX, joy.baseY, MAX_JOY_RADIUS, 0, Math.PI * 2);
ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
ctx.fill();
ctx.lineWidth = 2.5;
ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
ctx.stroke();
ctx.beginPath();
ctx.arc(joy.stickX, joy.stickY, 22, 0, Math.PI * 2);
ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
ctx.fill();
ctx.restore();
});
drawRadar(ctx);
drawSandboxTankButton(ctx);
drawLeaderboard(ctx);
drawClassChoiceCards(ctx);
drawUpgradeBars(ctx);
drawBottomHud(ctx, dtSec);
drawSandboxPickerScreen(ctx);
}
updateAndDrawToasts(ctx, dtSec);
ctx.restore();
}
const deathGhostCanvas = document.createElement('canvas');
deathGhostCanvas.width = 240;
deathGhostCanvas.height = 240;
const deathGhostCtx = deathGhostCanvas.getContext('2d');
function loop(nowMs = performance.now()) {
const rawDtSec = (nowMs - lastFrameTimeMs) / 1000;
lastFrameTimeMs = nowMs;
const dtSec = Math.max(0.001, Math.min(0.05, rawDtSec || 1 / 60));
if (rawDtSec > 0.001) {
    const instFps = 1 / rawDtSec;
    smoothFps = smoothFps * 0.9 + Math.min(240, instFps) * 0.1;
}
updateNetUsageMetric(nowMs);
update(dtSec);
draw(dtSec);
syncClassPickerDom(nowMs);
requestAnimationFrame(loop);
}
initSpectatorCameraPosition();
connectSpectatorSocket();
pollAllServers(true);
startServerPolling();
requestAnimationFrame(loop);
