// Validation of AI recipe proposals before display (SD-01 message 7), ported from pantry/ai.py.
import { isExcluded, isStaple, keyOf, normalizeName } from "./matching";

export const MAX_AI_EXTRA = 5;

export class RecipeRejected extends Error {}

export interface ValidRecipe {
  title: string;
  est_cook_minutes: number;
  effort_level: string | null;
  cleanup_level: string | null;
  ingredients: string[];
  have: string[];
  extra: string[];
  steps: string[];
  source_url?: string;
  source_name?: string;
  origin?: string;
}

export interface ValidateOptions {
  maxMinutes?: number | null;
  allowExtra?: boolean;
  allowStaples?: boolean;
  maxExtra?: number;
}

/**
 * Returns a cleaned recipe or throws RecipeRejected. Checks the required fields, the time
 * limit, and that no ingredient is excluded. In "only what I have" mode every ingredient
 * must be available; in "allow extra" mode the ones you lack come back as `extra`.
 */
export function validateRecipe(
  proposal: unknown,
  availableNames: string[],
  excludedTerms: string[][],
  options: ValidateOptions = {},
): ValidRecipe {
  const { maxMinutes = null, allowExtra = false, allowStaples = false, maxExtra = MAX_AI_EXTRA } = options;
  if (typeof proposal !== "object" || proposal === null || Array.isArray(proposal)) {
    throw new RecipeRejected("not an object");
  }
  const p = proposal as Record<string, unknown>;
  const title = p["title"];
  if (typeof title !== "string" || !title.trim() || title.trim().length > 150) {
    throw new RecipeRejected("missing or invalid title");
  }
  const minutes = p["est_cook_minutes"];
  if (typeof minutes !== "number" || !Number.isInteger(minutes) || minutes < 1 || minutes > 120) {
    throw new RecipeRejected("missing or invalid estimated time");
  }
  if (maxMinutes !== null && minutes > maxMinutes) {
    throw new RecipeRejected(`time ${minutes} is over the limit ${maxMinutes}`);
  }
  const ingredients = p["ingredients"];
  if (!Array.isArray(ingredients) || !ingredients.length || !ingredients.every((i) => typeof i === "string")) {
    throw new RecipeRejected("missing ingredient list");
  }
  let rawSteps: unknown = p["instructions"];
  if (typeof rawSteps === "string") rawSteps = rawSteps.split(/\r?\n/);
  if (!Array.isArray(rawSteps)) throw new RecipeRejected("missing instructions");
  const steps = rawSteps.filter((s): s is string => typeof s === "string" && !!s.trim()).map((s) => s.trim());
  if (!steps.length) throw new RecipeRejected("missing instructions");

  const used = [...new Set((ingredients as string[]).filter((i) => i.trim()).map((i) => normalizeName(i).slice(0, 100)))];
  if (!used.length) throw new RecipeRejected("missing ingredient list");
  const blocked = used.filter((i) => isExcluded(i, excludedTerms));
  if (blocked.length) throw new RecipeRejected("uses excluded ingredients: " + blocked.join(", "));
  const available = new Set(availableNames.map(keyOf));
  const have = used.filter((i) => available.has(keyOf(i)) || (allowStaples && isStaple(i)));
  const extra = used.filter((i) => !have.includes(i));
  if (extra.length && !allowExtra) throw new RecipeRejected("uses ingredients not in the pantry: " + extra.join(", "));
  if (extra.length > maxExtra) throw new RecipeRejected(`needs ${extra.length} extra ingredients`);
  if (!have.length) throw new RecipeRejected("uses none of your ingredients");
  const effort = p["effort_level"];
  const cleanup = p["cleanup_level"];
  return {
    title: title.trim(),
    est_cook_minutes: minutes,
    effort_level: typeof effort === "string" && ["low", "medium", "high"].includes(effort) ? effort : null,
    cleanup_level: typeof cleanup === "string" && ["minimal", "moderate", "heavy"].includes(cleanup) ? cleanup : null,
    ingredients: used,
    have,
    extra,
    steps,
  };
}

/** Parse a JSON object from model text, tolerating ```json fences or prose around it. */
export function parseJsonText(text: string): unknown {
  let body = (text ?? "").trim();
  const fenced = /```(?:json)?\s*(\{[\s\S]*\})\s*```/.exec(body);
  if (fenced?.[1]) body = fenced[1];
  try {
    return JSON.parse(body);
  } catch (error) {
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start !== -1 && end > start) return JSON.parse(body.slice(start, end + 1));
    throw error;
  }
}
