import { DB, CONFIG } from '../shared/constants.js';

// --- chrome.storage.local helpers (active session) ---

export async function saveActiveSession(session) {
  return chrome.storage.local.set({ activeSession: session });
}

export async function getActiveSession() {
  const result = await chrome.storage.local.get('activeSession');
  return result.activeSession || null;
}

export async function clearActiveSession() {
  return chrome.storage.local.remove('activeSession');
}

export async function appendStep(step) {
  const session = await getActiveSession();
  if (!session) return;
  session.steps.push(step);
  await saveActiveSession(session);
}

export async function appendScreenshot(stepId, dataUrl) {
  const session = await getActiveSession();
  if (!session) return;
  session.screenshots[stepId] = dataUrl;
  await saveActiveSession(session);
}

export async function appendConsoleError(error) {
  const session = await getActiveSession();
  if (!session) return;
  session.consoleErrors.push(error);
  await saveActiveSession(session);
}

export async function appendNetworkEntry(entry) {
  const session = await getActiveSession();
  if (!session) return;
  session.networkLog.push(entry);
  await saveActiveSession(session);
}

export async function appendBug(bug) {
  const session = await getActiveSession();
  if (!session) return;
  session.bugs.push(bug);
  await saveActiveSession(session);
}

// --- Pure helper (testable without Chrome APIs) ---

export function buildSessionRecord(session, report) {
  return {
    id: session.id,
    report,
    metadata: session.metadata,
    startUrl: session.startUrl,
    startTime: session.startTime,
    endTime: session.endTime,
    bugCount: session.bugs.length,
    stepCount: session.steps.length,
    createdAt: Date.now(),
  };
}

// --- IndexedDB helpers (session history) ---

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB.NAME, DB.VERSION);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(DB.STORE_SESSIONS)) {
        const store = db.createObjectStore(DB.STORE_SESSIONS, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveSessionToHistory(record) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB.STORE_SESSIONS, 'readwrite');
    const store = tx.objectStore(DB.STORE_SESSIONS);
    store.put(record);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function getSessionHistory() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB.STORE_SESSIONS, 'readonly');
    const store = tx.objectStore(DB.STORE_SESSIONS);
    const index = store.index('createdAt');
    const request = index.openCursor(null, 'prev'); // newest first
    const results = [];
    request.onsuccess = (event) => {
      const cursor = event.target.result;
      if (cursor) {
        results.push(cursor.value);
        cursor.continue();
      } else {
        db.close();
        resolve(results);
      }
    };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

export async function getSessionById(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB.STORE_SESSIONS, 'readonly');
    const store = tx.objectStore(DB.STORE_SESSIONS);
    const request = store.get(id);
    request.onsuccess = () => { db.close(); resolve(request.result); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}

export async function deleteSession(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB.STORE_SESSIONS, 'readwrite');
    const store = tx.objectStore(DB.STORE_SESSIONS);
    store.delete(id);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function enforceSessionLimit() {
  const sessions = await getSessionHistory();
  if (sessions.length > CONFIG.MAX_SESSIONS) {
    const toDelete = sessions.slice(CONFIG.MAX_SESSIONS);
    for (const session of toDelete) {
      await deleteSession(session.id);
    }
  }
}
