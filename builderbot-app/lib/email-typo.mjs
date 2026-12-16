/**
 * Spots common slips in the part of an email address after the @
 * (gamil.com, hotmial.co.uk, gmail.con, outlok.com) and suggests the
 * address that was probably meant. Only well-known UK and worldwide
 * mail providers are suggested, so a firm's own domain is never "corrected".
 */
export const KNOWN_EMAIL_DOMAINS = [
  "gmail.com", "googlemail.com",
  "hotmail.com", "hotmail.co.uk", "outlook.com", "live.com", "live.co.uk", "msn.com",
  "yahoo.com", "yahoo.co.uk", "ymail.com", "rocketmail.com",
  "icloud.com", "me.com", "mac.com",
  "aol.com", "aol.co.uk",
  "btinternet.com", "btopenworld.com", "sky.com", "virginmedia.com", "blueyonder.co.uk",
  "talktalk.net", "ntlworld.com", "tiscali.co.uk", "plus.net", "mail.com", "gmx.com", "gmx.co.uk",
  "protonmail.com", "proton.me", "zoho.com",
];

const KNOWN = new Set(KNOWN_EMAIL_DOMAINS);

/** Edit distance where swapping two neighbouring letters counts as one slip. */
function distance(a, b) {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d = Array.from({ length: rows }, (_, i) => {
    const row = new Array(cols).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j < cols; j += 1) d[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[rows - 1][cols - 1];
}

/**
 * The address the person probably meant, or null when it looks fine
 * (or is too unfinished to judge).
 * @param {string | null | undefined} email
 * @returns {string | null}
 */
export function suggestEmailFix(email) {
  const value = String(email || "").trim();
  const at = value.lastIndexOf("@");
  if (at < 1 || value.indexOf("@") !== at) return null;
  const local = value.slice(0, at);
  const domain = value.slice(at + 1).toLowerCase().replace(/\.+$/, "");
  if (domain.length < 4 || KNOWN.has(domain)) return null;

  let best = null;
  let bestScore = Infinity;
  let tie = false;
  for (const known of KNOWN_EMAIL_DOMAINS) {
    const score = distance(domain, known);
    if (score < bestScore) {
      best = known;
      bestScore = score;
      tie = false;
    } else if (score === bestScore) {
      tie = true;
    }
  }
  if (!best || tie) return null;
  const allowed = best.length >= 9 ? 2 : 1;
  if (bestScore > allowed) return null;
  return `${local}@${best}`;
}
