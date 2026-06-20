# Web-Instagram-add-ons
Instagram Reels Background Player
A Manifest V3 Firefox extension that keeps Instagram Reels playing when the tab loses focus, with optional autoscroll and mute controls.
Features

Background Playback — Overrides the Page Visibility API so Instagram always sees the tab as visible, preventing Reels from pausing when you switch tabs or windows.
Auto-scroll Reels — Detects when a Reel loops or ends and automatically advances to the next one.
Mute by Default — Silences Reels audio as videos load.
Live settings — Toggle any feature from the popup and changes apply instantly to open Instagram tabs, no reload required.

How it works
The extension runs two content scripts:

inject-bridge.js (MAIN world, document_start) — patches document.visibilityState / document.hidden, blocks visibilitychange/blur/pagehide events in the capture phase, and wraps addEventListener to neutralize listeners Instagram attaches dynamically.
content.js (isolated world, document_idle) — reads/writes settings from storage.local, drives the autoscroll and mute logic via MutationObservers, and relays settings to the MAIN-world bridge over postMessage.

Settings are managed through a popup (popup.html / popup.js) that persists to browser.storage.local and pushes updates to active Instagram tabs via runtime.sendMessage.
Installation
Load as a temporary add-on via about:debugging → This Firefox → Load Temporary Add-on, then select manifest.json.
Permissions

storage — save your settings
tabs — push setting changes to open Instagram tabs
Host access limited to *://*.instagram.com/*
