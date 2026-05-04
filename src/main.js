import mermaid from 'mermaid';
import '@picocss/pico/css/pico.css';
import './pico-brutal.css';
import './style.css';

const SAMPLE = `flowchart TD
    A[Paste your Mermaid] --> B{Valid?}
    B -- Yes --> C[Render diagram]
    B -- No --> D[Show error]
    C --> E[Copy or download SVG]
`;

const STORAGE_KEY = 'mermaid-viewer:source';
const HASH_KEY = 'mmd';

const input = document.getElementById('input');
const output = document.getElementById('output');
const errorBox = document.getElementById('error');
const copyBtn = document.getElementById('copy-svg');
const downloadBtn = document.getElementById('download-svg');
const shareBtn = document.getElementById('share-link');
const charCount = document.getElementById('char-count');
const renderStatus = document.getElementById('render-status');
const previewSurface = document.getElementById('preview-surface');
const zoomInBtn = document.getElementById('zoom-in');
const zoomOutBtn = document.getElementById('zoom-out');
const zoomResetBtn = document.getElementById('zoom-reset');
const zoomLabel = document.getElementById('zoom-level');

const MIN_SCALE = 0.1;
const MAX_SCALE = 10;
let scale = 1;
let tx = 0;
let ty = 0;
let origW = 0;
let origH = 0;

function encodeForHash(source) {
  const utf8 = new TextEncoder().encode(source);
  let binary = '';
  for (const byte of utf8) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeFromHash(encoded) {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '==='.slice((padded.length + 3) % 4));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function readSourceFromHash() {
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return null;
  const params = new URLSearchParams(hash);
  const value = params.get(HASH_KEY);
  if (!value) return null;
  try {
    return decodeFromHash(value);
  } catch {
    return null;
  }
}

input.value = readSourceFromHash() ?? localStorage.getItem(STORAGE_KEY) ?? SAMPLE;

mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  fontFamily: '"Source Sans 3", "Noto Sans", sans-serif',
});

let renderCounter = 0;
let renderToken = 0;

function setStatus(text, tone) {
  renderStatus.textContent = text;
  renderStatus.dataset.tone = tone ?? '';
}

function updateCharCount() {
  charCount.textContent = `${input.value.length.toLocaleString()} chars`;
}

function getStage() {
  return output.querySelector('.zoom-stage');
}

function getStageSvg() {
  const stage = getStage();
  return stage ? stage.querySelector('svg') : null;
}

function applyTransform() {
  const stage = getStage();
  const svg = getStageSvg();
  if (svg && origW && origH) {
    svg.style.width = `${origW * scale}px`;
    svg.style.height = `${origH * scale}px`;
  }
  if (stage) stage.style.transform = `translate(${tx}px, ${ty}px)`;
  zoomLabel.textContent = `${Math.round(scale * 100)}%`;
}

function captureNaturalSize() {
  const svg = getStageSvg();
  if (!svg) {
    origW = 0;
    origH = 0;
    return;
  }
  // Strip any inline width/height so style values take over cleanly.
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  const vb = svg.viewBox?.baseVal;
  if (vb && vb.width > 0 && vb.height > 0) {
    origW = vb.width;
    origH = vb.height;
  } else {
    const rect = svg.getBoundingClientRect();
    origW = rect.width || 1;
    origH = rect.height || 1;
  }
}

function fitView() {
  if (!getStage()) {
    scale = 1;
    tx = 0;
    ty = 0;
    applyTransform();
    return;
  }
  if (!origW || !origH) captureNaturalSize();
  const padding = 32;
  const vw = previewSurface.clientWidth - padding * 2;
  const vh = previewSurface.clientHeight - padding * 2;
  const fit = Math.min(vw / origW, vh / origH, 1);
  scale = fit > 0 ? fit : 1;
  tx = (previewSurface.clientWidth - origW * scale) / 2;
  ty = (previewSurface.clientHeight - origH * scale) / 2;
  applyTransform();
}

function zoomAt(newScale, anchorX, anchorY) {
  const clamped = Math.max(MIN_SCALE, Math.min(MAX_SCALE, newScale));
  const k = clamped / scale;
  tx = anchorX - (anchorX - tx) * k;
  ty = anchorY - (anchorY - ty) * k;
  scale = clamped;
  applyTransform();
}

function zoomCentered(newScale) {
  const rect = previewSurface.getBoundingClientRect();
  zoomAt(newScale, rect.width / 2, rect.height / 2);
}

async function render() {
  const source = input.value;
  localStorage.setItem(STORAGE_KEY, source);
  updateCharCount();

  const myToken = ++renderToken;

  if (!source.trim()) {
    output.innerHTML = '';
    errorBox.hidden = true;
    previewSurface.classList.add('is-empty');
    setStatus('Empty');
    return;
  }

  setStatus('Rendering…');

  const id = `mmd-${++renderCounter}`;
  try {
    const { svg, bindFunctions } = await mermaid.render(id, source);
    if (myToken !== renderToken) return;
    output.innerHTML = `<div class="zoom-stage">${svg}</div>`;
    const stage = getStage();
    bindFunctions?.(stage);
    captureNaturalSize();
    previewSurface.classList.remove('is-empty');
    errorBox.hidden = true;
    errorBox.textContent = '';
    setStatus('Rendered', 'ok');
    fitView();
  } catch (err) {
    if (myToken !== renderToken) return;
    errorBox.hidden = false;
    errorBox.textContent = err?.message ?? String(err);
    setStatus('Error', 'error');
  }
}

function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

const debouncedRender = debounce(render, 200);

input.addEventListener('input', () => {
  updateCharCount();
  debouncedRender();
});

input.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    e.preventDefault();
    const start = input.selectionStart;
    const end = input.selectionEnd;
    input.value = input.value.slice(0, start) + '  ' + input.value.slice(end);
    input.selectionStart = input.selectionEnd = start + 2;
    debouncedRender();
  }
});

function currentSvg() {
  return output.querySelector('svg');
}

copyBtn.addEventListener('click', async () => {
  const svg = currentSvg();
  if (!svg) return;
  try {
    await navigator.clipboard.writeText(svg.outerHTML);
    flashButton(copyBtn, 'Copied!');
  } catch {
    flashButton(copyBtn, 'Copy failed');
  }
});

shareBtn.addEventListener('click', async () => {
  const source = input.value;
  if (!source.trim()) {
    flashButton(shareBtn, 'Nothing to share');
    return;
  }
  const encoded = encodeForHash(source);
  const url = `${window.location.origin}${window.location.pathname}#${HASH_KEY}=${encoded}`;
  history.replaceState(null, '', `#${HASH_KEY}=${encoded}`);
  try {
    await navigator.clipboard.writeText(url);
    flashButton(shareBtn, 'Link copied!');
  } catch {
    flashButton(shareBtn, 'Copy failed');
  }
});

downloadBtn.addEventListener('click', () => {
  const svg = currentSvg();
  if (!svg) return;
  const blob = new Blob([svg.outerHTML], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'diagram.svg';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});

previewSurface.addEventListener('wheel', (e) => {
  if (!getStage()) return;
  e.preventDefault();
  const rect = previewSurface.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const factor = Math.exp(-e.deltaY * 0.0015);
  zoomAt(scale * factor, x, y);
}, { passive: false });

let dragPointerId = null;
let dragLastX = 0;
let dragLastY = 0;

previewSurface.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  if (!getStage()) return;
  if (e.target.closest('.zoom-controls')) return;
  dragPointerId = e.pointerId;
  dragLastX = e.clientX;
  dragLastY = e.clientY;
  previewSurface.setPointerCapture(e.pointerId);
  previewSurface.classList.add('is-grabbing');
});

previewSurface.addEventListener('pointermove', (e) => {
  if (e.pointerId !== dragPointerId) return;
  tx += e.clientX - dragLastX;
  ty += e.clientY - dragLastY;
  dragLastX = e.clientX;
  dragLastY = e.clientY;
  applyTransform();
});

function endDrag(e) {
  if (e.pointerId !== dragPointerId) return;
  dragPointerId = null;
  previewSurface.releasePointerCapture?.(e.pointerId);
  previewSurface.classList.remove('is-grabbing');
}

previewSurface.addEventListener('pointerup', endDrag);
previewSurface.addEventListener('pointercancel', endDrag);

zoomInBtn.addEventListener('click', () => zoomCentered(scale * 1.25));
zoomOutBtn.addEventListener('click', () => zoomCentered(scale / 1.25));
zoomResetBtn.addEventListener('click', () => fitView());

function flashButton(btn, text) {
  const label = btn.querySelector('span') ?? btn;
  const original = label.textContent;
  label.textContent = text;
  setTimeout(() => {
    label.textContent = original;
  }, 1200);
}

updateCharCount();
render();
