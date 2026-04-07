import { CONFIG } from '../shared/constants.js';

let debounceTimer = null;

/**
 * Capture a screenshot of the active tab. Debounced to avoid rapid successive captures.
 * Returns a base64 data URL string (PNG).
 */
export function captureScreenshot() {
  return new Promise((resolve) => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab?.id) {
          resolve(null);
          return;
        }
        const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
          format: 'png',
          quality: 80,
        });
        resolve(dataUrl);
      } catch (err) {
        console.warn('Screenshot capture failed:', err.message);
        resolve(null);
      }
    }, CONFIG.SCREENSHOT_DEBOUNCE_MS);
  });
}

/**
 * Capture a screenshot immediately (no debounce). Used for bug marking.
 */
export async function captureScreenshotImmediate() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return null;
    return await chrome.tabs.captureVisibleTab(tab.windowId, {
      format: 'png',
      quality: 80,
    });
  } catch (err) {
    console.warn('Immediate screenshot capture failed:', err.message);
    return null;
  }
}
