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

async function render() {
  const source = input.value;
  localStorage.setItem(STORAGE_KEY, source);
  updateCharCount();

  const myToken = ++renderToken;

  if (!source.trim()) {
    output.innerHTML = '';
    errorBox.hidden = true;
    setStatus('Empty');
    return;
  }

  setStatus('Rendering…');

  const id = `mmd-${++renderCounter}`;
  try {
    const { svg, bindFunctions } = await mermaid.render(id, source);
    if (myToken !== renderToken) return;
    output.innerHTML = svg;
    bindFunctions?.(output);
    errorBox.hidden = true;
    errorBox.textContent = '';
    setStatus('Rendered', 'ok');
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
