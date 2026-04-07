#!/bin/bash
# Build content script by concatenating modules (no bundler needed)
# Run from project root: bash scripts/build-content.sh

set -e
cd "$(dirname "$0")/.."

OUT="src/content/content-bundle.js"

# Strip import/export lines and concatenate in dependency order
{
  echo "// Auto-generated — do not edit directly. Run: bash scripts/build-content.sh"
  echo "(function() {"
  echo "'use strict';"
  echo ""

  # 1. Constants
  echo "// --- shared/constants.js ---"
  sed '/^import /d; /^export /s/^export //;' src/shared/constants.js
  echo ""

  # 2. DOM utils
  echo "// --- content/dom-utils.js ---"
  sed '/^import /d; /^export /s/^export //;' src/content/dom-utils.js
  echo ""

  # 3. UI Bug Dialog
  echo "// --- content/ui-bug-dialog.js ---"
  sed '/^import /d; /^export /s/^export //;' src/content/ui-bug-dialog.js
  echo ""

  # 3b. UI Stop Dialog
  echo "// --- content/ui-stop-dialog.js ---"
  sed '/^import /d; /^export /s/^export //;' src/content/ui-stop-dialog.js
  echo ""

  # 4. UI Badge
  echo "// --- content/ui-badge.js ---"
  sed '/^import /d; /^export /s/^export //;' src/content/ui-badge.js
  echo ""

  # 5. UI Sidebar
  echo "// --- content/ui-sidebar.js ---"
  sed '/^import /d; /^export /s/^export //;' src/content/ui-sidebar.js
  echo ""

  # 6. Content script (main)
  echo "// --- content/content-script.js ---"
  sed '/^import /d; /^export /s/^export //;' src/content/content-script.js
  echo ""

  echo "})();"
} > "$OUT"

echo "Built: $OUT"
