// Tests for dom-utils.js — run with: node tests/dom-utils.test.js
// We test the pure logic functions. DOM-dependent functions tested manually in browser.

function assert(condition, msg) {
  if (!condition) { console.error(`FAIL: ${msg}`); process.exit(1); }
  console.log(`PASS: ${msg}`);
}

import { describeElement, maskPasswordValue } from '../src/content/dom-utils.js';

// Test describeElement with mock element-like objects
const mockButton = {
  tagName: 'BUTTON',
  textContent: 'Submit',
  getAttribute: (attr) => {
    const attrs = { type: 'submit', class: 'btn-primary' };
    return attrs[attr] || null;
  },
  closest: () => null,
};

const desc = describeElement(mockButton);
assert(desc.includes('Submit'), 'description includes element text');
assert(desc.includes('button') || desc.includes('BUTTON'), 'description includes tag name');

// Test password masking
assert(maskPasswordValue('password', 'secret123') === '[masked]', 'password input masked');
assert(maskPasswordValue('text', 'hello') === 'hello', 'text input not masked');
assert(maskPasswordValue('email', 'a@b.com') === 'a@b.com', 'email input not masked');

console.log('All dom-utils tests passed');
