// Recipe chat: the student types what they have, the AI answers with recipes.
// Every recipe passes validateRecipe (exclusions, time limit, ingredient mode) before it is shown.
import { generateJson } from "./ai.server";
import { containsWords, ingredientKey } from "./matching";
import { MODE_EXTRA, SOURCE_ONLINE, type Mode, type Source } from "./rules";
import { RecipeRejected, validateRecipe, type ValidRecipe } from "./validate";

export const MAX_RECIPES = 3;
export const MAX_CHAT_EXTRA = 5;
const CONTEXT_MESSAGES = 6;
export const NO_FIT =
  "I couldn't find a recipe that fits your ingredients and filters. Try again, add ingredients, or allow extra ingredients.";

export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  meta?: string;
  error?: boolean;
  recipes?: ValidRecipe[];
  fallback?: { title: string; minutes: number; missing: string[] }[];
}

export interface ChefRequest {
  message: string;
  history: ChatMessage[];
  chatIngredients: string[];
  pantryNames: string[];
  useSoon: string[];
  excludedNames: string[];
  mode: Mode;
  source: Source;
  maxMinutes: number | null;
}

export interface ChefReply {
  text: string;
  recipes: ValidRecipe[];
  detected: string[];
  rejected: number;
}

const RECIPE_ITEM = {
  type: "object",
  properties: {
    title: { type: "string" },
    est_cook_minutes: { type: "integer" },
    effort_level: { type: "string", enum: ["low", "medium", "high"] },
    cleanup_level: { type: "string", enum: ["minimal", "moderate", "heavy"] },
    ingredients: { type: "array", items: { type: "string" } },
    instructions: { type: "array", items: { type: "string" } },
    source_name: { type: "string" },
    source_url: { type: "string" },
  },
  required: ["title", "est_cook_minutes", "effort_level", "cleanup_level", "ingredients", "instructions", "source_name", "source_url"],
  additionalProperties: false,
};

const CHAT_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    ingredients_mentioned: { type: "array", items: { type: "string" } },
    recipes: { type: "array", items: RECIPE_ITEM },
  },
  required: ["reply", "ingredients_mentioned", "recipes"],
  additionalProperties: false,
};

const SYSTEM =
  "You are PantryPal's recipe assistant for college students cooking in small kitchens. " +
  "Help the student cook with what they have. Keep the reply short and friendly (at most three sentences); " +
  "put the recipes themselves in the recipes array, not in the reply. " +
  "In ingredients_mentioned, list only the food ingredients the student says they have in their LATEST message, " +
  "as short generic grocery names in lower case (no quantities or brands). " +
  "Give at most three recipes. Each recipe lists every ingredient it uses in plain generic names, " +
  "and clear steps, one action per step; cook eggs and meat through. " +
  "Never use an ingredient the student excludes, even as a garnish or in a sauce. " +
  "If the student asks for something other than cooking help, answer briefly and give no recipes.";
const HAVE_RULE =
  "Use only the available ingredients. Water, salt, pepper and cooking oil may be assumed. Do not add any other ingredient.";
const EXTRA_RULE =
  "Build each recipe around the available ingredients. Each recipe may need up to " +
  `${MAX_CHAT_EXTRA} extra ingredients the student would buy; include them in the ingredients list.`;
const CREATE_RULE = "Write new recipes. Set source_name and source_url to empty strings.";
const ONLINE_RULE =
  "Use Google Search to find real recipes published online that fit. Adapt nothing silently: if a found " +
  "recipe needs changes to fit the rules, pick a different one. For each recipe set source_name to the " +
  "website name and source_url to the page you used. " +
  "Answer with only a JSON object (no other text) in this shape: " +
  '{"reply": str, "ingredients_mentioned": [str], "recipes": [{"title": str, "est_cook_minutes": int, ' +
  '"effort_level": "low"|"medium"|"high", "cleanup_level": "minimal"|"moderate"|"heavy", ' +
  '"ingredients": [str], "instructions": [str], "source_name": str, "source_url": str}]}';

export function buildPrompt(req: ChefRequest): string {
  const lines: string[] = [];
  const history = req.history.filter((m) => m.text).slice(-CONTEXT_MESSAGES);
  if (history.length) {
    lines.push("Conversation so far:");
    for (const m of history) {
      let text = m.text;
      if (m.recipes?.length) text += ` (recipes shown: ${m.recipes.map((r) => r.title).join("; ")})`;
      lines.push(`${m.role === "user" ? "Student" : "Assistant"}: ${text}`);
    }
    lines.push("");
  }
  const available = [...new Set([...req.pantryNames, ...req.chatIngredients])];
  lines.push(`Available ingredients: ${available.length ? available.join(", ") : "none saved yet"}.`);
  if (req.useSoon.length) lines.push(`Use these soon if possible: ${req.useSoon.join(", ")}.`);
  if (req.excludedNames.length) lines.push(`The student excludes (never use): ${req.excludedNames.join(", ")}.`);
  if (req.maxMinutes) lines.push(`Total time limit, prep included: ${req.maxMinutes} minutes.`);
  lines.push(`Ingredient rule: ${req.mode === MODE_EXTRA ? EXTRA_RULE : HAVE_RULE}`);
  lines.push("");
  lines.push(`Student's latest message: ${req.message}`);
  return lines.join("\n");
}

function cleanNames(values: unknown, limit = 20): string[] {
  const names: string[] = [];
  for (const value of Array.isArray(values) ? values : []) {
    if (typeof value !== "string") continue;
    const name = value.toLowerCase().split(/\s+/).filter(Boolean).join(" ").slice(0, 100);
    if (name && !names.includes(name)) names.push(name);
  }
  return names.slice(0, limit);
}

const words = (text: string) => (text.match(/[\p{L}\p{N}_]+/gu) ?? []).join(" ");

export function validateReply(req: ChefRequest, data: Record<string, unknown>): ChefReply {
  const messageWords = ingredientKey(words(req.message));
  const detected = cleanNames(data["ingredients_mentioned"]).filter((name) => containsWords(messageWords, ingredientKey(words(name))));
  const available = [...req.pantryNames, ...req.chatIngredients, ...detected];
  const excludedTerms = req.excludedNames.map((n) => ingredientKey(n));
  const recipes: ValidRecipe[] = [];
  let rejected = 0;
  const rawRecipes: unknown[] = Array.isArray(data["recipes"]) ? data["recipes"] : [];
  for (const raw of rawRecipes.slice(0, MAX_RECIPES)) {
    let recipe: ValidRecipe;
    try {
      recipe = validateRecipe(raw, available, excludedTerms, {
        maxMinutes: req.maxMinutes,
        allowExtra: req.mode === MODE_EXTRA,
        allowStaples: true,
        maxExtra: MAX_CHAT_EXTRA,
      });
    } catch (error) {
      if (!(error instanceof RecipeRejected)) throw error;
      rejected += 1;
      console.info("chat recipe rejected:", error.message);
      continue;
    }
    const fields = raw as Record<string, unknown>;
    const url = fields["source_url"];
    const name = fields["source_name"];
    recipe.source_url = typeof url === "string" && /^https?:\/\//.test(url) ? url : "";
    recipe.source_name = typeof name === "string" ? name.trim().slice(0, 100) : "";
    recipe.origin = req.source;
    recipes.push(recipe);
  }
  recipes.sort((a, b) => a.extra.length - b.extra.length);
  let text = typeof data["reply"] === "string" ? data["reply"].trim().slice(0, 1000) : "";
  if (rawRecipes.length && !recipes.length) text = NO_FIT;
  else if (rejected && recipes.length) text = `${text ? `${text} ` : ""}(I left out ${rejected} that didn't fit your filters.)`;
  return { text: text || NO_FIT, recipes, detected, rejected };
}

/** Send one chat turn to the provider and return a validated reply. Throws AIUnavailable. */
export async function ask(req: ChefRequest): Promise<ChefReply> {
  const online = req.source === SOURCE_ONLINE;
  const data = await generateJson("chat", buildPrompt(req), {
    system: `${SYSTEM} ${online ? ONLINE_RULE : CREATE_RULE}`,
    ...(online ? { search: true } : { schema: { name: "chat_reply", schema: CHAT_SCHEMA } }),
  });
  return validateReply(req, data);
}
