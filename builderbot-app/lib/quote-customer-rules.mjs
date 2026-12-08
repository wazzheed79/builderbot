/**
 * Decides which customer record a quote belongs to when it is saved,
 * so typing a name, mobile, and email on a quote fills the Customers page.
 * Pure function, shared by the app and the Node tests.
 */

const PLACEHOLDER_NAMES = new Set(["", "private client", "private"]);
const PLACEHOLDER_ADDRESS = "address to be confirmed";

function clean(value) {
  return String(value ?? "").trim();
}

function phoneDigits(value) {
  const digits = clean(value).replace(/[^0-9]/g, "");
  // Treat 07… and 447… as the same UK number.
  if (digits.startsWith("44") && digits.length >= 12) return `0${digits.slice(2)}`;
  return digits;
}

function realAddress(value) {
  const address = clean(value);
  return address.toLowerCase() === PLACEHOLDER_ADDRESS ? "" : address;
}

/** Fills only the blank fields of an existing customer. Returns null when nothing changes. */
function fillBlanks(customer, typed) {
  const next = { ...customer };
  let changed = false;
  for (const key of ["phone", "email", "address", "company"]) {
    if (!clean(customer[key]) && typed[key]) {
      next[key] = typed[key];
      changed = true;
    }
  }
  return changed ? next : null;
}

/**
 * @param {object} input
 * @param {Array<{id:string,name:string,phone?:string,email?:string,address?:string,company?:string}>} input.customers
 * @param {string} [input.selectedCustomerId]
 * @param {string} [input.name]
 * @param {string} [input.phone]
 * @param {string} [input.email]
 * @param {string} [input.address]
 * @param {string} [input.company]
 * @returns {{ action: "none" } | { action: "link", customerId: string } | { action: "update", customer: object } | { action: "create", customer: object }}
 */
export function customerForQuote(input) {
  const customers = Array.isArray(input.customers) ? input.customers : [];
  const typed = {
    name: clean(input.name),
    phone: clean(input.phone),
    email: clean(input.email),
    address: realAddress(input.address),
    company: clean(input.company),
  };

  // A chosen customer: keep them, and add a mobile or email typed on the quote.
  if (input.selectedCustomerId) {
    const chosen = customers.find((c) => c.id === input.selectedCustomerId);
    if (chosen) {
      const next = { ...chosen };
      let changed = false;
      if (typed.phone && phoneDigits(typed.phone) !== phoneDigits(chosen.phone)) {
        next.phone = typed.phone;
        changed = true;
      }
      if (typed.email && typed.email.toLowerCase() !== clean(chosen.email).toLowerCase()) {
        next.email = typed.email;
        changed = true;
      }
      if (typed.address && !clean(chosen.address)) {
        next.address = typed.address;
        changed = true;
      }
      return changed ? { action: "update", customer: next } : { action: "link", customerId: chosen.id };
    }
  }

  if (PLACEHOLDER_NAMES.has(typed.name.toLowerCase())) return { action: "none" };

  // Same name already saved: use that customer unless the mobiles clearly differ.
  const sameName = customers.filter((c) => clean(c.name).toLowerCase() === typed.name.toLowerCase());
  const match = sameName.find((c) => {
    if (!typed.phone || !clean(c.phone)) return true;
    return phoneDigits(c.phone) === phoneDigits(typed.phone);
  });
  if (match) {
    const filled = fillBlanks(match, typed);
    return filled ? { action: "update", customer: filled } : { action: "link", customerId: match.id };
  }

  return {
    action: "create",
    customer: {
      name: typed.name,
      company: typed.company || undefined,
      phone: typed.phone,
      email: typed.email,
      address: typed.address,
    },
  };
}
