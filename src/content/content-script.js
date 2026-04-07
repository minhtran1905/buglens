import { EVENT_TYPES, MSG, CONFIG } from '../shared/constants.js';
import { generateSelector, getDomSnippet, describeElement, getInputLabel, maskPasswordValue, getElementHtml } from './dom-utils.js';
import { initBadge, updateBadgeStepCount, showBadge, hideBadge } from './ui-badge.js';
import { initSidebar, addStepToSidebar, showSidebar, hideSidebar } from './ui-sidebar.js';
import { showBugDialog } from './ui-bug-dialog.js';
import { showStopDialog } from './ui-stop-dialog.js';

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

export function markBug() {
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
