// The AI is asked for British spelling and mostly gives it, but "aluminum" and
// "color" still slip through to a UK customer. These are put right in code.
// Only spellings are changed, never the word: a faucet stays a faucet.

/** @type {Array<[RegExp, string]>} Matched on lower case; the case is put back after. */
const RULES = [
  [/\baluminum\b/gi, "aluminium"],
  [/\b(dis|multi|re|tri)?color(s|ed|ing|less|ful|way|ways|fast)?\b/gi, "$1colour$2"],
  [/\blabor(s|ed|er|ers|ing)?\b/gi, "labour$1"],
  [/\b(vap|od|harb|neighb)or(s)?\b/gi, "$1our$2"],
  [/\barmor(ed|ing)?\b/gi, "armour$1"],
  [/\bfavorite(s)?\b/gi, "favourite$1"],
  [/\bgray(s|ish)?\b/gi, "grey$1"],
  [/\bmold(s|ed|y|ing|ings)?\b/gi, "mould$1"],
  [/\b(micro)?fiber(s|board|boards|glass)?\b/gi, "$1fibre$2"],
  [/\bcenter(s|ed|ing|line|lines)?\b/gi, (word) => centre(word)],
  [/\b(centi|milli|kilo)meter(s)?\b/gi, "$1metre$2"],
  // A gas, water, or smart meter is spelt the same here, so a bare "meter" is left alone.
  [/\b((?:\d+(?:\.\d+)?|per|square|sq\.?|linear|lineal|cubic|running)[\s-]+)meter(s)?\b/gi, "$1metre$2"],
  [/\b(milli)?liter(s)?\b/gi, "$1litre$2"],
  [/\b(level|panel|channel|label|bevel|chisel|dowel|swivel)(ed|ing)\b/gi, "$1l$2"],
  [/\bcatalog(s)?\b/gi, "catalogue$1"],
  [/\bsulfate(s)?\b/gi, "sulphate$1"],
];

/** @param {string} word */
function centre(word) {
  const end = word.slice(6).toLowerCase();
  if (end === "ed") return "centred";
  if (end === "ing") return "centring";
  return `centre${end}`;
}

/**
 * Give the replacement the capitals of the word it replaces.
 * @param {string} from
 * @param {string} to
 */
function sameCase(from, to) {
  const letters = from.replace(/[^a-z]/gi, "");
  if (letters.length > 1 && letters === letters.toUpperCase()) return to.toUpperCase();
  let same = 0;
  while (same < from.length && same < to.length && from[same].toLowerCase() === to[same].toLowerCase()) same += 1;
  return from.slice(0, same) + to.slice(same);
}

/**
 * @param {string} text
 * @returns {string}
 */
export function britishSpelling(text) {
  let out = String(text ?? "");
  for (const [pattern, replacement] of RULES) {
    out = out.replace(pattern, (...args) => {
      const word = args[0];
      if (typeof replacement === "function") return sameCase(word, replacement(word));
      const to = replacement.replace(/\$(\d)/g, (_, group) => args[Number(group)] || "");
      return sameCase(word, to);
    });
  }
  return out;
}

/**
 * Every piece of wording in an AI reply. The line "type" is a code the app
 * reads ("labor"), not wording, so it is left as it is.
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function britishReply(value) {
  if (typeof value === "string") return /** @type {T} */ (britishSpelling(value));
  if (Array.isArray(value)) return /** @type {T} */ (value.map((entry) => britishReply(entry)));
  if (!value || typeof value !== "object") return value;
  return /** @type {T} */ (
    Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, key === "type" ? entry : britishReply(entry)]))
  );
}
