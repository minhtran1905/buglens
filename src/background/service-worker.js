import { MSG, EVENT_TYPES } from '../shared/constants.js';
import { captureScreenshot, captureScreenshotImmediate } from './screenshot.js';
import { startNetworkMonitor, stopNetworkMonitor } from './network-monitor.js';
import { generateReport } from './report-generator.js';
import {
  saveActiveSession, getActiveSession, clearActiveSession,
  appendStep, appendScreenshot, appendConsoleError, appendBug,
  buildSessionRecord, saveSessionToHistory, enforceSessionLimit,
  getSessionHistory, getSessionById, deleteSession,
} from './storage.js';

let isRecording = false;

// --- Session management ---

async function startRecording(tabId) {
  const tab = await chrome.tabs.get(tabId);

  const session = {
    id: `ses_${Date.now()}`,
    startTime: Date.now(),
    endTime: null,
    startUrl: tab.url,
    steps: [],
    bugs: [],
    consoleErrors: [],
    networkLog: [],
    screenshots: {},
    domSnippets: {},
    metadata: {
      browser: `Chrome ${navigator.userAgent.match(/Chrome\/(\S+)/)?.[1] || 'unknown'}`,
      os: navigator.platform || 'unknown',
      viewport: '',
    },
  };

  await saveActiveSession(session);
  isRecording = true;

  startNetworkMonitor();

  // Notify content script to start capturing
  try {
    await chrome.tabs.sendMessage(tabId, { type: MSG.RECORDING_STARTED });
  } catch {
    // Content script might not be ready — inject it
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['src/content/content-bundle.js'],
    });
    await chrome.tabs.sendMessage(tabId, { type: MSG.RECORDING_STARTED });
  }

  return session.id;
}

async function stopRecording(tabId, bugDescription) {
  isRecording = false;
  stopNetworkMonitor();

  const session = await getActiveSession();
  if (!session) return null;

  // If user described a bug at stop time, append it as a bug step
  if (bugDescription) {
    const bugStep = {
      id: `step_${Date.now()}`,
      type: 'bug_mark',
      description: `Bug marked: ${bugDescription}`,
      isBug: true,
      bugDescription,
      url: session.startUrl,
      timestamp: Date.now(),
    };
    session.steps.push(bugStep);
    session.bugs.push({
      stepIndex: session.steps.length - 1,
      description: bugDescription,
    });

    // Take a final screenshot
    const screenshot = await captureScreenshotImmediate();
    if (screenshot) {
      session.screenshots[bugStep.id] = screenshot;
    }

    await saveActiveSession(session);
  }

  session.endTime = Date.now();

  // Generate report
  const report = generateReport(session);
  const record = buildSessionRecord(session, report);

  // Save full session (with report) to IndexedDB
  record.fullSession = session;
  await saveSessionToHistory(record);
  await enforceSessionLimit();
  await clearActiveSession();

  // Notify content script to stop
  try {
    await chrome.tabs.sendMessage(tabId, { type: MSG.RECORDING_STOPPED });
  } catch {
    // Tab might have been closed
  }

  return { sessionId: session.id, report };
}

// --- Message handler ---

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const tabId = sender.tab?.id;

  (async () => {
    switch (message.type) {
      case MSG.START_RECORDING: {
        const targetTabId = message.tabId || tabId;
        if (!targetTabId) {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (activeTab) {
            const sessionId = await startRecording(activeTab.id);
            sendResponse({ ok: true, sessionId });
          } else {
            sendResponse({ ok: false, error: 'No active tab' });
          }
        } else {
          const sessionId = await startRecording(targetTabId);
          sendResponse({ ok: true, sessionId });
        }
        break;
      }

      case MSG.STOP_RECORDING: {
        const targetTabId = message.tabId || tabId;
        const bugDesc = message.bugDescription || null;
        let result;
        if (!targetTabId) {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          result = await stopRecording(activeTab?.id, bugDesc);
        } else {
          result = await stopRecording(targetTabId, bugDesc);
        }
        // Open report page if requested
        if (message.openReport && result?.sessionId) {
          chrome.tabs.create({
            url: chrome.runtime.getURL(`src/report/report.html?session=${result.sessionId}`),
          });
        }
        sendResponse({ ok: true, ...result });
        break;
      }

      case MSG.GET_STATUS: {
        const session = await getActiveSession();
        sendResponse({
          isRecording,
          sessionId: session?.id || null,
          stepCount: session?.steps?.length || 0,
        });
        break;
      }

      case MSG.STEP_CAPTURED: {
        if (!isRecording) break;
        const step = message.payload;

        if (step.type === 'console_error') {
          await appendConsoleError({
            message: step.message,
            stack: step.stack,
            timestamp: step.timestamp,
          });
          break;
        }

        await appendStep(step);

        // Take screenshot after action settles
        const screenshot = await captureScreenshot();
        if (screenshot) {
          await appendScreenshot(step.id, screenshot);
        }
        break;
      }

      case MSG.BUG_MARKED: {
        if (!isRecording) break;
        const step = message.payload;

        await appendStep(step);

        // Immediate screenshot for bug marking
        const screenshot = await captureScreenshotImmediate();
        if (screenshot) {
          await appendScreenshot(step.id, screenshot);
        }

        // Store DOM snippet for this bug step
        if (step.domSnippet) {
          const session = await getActiveSession();
          if (session) {
            session.domSnippets[step.id] = step.domSnippet;
            await saveActiveSession(session);
          }
        }

        await appendBug({
          stepIndex: (await getActiveSession())?.steps.length - 1,
          description: step.bugDescription,
        });
        break;
      }

      case MSG.GET_REPORT: {
        const session = await getSessionById(message.sessionId);
        sendResponse({ report: session?.report || null, session });
        break;
      }

      case MSG.GET_SESSIONS: {
        const sessions = await getSessionHistory();
        sendResponse({
          sessions: sessions.map(s => ({
            id: s.id,
            startUrl: s.startUrl,
            startTime: s.startTime,
            bugCount: s.bugCount,
            stepCount: s.stepCount,
            createdAt: s.createdAt,
          })),
        });
        break;
      }

      case MSG.DELETE_SESSION: {
        await deleteSession(message.sessionId);
        sendResponse({ ok: true });
        break;
      }

      case MSG.UPDATE_SESSION: {
        const existing = await getSessionById(message.sessionId);
        if (existing && message.updates) {
          if (message.updates.screenshots && existing.fullSession) {
            Object.assign(existing.fullSession.screenshots, message.updates.screenshots);
            existing.report = generateReport(existing.fullSession);
          }
          await saveSessionToHistory(existing);
          sendResponse({ ok: true, report: existing.report });
        } else {
          sendResponse({ ok: false, error: 'Session not found' });
        }
        break;
      }

      default:
        sendResponse({ error: 'Unknown message type' });
    }
  })();

  return true; // Keep message channel open for async response
});

// --- Tab navigation listener (for full page reloads) ---

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (!isRecording) return;
  if (changeInfo.status !== 'complete') return;

  const session = await getActiveSession();
  if (!session) return;

  // Re-inject content script on full page reload
  try {
    await chrome.tabs.sendMessage(tabId, { type: MSG.RECORDING_STARTED });
  } catch {
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['src/content/content-bundle.js'],
      });
      await chrome.tabs.sendMessage(tabId, { type: MSG.RECORDING_STARTED });
    } catch {
      // Tab may not be injectable (chrome:// pages, etc.)
    }
  }
});
