import { appendNetworkEntry } from './storage.js';

const pendingRequests = new Map();

export function startNetworkMonitor() {
  // Track request start times
  chrome.webRequest.onBeforeRequest.addListener(
    (details) => {
      pendingRequests.set(details.requestId, {
        url: details.url,
        method: details.method,
        startTime: Date.now(),
      });
    },
    { urls: ['<all_urls>'] }
  );

  // Track completed requests — flag failures
  chrome.webRequest.onCompleted.addListener(
    (details) => {
      const pending = pendingRequests.get(details.requestId);
      pendingRequests.delete(details.requestId);

      const statusCode = details.statusCode;
      if (statusCode >= 400) {
        const entry = {
          url: details.url,
          method: pending?.method || details.method || 'GET',
          statusCode,
          statusText: statusCode >= 500 ? 'Server Error' : 'Client Error',
          responseTime: pending ? Date.now() - pending.startTime : 0,
          timestamp: Date.now(),
        };
        appendNetworkEntry(entry);
      }
    },
    { urls: ['<all_urls>'] }
  );

  // Track errored requests (network failures, timeouts)
  chrome.webRequest.onErrorOccurred.addListener(
    (details) => {
      const pending = pendingRequests.get(details.requestId);
      pendingRequests.delete(details.requestId);

      const entry = {
        url: details.url,
        method: pending?.method || 'GET',
        statusCode: 0,
        statusText: details.error || 'Network Error',
        responseTime: pending ? Date.now() - pending.startTime : 0,
        timestamp: Date.now(),
      };
      appendNetworkEntry(entry);
    },
    { urls: ['<all_urls>'] }
  );
}

export function stopNetworkMonitor() {
  pendingRequests.clear();
}
