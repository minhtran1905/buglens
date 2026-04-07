import { MSG } from '../shared/constants.js';

const reportPreview = document.getElementById('report-preview');
const reportRaw = document.getElementById('report-raw');
const loading = document.getElementById('loading');
const errorEl = document.getElementById('error');
const btnCopy = document.getElementById('btn-copy');
const btnDownload = document.getElementById('btn-download');
const toast = document.getElementById('toast');

let currentReport = '';

// --- Init ---

async function init() {
  const params = new URLSearchParams(window.location.search);
  const sessionId = params.get('session');

  if (!sessionId) {
    showError('No session ID provided.');
    return;
  }

  try {
    const response = await sendMessage({ type: MSG.GET_REPORT, sessionId });

    if (!response?.report) {
      showError('Session not found.');
      return;
    }

    currentReport = response.report;
    loading.classList.add('hidden');

    reportPreview.innerHTML = markdownToHtml(currentReport);
    reportRaw.textContent = currentReport;
  } catch (err) {
    showError(`Failed to load report: ${err.message}`);
  }
}

// --- Tabs ---

document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(tc => tc.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
  });
});

// --- Copy to clipboard ---

btnCopy.addEventListener('click', async () => {
  if (!currentReport) return;
  try {
    await navigator.clipboard.writeText(currentReport);
    showToast('Copied to clipboard!');
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = currentReport;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    showToast('Copied to clipboard!');
  }
});

// --- Download as .md ---

btnDownload.addEventListener('click', () => {
  if (!currentReport) return;
  const blob = new Blob([currentReport], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bug-report-${new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  URL.revokeObjectURL(url);
});

// --- Simple markdown to HTML converter ---

function markdownToHtml(md) {
  let html = md
    .replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => `<pre><code class="language-${lang}">${escapeHtml(code.trim())}</code></pre>`)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" loading="lazy">')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/((?:<li>.*<\/li>\n?)+)/g, '<ul>$1</ul>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br>');

  return `<p>${html}</p>`;
}

// --- Helpers ---

function showError(msg) {
  loading.classList.add('hidden');
  errorEl.textContent = msg;
  errorEl.classList.remove('hidden');
}

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 2000);
}

function sendMessage(msg) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, resolve);
  });
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// --- Start ---
init();
