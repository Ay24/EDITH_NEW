import { BrowserWindow, ipcMain, screen } from 'electron'

let processingWindow: BrowserWindow | null = null

const PROCESSING_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>EDITH // Neural Architecture</title>
<style>
* { margin:0; padding:0; box-sizing:border-box; }

@font-face {
  font-family: 'SF';
  src: local('SF Mono'), local('SFMono-Regular'), local('Consolas'), local('Courier New');
}

:root {
  --em: #10b981;
  --em2: #34d399;
  --em3: #6ee7b7;
  --bg: rgba(2, 6, 15, 0.97);
  --panel: rgba(16,185,129,0.04);
  --border: rgba(16,185,129,0.18);
  --text: rgba(255,255,255,0.82);
  --muted: rgba(52,211,153,0.45);
  --red: #ef4444;
  --amber: #f59e0b;
}

html, body { height: 100%; overflow: hidden; }

body {
  background: var(--bg);
  font-family: 'Space Mono', 'Consolas', 'Courier New', monospace;
  color: var(--em2);
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 14px;
  overflow: hidden;
  -webkit-app-region: drag;
  position: relative;
}

/* Grid overlay */
body::before {
  content: '';
  position: fixed;
  inset: 0;
  background-image:
    linear-gradient(var(--border) 1px, transparent 1px),
    linear-gradient(90deg, var(--border) 1px, transparent 1px);
  background-size: 24px 24px;
  opacity: 0.35;
  pointer-events: none;
  z-index: 0;
}

/* Scan line */
body::after {
  content: '';
  position: fixed;
  left: 0; right: 0;
  height: 120px;
  background: linear-gradient(to bottom, transparent, rgba(16,185,129,0.04), transparent);
  animation: scanLine 4s ease-in-out infinite;
  pointer-events: none;
  z-index: 0;
}
@keyframes scanLine {
  0% { top: -120px; }
  100% { top: 100%; }
}

/* ── HEADER ─────────────────────────────────────────────── */
.header {
  position: relative; z-index: 10;
  display: flex; align-items: center; justify-content: space-between;
  padding: 8px 12px 7px;
  border-bottom: 1px solid var(--border);
  background: rgba(16,185,129,0.05);
  flex-shrink: 0;
}

.header-logo {
  display: flex; align-items: center; gap: 8px;
}

.logo-hex {
  width: 22px; height: 22px;
  border: 2px solid var(--em);
  clip-path: polygon(50% 0%,100% 25%,100% 75%,50% 100%,0% 75%,0% 25%);
  background: rgba(16,185,129,0.15);
  display: flex; align-items: center; justify-content: center;
  font-size: 9px; font-weight: 900; color: var(--em2);
}

.logo-text {
  font-size: 10px; font-weight: 700; letter-spacing: 3px;
  color: var(--em2); line-height: 1;
}
.logo-sub {
  font-size: 7px; letter-spacing: 2px; color: var(--muted); margin-top: 1px;
}

.header-right {
  display: flex; align-items: center; gap: 8px;
  -webkit-app-region: no-drag;
}

.status-dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: #3f3f46;
  transition: all 0.3s;
}
.status-dot.active {
  background: var(--em);
  box-shadow: 0 0 8px var(--em);
  animation: blink 1.2s ease-in-out infinite;
}
.status-dot.done { background: var(--em); box-shadow: 0 0 8px var(--em); animation: none; }
.status-dot.error { background: var(--red); box-shadow: 0 0 8px var(--red); animation: none; }
@keyframes blink { 0%,100%{opacity:1} 50%{opacity:0.4} }

.badge {
  font-size: 7px; padding: 2px 7px; border-radius: 99px;
  border: 1px solid var(--border);
  background: var(--panel);
  letter-spacing: 1.5px; color: var(--muted);
  transition: all 0.3s;
}
.badge.active { border-color: var(--em); color: var(--em2); background: rgba(16,185,129,0.12); }
.badge.done { border-color: var(--em3); color: var(--em3); }
.badge.error { border-color: var(--red); color: var(--red); background: rgba(239,68,68,0.08); }

.timer {
  font-size: 8px; color: var(--muted); font-variant-numeric: tabular-nums;
  min-width: 34px; text-align: right;
}

/* ── ARCHITECTURE PIPELINE ──────────────────────────────── */
.pipeline {
  position: relative; z-index: 10;
  display: flex; align-items: center; justify-content: space-between;
  padding: 6px 10px;
  border-bottom: 1px solid var(--border);
  background: rgba(0,0,0,0.3);
  flex-shrink: 0;
  gap: 2px;
}

.pipe-node {
  display: flex; flex-direction: column; align-items: center; gap: 2px;
  flex: 1;
  position: relative;
}

.pipe-node::after {
  content: '';
  position: absolute;
  right: -4px; top: 50%; transform: translateY(-50%);
  width: 8px; height: 1px;
  background: var(--border);
  transition: background 0.4s;
}
.pipe-node:last-child::after { display: none; }
.pipe-node.pipe-active::after { background: var(--em); }

.pipe-icon {
  width: 24px; height: 24px;
  border: 1px solid var(--border);
  border-radius: 6px;
  display: flex; align-items: center; justify-content: center;
  font-size: 11px;
  background: rgba(0,0,0,0.4);
  transition: all 0.3s;
  position: relative;
}
.pipe-node.pipe-active .pipe-icon {
  border-color: var(--em);
  background: rgba(16,185,129,0.15);
  box-shadow: 0 0 10px rgba(16,185,129,0.3);
}
.pipe-node.pipe-done .pipe-icon {
  border-color: rgba(16,185,129,0.4);
  background: rgba(16,185,129,0.08);
  opacity: 0.6;
}
.pipe-node.pipe-error .pipe-icon {
  border-color: var(--red);
  background: rgba(239,68,68,0.1);
}

.pipe-pulse {
  position: absolute; inset: -2px;
  border-radius: 7px;
  border: 1px solid var(--em);
  animation: pipePulse 1s ease-in-out infinite;
  display: none;
}
.pipe-node.pipe-active .pipe-pulse { display: block; }
@keyframes pipePulse { 0%,100%{opacity:0.8;transform:scale(1)} 50%{opacity:0;transform:scale(1.2)} }

.pipe-label {
  font-size: 6px; letter-spacing: 1px; color: var(--muted);
  text-align: center; line-height: 1.2;
  transition: color 0.3s;
}
.pipe-node.pipe-active .pipe-label { color: var(--em2); }

/* ── TIMELINE STEPS ─────────────────────────────────────── */
.content {
  flex: 1; overflow-y: auto;
  padding: 8px 10px;
  display: flex; flex-direction: column; gap: 0;
  position: relative; z-index: 10;
  -webkit-app-region: no-drag;
}
.content::-webkit-scrollbar { width: 3px; }
.content::-webkit-scrollbar-thumb { background: rgba(16,185,129,0.25); border-radius: 99px; }

/* Timeline connector line */
.timeline-track {
  position: absolute;
  left: 21px; top: 0; bottom: 0;
  width: 1px;
  background: linear-gradient(to bottom, transparent, var(--border) 10%, var(--border) 90%, transparent);
  pointer-events: none;
}

.step {
  display: flex; align-items: flex-start; gap: 0;
  animation: fadeUp 0.22s ease-out;
  position: relative;
  padding: 4px 0 4px 32px;
}
@keyframes fadeUp { from{opacity:0;transform:translateY(4px)} to{opacity:1;transform:translateY(0)} }

/* Timeline dot */
.step-dot {
  position: absolute;
  left: 14px; top: 10px;
  width: 8px; height: 8px;
  border-radius: 50%;
  background: var(--border);
  border: 1px solid var(--border);
  z-index: 2;
  transition: all 0.3s;
  flex-shrink: 0;
}
.step.s-active .step-dot {
  background: var(--em);
  border-color: var(--em);
  box-shadow: 0 0 6px var(--em);
  animation: blink 1s infinite;
}
.step.s-done .step-dot {
  background: rgba(16,185,129,0.4);
  border-color: rgba(16,185,129,0.3);
}
.step.s-err .step-dot {
  background: var(--red);
  border-color: var(--red);
}

.step-body {
  flex: 1; min-width: 0;
  background: var(--panel);
  border: 1px solid transparent;
  border-radius: 8px;
  padding: 5px 8px;
  transition: all 0.3s;
}
.step.s-active .step-body {
  border-color: var(--border);
  background: rgba(16,185,129,0.06);
}
.step.s-done .step-body { opacity: 0.5; }
.step.s-err .step-body {
  border-color: rgba(239,68,68,0.25);
  background: rgba(239,68,68,0.05);
}

.step-top {
  display: flex; align-items: center; gap: 6px; margin-bottom: 2px;
}
.step-icon-sm { font-size: 10px; }
.step-label {
  font-size: 7px; font-weight: 700; letter-spacing: 2px;
  color: var(--muted); text-transform: uppercase; flex: 1;
}
.step.s-active .step-label { color: var(--em2); }
.step.s-err .step-label { color: var(--red); }

.step-time { font-size: 7px; color: rgba(52,211,153,0.25); }

.step-detail {
  font-size: 9.5px; color: var(--text);
  word-break: break-word; line-height: 1.5;
}
.step.s-active .step-detail { color: #a7f3d0; }

/* Data flow chip */
.data-chip {
  display: inline-block; font-size: 7px; padding: 1px 5px;
  border-radius: 3px; background: rgba(16,185,129,0.12);
  border: 1px solid rgba(16,185,129,0.2);
  color: var(--em3); margin-top: 3px; margin-right: 3px;
  font-family: monospace;
}

/* ── METRICS ROW ─────────────────────────────────────────── */
.metrics {
  position: relative; z-index: 10;
  display: flex; gap: 0;
  border-top: 1px solid var(--border);
  flex-shrink: 0;
}
.metric {
  flex: 1; padding: 5px 8px;
  border-right: 1px solid var(--border);
  display: flex; flex-direction: column; gap: 1px;
}
.metric:last-child { border-right: none; }
.metric-label { font-size: 6px; letter-spacing: 1.5px; color: var(--muted); }
.metric-val { font-size: 9px; font-weight: 700; color: var(--em2); }

/* ── EMPTY STATE ─────────────────────────────────────────── */
.empty {
  flex: 1; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 8px;
  opacity: 0.2; -webkit-app-region: no-drag;
}
.empty-hex {
  width: 40px; height: 40px;
  clip-path: polygon(50% 0%,100% 25%,100% 75%,50% 100%,0% 75%,0% 25%);
  border: 2px solid var(--em2);
  display: flex; align-items: center; justify-content: center;
  font-size: 18px;
}
.empty-text { font-size: 8px; letter-spacing: 3px; }

/* ── FOOTER ─────────────────────────────────────────────── */
.footer {
  position: relative; z-index: 10;
  padding: 4px 12px;
  border-top: 1px solid var(--border);
  background: rgba(0,0,0,0.2);
  display: flex; justify-content: space-between; align-items: center;
  flex-shrink: 0;
}
.footer-left { font-size: 7px; letter-spacing: 1.5px; color: rgba(52,211,153,0.2); }
.footer-right { display: flex; gap: 8px; align-items: center; }
.footer-stat { font-size: 7px; color: rgba(52,211,153,0.3); }
</style>
</head>
<body>

<div class="header">
  <div class="header-logo">
    <div class="logo-hex">E</div>
    <div>
      <div class="logo-text">EDITH OS</div>
      <div class="logo-sub">COGNITIVE ARCHITECTURE</div>
    </div>
  </div>
  <div class="header-right">
    <div class="status-dot" id="statusDot"></div>
    <div class="badge" id="badge">STANDBY</div>
    <div class="timer" id="timer">--</div>
  </div>
</div>

<!-- Architecture pipeline nodes -->
<div class="pipeline" id="pipeline">
  <div class="pipe-node" id="pipe-stt">
    <div class="pipe-icon">🎤<div class="pipe-pulse"></div></div>
    <div class="pipe-label">STT<br>WHISPER</div>
  </div>
  <div class="pipe-node" id="pipe-route">
    <div class="pipe-icon">🔀<div class="pipe-pulse"></div></div>
    <div class="pipe-label">KEYWORD<br>ROUTER</div>
  </div>
  <div class="pipe-node" id="pipe-mem">
    <div class="pipe-icon">🧠<div class="pipe-pulse"></div></div>
    <div class="pipe-label">MEMORY<br>INJECT</div>
  </div>
  <div class="pipe-node" id="pipe-llm">
    <div class="pipe-icon">🤖<div class="pipe-pulse"></div></div>
    <div class="pipe-label">LLM<br>INFERENCE</div>
  </div>
  <div class="pipe-node" id="pipe-tool">
    <div class="pipe-icon">⚡<div class="pipe-pulse"></div></div>
    <div class="pipe-label">TOOL<br>EXECUTOR</div>
  </div>
  <div class="pipe-node" id="pipe-tts">
    <div class="pipe-icon">🔊<div class="pipe-pulse"></div></div>
    <div class="pipe-label">TTS<br>OUTPUT</div>
  </div>
</div>

<div class="content" id="contentWrap">
  <div class="timeline-track" id="track"></div>
  <div class="empty" id="emptyState">
    <div class="empty-hex">⬡</div>
    <div class="empty-text">AWAITING COMMAND</div>
  </div>
</div>

<div class="metrics">
  <div class="metric"><div class="metric-label">STEPS</div><div class="metric-val" id="mSteps">0</div></div>
  <div class="metric"><div class="metric-label">TOOLS</div><div class="metric-val" id="mTools">0</div></div>
  <div class="metric"><div class="metric-label">TOKENS</div><div class="metric-val" id="mTokens">--</div></div>
  <div class="metric"><div class="metric-label">LATENCY</div><div class="metric-val" id="mLatency">--</div></div>
</div>

<div class="footer">
  <span class="footer-left">EDITH OS // NEURAL ENGINE v2</span>
  <div class="footer-right">
    <span class="footer-stat" id="model">LM Studio</span>
    <span class="footer-stat">LOCAL</span>
  </div>
</div>

<script>
const contentWrap = document.getElementById('contentWrap');
const emptyState = document.getElementById('emptyState');
const statusDot = document.getElementById('statusDot');
const badge = document.getElementById('badge');
const timerEl = document.getElementById('timer');
const mSteps = document.getElementById('mSteps');
const mTools = document.getElementById('mTools');
const mTokens = document.getElementById('mTokens');
const mLatency = document.getElementById('mLatency');

let startTime = null, timerInterval = null, stepCount = 0, toolCount = 0;

// Pipeline node map
const PIPE_MAP = {
  stt: 'pipe-stt', route: 'pipe-route', memory: 'pipe-mem',
  think: 'pipe-llm', model: 'pipe-llm', tool: 'pipe-tool',
  exec: 'pipe-tool', result: 'pipe-tool', whatsapp: 'pipe-tool',
  speak: 'pipe-tts', done: 'pipe-tts', error: 'pipe-llm', confirm: 'pipe-tool'
};

function setPipeActive(nodeId) {
  document.querySelectorAll('.pipe-node').forEach(n => {
    n.classList.remove('pipe-active');
  });
  const el = document.getElementById(nodeId);
  if (el) el.classList.add('pipe-active');
}

function setPipeDone(nodeId) {
  const el = document.getElementById(nodeId);
  if (el) { el.classList.remove('pipe-active'); el.classList.add('pipe-done'); }
}

function resetPipeline() {
  document.querySelectorAll('.pipe-node').forEach(n => {
    n.className = 'pipe-node';
  });
}

function ts() {
  return new Date().toLocaleTimeString('en',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
}

const ICONS = {
  stt:'🎤', route:'🔀', think:'🧠', tool:'⚡', exec:'▶', result:'✅',
  error:'❌', speak:'🔊', done:'✅', wait:'⏳', whatsapp:'💬',
  youtube:'▶', search:'🔍', memory:'🧠', model:'🤖', approval:'🛡', confirm:'✔',
  keyword:'🔑', inject:'💉', llm:'🤖', response:'💬'
};

function addStep(type, label, detail, status, chips) {
  emptyState.style.display = 'none';
  stepCount++;
  mSteps.textContent = stepCount;
  if (type === 'tool' || type === 'exec' || type === 'whatsapp') {
    toolCount++;
    mTools.textContent = toolCount;
  }

  // Activate pipeline node
  const pipeId = PIPE_MAP[type];
  if (pipeId && status !== 'done') setPipeActive(pipeId);

  const div = document.createElement('div');
  div.className = 'step s-' + (status || 'active');
  div.id = 'step-' + stepCount;

  const icon = ICONS[type] || '◆';
  let chipsHtml = '';
  if (chips && chips.length) {
    chipsHtml = '<div style="margin-top:4px">' + chips.map(c => '<span class="data-chip">' + c + '</span>').join('') + '</div>';
  }

  div.innerHTML =
    '<div class="step-dot"></div>' +
    '<div class="step-body">' +
      '<div class="step-top">' +
        '<span class="step-icon-sm">' + icon + '</span>' +
        '<span class="step-label">' + label + '</span>' +
        '<span class="step-time">' + ts() + '</span>' +
      '</div>' +
      '<div class="step-detail">' + detail + '</div>' +
      chipsHtml +
    '</div>';

  contentWrap.appendChild(div);
  contentWrap.scrollTop = contentWrap.scrollHeight;
  return stepCount;
}

function markDone(id) {
  const el = document.getElementById('step-' + id);
  if (el) { el.classList.remove('s-active'); el.classList.add('s-done'); }
}
function markError(id) {
  const el = document.getElementById('step-' + id);
  if (el) { el.classList.remove('s-active'); el.classList.add('s-err'); }
}

function setActive() {
  statusDot.className = 'status-dot active';
  badge.className = 'badge active'; badge.textContent = 'PROCESSING';
  startTime = Date.now();
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    timerEl.textContent = ((Date.now()-startTime)/1000).toFixed(1)+'s';
    mLatency.textContent = ((Date.now()-startTime)/1000).toFixed(1)+'s';
  }, 100);
}
function setIdle() {
  statusDot.className = 'status-dot';
  badge.className = 'badge'; badge.textContent = 'STANDBY';
  if (timerInterval) clearInterval(timerInterval);
  resetPipeline();
}
function setDone() {
  statusDot.className = 'status-dot done';
  badge.className = 'badge done'; badge.textContent = 'COMPLETE';
  if (timerInterval) clearInterval(timerInterval);
  if (startTime) {
    const t = ((Date.now()-startTime)/1000).toFixed(2);
    timerEl.textContent = t + 's';
    mLatency.textContent = t + 's';
  }
  // Mark all active pipes done
  document.querySelectorAll('.pipe-node.pipe-active').forEach(n => {
    n.classList.remove('pipe-active'); n.classList.add('pipe-done');
  });
  setTimeout(() => setIdle(), 6000);
}
function setError() {
  statusDot.className = 'status-dot error';
  badge.className = 'badge error'; badge.textContent = 'ERROR';
  if (timerInterval) clearInterval(timerInterval);
}

function clearSteps() {
  stepCount = 0; toolCount = 0;
  mSteps.textContent = '0'; mTools.textContent = '0';
  mTokens.textContent = '--'; mLatency.textContent = '--';
  timerEl.textContent = '--';
  // Remove all step children except emptyState
  Array.from(contentWrap.children).forEach(c => {
    if (c.id !== 'emptyState' && c.id !== 'track') contentWrap.removeChild(c);
  });
  emptyState.style.display = 'flex';
  resetPipeline();
}

function setTokens(n) { mTokens.textContent = n; }
function setModel(name) {
  const el = document.getElementById('model');
  if (el) el.textContent = name.slice(0, 18);
}

window.__edith = {
  addStep, markDone, markError, clearSteps,
  setActive, setIdle, setDone, setError,
  setTokens, setModel
};
</script>
</body>
</html>`

export function createProcessingWindow(): void {
  if (processingWindow && !processingWindow.isDestroyed()) return

  const display = screen.getPrimaryDisplay()
  const { width, height } = display.workAreaSize

  processingWindow = new BrowserWindow({
    width: 360,
    height: 560,
    x: width - 378,
    y: Math.max(0, Math.floor(height / 2) - 280),
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: false,
      webSecurity: false
    }
  })

  processingWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(PROCESSING_HTML)}`)
  processingWindow.once('ready-to-show', () => processingWindow?.show())
  processingWindow.on('closed', () => { processingWindow = null })
}

export function getProcessingWindow(): BrowserWindow | null {
  return processingWindow && !processingWindow.isDestroyed() ? processingWindow : null
}

function safeJs(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ').replace(/`/g, '\\`')
}

export function sendProcessingStep(
  icon: string,
  label: string,
  detail: string,
  status: 'active' | 'done' = 'active',
  chips?: string[]
): void {
  const win = getProcessingWindow()
  if (!win) return
  const chipsJson = chips ? JSON.stringify(chips) : 'null'
  win.webContents.executeJavaScript(
    `window.__edith && window.__edith.addStep('${safeJs(icon)}','${safeJs(label)}','${safeJs(detail)}','${status}',${chipsJson})`
  ).catch(() => {})
}

export function sendProcessingState(state: 'active' | 'idle' | 'done' | 'clear' | 'error'): void {
  const win = getProcessingWindow()
  if (!win) return
  const fnMap: Record<string, string> = {
    active: 'setActive', idle: 'setIdle', done: 'setDone', clear: 'clearSteps', error: 'setError'
  }
  win.webContents.executeJavaScript(
    `window.__edith && window.__edith.${fnMap[state]}()`
  ).catch(() => {})
}

export function sendProcessingTokens(n: number, model?: string): void {
  const win = getProcessingWindow()
  if (!win) return
  win.webContents.executeJavaScript(`window.__edith && window.__edith.setTokens('${n}')`)
    .catch(() => {})
  if (model) {
    win.webContents.executeJavaScript(`window.__edith && window.__edith.setModel('${safeJs(model)}')`)
      .catch(() => {})
  }
}

export default function registerProcessingWindow(ipcMainInstance: typeof ipcMain): void {
  ipcMainInstance.handle('open-processing-window', () => { createProcessingWindow(); return true })
  ipcMainInstance.handle('close-processing-window', () => {
    if (processingWindow && !processingWindow.isDestroyed()) { processingWindow.close(); processingWindow = null }
    return true
  })

  ipcMainInstance.on('processing-step', (_e, { icon, label, detail, status, chips }) => {
    sendProcessingStep(icon, label, detail, status, chips)
  })
  ipcMainInstance.on('processing-state', (_e, state) => {
    sendProcessingState(state)
  })

  createProcessingWindow()
}
