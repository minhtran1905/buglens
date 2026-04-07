// Tests for storage.js — run with: node tests/storage.test.js
// Uses a simple assertion helper since we have no test framework yet

function assert(condition, msg) {
  if (!condition) { console.error(`FAIL: ${msg}`); process.exit(1); }
  console.log(`PASS: ${msg}`);
}

// Test: buildSessionRecord creates correct structure
import { buildSessionRecord } from '../src/background/storage.js';

const mockSession = {
  id: 'ses_123',
  startTime: 1712505120000,
  endTime: 1712505180000,
  startUrl: 'http://localhost:3000',
  steps: [
    { id: 'step_1', type: 'click', description: 'Clicked "Login"', url: 'http://localhost:3000', timestamp: 1712505121000 }
  ],
  bugs: [{ stepIndex: 0, description: 'Button broken' }],
  consoleErrors: [],
  networkLog: [],
  screenshots: { step_1: 'data:image/png;base64,abc' },
  metadata: { browser: 'Chrome 125', os: 'macOS', viewport: '1440x900' },
};

const record = buildSessionRecord(mockSession, '# Bug Report\n...');
assert(record.id === 'ses_123', 'session id preserved');
assert(record.report === '# Bug Report\n...', 'report stored');
assert(record.metadata.browser === 'Chrome 125', 'metadata preserved');
assert(record.bugCount === 1, 'bug count correct');
assert(typeof record.createdAt === 'number', 'createdAt is timestamp');

console.log('All storage tests passed');
