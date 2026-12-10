// External AI service: recipe generation, recipe chat and food-photo recognition.
// One call per request and no automatic retries: the user presses "Try again".
// Any provider failure, refusal or unusable output raises AIUnavailable.
import { GatewayError, streamChatCompletion } from "@lovable.dev/ai-gateway";

import { MAX_AI_EXTRA, parseJsonText } from "./validate";

const MODEL = "google/gemini-3.8-flash";

export const RECIPE_UNAVAILABLE = "AI recipe generation is unavailable. Try again.";
export const RECIPE_REJECTED = "Could not generate a recipe matching your pantry and filters. Try again.";
export const SCAN_UNAVAILABLE = "Food-item scanning is unavailable. Try again or enter manually.";
export const SCAN_NOT_RECOGNIZED = "We couldn't recognize a food item in that photo. Try another photo or enter it manually.";

export class AIUnavailable extends Error {}
export class NotRecognized extends Error {}
export class InvalidImage extends Error {}

type JsonSchema = Record<string, unknown>;
type UserContent = string | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[];

interface GenerateOptions {
  system?: string;
  schema?: { name: string; schema: JsonSchema };
  search?: boolean;
}

/** Call the model once and return the parsed JSON object it answered with. */
export async function generateJson(purpose: string, content: UserContent, options: GenerateOptions = {}): Promise<Record<string, unknown>> {
  let text = "";
  let finish = "";
  try {
    const stream = await streamChatCompletion(
      {
        model: MODEL,
        temperature: 0.7,
        messages: [
          ...(options.system ? [{ role: "system" as const, content: options.system }] : []),
          { role: "user" as const, content },
        ],
        // Structured output is not combined with the search tool; JSON is asked for in the prompt.
        ...(options.search
          ? { tools: [{ type: "google_search" as const }] }
          : options.schema
            ? { response_format: { type: "json_schema" as const, json_schema: { name: options.schema.name, schema: options.schema.schema, strict: true } } }
            : {}),
      },
      { maxRetries: 0 },
    );
    for await (const event of stream) {
      const choice = event.choices?.[0];
      if (typeof choice?.delta?.content === "string") text += choice.delta.content;
      if (choice?.finish_reason) finish = String(choice.finish_reason);
    }
  } catch (error) {
    if (error instanceof GatewayError) {
      console.warn(`${purpose}: AI provider failed`, error.code, error.httpStatus ?? "");
      throw new AIUnavailable(String(error.code));
    }
    console.error(`${purpose}: AI call failed`, error);
    throw new AIUnavailable("client");
  }
  if (finish === "length") {
    console.warn(`${purpose}: AI output was cut off`);
    throw new AIUnavailable("truncated");
  }
  if (finish === "content_filter") {
    console.warn(`${purpose}: AI provider blocked the answer`);
    throw new AIUnavailable("blocked");
  }
  let data: unknown;
  try {
    data = parseJsonText(text);
  } catch {
    console.warn(`${purpose}: AI output was not valid JSON`);
    throw new AIUnavailable("unparseable");
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    console.warn(`${purpose}: AI output was not a JSON object`);
    throw new AIUnavailable("unparseable");
  }
  return data as Record<string, unknown>;
}

// --- recipe generation (SD-01) ---------------------------------------------------

const RECIPE_SYSTEM =
  "You write simple, safe recipes for college students cooking in small kitchens. " +
  "Keep the total time, prep included, within the stated limit. " +
  "Write clear steps, one action per step, and mention safe cooking where it matters " +
  "(for example, cook eggs and meat through). Never use an ingredient the user excludes, " +
  "even as a garnish or in a sauce.";
const STRICT_RULE =
  "Use only ingredients from the list the user gives you; tap water is the only exception and is not listed. " +
  "Never add an ingredient that is not on the list. You do not need to use every ingredient.";
const EXTRA_RULE =
  `Build the recipe mainly from the listed ingredients. You may add up to ${MAX_AI_EXTRA} extra ingredients the user ` +
  "would need to buy; list every ingredient, extras included, in the ingredients array.";

function recipeSchema(ingredientNames: string[] | null): JsonSchema {
  return {
    type: "object",
    properties: {
      title: { type: "string" },
      est_cook_minutes: { type: "integer" },
      effort_level: { type: "string", enum: ["low", "medium", "high"] },
      cleanup_level: { type: "string", enum: ["minimal", "moderate", "heavy"] },
      ingredients: { type: "array", items: ingredientNames ? { type: "string", enum: ingredientNames } : { type: "string" } },
      instructions: { type: "array", items: { type: "string" } },
    },
    required: ["title", "est_cook_minutes", "effort_level", "cleanup_level", "ingredients", "instructions"],
    additionalProperties: false,
  };
}

/** Send only the necessary ingredient names and filters, get one proposal. */
export async function requestRecipe(
  ingredientNames: string[],
  maxMinutes: number | null,
  useSoon: string[],
  allowExtra: boolean,
  excluded: string[],
): Promise<Record<string, unknown>> {
  const names = [...new Set(ingredientNames)];
  const lines = [`Ingredients I have: ${names.join(", ")}.`, `Total time limit: ${maxMinutes ?? 120} minutes.`];
  if (useSoon.length) lines.push(`Try to use these first, because they need using soon: ${useSoon.join(", ")}.`);
  if (excluded.length) lines.push(`Never use: ${excluded.join(", ")}.`);
  lines.push("Suggest one recipe.");
  return generateJson("recipe", lines.join("\n"), {
    system: `${RECIPE_SYSTEM} ${allowExtra ? EXTRA_RULE : STRICT_RULE}`,
    schema: { name: "recipe", schema: recipeSchema(allowExtra ? null : names) },
  });
}

// --- food-item recognition -------------------------------------------------------

const RECOGNITION_PROMPT =
  "Identify the single main food item in this photo for a pantry list. " +
  'Give a short, generic grocery name in lower case, such as "eggs", "spinach" or "black beans" ' +
  "(no brands, no quantities). If no food item is clearly visible, set recognized to false " +
  "and food_name to an empty string.";

const RECOGNITION_SCHEMA: JsonSchema = {
  type: "object",
  properties: { recognized: { type: "boolean" }, food_name: { type: "string" } },
  required: ["recognized", "food_name"],
  additionalProperties: false,
};

function startsWith(data: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((byte, i) => data[offset + i] === byte);
}

/** The media type of an allowed image, or throw InvalidImage. */
export function checkImage(data: Uint8Array, maxBytes: number): string {
  const tooLarge = `That photo is too large. Use one under ${(maxBytes / 1_000_000).toFixed(1)} MB.`;
  if (!data.length) throw new InvalidImage("Choose a photo to scan.");
  if (data.length > maxBytes) throw new InvalidImage(tooLarge);
  if (startsWith(data, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(data, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) || startsWith(data, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])) return "image/gif";
  if (startsWith(data, [0x52, 0x49, 0x46, 0x46]) && startsWith(data, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  throw new InvalidImage("Use a JPEG, PNG, GIF or WebP photo.");
}

/** A suggested food name for one still image. The image is not stored. */
export async function recognizeFood(data: Uint8Array, mediaType: string): Promise<string> {
  const base64 = Buffer.from(data).toString("base64");
  const result = await generateJson(
    "scan",
    [
      { type: "image_url", image_url: { url: `data:${mediaType};base64,${base64}` } },
      { type: "text", text: RECOGNITION_PROMPT },
    ],
    { schema: { name: "food_item", schema: RECOGNITION_SCHEMA } },
  );
  const raw = result["food_name"];
  const name = typeof raw === "string" ? raw.split(/\s+/).filter(Boolean).join(" ").slice(0, 100) : "";
  if (result["recognized"] !== true || !name) throw new NotRecognized();
  return name;
}
