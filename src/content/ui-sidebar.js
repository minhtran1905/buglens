import { EVENT_TYPES, MSG } from '../shared/constants.js';

let sidebarHost = null;
let sidebarRoot = null;
let stepsContainer = null;
let isVisible = false;

export function initSidebar() {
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

export function showSidebar() {
  const sidebar = sidebarRoot?.getElementById('sidebar');
  if (sidebar) { sidebar.classList.add('visible'); isVisible = true; }
}

export function hideSidebar() {
  const sidebar = sidebarRoot?.getElementById('sidebar');
  if (sidebar) { sidebar.classList.remove('visible'); isVisible = false; }
}

let stepIndex = 0;

export function addStepToSidebar(step) {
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
