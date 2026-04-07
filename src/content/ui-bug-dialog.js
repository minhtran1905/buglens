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

export function showBugDialog(onSubmit) {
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
