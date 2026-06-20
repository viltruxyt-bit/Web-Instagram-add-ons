/**
 * content.js — runs in ISOLATED world at document_idle
 *
 * Responsibilities:
 *  - Read/write settings from browser.storage.local
 *  - Push settings into the MAIN-world inject-bridge.js via postMessage
 *  - Implement autoscroll (detect reel loop/end → click next)
 *  - Implement mute-by-default on the active video
 *  - Listen for setting changes sent from popup.js via runtime.onMessage
 */
(function () {
  'use strict';

  // ── Default settings (overridden by stored values on load) ──────────────────
  const DEFAULT_SETTINGS = {
    backgroundPlay: true,
    autoScroll: true,
    muteByDefault: false,
  };

  let settings = { ...DEFAULT_SETTINGS };

  // ── Helpers ─────────────────────────────────────────────────────────────────

  function postToBridge(payload) {
    window.postMessage({ __igbp_ns: 'igbp_bridge', ...payload }, '*');
  }

  function applyBridgeSettings() {
    postToBridge({ type: 'settings', backgroundPlay: settings.backgroundPlay });
  }

  // ── AutoScroller ─────────────────────────────────────────────────────────────

  const AutoScroller = (() => {
    let currentVideo = null;
    let mutationObserver = null;
    let lastTime = 0;
    let loopDetected = false;
    let clickCooldown = false;

    // Selectors for Instagram's "next reel" button (multiple fallbacks).
    // Instagram's UI changes regularly; order matters — most specific first.
    const NEXT_BTN_SELECTORS = [
      'button[aria-label="Next"]',
      'button[aria-label="next"]',
      '[aria-label="Next reel"]',
      '[aria-label="next reel"]',
      'svg[aria-label="Next"]',
    ];

    function findNextButton() {
      for (const sel of NEXT_BTN_SELECTORS) {
        const el = document.querySelector(sel);
        if (el) return el;
      }

      // Fallback: scan all buttons for a down-chevron aria-label hint
      for (const btn of document.querySelectorAll('button, [role="button"]')) {
        const label = (btn.getAttribute('aria-label') || '').toLowerCase();
        if (label.includes('next') || label.includes('down') || label.includes('forward')) {
          return btn;
        }
      }
      return null;
    }

    function fireClick(element) {
      // Standard click
      element.click();

      // React synthetic event sequence (covers cases where .click() is no-op)
      const opts = { bubbles: true, cancelable: true, view: window };
      element.dispatchEvent(new MouseEvent('mouseenter', opts));
      element.dispatchEvent(new MouseEvent('mouseover', opts));
      element.dispatchEvent(new MouseEvent('mousedown', opts));
      element.dispatchEvent(new MouseEvent('mouseup', opts));
      element.dispatchEvent(new MouseEvent('click', opts));
    }

    function goNext() {
      if (clickCooldown) return;
      clickCooldown = true;
      setTimeout(() => { clickCooldown = false; }, 2000);

      const btn = findNextButton();
      if (btn) {
        fireClick(btn);
        return;
      }

      // Final fallback: ArrowDown keyboard event (Instagram handles this)
      const keyOpts = {
        key: 'ArrowDown',
        code: 'ArrowDown',
        keyCode: 40,
        which: 40,
        bubbles: true,
        cancelable: true,
      };
      document.dispatchEvent(new KeyboardEvent('keydown', keyOpts));
      document.dispatchEvent(new KeyboardEvent('keyup', keyOpts));
    }

    function onTimeUpdate() {
      if (!settings.autoScroll || !currentVideo) return;
      const { currentTime, duration } = currentVideo;
      if (!duration || !isFinite(duration)) return;

      // Detect loop: time jumped backward from near-end → near-zero
      const nearEnd = duration - currentTime < 0.35;
      const justReset = lastTime > 1 && currentTime < 0.5;

      if (nearEnd && !loopDetected) {
        loopDetected = true; // arm the trigger
      }
      if (loopDetected && justReset) {
        loopDetected = false;
        goNext();
      }

      lastTime = currentTime;
    }

    function onEnded() {
      if (!settings.autoScroll) return;
      loopDetected = false;
      goNext();
    }

    function attachToVideo(video) {
      if (video === currentVideo) return;
      detachFromVideo();

      currentVideo = video;
      lastTime = 0;
      loopDetected = false;

      video.addEventListener('timeupdate', onTimeUpdate);
      video.addEventListener('ended', onEnded);
    }

    function detachFromVideo() {
      if (!currentVideo) return;
      currentVideo.removeEventListener('timeupdate', onTimeUpdate);
      currentVideo.removeEventListener('ended', onEnded);
      currentVideo = null;
    }

    function findActiveVideo() {
      // Prefer a playing, sufficiently-loaded video that's visible
      const videos = Array.from(document.querySelectorAll('video'));
      return (
        videos.find(v => !v.paused && v.readyState > 2 && v.offsetParent !== null) ||
        videos.find(v => !v.paused && v.readyState > 2) ||
        null
      );
    }

    function scan() {
      const video = findActiveVideo();
      if (video) attachToVideo(video);
    }

    function start() {
      scan();
      if (!mutationObserver) {
        mutationObserver = new MutationObserver(() => scan());
        mutationObserver.observe(document.body, { childList: true, subtree: true });
      }
    }

    function stop() {
      detachFromVideo();
      if (mutationObserver) {
        mutationObserver.disconnect();
        mutationObserver = null;
      }
    }

    return { start, stop, scan };
  })();

  // ── Mute manager ─────────────────────────────────────────────────────────────

  const MuteManager = (() => {
    let observer = null;

    function muteVideo(video) {
      if (settings.muteByDefault) {
        video.muted = true;
      }
    }

    function scan() {
      document.querySelectorAll('video').forEach(muteVideo);
    }

    function start() {
      scan();
      if (!observer) {
        observer = new MutationObserver(() => scan());
        observer.observe(document.body, { childList: true, subtree: true });
      }
    }

    function stop() {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
    }

    return { start, stop };
  })();

  // ── Apply settings ───────────────────────────────────────────────────────────

  function applySettings() {
    applyBridgeSettings();

    if (settings.autoScroll) {
      AutoScroller.start();
    } else {
      AutoScroller.stop();
    }

    if (settings.muteByDefault) {
      MuteManager.start();
    } else {
      MuteManager.stop();
    }
  }

  // ── Initialise from storage ──────────────────────────────────────────────────

  browser.storage.local.get(DEFAULT_SETTINGS).then((stored) => {
    settings = { ...DEFAULT_SETTINGS, ...stored };
    applySettings();
  });

  // ── Listen for messages from popup.js ────────────────────────────────────────

  browser.runtime.onMessage.addListener((message) => {
    if (message.type !== 'igbp_settings_update') return;
    settings = { ...settings, ...message.settings };
    applySettings();
  });

  // ── Re-push bridge settings after SPA navigation ────────────────────────────
  //
  // Instagram is a React SPA; pushState navigations don't reload the page, so
  // the MAIN-world script persists but its state is fine — we just make sure to
  // re-scan for the active video after each navigation.

  let lastHref = location.href;
  const navObserver = new MutationObserver(() => {
    if (location.href !== lastHref) {
      lastHref = location.href;
      // Re-push settings and let AutoScroller re-scan
      applyBridgeSettings();
      setTimeout(() => AutoScroller.scan(), 800);
    }
  });
  navObserver.observe(document.documentElement, { childList: true, subtree: true });
})();
