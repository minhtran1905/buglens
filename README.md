# BugLens

A Chrome extension that automatically records your browser interactions and generates AI-friendly bug reports with step-by-step reproduction instructions, screenshots, console errors, and network failure data.

## The Problem

After building a feature, you test in the browser and find a bug. Describing it to an AI (or a teammate) means manually writing step-by-step reproduction instructions — tedious and error-prone. BugLens eliminates that by watching what you do and producing the report automatically.

## Features

- **Auto-capture interactions** — clicks, typing, scrolling, and SPA navigation tracked automatically
- **Bug marking** — click a button, describe the bug, done
- **Screenshots** — captured after each action (300ms debounce)
- **Console errors** — `console.error`, `window.onerror`, unhandled promise rejections
- **Network monitoring** — 4xx/5xx responses and network failures logged
- **Stop dialog** — asks "Did you find a bug?" when you stop recording, with optional description
- **Screenshot annotation** — draw arrows, rectangles, circles, text, and freehand on screenshots in the report page
- **Export** — copy markdown to clipboard or download as `.md`
- **Session history** — last 20 sessions saved, re-exportable anytime
- **Works on any website** — no configuration needed

## Install

1. Clone this repo
2. Open `chrome://extensions/`
3. Enable **Developer Mode**
4. Click **Load unpacked**
5. Select the repo folder

## Usage

1. Click the BugLens icon in the toolbar
2. Click **Start Recording**
3. Interact with the website normally
4. Click **STOP** on the floating badge (or sidebar, or popup)
5. Choose whether you found a bug — optionally describe it
6. Report opens automatically — annotate screenshots if needed
7. **Copy to clipboard** and paste into your AI tool or share with your team

## Report Format

The generated markdown report includes:

```
# Bug Report
**URL:** ...
**Browser:** Chrome 125.0 | macOS 14.5
**Viewport:** 1440x900

## Bug Description
Submit button not responding after filling the form

## Steps to Reproduce
### Step 1: Clicked "Login" link
- **Element:** `<a class="nav-link">Login</a>`
- **Selector:** `nav > a.nav-link`
- **Screenshot:** [embedded]

### Step 2: Typed "test@mail.com" in email field
...

## Console Errors
TypeError: Cannot read properties of undefined

## Failed Network Requests
POST /api/auth/login → 500 Server Error (234ms)
```

## Annotation Tools

Click any screenshot in the report page to annotate:

- **Arrow** — point to specific elements
- **Rectangle** — highlight areas
- **Circle** — circle important elements
- **Text** — add labels
- **Freehand** — draw freely

6 colors available. Undo and clear supported.

## Architecture

```
src/
  background/          — Service worker (screenshots, network, storage, report generation)
  content/             — Content script (event capture, UI badge/sidebar/dialogs)
  popup/               — Extension popup (start/stop, session list)
  report/              — Report page (preview, export, annotation editor)
  shared/              — Constants and message types
```

- **Manifest V3** — modern Chrome extension architecture
- **Zero dependencies** — vanilla JavaScript, no build tools required
- **All data local** — nothing sent to external servers
- **Shadow DOM** — UI components isolated from host page styles

## Development

```bash
# Rebuild content script bundle after changes
bash scripts/build-content.sh
```

Then reload the extension in `chrome://extensions/`.

## Privacy

- No data sent to external servers — everything stays on your machine
- Password fields automatically masked
- Screenshots stored as local base64 only

## License

MIT
