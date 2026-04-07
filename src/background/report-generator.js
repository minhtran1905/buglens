/**
 * Generate a markdown bug report from a completed recording session.
 */
export function generateReport(session) {
  const lines = [];

  // Header
  lines.push('# Bug Report');
  lines.push('');
  lines.push(`**URL:** ${session.startUrl}`);
  lines.push(`**Browser:** ${session.metadata.browser} | ${session.metadata.os}`);
  lines.push(`**Recorded:** ${new Date(session.startTime).toISOString().replace('T', ' ').slice(0, 19)}`);
  lines.push(`**Viewport:** ${session.metadata.viewport}`);
  lines.push('');

  // Bug description (collect all bugs)
  if (session.bugs.length > 0) {
    lines.push('## Bug Description');
    for (const bug of session.bugs) {
      lines.push(bug.description);
    }
    lines.push('');
  }

  // Steps to reproduce
  lines.push('## Steps to Reproduce');
  lines.push('');

  for (let i = 0; i < session.steps.length; i++) {
    const step = session.steps[i];
    const stepNum = i + 1;

    if (step.isBug) {
      lines.push(`### Step ${stepNum}: ⚠ BUG — ${step.description}`);
      lines.push(`- **Bug:** ${step.bugDescription}`);
    } else {
      lines.push(`### Step ${stepNum}: ${step.description}`);
    }

    if (step.elementHtml) {
      lines.push(`- **Element:** \`${step.elementHtml}\``);
    }
    if (step.selector) {
      lines.push(`- **Selector:** \`${step.selector}\``);
    }
    if (step.value !== undefined) {
      lines.push(`- **Value:** ${step.value}`);
    }
    if (step.type === 'navigation') {
      lines.push(`- **From:** ${step.fromUrl} → **To:** ${step.toUrl}`);
      lines.push(`- **Trigger:** ${step.trigger}`);
    }
    lines.push(`- **Page:** ${step.url}`);

    const screenshot = session.screenshots[step.id];
    if (screenshot) {
      lines.push(`- **Screenshot:** ![Step ${stepNum}](${screenshot})`);
    }

    lines.push('');
  }

  // Console errors
  if (session.consoleErrors.length > 0) {
    lines.push('## Console Errors');
    lines.push('');
    for (const err of session.consoleErrors) {
      lines.push(`${err.message}`);
      if (err.stack) {
        lines.push(`${err.stack}`);
      }
      lines.push('');
    }
  }

  // Failed network requests
  if (session.networkLog.length > 0) {
    lines.push('## Failed Network Requests');
    lines.push('');
    for (const req of session.networkLog) {
      lines.push(`${req.method} ${req.url} → ${req.statusCode} ${req.statusText} (${req.responseTime}ms)`);
    }
    lines.push('');
  }

  // DOM context at bug steps
  const bugSteps = session.steps.filter(s => s.isBug);
  if (bugSteps.length > 0 && session.domSnippets) {
    lines.push('## DOM Context (at bug step)');
    lines.push('');
    for (const step of bugSteps) {
      const snippet = session.domSnippets[step.id];
      if (snippet) {
        lines.push('```html');
        lines.push(snippet);
        lines.push('```');
        lines.push('');
      }
    }
  }

  return lines.join('\n');
}
