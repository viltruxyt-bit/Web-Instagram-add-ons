/**
 * inject-bridge.js — runs in MAIN world at document_start
 *
 * Overrides the Page Visibility API so Instagram always sees the tab as
 * visible/focused, regardless of whether the user has switched away.
 *
 * Communicates with content.js (isolated world) via window.postMessage.
 */
(function () {
  'use strict';

  // ── Default state (all overrides active until content.js sends real settings) ──
  const state = {
    backgroundPlay: true,
  };

  // ── 1. Override document.visibilityState & document.hidden ──────────────────
  const docProto = Document.prototype;

  const origVisibilityState = Object.getOwnPropertyDescriptor(docProto, 'visibilityState');
  const origHidden = Object.getOwnPropertyDescriptor(docProto, 'hidden');

  Object.defineProperty(docProto, 'visibilityState', {
    configurable: true,
    enumerable: true,
    get() {
      if (state.backgroundPlay) return 'visible';
      return origVisibilityState.get.call(this);
    },
  });

  Object.defineProperty(docProto, 'hidden', {
    configurable: true,
    enumerable: true,
    get() {
      if (state.backgroundPlay) return false;
      return origHidden.get.call(this);
    },
  });

  // ── 2. Block visibilitychange / blur / pagehide before any page listener ────
  //
  // Using capture phase (third arg = true) so this runs BEFORE any bubble-phase
  // or same-phase listener added by Instagram's scripts.
  // stopImmediatePropagation prevents all subsequent listeners on this element.

  function blockIfEnabled(e) {
    if (state.backgroundPlay) {
      e.stopImmediatePropagation();
      e.stopPropagation();
    }
  }

  document.addEventListener('visibilitychange', blockIfEnabled, true);
  window.addEventListener('blur', blockIfEnabled, true);
  window.addEventListener('pagehide', blockIfEnabled, true);

  // ── 3. Intercept addEventListener so future Instagram handlers are wrapped ──
  //
  // Instagram may attach visibilitychange listeners dynamically after page load.
  // We wrap the native addEventListener to neutralise those registrations.

  const nativeAEL = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function igbpAEL(type, listener, options) {
    if (state.backgroundPlay && (type === 'visibilitychange' || type === 'blur' || type === 'pagehide')) {
      const wrapped = function (event) {
        if (!state.backgroundPlay) {
          return listener.call(this, event);
        }
        // Silently discard — our capture listener already stopped it
      };
      // Keep a reference map so removeEventListener still works
      listener.__igbp_wrapped = wrapped;
      return nativeAEL.call(this, type, wrapped, options);
    }
    return nativeAEL.call(this, type, listener, options);
  };

  const nativeREL = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.removeEventListener = function igbpREL(type, listener, options) {
    if (listener && listener.__igbp_wrapped) {
      return nativeREL.call(this, type, listener.__igbp_wrapped, options);
    }
    return nativeREL.call(this, type, listener, options);
  };

  // ── 4. Listen for settings updates from content.js ───────────────────────────
  window.addEventListener('message', function (e) {
    // Only accept same-window messages from our isolated-world script
    if (e.source !== window) return;
    if (!e.data || e.data.__igbp_ns !== 'igbp_bridge') return;

    if (e.data.type === 'settings') {
      state.backgroundPlay = !!e.data.backgroundPlay;
    }
  });

  // Signal readiness to content.js
  window.__igbp_ready = true;
})();
