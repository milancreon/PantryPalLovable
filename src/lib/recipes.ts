// Curated recipe recommendations, ported from pantry/recipes.py.
// Everything here is derived per request, never stored.
import { containsWords, ingredientKey, keyOf } from "./matching";
import { MODE_EXTRA, MODE_HAVE, type Mode } from "./rules";

export const MAX_MATCHES: Record<Mode, number> = { [MODE_HAVE]: 5, [MODE_EXTRA]: 8 };
export const MAX_EXTRA = 3;

export interface CatalogLine {
  ingredientId: number;
  name: string;
  isRequired: boolean;
}
export interface CatalogRecipe {
  id: number;
  title: string;
  minutes: number;
  effort: string | null;
  cleanup: string | null;
  steps: string[];
  lines: CatalogLine[];
}
export interface PantryEntry {
  ingredientId: number;
  ingredientName: string;
  useSoon: boolean;
}
export interface CookingGuidance {
  action: string;
  utensil: string;
  cue: string;
  visual: string;
}
export interface Match {
  recipe: Omit<CatalogRecipe, "lines">;
  required: string[];
  optionalHave: string[];
  optionalOther: string[];
  skipped: string[];
  usesSoon: string[];
  missing: string[];
  cooking: CookingGuidance;
}

export function cookingGuidance(title: string): CookingGuidance {
  const t = title.toLowerCase();
  if (t.includes("omelet")) {
    return { action: "Lift and fold", utensil: "Rubber spatula", cue: "Use the flexible edge to lift the set egg and fold it over once.", visual: "fold" };
  }
  if (t.includes("fried rice") || t.includes("stir-fry")) {
    return { action: "Toss and stir", utensil: "Wok spatula or wooden spoon", cue: "Keep the ingredients moving so the pan stays hot and nothing sticks.", visual: "stir" };
  }
  if (t.includes("quesadilla") || t.includes("melt") || t.includes("toast")) {
    return { action: "Press and flip", utensil: "Wide spatula", cue: "Slide underneath, flip once, and press gently until the filling is hot.", visual: "fold" };
  }
  if (t.includes("oats") || t.includes("curry") || t.includes("pasta")) {
    return { action: "Stir gently", utensil: "Wooden spoon", cue: "Scrape the bottom in slow circles so the sauce stays smooth and even.", visual: "stir" };
  }
  if (t.includes("potatoes")) {
    return { action: "Turn and scrape", utensil: "Wooden spatula", cue: "Turn the pieces now and then, scraping up the browned bits from the pan.", visual: "stir" };
  }
  return { action: "Stir gently", utensil: "Wooden spoon", cue: "Stir from the bottom in wide circles until everything is warmed through.", visual: "stir" };
}

/** Catalog ingredients any exclusion term blocks by whole words. */
export function blockedIngredientIds(terms: string[][], ingredients: { id: number; name: string }[]): Set<number> {
  const blocked = new Set<number>();
  if (!terms.length) return blocked;
  for (const ingredient of ingredients) {
    const key = ingredientKey(ingredient.name);
    if (terms.some((term) => containsWords(key, term))) blocked.add(ingredient.id);
  }
  return blocked;
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Curated recipe matches for a pantry, best first. A recipe qualifies when none of its
 * required ingredients is excluded, it fits the time limit, and it is missing no required
 * ingredient ("have") or at most MAX_EXTRA of them ("extra").
 */
export function recommend(
  items: PantryEntry[],
  excludedIds: Set<number>,
  catalog: CatalogRecipe[],
  maxMinutes: number | null = null,
  mode: Mode = MODE_HAVE,
  limit?: number,
): Match[] {
  const max = limit ?? MAX_MATCHES[mode];
  const allowedMissing = mode === MODE_EXTRA ? MAX_EXTRA : 0;
  const pantryKeys = new Set(items.map((item) => keyOf(item.ingredientName)));
  const soonKeys = new Set(items.filter((item) => item.useSoon).map((item) => keyOf(item.ingredientName)));

  const matches: Match[] = [];
  for (const recipe of catalog) {
    if (maxMinutes !== null && recipe.minutes > maxMinutes) continue;
    const lines = [...recipe.lines].sort((a, b) => compare(a.name, b.name));
    const required = lines.filter((line) => line.isRequired);
    if (!required.length || required.some((line) => excludedIds.has(line.ingredientId))) continue;
    const optional = lines.filter((line) => !line.isRequired);
    const missing = required.filter((line) => !pantryKeys.has(keyOf(line.name))).map((line) => line.name);
    if (missing.length > allowedMissing || missing.length === required.length) continue;
    const { lines: _lines, ...summary } = recipe;
    matches.push({
      recipe: summary,
      required: required.map((line) => line.name),
      optionalHave: optional.filter((l) => pantryKeys.has(keyOf(l.name)) && !excludedIds.has(l.ingredientId)).map((l) => l.name),
      optionalOther: optional.filter((l) => !pantryKeys.has(keyOf(l.name)) && !excludedIds.has(l.ingredientId)).map((l) => l.name),
      skipped: optional.filter((l) => excludedIds.has(l.ingredientId)).map((l) => l.name),
      usesSoon: lines.filter((l) => soonKeys.has(keyOf(l.name)) && !excludedIds.has(l.ingredientId)).map((l) => l.name),
      missing,
      cooking: cookingGuidance(recipe.title),
    });
  }
  // Fewest extras first, then use up food that needs using, then fuller and quicker meals.
  matches.sort(
    (a, b) =>
      a.missing.length - b.missing.length ||
      b.usesSoon.length - a.usesSoon.length ||
      b.optionalHave.length - a.optionalHave.length ||
      a.recipe.minutes - b.recipe.minutes ||
      compare(a.recipe.title, b.recipe.title),
  );
  return matches.slice(0, max);
}
