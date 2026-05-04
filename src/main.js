import mermaid from 'mermaid';
import './style.css';

const SAMPLE = `flowchart TD
    A[Paste your Mermaid] --> B{Valid?}
    B -- Yes --> C[Render diagram]
    B -- No --> D[Show error]
    C --> E[Copy or download SVG]
`;

const STORAGE_KEY = 'mermaid-viewer:source';
const THEME_KEY = 'mermaid-viewer:theme';

const input = document.getElementById('input');
const output = document.getElementById('output');
const errorBox = document.getElementById('error');
const themeSelect = document.getElementById('theme');
const copyBtn = document.getElementById('copy-svg');
const downloadBtn = document.getElementById('download-svg');

const initialSource = localStorage.getItem(STORAGE_KEY) ?? SAMPLE;
const initialTheme = localStorage.getItem(THEME_KEY) ?? 'default';

input.value = initialSource;
themeSelect.value = initialTheme;

mermaid.initialize({
  startOnLoad: false,
  theme: initialTheme,
  securityLevel: 'strict',
});

let renderCounter = 0;
let renderToken = 0;

async function render() {
  const source = input.value;
  localStorage.setItem(STORAGE_KEY, source);

  const myToken = ++renderToken;

  if (!source.trim()) {
    output.innerHTML = '';
    errorBox.hidden = true;
    return;
  }

  const id = `mmd-${++renderCounter}`;
  try {
    const { svg, bindFunctions } = await mermaid.render(id, source);
    if (myToken !== renderToken) return;
    output.innerHTML = svg;
    bindFunctions?.(output);
    errorBox.hidden = true;
    errorBox.textContent = '';
  } catch (err) {
    if (myToken !== renderToken) return;
    errorBox.hidden = false;
    errorBox.textContent = err?.message ?? String(err);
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

input.addEventListener('input', debouncedRender);

themeSelect.addEventListener('change', () => {
  const theme = themeSelect.value;
  localStorage.setItem(THEME_KEY, theme);
  mermaid.initialize({ startOnLoad: false, theme, securityLevel: 'strict' });
  render();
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
  setTimeout(() => { btn.textContent = original; }, 1200);
}

render();
