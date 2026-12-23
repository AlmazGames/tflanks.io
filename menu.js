// menu.js — Главное меню, режимы, серверы, Custom Games и модальные окна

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
ensureSandboxAlphaBadge();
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


function ensureSandboxAlphaBadge() {
  if (typeof gamemodeBox === 'undefined' || !gamemodeBox) return;
  let badge = document.getElementById('sandboxAlphaBadge');
  if (!badge) {
    badge = document.createElement('span');
    badge.id = 'sandboxAlphaBadge';
    badge.textContent = 'ALPHA!';
    badge.style.cssText = 'position:absolute;top:-8px;right:-10px;padding:2px 6px;border-radius:4px;background:#ff3b30;color:#fff;font-size:10px;font-weight:800;letter-spacing:0.5px;transform:rotate(35deg);pointer-events:none;box-shadow:0 2px 6px rgba(0,0,0,0.35);z-index:5;';
    if (getComputedStyle(gamemodeBox).position === 'static') {
      gamemodeBox.style.position = 'relative';
    }
    gamemodeBox.appendChild(badge);
  }
  const mode = GAME_MODES[currentModeIndex];
  badge.style.display = (mode && mode.id === 'sandbox') ? 'inline-block' : 'none';
}
