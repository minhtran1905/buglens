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

export function showStopDialog(onResult) {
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
