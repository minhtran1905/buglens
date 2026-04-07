let badgeHost = null;
let badgeRoot = null;
let stepCountEl = null;
let onBugMarkCallback = null;
let isDragging = false;
let dragOffset = { x: 0, y: 0 };

export function initBadge(onBugMark) {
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

export function showBadge() {
  const badge = badgeRoot?.getElementById('badge');
  if (badge) badge.classList.add('visible');
}

export function hideBadge() {
  const badge = badgeRoot?.getElementById('badge');
  if (badge) badge.classList.remove('visible');
}

export function updateBadgeStepCount(count) {
  if (stepCountEl) {
    stepCountEl.textContent = `${count} step${count !== 1 ? 's' : ''}`;
  }
}
