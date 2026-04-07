import { CONFIG } from '../shared/constants.js';

/**
 * Generate a robust CSS selector for an element.
 * Priority: data-testid > id > tag+class+nth-child > full path
 */
export function generateSelector(el) {
  if (!el || el === document.body || el === document.documentElement) {
    return 'body';
  }

  // 1. data-testid or data-cy
  const testId = el.getAttribute('data-testid') || el.getAttribute('data-cy');
  if (testId) {
    return `[data-testid="${testId}"]`;
  }

  // 2. Unique ID
  if (el.id && document.querySelectorAll(`#${CSS.escape(el.id)}`).length === 1) {
    return `#${CSS.escape(el.id)}`;
  }

  // 3. Tag + classes + nth-child
  const tag = el.tagName.toLowerCase();
  const classes = Array.from(el.classList)
    .filter(c => !c.startsWith('__')) // skip generated class names
    .slice(0, 3)
    .map(c => `.${CSS.escape(c)}`)
    .join('');

  const selector = `${tag}${classes}`;
  if (classes && document.querySelectorAll(selector).length === 1) {
    return selector;
  }

  // 4. Build path from nearest identifiable ancestor
  const parts = [];
  let current = el;
  while (current && current !== document.body) {
    const currentTag = current.tagName.toLowerCase();
    const parent = current.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter(c => c.tagName === current.tagName);
      if (siblings.length > 1) {
        const index = siblings.indexOf(current) + 1;
        parts.unshift(`${currentTag}:nth-child(${index})`);
      } else {
        parts.unshift(currentTag);
      }
    } else {
      parts.unshift(currentTag);
    }

    // Stop if we hit an element with an id
    if (current.id && current !== el) {
      parts[0] = `#${CSS.escape(current.id)} > ${parts[0]}`;
      break;
    }
    current = parent;
  }

  return parts.join(' > ');
}

/**
 * Get an HTML snippet of an element and its immediate context.
 */
export function getDomSnippet(el) {
  if (!el) return '';

  const parent = el.parentElement;
  if (!parent) return el.outerHTML.slice(0, 500);

  // Clone parent and keep only the relevant children (siblings)
  const clone = parent.cloneNode(true);

  // Truncate long text content and attributes
  const walker = document.createTreeWalker(clone, NodeFilter.SHOW_ELEMENT);
  let node;
  while ((node = walker.nextNode())) {
    // Remove event handler attributes
    for (const attr of Array.from(node.attributes)) {
      if (attr.name.startsWith('on')) {
        node.removeAttribute(attr.name);
      }
    }
    // Truncate long attribute values
    for (const attr of Array.from(node.attributes)) {
      if (attr.value.length > 100) {
        node.setAttribute(attr.name, attr.value.slice(0, 100) + '...');
      }
    }
  }

  const html = clone.outerHTML;
  return html.length > 2000 ? html.slice(0, 2000) + '...' : html;
}

/**
 * Build a human-readable description of an element interaction.
 */
export function describeElement(el) {
  const tag = (el.tagName || 'unknown').toLowerCase();
  const text = (el.textContent || '').trim().slice(0, 80);
  const role = el.getAttribute?.('role') || '';
  const ariaLabel = el.getAttribute?.('aria-label') || '';
  const placeholder = el.getAttribute?.('placeholder') || '';
  const label = ariaLabel || placeholder || text;

  if (tag === 'a') return `Clicked link "${label}"`;
  if (tag === 'button' || role === 'button') return `Clicked "${label}" button`;
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    const type = el.getAttribute?.('type') || 'text';
    return `Interacted with ${type} field "${label}"`;
  }
  if (label) return `Clicked "${label}" (${tag})`;
  return `Clicked ${tag} element`;
}

/**
 * Get the label for an input field (from associated <label>, aria-label, or placeholder).
 */
export function getInputLabel(el) {
  // Check for associated <label>
  if (el.id) {
    const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (label) return label.textContent.trim();
  }

  // Check for wrapping <label>
  const parentLabel = el.closest?.('label');
  if (parentLabel) return parentLabel.textContent.trim().replace(el.value || '', '').trim();

  // Fallback to aria-label or placeholder
  return el.getAttribute?.('aria-label')
    || el.getAttribute?.('placeholder')
    || el.getAttribute?.('name')
    || '';
}

/**
 * Mask password field values in captured data.
 */
export function maskPasswordValue(inputType, value) {
  if (inputType === 'password') return '[masked]';
  return value;
}

/**
 * Get the outer HTML snippet of just the element (not its children's full content).
 */
export function getElementHtml(el) {
  const clone = el.cloneNode(false); // shallow clone — no children
  // For elements with text, add truncated text
  const text = (el.textContent || '').trim();
  if (text && text.length <= 50) {
    clone.textContent = text;
  } else if (text) {
    clone.textContent = text.slice(0, 50) + '...';
  }
  return clone.outerHTML;
}
