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

const input = document.getElementById('input');
const output = document.getElementById('output');
const errorBox = document.getElementById('error');
const copyBtn = document.getElementById('copy-svg');
const downloadBtn = document.getElementById('download-svg');
const charCount = document.getElementById('char-count');
const renderStatus = document.getElementById('render-status');

input.value = localStorage.getItem(STORAGE_KEY) ?? SAMPLE;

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
  const original = btn.textContent;
  btn.textContent = text;
  setTimeout(() => {
    btn.textContent = original;
  }, 1200);
}

updateCharCount();
render();
