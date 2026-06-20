# Instagram Reels Background Player

A Manifest V3 Firefox extension that keeps Instagram Reels playing when the tab loses focus, with optional autoscroll and mute controls.

## Features

- **Background Playback** — Overrides the Page Visibility API so Instagram always sees the tab as visible, preventing Reels from pausing when you switch tabs or windows.
- **Auto-scroll Reels** — Detects when a Reel loops or ends and automatically advances to the next one.
- **Mute by Default** — Silences Reels audio as videos load.
- **Live settings** — Toggle any feature from the popup and changes apply instantly to open Instagram tabs, no reload required.

## How it works

The extension runs two content scripts:

- `inject-bridge.js` (MAIN world, `document_start`) — patches `document.visibilityState` / `document.hidden`, blocks `visibilitychange` / `blur` / `pagehide` events in the capture phase, and wraps `addEventListener` to neutralize listeners Instagram attaches dynamically.
- `content.js` (isolated world, `document_idle`) — reads/writes settings from `storage.local`, drives the autoscroll and mute logic via `MutationObserver`s, and relays settings to the MAIN-world bridge over `postMessage`.

Settings are managed through a popup (`popup.html` / `popup.js`) that persists to `browser.storage.local` and pushes updates to active Instagram tabs via `runtime.sendMessage`.

## Installation

### Temporary install (for testing)

1. Download or clone this repository.
2. Open Firefox and navigate to `about:debugging`.
3. Click **This Firefox** in the left sidebar.
4. Click **Load Temporary Add-on…**.
5. Select the `manifest.json` file in the project folder.

The extension stays loaded until you restart Firefox. This is the easiest way to try it out or develop against it.

### Permanent install (signed `.xpi`)

Firefox only installs add-ons permanently if they are signed by Mozilla. To package and install:

1. Zip the extension folder so that `manifest.json` is at the root of the archive, then rename it to `reels-background-player.xpi`.
2. Submit it to [Mozilla Add-ons (AMO)](https://addons.mozilla.org/developers/) for signing — either listed (public) or self-distributed (unlisted).
3. Once signed, open the `.xpi` in Firefox (drag it into the window or use **about:addons → gear icon → Install Add-on From File…**) to install it permanently.

> **Note:** Firefox Developer Edition and Nightly can install unsigned add-ons by setting `xpinstall.signatures.required` to `false` in `about:config`. Standard Firefox release does not allow this.

## Folder structure

The `manifest.json` expects this layout — make sure files are arranged accordingly:

```
.
├── manifest.json
├── icons/
│   └── icon.svg
├── content/
│   ├── inject-bridge.js
│   └── content.js
└── popup/
    ├── popup.html
    ├── popup.css
    └── popup.js
```

## Permissions

- `storage` — save your settings
- `tabs` — push setting changes to open Instagram tabs
- Host access limited to `*://*.instagram.com/*`

## Disclaimer

This is an unofficial project and is not affiliated with, endorsed by, or sponsored by Instagram or Meta. Use at your own discretion.
