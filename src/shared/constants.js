// Event types captured by the content script
export const EVENT_TYPES = {
  CLICK: 'click',
  INPUT: 'input',
  NAVIGATION: 'navigation',
  SCROLL: 'scroll',
  BUG_MARK: 'bug_mark',
};

// Message types between content script <-> background service worker
export const MSG = {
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
export const CONFIG = {
  SCREENSHOT_DEBOUNCE_MS: 300,
  SCROLL_THRESHOLD_PX: 200,
  SCROLL_DEBOUNCE_MS: 500,
  MAX_SESSIONS: 20,
  MAX_DOM_SNIPPET_DEPTH: 2, // parent + siblings
  INPUT_DEBOUNCE_MS: 800,
};

// IndexedDB config
export const DB = {
  NAME: 'BugCaptureDB',
  VERSION: 1,
  STORE_SESSIONS: 'sessions',
};
