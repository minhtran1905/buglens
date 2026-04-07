import { MSG } from '../shared/constants.js';

const btnRecord = document.getElementById('btn-record');
const recordingStatus = document.getElementById('recording-status');
const statusSteps = document.getElementById('status-steps');
const sessionList = document.getElementById('session-list');

let isRecording = false;

// --- Init ---

async function init() {
  const response = await sendMessage({ type: MSG.GET_STATUS });
  if (response?.isRecording) {
    setRecordingUI(true, response.stepCount);
  }
  await loadSessions();
}

// --- Recording toggle ---

btnRecord.addEventListener('click', async () => {
  if (isRecording) {
    const response = await sendMessage({ type: MSG.STOP_RECORDING });
    setRecordingUI(false);
    if (response?.sessionId) {
      chrome.tabs.create({
        url: chrome.runtime.getURL(`src/report/report.html?session=${response.sessionId}`),
      });
    }
    await loadSessions();
  } else {
    await sendMessage({ type: MSG.START_RECORDING });
    setRecordingUI(true, 0);
    window.close();
  }
});

function setRecordingUI(recording, stepCount = 0) {
  isRecording = recording;
  if (recording) {
    btnRecord.textContent = 'Stop Recording';
    btnRecord.classList.add('recording');
    recordingStatus.classList.remove('hidden');
    statusSteps.textContent = `${stepCount} step${stepCount !== 1 ? 's' : ''}`;
  } else {
    btnRecord.textContent = 'Start Recording';
    btnRecord.classList.remove('recording');
    recordingStatus.classList.add('hidden');
  }
}

// --- Session list ---

async function loadSessions() {
  const response = await sendMessage({ type: MSG.GET_SESSIONS });
  const sessions = response?.sessions || [];

  if (sessions.length === 0) {
    sessionList.innerHTML = '<div class="empty">No recordings yet</div>';
    return;
  }

  sessionList.innerHTML = sessions.map(s => {
    const url = s.startUrl ? new URL(s.startUrl).hostname + new URL(s.startUrl).pathname : 'Unknown';
    const date = new Date(s.startTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    return `
      <div class="session-item" data-id="${s.id}">
        <div class="session-info">
          <div class="session-url">${escapeHtml(url)}</div>
          <div class="session-meta">${date}</div>
        </div>
        <div class="session-badges">
          ${s.bugCount > 0 ? `<span class="badge badge-bug">${s.bugCount} bug${s.bugCount > 1 ? 's' : ''}</span>` : ''}
          <span class="badge badge-steps">${s.stepCount} steps</span>
        </div>
      </div>
    `;
  }).join('');

  sessionList.querySelectorAll('.session-item').forEach(item => {
    item.addEventListener('click', () => {
      const sessionId = item.dataset.id;
      chrome.tabs.create({
        url: chrome.runtime.getURL(`src/report/report.html?session=${sessionId}`),
      });
    });
  });
}

// --- Helpers ---

function sendMessage(msg) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, resolve);
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// --- Start ---
init();
