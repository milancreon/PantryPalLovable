// Server-only data helpers for PantryPal. `sb` is the signed-in user's client (row rules apply).
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { ingredientKey, keyOf, nameVariants, normalizeName } from "./matching";
import type { CatalogRecipe, PantryEntry } from "./recipes";
import { AI_PROVIDER, dateLabel, daysLeft, isUseSoon, todayIso, type Purpose } from "./rules";
import type { ValidRecipe } from "./validate";

export type Sb = SupabaseClient<Database>;

export class DataError extends Error {}

export interface PantryItemDto extends PantryEntry {
  id: number;
  displayName: string;
  storageLocation: string;
  expirationDate: string | null;
  daysLeft: number | null;
  dateLabel: string;
}

function relName(rel: unknown): string {
  const row = Array.isArray(rel) ? rel[0] : rel;
  if (row && typeof row === "object" && "name" in row && typeof row.name === "string") return row.name;
  return "";
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Read the user's pantry with one automatic retry (the read has no side effects). */
export async function loadPantry(sb: Sb): Promise<PantryItemDto[]> {
  const today = todayIso();
  for (const attempt of [1, 2]) {
    const { data, error } = await sb
      .from("pantry_items")
      .select("id, display_name, storage_location, expiration_date, ingredient_id, ingredients(name)")
      .order("added_at", { ascending: false })
      .order("id", { ascending: false });
    if (!error && data) {
      return data.map((row) => {
        const days = daysLeft(row.expiration_date, today);
        return {
          id: row.id,
          displayName: row.display_name,
          storageLocation: row.storage_location,
          expirationDate: row.expiration_date,
          ingredientId: row.ingredient_id,
          ingredientName: relName(row.ingredients) || normalizeName(row.display_name),
          daysLeft: days,
          useSoon: isUseSoon(days),
          dateLabel: dateLabel(days),
        };
      });
    }
    console.warn(`pantry read failed (attempt ${attempt})`, error?.message);
  }
  throw new DataError("pantry read failed twice");
}

export async function exclusionNames(sb: Sb): Promise<string[]> {
  const { data, error } = await sb.from("ingredient_exclusions").select("ingredients(name)");
  if (error) throw new DataError(error.message);
  return (data ?? []).map((row) => relName(row.ingredients)).filter(Boolean).sort();
}

export async function loadCatalog(sb: Sb): Promise<CatalogRecipe[]> {
  const { data, error } = await sb
    .from("recipes")
    .select("id, title, est_cook_minutes, effort_level, cleanup_level, instructions, recipe_ingredients(is_required, ingredient_id, ingredients(name))")
    .eq("is_archived", false)
    .eq("source_type", "curated")
    .order("est_cook_minutes")
    .order("title");
  if (error) throw new DataError(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    minutes: row.est_cook_minutes,
    effort: row.effort_level,
    cleanup: row.cleanup_level,
    steps: row.instructions.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
    lines: (row.recipe_ingredients ?? []).map((line) => ({
      ingredientId: line.ingredient_id,
      name: relName(line.ingredients),
      isRequired: line.is_required,
    })),
  }));
}

export interface VisibleIngredient {
  id: number;
  name: string;
  category: string;
}

/** Ingredients this user may see: the curated catalog plus names they use themselves. */
export async function visibleIngredients(sb: Sb): Promise<VisibleIngredient[]> {
  const { data, error } = await sb.from("ingredients").select("id, name, category").order("name").limit(2000);
  if (error) throw new DataError(error.message);
  return data ?? [];
}

export function curatedNames(visible: VisibleIngredient[], catalog: CatalogRecipe[]): string[] {
  const inRecipes = new Set(catalog.flatMap((recipe) => recipe.lines.map((line) => line.ingredientId)));
  return visible.filter((i) => i.category !== "" || inRecipes.has(i.id)).map((i) => i.name);
}

/** Names for typing suggestions: curated catalog plus the user's own. Never other users' names. */
export function catalogNames(visible: VisibleIngredient[]): string[] {
  return visible.map((i) => i.name).sort().slice(0, 500);
}

interface Found {
  id: number;
  name: string;
  curated: boolean;
}

/**
 * The shared catalog ingredient for a name, or null. Exact name first, then a name with the
 * same matching key; curated names win. Runs with elevated access because the shared catalog
 * also holds names other users added, which are never returned to the browser.
 */
export async function findIngredient(rawName: string): Promise<Found | null> {
  const name = normalizeName(rawName);
  if (!name) return null;
  const db = await admin();
  const { data, error } = await db.from("ingredients").select("id, name, category").in("name", nameVariants(name));
  if (error) throw new DataError(error.message);
  const key = keyOf(name);
  const candidates = (data ?? []).filter((row) => keyOf(row.name) === key);
  if (!candidates.length) return null;
  const { data: lines, error: lineError } = await db
    .from("recipe_ingredients")
    .select("ingredient_id")
    .in("ingredient_id", candidates.map((c) => c.id));
  if (lineError) throw new DataError(lineError.message);
  const inRecipes = new Set((lines ?? []).map((l) => l.ingredient_id));
  const found = candidates.map((c) => ({ id: c.id, name: c.name, curated: c.category !== "" || inRecipes.has(c.id) }));
  const exact = found.find((c) => c.name === name);
  if (exact) return exact;
  found.sort((a, b) => Number(!a.curated) - Number(!b.curated) || (a.name < b.name ? -1 : 1));
  return found[0] ?? null;
}

/** Curated catalog name for a name differing only by case, spacing or plural. */
export async function standardLabel(rawName: string): Promise<string | null> {
  const found = await findIngredient(rawName);
  return found?.curated ? found.name : null;
}

/** The catalog ingredient for a name, creating it if it is new. */
export async function resolveIngredient(rawName: string): Promise<{ id: number; name: string }> {
  const found = await findIngredient(rawName);
  if (found) return found;
  const name = normalizeName(rawName);
  if (!name) throw new DataError("Ingredient name is required.");
  const db = await admin();
  const { data, error } = await db.from("ingredients").insert({ name }).select("id, name").maybeSingle();
  if (data) return data;
  const { data: existing } = await db.from("ingredients").select("id, name").eq("name", name).maybeSingle();
  if (existing) return existing;
  throw new DataError(error?.message ?? "could not save ingredient");
}

export function exclusionTerms(names: string[]): string[][] {
  return names.map((n) => ingredientKey(n));
}

// --- consent -------------------------------------------------------------------

export async function consentActive(sb: Sb, purpose: Purpose): Promise<boolean> {
  const { data, error } = await sb
    .from("consent_records")
    .select("id")
    .eq("purpose", purpose)
    .eq("provider", AI_PROVIDER)
    .is("withdrawn_at", null)
    .limit(1);
  if (error) throw new DataError(error.message);
  return (data ?? []).length > 0;
}

export async function grantConsent(sb: Sb, userId: string, purpose: Purpose): Promise<void> {
  const now = new Date().toISOString();
  const { error: withdrawError } = await sb
    .from("consent_records")
    .update({ withdrawn_at: now })
    .eq("purpose", purpose)
    .neq("provider", AI_PROVIDER)
    .is("withdrawn_at", null);
  if (withdrawError) throw new DataError(withdrawError.message);
  if (await consentActive(sb, purpose)) return;
  const { error } = await sb.from("consent_records").insert({ user_id: userId, purpose, provider: AI_PROVIDER });
  // A concurrent grant won the race: the permission is active either way.
  if (error && error.code !== "23505") throw new DataError(error.message);
}

export async function withdrawConsent(sb: Sb, purpose: Purpose): Promise<void> {
  const { error } = await sb
    .from("consent_records")
    .update({ withdrawn_at: new Date().toISOString() })
    .eq("purpose", purpose)
    .is("withdrawn_at", null);
  if (error) throw new DataError(error.message);
}

// --- recipe history --------------------------------------------------------------

/** Keep the five latest validated recipes for this account. */
export async function rememberRecipes(sb: Sb, userId: string, recipes: ValidRecipe[]): Promise<void> {
  if (!recipes.length) return;
  const rows = [...recipes].reverse().map((recipe) => ({ owner_id: userId, data: JSON.parse(JSON.stringify(recipe)) }));
  const { error } = await sb.from("saved_recipes").insert(rows);
  if (error) {
    console.warn("recipe history save failed", error.message);
    return;
  }
  const { data } = await sb.from("saved_recipes").select("id").order("id", { ascending: false }).range(4, 4);
  const cutoff = data?.[0]?.id;
  if (cutoff !== undefined) await sb.from("saved_recipes").delete().lt("id", cutoff);
}

export async function getUsername(sb: Sb): Promise<string | null> {
  const { data, error } = await sb.from("profiles").select("username").maybeSingle();
  if (error) throw new DataError(error.message);
  return data?.username ?? null;
}
