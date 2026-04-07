// Auto-generated — do not edit directly. Run: bash scripts/build-content.sh
(function() {
'use strict';

// --- shared/constants.js ---
// Event types captured by the content script
const EVENT_TYPES = {
  CLICK: 'click',
  INPUT: 'input',
  NAVIGATION: 'navigation',
  SCROLL: 'scroll',
  BUG_MARK: 'bug_mark',
};

// Message types between content script <-> background service worker
const MSG = {
  START_RECORDING: 'start_recording',
  STOP_RECORDING: 'stop_recording',
  GET_STATUS: 'get_status',
  STATUS_RESPONSE: 'status_response',
  STEP_CAPTURED: 'step_captured',
  BUG_MARKED: 'bug_marked',
  RECORDING_STARTED: 'recording_started',
  RECORDING_STOPPED: 'recording_stopped',
  SHOW_STOP_DIALOG: 'show_stop_dialog',
  UPDATE_SESSION: 'update_session',
  GET_REPORT: 'get_report',
  GET_SESSIONS: 'get_sessions',
  DELETE_SESSION: 'delete_session',
};

// Config defaults
const CONFIG = {
  SCREENSHOT_DEBOUNCE_MS: 300,
  SCROLL_THRESHOLD_PX: 200,
  SCROLL_DEBOUNCE_MS: 500,
  MAX_SESSIONS: 20,
  MAX_DOM_SNIPPET_DEPTH: 2, // parent + siblings
  INPUT_DEBOUNCE_MS: 800,
};

// IndexedDB config
const DB = {
  NAME: 'BugCaptureDB',
  VERSION: 1,
  STORE_SESSIONS: 'sessions',
};

// --- content/dom-utils.js ---

/**
 * Generate a robust CSS selector for an element.
 * Priority: data-testid > id > tag+class+nth-child > full path
 */
function generateSelector(el) {
  if (!el || el === document.body || el === document.documentElement) {
    return 'body';
  }

  // 1. data-testid or data-cy
  const testId = el.getAttribute('data-testid') || el.getAttribute('data-cy');
  if (testId) {
    return `[data-testid="${testId}"]`;
  }

  // 2. Unique ID
  if (el.id && document.querySelectorAll(`#${CSS.escape(el.id)}`).length === 1) {
    return `#${CSS.escape(el.id)}`;
  }

  // 3. Tag + classes + nth-child
  const tag = el.tagName.toLowerCase();
  const classes = Array.from(el.classList)
    .filter(c => !c.startsWith('__')) // skip generated class names
    .slice(0, 3)
    .map(c => `.${CSS.escape(c)}`)
    .join('');

  const selector = `${tag}${classes}`;
  if (classes && document.querySelectorAll(selector).length === 1) {
    return selector;
  }

  // 4. Build path from nearest identifiable ancestor
  const parts = [];
  let current = el;
  while (current && current !== document.body) {
    const currentTag = current.tagName.toLowerCase();
    const parent = current.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter(c => c.tagName === current.tagName);
      if (siblings.length > 1) {
        const index = siblings.indexOf(current) + 1;
        parts.unshift(`${currentTag}:nth-child(${index})`);
      } else {
        parts.unshift(currentTag);
      }
    } else {
      parts.unshift(currentTag);
    }

    // Stop if we hit an element with an id
    if (current.id && current !== el) {
      parts[0] = `#${CSS.escape(current.id)} > ${parts[0]}`;
      break;
    }
    current = parent;
  }

  return parts.join(' > ');
}

/**
 * Get an HTML snippet of an element and its immediate context.
 */
function getDomSnippet(el) {
  if (!el) return '';

  const parent = el.parentElement;
  if (!parent) return el.outerHTML.slice(0, 500);

  // Clone parent and keep only the relevant children (siblings)
  const clone = parent.cloneNode(true);

  // Truncate long text content and attributes
  const walker = document.createTreeWalker(clone, NodeFilter.SHOW_ELEMENT);
  let node;
  while ((node = walker.nextNode())) {
    // Remove event handler attributes
    for (const attr of Array.from(node.attributes)) {
      if (attr.name.startsWith('on')) {
        node.removeAttribute(attr.name);
      }
    }
    // Truncate long attribute values
    for (const attr of Array.from(node.attributes)) {
      if (attr.value.length > 100) {
        node.setAttribute(attr.name, attr.value.slice(0, 100) + '...');
      }
    }
  }

  const html = clone.outerHTML;
  return html.length > 2000 ? html.slice(0, 2000) + '...' : html;
}

/**
 * Build a human-readable description of an element interaction.
 */
function describeElement(el) {
  const tag = (el.tagName || 'unknown').toLowerCase();
  const text = (el.textContent || '').trim().slice(0, 80);
  const role = el.getAttribute?.('role') || '';
  const ariaLabel = el.getAttribute?.('aria-label') || '';
  const placeholder = el.getAttribute?.('placeholder') || '';
  const label = ariaLabel || placeholder || text;

  if (tag === 'a') return `Clicked link "${label}"`;
  if (tag === 'button' || role === 'button') return `Clicked "${label}" button`;
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    const type = el.getAttribute?.('type') || 'text';
    return `Interacted with ${type} field "${label}"`;
  }
  if (label) return `Clicked "${label}" (${tag})`;
  return `Clicked ${tag} element`;
}

/**
 * Get the label for an input field (from associated <label>, aria-label, or placeholder).
 */
function getInputLabel(el) {
  // Check for associated <label>
  if (el.id) {
    const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (label) return label.textContent.trim();
  }

  // Check for wrapping <label>
  const parentLabel = el.closest?.('label');
  if (parentLabel) return parentLabel.textContent.trim().replace(el.value || '', '').trim();

  // Fallback to aria-label or placeholder
  return el.getAttribute?.('aria-label')
    || el.getAttribute?.('placeholder')
    || el.getAttribute?.('name')
    || '';
}

/**
 * Mask password field values in captured data.
 */
function maskPasswordValue(inputType, value) {
  if (inputType === 'password') return '[masked]';
  return value;
}

/**
 * Get the outer HTML snippet of just the element (not its children's full content).
 */
function getElementHtml(el) {
  const clone = el.cloneNode(false); // shallow clone — no children
  // For elements with text, add truncated text
  const text = (el.textContent || '').trim();
  if (text && text.length <= 50) {
    clone.textContent = text;
  } else if (text) {
    clone.textContent = text.slice(0, 50) + '...';
  }
  return clone.outerHTML;
}

// --- content/ui-bug-dialog.js ---
let dialogHost = null;
let dialogRoot = null;

function ensureDialogHost() {
  if (dialogHost) return;

  dialogHost = document.createElement('div');
  dialogHost.id = 'bug-capture-dialog-host';
  dialogRoot = dialogHost.attachShadow({ mode: 'closed' });

  dialogRoot.innerHTML = `
    <style>
      :host { all: initial; }
      .overlay {
        display: none; position: fixed; top: 0; left: 0;
        width: 100vw; height: 100vh;
        background: rgba(0,0,0,0.5);
        justify-content: center; align-items: center;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        z-index: 999999;
      }
      .overlay.visible { display: flex; }
      .dialog {
        background: #1e1e2e; border-radius: 12px; padding: 24px;
        width: 400px; max-width: 90vw;
        box-shadow: 0 8px 32px rgba(0,0,0,0.4);
      }
      .dialog h3 { margin: 0 0 4px; color: #ef4444; font-size: 16px; }
      .dialog p { margin: 0 0 16px; color: #94a3b8; font-size: 13px; }
      .dialog textarea {
        width: 100%; height: 80px; box-sizing: border-box;
        background: #0f172a; border: 1px solid #334155;
        border-radius: 8px; padding: 10px; color: #e2e8f0;
        font-family: inherit; font-size: 13px; resize: vertical;
      }
      .dialog textarea:focus { outline: none; border-color: #60a5fa; }
      .dialog textarea::placeholder { color: #475569; }
      .actions {
        display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px;
      }
      .btn {
        border: none; border-radius: 6px; padding: 8px 16px;
        font-size: 13px; font-weight: 600; cursor: pointer;
      }
      .btn-cancel { background: #334155; color: #94a3b8; }
      .btn-cancel:hover { background: #475569; }
      .btn-submit { background: #ef4444; color: white; }
      .btn-submit:hover { background: #dc2626; }
    </style>
    <div class="overlay" id="overlay">
      <div class="dialog">
        <h3>⚠ Mark Bug</h3>
        <p>Describe what's wrong — this will be included in the bug report.</p>
        <textarea id="description" placeholder="e.g., Submit button not responding after filling the form"></textarea>
        <div class="actions">
          <button class="btn btn-cancel" id="btn-cancel">Cancel</button>
          <button class="btn btn-submit" id="btn-submit">Mark Bug</button>
        </div>
      </div>
    </div>
  `;

  document.documentElement.appendChild(dialogHost);
}

function showBugDialog(onSubmit) {
  ensureDialogHost();

  const overlay = dialogRoot.getElementById('overlay');
  const textarea = dialogRoot.getElementById('description');
  const btnSubmit = dialogRoot.getElementById('btn-submit');
  const btnCancel = dialogRoot.getElementById('btn-cancel');

  textarea.value = '';
  overlay.classList.add('visible');
  textarea.focus();

  function close() {
    overlay.classList.remove('visible');
    btnSubmit.removeEventListener('click', handleSubmit);
    btnCancel.removeEventListener('click', handleCancel);
    textarea.removeEventListener('keydown', handleKeydown);
  }

  function handleSubmit() {
    const description = textarea.value.trim();
    if (!description) {
      textarea.style.borderColor = '#ef4444';
      return;
    }
    close();
    onSubmit(description);
  }

  function handleCancel() { close(); }

  function handleKeydown(e) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSubmit();
    else if (e.key === 'Escape') handleCancel();
  }

  btnSubmit.addEventListener('click', handleSubmit);
  btnCancel.addEventListener('click', handleCancel);
  textarea.addEventListener('keydown', handleKeydown);
}

// --- content/ui-stop-dialog.js ---
let stopDialogHost = null;
let stopDialogRoot = null;

function ensureStopDialogHost() {
  if (stopDialogHost) return;

  stopDialogHost = document.createElement('div');
  stopDialogHost.id = 'bug-capture-stop-dialog-host';
  stopDialogRoot = stopDialogHost.attachShadow({ mode: 'closed' });

  stopDialogRoot.innerHTML = `
    <style>
      :host { all: initial; }
      .overlay {
        display: none; position: fixed; top: 0; left: 0;
        width: 100vw; height: 100vh;
        background: rgba(0,0,0,0.5);
        justify-content: center; align-items: center;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        z-index: 999999;
      }
      .overlay.visible { display: flex; }
      .dialog {
        background: #1e1e2e; border-radius: 12px; padding: 24px;
        width: 420px; max-width: 90vw;
        box-shadow: 0 8px 32px rgba(0,0,0,0.4);
      }
      .dialog h3 { margin: 0 0 8px; color: #e2e8f0; font-size: 16px; }
      .dialog p { margin: 0 0 16px; color: #94a3b8; font-size: 13px; }
      .dialog textarea {
        width: 100%; height: 80px; box-sizing: border-box;
        background: #0f172a; border: 1px solid #334155;
        border-radius: 8px; padding: 10px; color: #e2e8f0;
        font-family: inherit; font-size: 13px; resize: vertical;
      }
      .dialog textarea:focus { outline: none; border-color: #60a5fa; }
      .dialog textarea::placeholder { color: #475569; }
      .actions {
        display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px;
      }
      .btn {
        border: none; border-radius: 6px; padding: 10px 20px;
        font-size: 13px; font-weight: 600; cursor: pointer;
      }
      .btn-no { background: #334155; color: #94a3b8; }
      .btn-no:hover { background: #475569; }
      .btn-yes { background: #ef4444; color: white; }
      .btn-yes:hover { background: #dc2626; }
      .btn-back { background: #334155; color: #94a3b8; }
      .btn-back:hover { background: #475569; }
      .btn-submit { background: #ef4444; color: white; }
      .btn-submit:hover { background: #dc2626; }
      .step-2 { display: none; }
      .step-2.visible { display: block; }
      .step-1.hidden { display: none; }
    </style>
    <div class="overlay" id="overlay">
      <div class="dialog">
        <div class="step-1" id="step1">
          <h3>Stop Recording</h3>
          <p>Did you find a bug?</p>
          <div class="actions">
            <button class="btn btn-no" id="btn-no">No, just stop</button>
            <button class="btn btn-yes" id="btn-yes">Yes, describe it</button>
          </div>
        </div>
        <div class="step-2" id="step2">
          <h3>Describe the Bug</h3>
          <p>This description will appear at the top of your bug report.</p>
          <textarea id="description" placeholder="e.g., Submit button not responding after filling the form"></textarea>
          <div class="actions">
            <button class="btn btn-back" id="btn-back">Back</button>
            <button class="btn btn-submit" id="btn-submit">Submit &amp; Stop</button>
          </div>
        </div>
      </div>
    </div>
  `;

  document.documentElement.appendChild(stopDialogHost);
}

function showStopDialog(onResult) {
  ensureStopDialogHost();

  const overlay = stopDialogRoot.getElementById('overlay');
  const step1 = stopDialogRoot.getElementById('step1');
  const step2 = stopDialogRoot.getElementById('step2');
  const textarea = stopDialogRoot.getElementById('description');
  const btnNo = stopDialogRoot.getElementById('btn-no');
  const btnYes = stopDialogRoot.getElementById('btn-yes');
  const btnBack = stopDialogRoot.getElementById('btn-back');
  const btnSubmit = stopDialogRoot.getElementById('btn-submit');

  step1.classList.remove('hidden');
  step2.classList.remove('visible');
  textarea.value = '';
  textarea.style.borderColor = '#334155';
  overlay.classList.add('visible');

  function cleanup() {
    overlay.classList.remove('visible');
    btnNo.removeEventListener('click', handleNo);
    btnYes.removeEventListener('click', handleYes);
    btnBack.removeEventListener('click', handleBack);
    btnSubmit.removeEventListener('click', handleSubmit);
    document.removeEventListener('keydown', handleKeydown);
  }

  function handleNo() {
    cleanup();
    onResult({ hasBug: false });
  }

  function handleYes() {
    step1.classList.add('hidden');
    step2.classList.add('visible');
    textarea.focus();
  }

  function handleBack() {
    step2.classList.remove('visible');
    step1.classList.remove('hidden');
  }

  function handleSubmit() {
    const description = textarea.value.trim();
    if (!description) {
      textarea.style.borderColor = '#ef4444';
      return;
    }
    cleanup();
    onResult({ hasBug: true, description });
  }

  function handleKeydown(e) {
    if (e.key === 'Escape') {
      if (step2.classList.contains('visible')) {
        handleBack();
      } else {
        handleNo();
      }
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && step2.classList.contains('visible')) {
      handleSubmit();
    }
  }

  btnNo.addEventListener('click', handleNo);
  btnYes.addEventListener('click', handleYes);
  btnBack.addEventListener('click', handleBack);
  btnSubmit.addEventListener('click', handleSubmit);
  document.addEventListener('keydown', handleKeydown);
}

// --- content/ui-badge.js ---
let badgeHost = null;
let badgeRoot = null;
let stepCountEl = null;
let onBugMarkCallback = null;
let isDragging = false;
let dragOffset = { x: 0, y: 0 };

function initBadge(onBugMark) {
  onBugMarkCallback = onBugMark;

  badgeHost = document.createElement('div');
  badgeHost.id = 'bug-capture-badge-host';
  badgeRoot = badgeHost.attachShadow({ mode: 'closed' });

  badgeRoot.innerHTML = `
    <style>
      :host { all: initial; }
      .badge {
        display: none;
        align-items: center;
        gap: 8px;
        background: #1e1e2e;
        border-radius: 24px;
        padding: 8px 14px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        cursor: grab;
        user-select: none;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 12px;
      }
      .badge.visible { display: flex; }
      .badge.dragging { cursor: grabbing; }
      .rec-dot {
        width: 10px; height: 10px;
        background: #ef4444;
        border-radius: 50%;
        box-shadow: 0 0 6px #ef4444;
        animation: pulse 1.5s ease-in-out infinite;
      }
      @keyframes pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.5; }
      }
      .rec-label { color: white; font-weight: 600; }
      .step-count { color: #94a3b8; font-size: 11px; }
      .divider { width: 1px; height: 16px; background: #475569; }
      .btn {
        background: none; border: none; cursor: pointer;
        font-size: 14px; padding: 2px 4px; line-height: 1;
      }
      .btn-bug { color: #fbbf24; }
      .btn-bug:hover { color: #f59e0b; }
      .btn-expand { color: #94a3b8; }
      .btn-expand:hover { color: #e2e8f0; }
      .btn-stop { color: #ef4444; font-size: 11px; font-weight: 600; }
      .btn-stop:hover { color: #dc2626; }
    </style>
    <div class="badge" id="badge">
      <div class="rec-dot"></div>
      <span class="rec-label">REC</span>
      <span class="step-count" id="step-count">0 steps</span>
      <div class="divider"></div>
      <button class="btn btn-bug" id="btn-bug" title="Mark Bug">⚠</button>
      <div class="divider"></div>
      <button class="btn btn-expand" id="btn-expand" title="Expand sidebar">▶</button>
      <div class="divider"></div>
      <button class="btn btn-stop" id="btn-stop" title="Stop recording">STOP</button>
    </div>
  `;

  document.documentElement.appendChild(badgeHost);

  const badge = badgeRoot.getElementById('badge');
  stepCountEl = badgeRoot.getElementById('step-count');

  badgeRoot.getElementById('btn-bug').addEventListener('click', (e) => {
    e.stopPropagation();
    if (onBugMarkCallback) onBugMarkCallback();
  });

  badgeRoot.getElementById('btn-expand').addEventListener('click', (e) => {
    e.stopPropagation();
    // Use global reference to avoid circular import
    if (window.__bugCapture_showSidebar) window.__bugCapture_showSidebar();
  });

  badgeRoot.getElementById('btn-stop').addEventListener('click', (e) => {
    e.stopPropagation();
    if (window.__bugCapture_requestStop) window.__bugCapture_requestStop();
  });

  // Drag functionality
  badge.addEventListener('mousedown', (e) => {
    if (e.target.closest('.btn')) return;
    isDragging = true;
    badge.classList.add('dragging');
    const rect = badgeHost.getBoundingClientRect();
    dragOffset.x = e.clientX - rect.left;
    dragOffset.y = e.clientY - rect.top;
  });

  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    badgeHost.style.left = `${e.clientX - dragOffset.x}px`;
    badgeHost.style.top = `${e.clientY - dragOffset.y}px`;
    badgeHost.style.right = 'auto';
    badgeHost.style.bottom = 'auto';
  });

  document.addEventListener('mouseup', () => {
    isDragging = false;
    badge?.classList.remove('dragging');
  });
}

function showBadge() {
  const badge = badgeRoot?.getElementById('badge');
  if (badge) badge.classList.add('visible');
}

function hideBadge() {
  const badge = badgeRoot?.getElementById('badge');
  if (badge) badge.classList.remove('visible');
}

function updateBadgeStepCount(count) {
  if (stepCountEl) {
    stepCountEl.textContent = `${count} step${count !== 1 ? 's' : ''}`;
  }
}

// --- content/ui-sidebar.js ---

let sidebarHost = null;
let sidebarRoot = null;
let stepsContainer = null;
let isVisible = false;

function initSidebar() {
  sidebarHost = document.createElement('div');
  sidebarHost.id = 'bug-capture-sidebar-host';
  sidebarRoot = sidebarHost.attachShadow({ mode: 'closed' });

  sidebarRoot.innerHTML = `
    <style>
      :host { all: initial; }
      .sidebar {
        display: none;
        flex-direction: column;
        width: 260px;
        height: 100vh;
        background: #1e1e2e;
        border-left: 1px solid #334155;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 12px;
        color: #e2e8f0;
        overflow: hidden;
      }
      .sidebar.visible { display: flex; }
      .header {
        display: flex; justify-content: space-between; align-items: center;
        padding: 12px 14px; border-bottom: 1px solid #334155;
      }
      .header-left { display: flex; align-items: center; gap: 6px; }
      .rec-dot {
        width: 8px; height: 8px; background: #ef4444; border-radius: 50%;
        animation: pulse 1.5s ease-in-out infinite;
      }
      @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
      .title { font-weight: 600; font-size: 13px; }
      .close-btn {
        background: none; border: none; color: #64748b; cursor: pointer;
        font-size: 16px; padding: 0 4px; line-height: 1;
      }
      .close-btn:hover { color: #e2e8f0; }
      .steps {
        flex: 1; overflow-y: auto; padding: 10px;
        scrollbar-width: thin; scrollbar-color: #475569 transparent;
      }
      .step {
        margin-bottom: 8px; padding: 8px; background: #2a2a3e;
        border-radius: 6px; border-left: 3px solid #60a5fa;
      }
      .step.bug { border-left-color: #ef4444; }
      .step-label { font-size: 10px; color: #60a5fa; margin-bottom: 2px; }
      .step.bug .step-label { color: #ef4444; }
      .step-desc { color: #e2e8f0; font-size: 11px; word-break: break-word; }
      .step-url { color: #64748b; font-size: 9px; margin-top: 2px; word-break: break-all; }
      .actions {
        display: flex; gap: 6px; padding: 10px 14px;
        border-top: 1px solid #334155;
      }
      .btn {
        flex: 1; border: none; border-radius: 6px; padding: 8px;
        font-size: 11px; font-weight: 600; cursor: pointer; text-align: center;
      }
      .btn-stop { background: #ef4444; color: white; }
      .btn-stop:hover { background: #dc2626; }
      .btn-bug { background: #eab308; color: #1e1e2e; }
      .btn-bug:hover { background: #ca8a04; }
      .empty { color: #64748b; text-align: center; padding: 40px 20px; font-style: italic; }
    </style>
    <div class="sidebar" id="sidebar">
      <div class="header">
        <div class="header-left">
          <div class="rec-dot"></div>
          <span class="title">Recording</span>
        </div>
        <button class="close-btn" id="close-btn">&times;</button>
      </div>
      <div class="steps" id="steps">
        <div class="empty">Interact with the page — steps will appear here</div>
      </div>
      <div class="actions">
        <button class="btn btn-stop" id="sidebar-stop">Stop</button>
        <button class="btn btn-bug" id="sidebar-bug">⚠ Bug</button>
      </div>
    </div>
  `;

  document.documentElement.appendChild(sidebarHost);
  stepsContainer = sidebarRoot.getElementById('steps');

  sidebarRoot.getElementById('close-btn').addEventListener('click', () => {
    hideSidebar();
  });

  sidebarRoot.getElementById('sidebar-stop').addEventListener('click', () => {
    if (window.__bugCapture_requestStop) window.__bugCapture_requestStop();
  });

  sidebarRoot.getElementById('sidebar-bug').addEventListener('click', () => {
    if (window.__bugCapture_markBug) window.__bugCapture_markBug();
  });

  // Expose showSidebar globally so badge can call it without circular import
  window.__bugCapture_showSidebar = showSidebar;
}

function showSidebar() {
  const sidebar = sidebarRoot?.getElementById('sidebar');
  if (sidebar) { sidebar.classList.add('visible'); isVisible = true; }
}

function hideSidebar() {
  const sidebar = sidebarRoot?.getElementById('sidebar');
  if (sidebar) { sidebar.classList.remove('visible'); isVisible = false; }
}

let stepIndex = 0;

function addStepToSidebar(step) {
  if (!stepsContainer) return;
  const empty = stepsContainer.querySelector('.empty');
  if (empty) empty.remove();

  stepIndex++;
  const stepEl = document.createElement('div');
  stepEl.className = step.isBug ? 'step bug' : 'step';
  const labelText = step.isBug ? `⚠ Bug Marked` : `Step ${stepIndex}`;

  stepEl.innerHTML = `
    <div class="step-label">${labelText}</div>
    <div class="step-desc">${escapeHtml(step.description)}</div>
    <div class="step-url">${escapeHtml(step.url || '')}</div>
  `;

  stepsContainer.appendChild(stepEl);
  stepsContainer.scrollTop = stepsContainer.scrollHeight;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// --- content/content-script.js ---

let isRecording = false;
let stepCount = 0;
let scrollTimeout = null;
let inputTimeout = null;
let lastInputTarget = null;

// --- Console error capture ---

const originalConsoleError = console.error;
const capturedErrors = [];

function installConsoleCapture() {
  console.error = function (...args) {
    if (isRecording) {
      capturedErrors.push({
        message: args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' '),
        stack: new Error().stack,
        timestamp: Date.now(),
      });
      chrome.runtime.sendMessage({
        type: MSG.STEP_CAPTURED,
        payload: {
          type: 'console_error',
          message: capturedErrors[capturedErrors.length - 1].message,
          stack: capturedErrors[capturedErrors.length - 1].stack,
          timestamp: Date.now(),
        },
      });
    }
    originalConsoleError.apply(console, args);
  };

  window.addEventListener('error', (event) => {
    if (!isRecording) return;
    const error = {
      message: event.message || 'Unknown error',
      stack: event.error?.stack || `at ${event.filename}:${event.lineno}:${event.colno}`,
      timestamp: Date.now(),
    };
    capturedErrors.push(error);
    chrome.runtime.sendMessage({
      type: MSG.STEP_CAPTURED,
      payload: { type: 'console_error', ...error },
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (!isRecording) return;
    const error = {
      message: `Unhandled Promise Rejection: ${event.reason}`,
      stack: event.reason?.stack || '',
      timestamp: Date.now(),
    };
    capturedErrors.push(error);
    chrome.runtime.sendMessage({
      type: MSG.STEP_CAPTURED,
      payload: { type: 'console_error', ...error },
    });
  });
}

// --- Event listeners ---

function onClickCapture(event) {
  if (!isRecording) return;
  const el = event.target;
  if (el.closest?.('#bug-capture-badge-host') || el.closest?.('#bug-capture-sidebar-host') || el.closest?.('#bug-capture-dialog-host') || el.closest?.('#bug-capture-stop-dialog-host')) {
    return;
  }

  stepCount++;
  const step = {
    id: `step_${Date.now()}`,
    type: EVENT_TYPES.CLICK,
    description: describeElement(el),
    elementHtml: getElementHtml(el),
    selector: generateSelector(el),
    url: window.location.href,
    timestamp: Date.now(),
  };

  chrome.runtime.sendMessage({ type: MSG.STEP_CAPTURED, payload: step });
  updateBadgeStepCount(stepCount);
  addStepToSidebar(step);
}

function onInputCapture(event) {
  if (!isRecording) return;
  const el = event.target;
  if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;

  if (inputTimeout) clearTimeout(inputTimeout);
  lastInputTarget = el;

  inputTimeout = setTimeout(() => {
    if (lastInputTarget !== el) return;
    stepCount++;
    const inputType = el.getAttribute('type') || 'text';
    const value = maskPasswordValue(inputType, el.value);
    const label = getInputLabel(el);
    const displayValue = inputType === 'password' ? '••••••' : `"${value}"`;

    const step = {
      id: `step_${Date.now()}`,
      type: EVENT_TYPES.INPUT,
      description: `Typed ${displayValue} in ${label || inputType} field`,
      elementHtml: getElementHtml(el),
      selector: generateSelector(el),
      value,
      url: window.location.href,
      timestamp: Date.now(),
    };

    chrome.runtime.sendMessage({ type: MSG.STEP_CAPTURED, payload: step });
    updateBadgeStepCount(stepCount);
    addStepToSidebar(step);
  }, CONFIG.INPUT_DEBOUNCE_MS);
}

function onScrollCapture() {
  if (!isRecording) return;
  if (scrollTimeout) clearTimeout(scrollTimeout);
  scrollTimeout = setTimeout(() => {
    const scrollY = window.scrollY;
    if (Math.abs(scrollY - (onScrollCapture._lastY || 0)) < CONFIG.SCROLL_THRESHOLD_PX) return;
    onScrollCapture._lastY = scrollY;

    stepCount++;
    const step = {
      id: `step_${Date.now()}`,
      type: EVENT_TYPES.SCROLL,
      description: `Scrolled to position ${Math.round(scrollY)}px`,
      url: window.location.href,
      timestamp: Date.now(),
    };

    chrome.runtime.sendMessage({ type: MSG.STEP_CAPTURED, payload: step });
    updateBadgeStepCount(stepCount);
    addStepToSidebar(step);
  }, CONFIG.SCROLL_DEBOUNCE_MS);
}
onScrollCapture._lastY = 0;

// --- Navigation detection (SPA support) ---

function installNavigationCapture() {
  let lastUrl = window.location.href;
  const originalPushState = history.pushState;
  const originalReplaceState = history.replaceState;

  history.pushState = function (...args) {
    originalPushState.apply(this, args);
    checkNavigation(lastUrl);
  };
  history.replaceState = function (...args) {
    originalReplaceState.apply(this, args);
    checkNavigation(lastUrl);
  };

  window.addEventListener('popstate', () => {
    checkNavigation(lastUrl);
  });

  function checkNavigation(fromUrl) {
    const toUrl = window.location.href;
    if (toUrl === fromUrl) return;
    lastUrl = toUrl;
    if (!isRecording) return;

    stepCount++;
    const step = {
      id: `step_${Date.now()}`,
      type: EVENT_TYPES.NAVIGATION,
      description: `Page navigated to ${new URL(toUrl).pathname}`,
      fromUrl,
      toUrl,
      trigger: 'spa_navigation',
      url: toUrl,
      timestamp: Date.now(),
    };

    chrome.runtime.sendMessage({ type: MSG.STEP_CAPTURED, payload: step });
    updateBadgeStepCount(stepCount);
    addStepToSidebar(step);
  }
}

// --- Bug marking ---

function markBug() {
  showBugDialog((description) => {
    stepCount++;
    const step = {
      id: `step_${Date.now()}`,
      type: EVENT_TYPES.BUG_MARK,
      description: `Bug marked: ${description}`,
      isBug: true,
      bugDescription: description,
      url: window.location.href,
      timestamp: Date.now(),
      consoleErrorsAtMark: [...capturedErrors],
      domSnippet: document.body ? getDomSnippet(document.body.querySelector(':hover') || document.body) : '',
    };

    chrome.runtime.sendMessage({ type: MSG.BUG_MARKED, payload: step });
    updateBadgeStepCount(stepCount);
    addStepToSidebar(step);
  });
}

window.__bugCapture_markBug = markBug;

// --- Stop with dialog ---

function requestStop() {
  showStopDialog((result) => {
    const msg = { type: MSG.STOP_RECORDING };
    if (result.hasBug) {
      msg.bugDescription = result.description;
    }
    chrome.runtime.sendMessage(msg, (response) => {
      if (response?.sessionId) {
        window.open(
          chrome.runtime.getURL(`src/report/report.html?session=${response.sessionId}`),
          '_blank'
        );
      }
    });
    // Cleanup UI immediately
    isRecording = false;
    document.removeEventListener('click', onClickCapture, true);
    document.removeEventListener('input', onInputCapture, true);
    window.removeEventListener('scroll', onScrollCapture);
    hideBadge();
    hideSidebar();
  });
}

window.__bugCapture_requestStop = requestStop;

// --- Start/stop ---

function startRecording() {
  isRecording = true;
  stepCount = 0;
  capturedErrors.length = 0;
  onScrollCapture._lastY = window.scrollY;

  document.addEventListener('click', onClickCapture, true);
  document.addEventListener('input', onInputCapture, true);
  window.addEventListener('scroll', onScrollCapture, { passive: true });
  showBadge();
}

function stopRecording() {
  isRecording = false;
  document.removeEventListener('click', onClickCapture, true);
  document.removeEventListener('input', onInputCapture, true);
  window.removeEventListener('scroll', onScrollCapture);
  hideBadge();
  hideSidebar();
}

// --- Message listener ---

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === MSG.RECORDING_STARTED) {
    startRecording();
    sendResponse({ ok: true });
  } else if (message.type === MSG.RECORDING_STOPPED) {
    stopRecording();
    sendResponse({ ok: true });
  } else if (message.type === MSG.GET_STATUS) {
    sendResponse({ isRecording, stepCount });
  } else if (message.type === MSG.SHOW_STOP_DIALOG) {
    if (isRecording) {
      requestStop();
    }
    sendResponse({ ok: true });
  }
  return true;
});

// --- Initialization ---

installConsoleCapture();
installNavigationCapture();
initBadge(markBug);
initSidebar();

// Check if recording is already in progress (e.g., page reloaded during recording)
chrome.runtime.sendMessage({ type: MSG.GET_STATUS }, (response) => {
  if (response?.isRecording) {
    startRecording();
  }
});

})();
