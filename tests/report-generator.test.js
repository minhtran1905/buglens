// Tests for report-generator.js — run with: node tests/report-generator.test.js

function assert(condition, msg) {
  if (!condition) { console.error(`FAIL: ${msg}`); process.exit(1); }
  console.log(`PASS: ${msg}`);
}

import { generateReport } from '../src/background/report-generator.js';

const mockSession = {
  id: 'ses_123',
  startTime: 1712505120000,
  endTime: 1712505180000,
  startUrl: 'http://localhost:3000',
  steps: [
    {
      id: 'step_1',
      type: 'click',
      description: 'Clicked "Login" link',
      elementHtml: '<a class="nav-link">Login</a>',
      selector: 'nav > a.nav-link',
      url: 'http://localhost:3000/home',
      timestamp: 1712505121000,
    },
    {
      id: 'step_2',
      type: 'navigation',
      description: 'Page navigated to /login',
      fromUrl: 'http://localhost:3000/home',
      toUrl: 'http://localhost:3000/login',
      trigger: 'link_click',
      url: 'http://localhost:3000/login',
      timestamp: 1712505122000,
    },
    {
      id: 'step_3',
      type: 'input',
      description: 'Typed "test@mail.com" in email field',
      elementHtml: '<input name="email" placeholder="Email">',
      selector: 'form > input[name="email"]',
      value: 'test@mail.com',
      url: 'http://localhost:3000/login',
      timestamp: 1712505125000,
    },
    {
      id: 'step_4',
      type: 'click',
      description: 'Clicked "Submit" button',
      elementHtml: '<button type="submit">Submit</button>',
      selector: 'form > button.btn-primary',
      url: 'http://localhost:3000/login',
      timestamp: 1712505130000,
      isBug: true,
      bugDescription: 'Submit button not responding',
    },
  ],
  bugs: [{ stepIndex: 3, description: 'Submit button not responding' }],
  consoleErrors: [
    {
      message: "TypeError: Cannot read properties of undefined (reading 'submit')",
      stack: '  at LoginForm.handleSubmit (login.js:42)',
      timestamp: 1712505130500,
    },
  ],
  networkLog: [
    {
      url: '/api/auth/login',
      method: 'POST',
      statusCode: 500,
      statusText: 'Server Error',
      responseTime: 234,
      timestamp: 1712505130200,
    },
  ],
  screenshots: {
    step_1: 'data:image/png;base64,AAAA',
    step_2: 'data:image/png;base64,BBBB',
    step_4: 'data:image/png;base64,DDDD',
  },
  metadata: {
    browser: 'Chrome 125.0',
    os: 'macOS 14.5',
    viewport: '1440x900',
  },
  domSnippets: {
    step_4: '<form class="login-form"><button type="submit">Submit</button></form>',
  },
};

const report = generateReport(mockSession);

// Header checks
assert(report.includes('# Bug Report'), 'has title');
assert(report.includes('Chrome 125.0'), 'has browser info');
assert(report.includes('macOS 14.5'), 'has OS info');
assert(report.includes('1440x900'), 'has viewport');

// Bug description
assert(report.includes('## Bug Description'), 'has bug description section');
assert(report.includes('Submit button not responding'), 'has bug text');

// Steps
assert(report.includes('## Steps to Reproduce'), 'has steps section');
assert(report.includes('Step 1'), 'has step 1');
assert(report.includes('Clicked "Login" link'), 'has step 1 description');
assert(report.includes('nav > a.nav-link'), 'has selector');
assert(report.includes('BUG'), 'has bug marker on step 4');

// Screenshots
assert(report.includes('data:image/png;base64,AAAA'), 'has screenshot for step 1');

// Console errors
assert(report.includes('## Console Errors'), 'has console errors section');
assert(report.includes('TypeError'), 'has error message');

// Network
assert(report.includes('## Failed Network Requests'), 'has network section');
assert(report.includes('POST /api/auth/login'), 'has failed request');
assert(report.includes('500'), 'has status code');

// DOM context
assert(report.includes('## DOM Context'), 'has DOM context section');

console.log('All report-generator tests passed');
