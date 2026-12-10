// Ingredient-name matching, ported from the original pantry/matching.py.
// Names compare by a key: lower case, single spaces, each word roughly singular.
// Exclusions match whole words. Likely typos get a "Did you mean ...?" suggestion.

export function normalize(value: string | null | undefined): string {
  return (value ?? "").toLowerCase().split(/\s+/).filter(Boolean).join(" ");
}

export function singular(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 4 && /(oes|ches|shes|xes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/** Comparison key: normalized, split into words, each word singular. */
export function ingredientKey(name: string | null | undefined): string[] {
  const norm = normalize(name);
  return norm ? norm.split(" ").map(singular) : [];
}

/** The key as one string, for equality checks and sets. */
export function keyOf(name: string | null | undefined): string {
  return ingredientKey(name).join(" ");
}

/** True when termKey appears as whole, consecutive words in nameKey. */
export function containsWords(nameKey: string[], termKey: string[]): boolean {
  const n = termKey.length;
  if (!n) return false;
  for (let i = 0; i + n <= nameKey.length; i++) {
    let same = true;
    for (let j = 0; j < n; j++) {
      if (nameKey[i + j] !== termKey[j]) {
        same = false;
        break;
      }
    }
    if (same) return true;
  }
  return false;
}

export function isExcluded(name: string, termKeys: string[][]): boolean {
  const key = ingredientKey(name);
  return termKeys.some((term) => containsWords(key, term));
}

// Ratcliff/Obershelp similarity, as Python's difflib.SequenceMatcher.ratio().
function matchingChars(a: string, b: string): number {
  if (!a || !b) return 0;
  let best = 0;
  let bestA = 0;
  let bestB = 0;
  let prev = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const row = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] === b[j - 1]) {
        const len = (prev[j - 1] ?? 0) + 1;
        row[j] = len;
        if (len > best) {
          best = len;
          bestA = i - len;
          bestB = j - len;
        }
      }
    }
    prev = row;
  }
  if (!best) return 0;
  return (
    best +
    matchingChars(a.slice(0, bestA), b.slice(0, bestB)) +
    matchingChars(a.slice(bestA + best), b.slice(bestB + best))
  );
}

export function similarity(a: string, b: string): number {
  const total = a.length + b.length;
  return total ? (2 * matchingChars(a, b)) / total : 1;
}

/** Closest known name for a likely misspelling, else null. */
export function suggest(name: string, knownNames: Iterable<string>, cutoff = 0.75): string | null {
  const norm = normalize(name);
  if (!norm) return null;
  const key = keyOf(name);
  const known = [...knownNames];
  if (known.some((k) => keyOf(k) === key)) return null;
  let best: string | null = null;
  let bestScore = 0;
  for (const candidate of known) {
    const score = similarity(norm, candidate);
    if (score >= cutoff && (score > bestScore || (score === bestScore && best !== null && candidate > best))) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

// Basics the recipe chat assumes every kitchen has, even in "only what I have".
export const STAPLES = ["water", "salt", "pepper", "black pepper", "cooking oil", "oil", "vegetable oil"];
const STAPLE_KEYS = new Set(STAPLES.map(keyOf));

export function isStaple(name: string): boolean {
  return STAPLE_KEYS.has(keyOf(name));
}

/** Catalog form of a food name: trimmed, single-spaced, lower case. */
export function normalizeName(value: string | null | undefined): string {
  return normalize(value);
}

/** Plural/singular spellings that could share a key with this name (bounded). */
export function nameVariants(name: string, cap = 200): string[] {
  const words = ingredientKey(name);
  let out: string[] = [""];
  for (const word of words) {
    const forms = new Set([word, word + "s", word + "es"]);
    if (word.endsWith("y")) forms.add(word.slice(0, -1) + "ies");
    const next: string[] = [];
    for (const prefix of out) {
      for (const form of forms) {
        next.push(prefix ? `${prefix} ${form}` : form);
        if (next.length >= cap) break;
      }
      if (next.length >= cap) break;
    }
    out = next;
  }
  const norm = normalize(name);
  return [...new Set([norm, ...out])].filter(Boolean);
}
