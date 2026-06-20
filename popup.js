/**
 * popup.js — popup UI controller
 *
 * Reads settings from storage on open, reflects them in the UI, and on any
 * toggle change persists to storage + sends a runtime message to the active
 * Instagram tab's content.js so changes apply immediately without a reload.
 */
(function () {
  'use strict';

  const DEFAULT_SETTINGS = {
    backgroundPlay: true,
    autoScroll: true,
    muteByDefault: false,
  };

  // ── DOM refs ─────────────────────────────────────────────────────────────────
  const els = {
    backgroundPlay: document.getElementById('backgroundPlay'),
    autoScroll:     document.getElementById('autoScroll'),
    muteByDefault:  document.getElementById('muteByDefault'),
    statusDot:      document.getElementById('statusDot'),
    statusLabel:    document.getElementById('statusLabel'),
  };

  // ── Status display ───────────────────────────────────────────────────────────
  function setStatus(state) {
    // state: 'active' | 'inactive' | 'no-tab'
    els.statusDot.className = 'status-dot ' + state;
    const labels = {
      active:   'Running on this Instagram tab',
      inactive: 'All features disabled',
      'no-tab': 'No active Instagram tab found',
    };
    els.statusLabel.textContent = labels[state] || '';
  }

  // ── Load settings → populate UI ──────────────────────────────────────────────
  async function loadSettings() {
    const stored = await browser.storage.local.get(DEFAULT_SETTINGS);
    els.backgroundPlay.checked = stored.backgroundPlay;
    els.autoScroll.checked     = stored.autoScroll;
    els.muteByDefault.checked  = stored.muteByDefault;

    const anyOn = stored.backgroundPlay || stored.autoScroll || stored.muteByDefault;
    setStatus(anyOn ? 'active' : 'inactive');
  }

  // ── Save settings + push to content script ───────────────────────────────────
  async function saveAndPush() {
    const newSettings = {
      backgroundPlay: els.backgroundPlay.checked,
      autoScroll:     els.autoScroll.checked,
      muteByDefault:  els.muteByDefault.checked,
    };

    // Persist
    await browser.storage.local.set(newSettings);

    // Update status pill
    const anyOn = Object.values(newSettings).some(Boolean);
    setStatus(anyOn ? 'active' : 'inactive');

    // Push to all Instagram tabs (content.js)
    const tabs = await browser.tabs.query({ url: '*://*.instagram.com/*' });
    for (const tab of tabs) {
      browser.tabs.sendMessage(tab.id, {
        type: 'igbp_settings_update',
        settings: newSettings,
      }).catch(() => {
        // Tab may not have the content script yet (e.g. about:blank frame)
      });
    }
  }

  // ── Wire up toggles ──────────────────────────────────────────────────────────
  ['backgroundPlay', 'autoScroll', 'muteByDefault'].forEach((key) => {
    els[key].addEventListener('change', saveAndPush);
  });

  // ── Check if we're actually on an Instagram tab ──────────────────────────────
  async function checkActiveTab() {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url || !tab.url.includes('instagram.com')) {
      setStatus('no-tab');
      // Grey out toggles — they'll still save but won't push anywhere useful
      Object.values(els).forEach((el) => {
        if (el.tagName === 'INPUT') el.disabled = true;
      });
    }
  }

  // ── Init ─────────────────────────────────────────────────────────────────────
  loadSettings().then(() => checkActiveTab());
})();
