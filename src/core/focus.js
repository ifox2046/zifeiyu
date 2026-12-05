const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',');

function isVisibleFocusable(el) {
  if (!(el instanceof HTMLElement)) return false;
  if (el.hidden || el.closest('.hidden')) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return el.getClientRects().length > 0;
}

/**
 * Lightweight accessible focus manager for drawers & modals:
 * - Moves keyboard focus inside the opened dialog
 * - Traps Tab / Shift+Tab within the dialog while open
 * - Restores focus to the triggering element on close
 */
export function createDialogFocusController(dialogEl) {
  let active = false;
  let previouslyFocused = null;

  function getFocusable() {
    if (!dialogEl) return [];
    return Array.from(dialogEl.querySelectorAll(FOCUSABLE_SELECTOR)).filter(isVisibleFocusable);
  }

  function handleKeydown(e) {
    if (!active || e.key !== 'Tab') return;
    const focusables = getFocusable();
    if (!focusables.length) {
      e.preventDefault();
      dialogEl?.focus?.();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const current = document.activeElement;

    if (e.shiftKey) {
      if (!dialogEl.contains(current) || current === first) {
        e.preventDefault();
        last.focus();
      }
    } else if (!dialogEl.contains(current) || current === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return {
    activate() {
      if (!dialogEl || active) return;
      active = true;
      previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (!dialogEl.hasAttribute('tabindex')) {
        dialogEl.setAttribute('tabindex', '-1');
      }
      document.addEventListener('keydown', handleKeydown, true);
      requestAnimationFrame(() => {
        if (!active) return;
        const focusables = getFocusable();
        if (focusables.length > 0) {
          focusables[0].focus({ preventScroll: true });
        } else {
          dialogEl.focus({ preventScroll: true });
        }
      });
    },
    deactivate({ restoreFocus = true } = {}) {
      if (!active) return;
      active = false;
      document.removeEventListener('keydown', handleKeydown, true);
      const target = previouslyFocused;
      previouslyFocused = null;
      if (restoreFocus && target && target.isConnected && isVisibleFocusable(target)) {
        requestAnimationFrame(() => {
          target.focus({ preventScroll: true });
        });
      }
    }
  };
}
