// Opening a mailto: link by changing the page address can leave a blank tab
// and no error when the computer has no email app. Click a temporary link
// instead, then say so if this page never lost focus.

export const EMAIL_APP_MISSING =
  "No email app opened. Copy the customer link and paste it into an email, or share it on WhatsApp or by text.";

export const EMAIL_WAIT_MS = 1800;

/**
 * True when the page stayed in front, so the email app probably did not open.
 * @param {{ hidden?: boolean, blurred?: boolean }} state
 */
export function emailAppDidNotOpen(state = {}) {
  return state.hidden !== true && state.blurred !== true;
}

/**
 * Open a mailto: link without navigating this page or opening a blank tab.
 * Resolves true when the page hid or lost focus, which is what happens when
 * an email app takes over. Resolves false when nothing happened.
 * @param {string} mailto
 * @param {{ waitMs?: number, doc?: Document, win?: Window }} [options]
 * @returns {Promise<boolean>}
 */
export function openMailtoWithoutBlankTab(mailto, options = {}) {
  const href = String(mailto || "");
  const doc = options.doc || (typeof document !== "undefined" ? document : null);
  const win = options.win || (typeof window !== "undefined" ? window : null);
  if (!href.startsWith("mailto:") || !doc || !win) return Promise.resolve(false);

  return new Promise((resolve) => {
    let blurred = false;
    let hidden = false;
    const onBlur = () => {
      blurred = true;
    };
    const onHide = () => {
      if (doc.visibilityState === "hidden") hidden = true;
    };
    win.addEventListener("blur", onBlur);
    doc.addEventListener("visibilitychange", onHide);

    const link = doc.createElement("a");
    link.href = href;
    link.rel = "noopener";
    link.style.display = "none";
    doc.body.appendChild(link);
    link.click();
    link.remove();

    const waitMs = Number(options.waitMs) > 0 ? Number(options.waitMs) : EMAIL_WAIT_MS;
    win.setTimeout(() => {
      win.removeEventListener("blur", onBlur);
      doc.removeEventListener("visibilitychange", onHide);
      resolve(!emailAppDidNotOpen({ hidden, blurred }));
    }, waitMs);
  });
}
