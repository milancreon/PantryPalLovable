import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  AIUnavailable,
  InvalidImage,
  NotRecognized,
  RECIPE_REJECTED,
  RECIPE_UNAVAILABLE,
  SCAN_NOT_RECOGNIZED,
  SCAN_UNAVAILABLE,
  checkImage,
  recognizeFood,
  requestRecipe,
} from "./ai.server";
import { ask, type ChatMessage } from "./chef.server";
import { keyOf, suggest } from "./matching";
import {
  DataError,
  catalogNames,
  consentActive,
  curatedNames,
  exclusionNames,
  exclusionTerms,
  getUsername,
  grantConsent,
  loadCatalog,
  loadPantry,
  rememberRecipes,
  resolveIngredient,
  standardLabel,
  visibleIngredients,
  withdrawConsent,
  type PantryItemDto,
} from "./pantry.server";
import { blockedIngredientIds, recommend, type Match } from "./recipes";
import {
  AI_PROVIDER,
  LOCATIONS,
  MAX_EXCLUSIONS,
  MAX_MESSAGE_CHARS,
  MODES,
  MODE_EXTRA,
  MODE_HAVE,
  PURPOSES,
  SCAN_MAX_BYTES,
  SOURCES,
  SOURCE_CREATE,
  SOURCE_ONLINE,
  USERNAME_PATTERN,
  parseMode,
  parseTimeLimit,
  type Mode,
  type Purpose,
  type Source,
} from "./rules";
import { RecipeRejected, validateRecipe, type ValidRecipe } from "./validate";

const PANTRY_LOAD_ERROR = "We couldn't load your pantry. Try again.";
const EXCLUSIONS_ERROR = "Could not apply ingredient exclusions. Try again.";
const SAVE_ERROR = "Could not save item. Try again.";
const REMOVE_ERROR = "Could not remove item. Try again.";
const EMPTY_PANTRY = "Add pantry items to generate a recipe.";

const purposeSchema = z.enum(["image_processing", "recipe_generation"]);
const modeSchema = z.string().optional();

async function adminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// --- account -------------------------------------------------------------------

export const getMe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const username = await getUsername(context.supabase);
    const email = (context.claims as Record<string, unknown>)["email"];
    const local = typeof email === "string" ? (email.split("@")[0] ?? "") : "";
    return { username, suggestion: local.replace(/[^A-Za-z0-9@.+_-]/g, "").slice(0, 30) };
  });

export const setUsername = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ username: z.string().max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const username = data.username.trim();
    if (!USERNAME_PATTERN.test(username)) {
      return { ok: false as const, error: "Enter a valid username. Use 150 characters or fewer: letters, digits and @ . + - _ only." };
    }
    const existing = await getUsername(context.supabase);
    if (existing) return { ok: true as const, username: existing };
    const db = await adminClient();
    const { error } = await db.from("profiles").insert({ user_id: context.userId, username });
    if (error) {
      if (error.code === "23505") return { ok: false as const, error: "A user with that username already exists." };
      console.error("profile save failed", error.message);
      return { ok: false as const, error: "Could not save your username. Please try again." };
    }
    return { ok: true as const, username };
  });

export const deleteAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ confirm: z.string().max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const username = await getUsername(context.supabase);
    if (!username || data.confirm.trim() !== username) {
      return { ok: false as const, error: "Username was not correct. Your account was not deleted." };
    }
    const db = await adminClient();
    const uid = context.userId;
    const steps = [
      db.from("recipe_deliveries").delete().or(`sender_id.eq.${uid},recipient_id.eq.${uid}`),
      db.from("saved_recipes").delete().eq("owner_id", uid),
      db.from("chef_chats").delete().eq("user_id", uid),
      db.from("consent_records").delete().eq("user_id", uid),
      db.from("ingredient_exclusions").delete().eq("user_id", uid),
      db.from("pantry_items").delete().eq("user_id", uid),
    ];
    for (const step of steps) {
      const { error } = await step;
      if (error) {
        console.error("account data removal failed", error.message);
        return { ok: false as const, error: "Could not delete your account. Please try again." };
      }
    }
    const { error } = await db.from("profiles").delete().eq("user_id", uid);
    if (error) return { ok: false as const, error: "Could not delete your account. Please try again." };
    let loginRemoved = true;
    try {
      const { getIdentity } = await import("./identity.server");
      await getIdentity().deleteUser(uid);
    } catch (identityError) {
      loginRemoved = false;
      console.error("login removal failed", identityError);
    }
    return { ok: true as const, loginRemoved };
  });

// --- pantry --------------------------------------------------------------------

export interface HomeData {
  pantryError: string;
  exclusionError: string;
  timeError: string;
  items: PantryItemDto[];
  soonCount: number;
  excluded: string[];
  matches: Match[];
  extraCount: number;
  mode: Mode;
}

export const getHome = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ mode: modeSchema, time: z.string().max(20).optional() }).parse(d))
  .handler(async ({ data, context }): Promise<HomeData> => {
    const sb = context.supabase;
    const mode = parseMode(data.mode);
    const { minutes, error: timeError } = parseTimeLimit(data.time);
    const home: HomeData = { pantryError: "", exclusionError: "", timeError, items: [], soonCount: 0, excluded: [], matches: [], extraCount: 0, mode };
    try {
      home.items = await loadPantry(sb);
    } catch {
      home.pantryError = PANTRY_LOAD_ERROR;
      return home;
    }
    home.soonCount = home.items.filter((item) => item.useSoon).length;
    try {
      home.excluded = await exclusionNames(sb);
      const blocked = blockedIngredientIds(exclusionTerms(home.excluded), await visibleIngredients(sb));
      if (!timeError) {
        const catalog = await loadCatalog(sb);
        home.matches = recommend(home.items, blocked, catalog, minutes, mode);
        if (mode !== MODE_EXTRA && home.items.length) {
          home.extraCount = recommend(home.items, blocked, catalog, minutes, MODE_EXTRA).length - home.matches.length;
        }
      }
    } catch (error) {
      console.warn("exclusions read failed", error);
      home.exclusionError = EXCLUSIONS_ERROR;
    }
    return home;
  });

export const getItemForm = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.number().int().positive().nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const catalog = catalogNames(await visibleIngredients(sb));
    if (data.id === null) return { catalog, item: null };
    const { data: row, error } = await sb
      .from("pantry_items")
      .select("id, display_name, storage_location, expiration_date")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(PANTRY_LOAD_ERROR);
    return {
      catalog,
      item: row
        ? { id: row.id, displayName: row.display_name, storageLocation: row.storage_location, expirationDate: row.expiration_date }
        : null,
    };
  });

const itemSchema = z.object({
  id: z.number().int().positive().nullable(),
  requestId: z.string().uuid().nullable(),
  displayName: z.string().max(300),
  storageLocation: z.string().max(20),
  expirationDate: z.string().max(10).nullable(),
  useSuggestion: z.string().max(100).nullable(),
  keepAsTyped: z.boolean(),
  confirmDuplicate: z.string().max(100).nullable(),
});

export type SaveItemResult =
  | { ok: true; message: string }
  | { ok: false; displayName: string; nameError?: string; formError?: string; suggestion?: string; typedName?: string; duplicate?: string };

export const saveItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => itemSchema.parse(d))
  .handler(async ({ data, context }): Promise<SaveItemResult> => {
    const sb = context.supabase;
    // "Use suggestion" swaps the typed name for the suggested catalog name.
    let name = (data.useSuggestion ?? data.displayName).split(/\s+/).filter(Boolean).join(" ");
    if (!name) return { ok: false, displayName: "", nameError: "Ingredient name is required." };
    if (name.length > 100) return { ok: false, displayName: name, nameError: "Ensure this value has at most 100 characters." };
    const location = LOCATIONS.some((l) => l.value === data.storageLocation) ? data.storageLocation : "pantry";
    const date = data.expirationDate && /^\d{4}-\d{2}-\d{2}$/.test(data.expirationDate) && !Number.isNaN(Date.parse(data.expirationDate)) ? data.expirationDate : null;
    if (data.expirationDate && !date) return { ok: false, displayName: name, formError: "Enter a valid date." };

    try {
      // Differs from a catalog name only by plural or spacing: use the catalog name.
      const label = await standardLabel(name);
      if (label && name.toLowerCase() !== label) name = label;
      const key = keyOf(name);

      const { data: mine, error: mineError } = await sb.from("pantry_items").select("id, display_name, storage_location, request_id");
      if (mineError) throw new DataError(mineError.message);
      const items = mine ?? [];
      const current = data.id === null ? null : (items.find((item) => item.id === data.id) ?? null);
      if (data.id !== null && !current) return { ok: false, displayName: name, formError: SAVE_ERROR };
      // A replay of a completed add returns the already-saved item.
      const replay = data.id === null && data.requestId ? items.find((item) => item.request_id === data.requestId) : undefined;
      if (replay) return { ok: true, message: `${replay.display_name} was already saved.` };

      const unchanged = current !== null && key === keyOf(current.display_name);
      if (!unchanged && data.confirmDuplicate !== name) {
        if (!data.keepAsTyped) {
          const visible = await visibleIngredients(sb);
          const match = suggest(name, curatedNames(visible, await loadCatalog(sb)));
          if (match) return { ok: false, displayName: name, nameError: `Did you mean "${match}"?`, suggestion: match, typedName: name };
        }
        const twin = items.find((item) => item.id !== data.id && keyOf(item.display_name) === key);
        if (twin) {
          const place = LOCATIONS.find((l) => l.value === twin.storage_location)?.label.toLowerCase() ?? "pantry";
          return { ok: false, displayName: name, nameError: `"${twin.display_name}" is already in your ${place}. Save another entry?`, duplicate: name };
        }
      }

      const ingredient = await resolveIngredient(name);
      if (current) {
        const { error } = await sb
          .from("pantry_items")
          .update({ display_name: name, storage_location: location, expiration_date: date, ingredient_id: ingredient.id })
          .eq("id", current.id);
        if (error) throw new DataError(error.message);
        return { ok: true, message: "Ingredient updated." };
      }
      const { error } = await sb.from("pantry_items").insert({
        user_id: context.userId,
        ingredient_id: ingredient.id,
        display_name: name,
        storage_location: location,
        expiration_date: date,
        request_id: data.requestId,
      });
      if (error) {
        // A concurrent Confirm with the same ID won the race: its row is the saved item.
        if (error.code === "23505" && data.requestId) return { ok: true, message: `${name} was already saved.` };
        throw new DataError(error.message);
      }
      return { ok: true, message: `${name} saved to your pantry.` };
    } catch (error) {
      console.warn("pantry save failed", error);
      return { ok: false, displayName: name, formError: SAVE_ERROR };
    }
  });

export const removeItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.number().int().positive() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("pantry_items").delete().eq("id", data.id);
    if (error) {
      console.warn("pantry remove failed", error.message);
      return { ok: false as const, error: REMOVE_ERROR };
    }
    return { ok: true as const, message: "Ingredient removed." };
  });

// --- preferences and consent ---------------------------------------------------

export const getPreferences = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase;
    const [excluded, visible, username] = await Promise.all([exclusionNames(sb), visibleIngredients(sb), getUsername(sb)]);
    const consents = [];
    for (const purpose of PURPOSES) {
      consents.push({ purpose: purpose.value, label: purpose.label, active: await consentActive(sb, purpose.value) });
    }
    return { exclusions: excluded.join(", "), catalog: catalogNames(visible), consents, username: username ?? "" };
  });

export const savePreferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ exclusions: z.string().max(10_000) }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const parts = [...new Set(data.exclusions.split(",").map((s) => s.split(/\s+/).filter(Boolean).join(" ")).filter(Boolean))];
    if (parts.length > MAX_EXCLUSIONS || parts.some((part) => part.length > 100)) {
      return { ok: false as const, error: `Use up to ${MAX_EXCLUSIONS} ingredient names, each 100 characters or fewer.` };
    }
    try {
      const wanted = new Set<number>();
      for (const name of parts) wanted.add((await resolveIngredient(name)).id);
      const ids = [...wanted];
      const remove = sb.from("ingredient_exclusions").delete().eq("user_id", context.userId);
      const { error: removeError } = ids.length ? await remove.not("ingredient_id", "in", `(${ids.join(",")})`) : await remove;
      if (removeError) throw new DataError(removeError.message);
      if (ids.length) {
        const { error } = await sb
          .from("ingredient_exclusions")
          .upsert(ids.map((id) => ({ user_id: context.userId, ingredient_id: id })), { onConflict: "user_id,ingredient_id", ignoreDuplicates: true });
        if (error) throw new DataError(error.message);
      }
    } catch (error) {
      console.warn("exclusions save failed", error);
      return { ok: false as const, error: "Could not save your preferences. Try again." };
    }
    return { ok: true as const, message: "Preferences saved." };
  });

export const getConsent = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ purpose: purposeSchema }).parse(d))
  .handler(async ({ data, context }) => ({ active: await consentActive(context.supabase, data.purpose) }));

export const allowConsent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ purpose: purposeSchema, provider: z.string().max(20) }).parse(d))
  .handler(async ({ data, context }) => {
    // Permission is recorded for the provider the person was shown.
    if (data.provider !== AI_PROVIDER) return { ok: false as const };
    await grantConsent(context.supabase, context.userId, data.purpose);
    return { ok: true as const, message: "Thanks. You can withdraw this permission any time in Preferences." };
  });

export const removeConsent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ purpose: purposeSchema }).parse(d))
  .handler(async ({ data, context }) => {
    await withdrawConsent(context.supabase, data.purpose);
    return { ok: true as const, message: "Permission withdrawn. Nothing more will be sent for this feature." };
  });

// --- AI recipe generation (SD-01) ------------------------------------------------

export interface GenerateResult {
  kind: "ok" | "input" | "rejected" | "unavailable" | "pantry" | "consent";
  error: string;
  recipe: ValidRecipe | null;
  fallback: Match[];
  empty: boolean;
  mode: Mode;
  time: string;
}

export const generateRecipe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ mode: modeSchema, time: z.string().max(20) }).parse(d))
  .handler(async ({ data, context }): Promise<GenerateResult> => {
    const sb = context.supabase;
    const mode = parseMode(data.mode);
    const allowExtra = mode === MODE_EXTRA;
    const base = { recipe: null, fallback: [], empty: false, mode, time: data.time.trim() };
    const done = (kind: GenerateResult["kind"], error: string, extra: Partial<GenerateResult> = {}): GenerateResult => ({ ...base, kind, error, ...extra });

    if (!(await consentActive(sb, "recipe_generation"))) return done("consent", "");
    // Read ingredients and exclusions (one retry on the read).
    let items: PantryItemDto[];
    try {
      items = await loadPantry(sb);
    } catch {
      return done("pantry", PANTRY_LOAD_ERROR);
    }
    // Pantry not empty, valid time limit. Nothing is sent otherwise.
    const { minutes, error: timeError } = parseTimeLimit(data.time);
    if (timeError) return done("input", timeError);
    if (!items.length) return done("input", EMPTY_PANTRY, { empty: true });
    let excludedNames: string[];
    let blocked: Set<number>;
    try {
      excludedNames = await exclusionNames(sb);
      blocked = blockedIngredientIds(exclusionTerms(excludedNames), await visibleIngredients(sb));
    } catch (error) {
      console.warn("exclusions read failed", error);
      return done("input", EXCLUSIONS_ERROR);
    }
    const terms = exclusionTerms(excludedNames);
    const usable = items.filter((item) => !blocked.has(item.ingredientId));
    const names = [...new Set(usable.map((item) => item.ingredientName))];
    const soon = [...new Set(usable.filter((item) => item.useSoon).map((item) => item.ingredientName))];
    if (!names.length) return done("rejected", RECIPE_REJECTED);

    // One provider call, no automatic retry.
    let proposal: Record<string, unknown>;
    try {
      proposal = await requestRecipe(names, minutes, soon, allowExtra, excludedNames);
    } catch (error) {
      if (!(error instanceof AIUnavailable)) throw error;
      // Offer controlled-source recommendations instead.
      let fallback: Match[] = [];
      try {
        fallback = recommend(items, blocked, await loadCatalog(sb), minutes, mode);
      } catch {
        fallback = [];
      }
      return done("unavailable", RECIPE_UNAVAILABLE, { fallback });
    }
    // Validate before display.
    let recipe: ValidRecipe;
    try {
      recipe = validateRecipe(proposal, names, terms, { maxMinutes: minutes, allowExtra });
    } catch (error) {
      if (!(error instanceof RecipeRejected)) throw error;
      console.info("AI recipe rejected:", error.message);
      return done("rejected", RECIPE_REJECTED);
    }
    await rememberRecipes(sb, context.userId, [recipe]);
    return done("ok", "", { recipe });
  });

// --- recipe chat ---------------------------------------------------------------

const CHEF_MAX_MESSAGES = 20;

export interface ChefPrefs {
  mode: Mode;
  source: Source;
  usePantry: boolean;
  time: string;
}
export interface ChefState {
  provider: string;
  messages: ChatMessage[];
  ingredients: string[];
  prefs: ChefPrefs;
}

const DEFAULT_PREFS: ChefPrefs = { mode: MODE_HAVE, source: SOURCE_CREATE, usePantry: true, time: "" };

function readState(raw: unknown): ChefState {
  const state = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Partial<ChefState>) : {};
  if (state.provider !== AI_PROVIDER) return { provider: AI_PROVIDER, messages: [], ingredients: [], prefs: DEFAULT_PREFS };
  return {
    provider: AI_PROVIDER,
    messages: Array.isArray(state.messages) ? state.messages : [],
    ingredients: Array.isArray(state.ingredients) ? state.ingredients.filter((n): n is string => typeof n === "string") : [],
    prefs: { ...DEFAULT_PREFS, ...(state.prefs ?? {}) },
  };
}

async function loadChef(sb: Parameters<typeof loadPantry>[0]): Promise<ChefState> {
  const { data, error } = await sb.from("chef_chats").select("state").maybeSingle();
  if (error) throw new DataError(error.message);
  return readState(data?.state);
}

async function saveChef(sb: Parameters<typeof loadPantry>[0], userId: string, state: ChefState): Promise<ChefState> {
  const trimmed: ChefState = { ...state, messages: state.messages.slice(-CHEF_MAX_MESSAGES), ingredients: state.ingredients.slice(0, 40) };
  const { error } = await sb
    .from("chef_chats")
    .upsert({ user_id: userId, state: JSON.parse(JSON.stringify(trimmed)), updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw new DataError(error.message);
  return trimmed;
}

function settingLabel(prefs: ChefPrefs): string {
  const parts = [MODES.find((m) => m.value === prefs.mode)?.label ?? "", SOURCES.find((s) => s.value === prefs.source)?.label ?? ""];
  if (prefs.time) parts.push(`≤ ${prefs.time} min`);
  if (!prefs.usePantry) parts.push("pantry not included");
  return parts.filter(Boolean).join(" · ");
}

export const getChef = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase;
    if (!(await consentActive(sb, "recipe_generation"))) return { consent: false as const };
    return { consent: true as const, state: await loadChef(sb), excluded: await exclusionNames(sb) };
  });

const chefSchema = z.object({
  message: z.string().max(5000),
  mode: modeSchema,
  source: z.string().max(20),
  usePantry: z.boolean(),
  time: z.string().max(20),
});

export type ChefSendResult =
  | { ok: true; state: ChefState }
  | { ok: false; consent: boolean; messageError?: string; timeError?: string };

export const sendChef = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => chefSchema.parse(d))
  .handler(async ({ data, context }): Promise<ChefSendResult> => {
    const sb = context.supabase;
    if (!(await consentActive(sb, "recipe_generation"))) return { ok: false, consent: false };
    const message = data.message.trim();
    const { minutes, error: timeError } = parseTimeLimit(data.time);
    const messageError = !message
      ? 'Type a message, like "I have eggs, rice and spinach".'
      : message.length > MAX_MESSAGE_CHARS
        ? `Keep messages under ${MAX_MESSAGE_CHARS} characters.`
        : "";
    if (messageError || timeError) {
      return { ok: false, consent: true, ...(messageError ? { messageError } : {}), ...(timeError ? { timeError } : {}) };
    }
    const mode = parseMode(data.mode);
    const source: Source = data.source === SOURCE_ONLINE ? SOURCE_ONLINE : SOURCE_CREATE;
    const state = await loadChef(sb);
    const prefs: ChefPrefs = { mode, source, usePantry: data.usePantry, time: minutes === null ? "" : String(minutes) };
    state.prefs = prefs;
    const history = [...state.messages];
    state.messages.push({ role: "user", text: message, meta: settingLabel(prefs) });

    let items: PantryItemDto[] = [];
    let excludedNames: string[];
    let blocked: Set<number>;
    try {
      if (data.usePantry) items = await loadPantry(sb);
      excludedNames = await exclusionNames(sb);
      blocked = blockedIngredientIds(exclusionTerms(excludedNames), await visibleIngredients(sb));
    } catch {
      state.messages.push({ role: "assistant", text: PANTRY_LOAD_ERROR, error: true });
      return { ok: true, state: await saveChef(sb, context.userId, state) };
    }
    const usable = items.filter((item) => !blocked.has(item.ingredientId));
    try {
      const reply = await ask({
        message,
        history,
        chatIngredients: state.ingredients,
        pantryNames: [...new Set(usable.map((i) => i.ingredientName))],
        useSoon: [...new Set(usable.filter((i) => i.useSoon).map((i) => i.ingredientName))],
        excludedNames,
        mode,
        source,
        maxMinutes: minutes,
      });
      await rememberRecipes(sb, context.userId, reply.recipes);
      for (const name of reply.detected) if (!state.ingredients.includes(name)) state.ingredients.push(name);
      state.messages.push({ role: "assistant", text: reply.text, recipes: reply.recipes });
    } catch (error) {
      if (!(error instanceof AIUnavailable)) throw error;
      let fallback: Match[] = [];
      try {
        if (items.length) fallback = recommend(items, blocked, await loadCatalog(sb), minutes, mode);
      } catch {
        fallback = [];
      }
      state.messages.push({
        role: "assistant",
        text: RECIPE_UNAVAILABLE,
        error: true,
        fallback: fallback.slice(0, 3).map((m) => ({ title: m.recipe.title, minutes: m.recipe.minutes, missing: m.missing })),
      });
    }
    return { ok: true, state: await saveChef(sb, context.userId, state) };
  });

export const clearChef = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const state = await loadChef(context.supabase);
    return saveChef(context.supabase, context.userId, { ...state, messages: [], ingredients: [] });
  });

export const removeChefIngredient = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ name: z.string().max(100) }).parse(d))
  .handler(async ({ data, context }) => {
    const state = await loadChef(context.supabase);
    return saveChef(context.supabase, context.userId, { ...state, ingredients: state.ingredients.filter((n) => n !== data.name) });
  });

// --- AI food-item scan ---------------------------------------------------------

export type ScanResult = { ok: true; name: string } | { ok: false; consent: boolean; photoError?: string; error?: string };

export const scanPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => {
    if (!(d instanceof FormData)) throw new Error("Choose a photo to scan.");
    const photo = d.get("photo");
    return { photo: photo instanceof File ? photo : null };
  })
  .handler(async ({ data, context }): Promise<ScanResult> => {
    if (!(await consentActive(context.supabase, "image_processing"))) return { ok: false, consent: false };
    try {
      if (!data.photo) throw new InvalidImage("Choose a photo to scan.");
      if (data.photo.size > SCAN_MAX_BYTES) {
        throw new InvalidImage(`That photo is too large. Use one under ${(SCAN_MAX_BYTES / 1_000_000).toFixed(1)} MB.`);
      }
      const bytes = new Uint8Array(await data.photo.arrayBuffer());
      const mediaType = checkImage(bytes, SCAN_MAX_BYTES);
      // Nothing is saved yet: the person edits and confirms the suggestion. The photo is not kept.
      return { ok: true, name: await recognizeFood(bytes, mediaType) };
    } catch (error) {
      if (error instanceof InvalidImage) return { ok: false, consent: true, photoError: error.message };
      if (error instanceof NotRecognized) return { ok: false, consent: true, error: SCAN_NOT_RECOGNIZED };
      if (error instanceof AIUnavailable) return { ok: false, consent: true, error: SCAN_UNAVAILABLE };
      throw error;
    }
  });

// --- recipe box ----------------------------------------------------------------

export interface SavedCard {
  title: string;
  est_cook_minutes: number;
  effort_level: string | null;
  ingredients: string[];
  steps: string[];
  source_url: string;
}

function toCard(raw: unknown): SavedCard {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const url = r["source_url"];
  return {
    title: typeof r["title"] === "string" ? r["title"] : "Recipe",
    est_cook_minutes: typeof r["est_cook_minutes"] === "number" ? r["est_cook_minutes"] : 0,
    effort_level: typeof r["effort_level"] === "string" ? r["effort_level"] : null,
    ingredients: list(r["ingredients"]),
    steps: list(r["steps"]),
    source_url: typeof url === "string" && /^https?:\/\//.test(url) ? url : "",
  };
}

export const getRecipeBox = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = context.supabase;
    const [username, history, deliveries] = await Promise.all([
      getUsername(sb),
      sb.from("saved_recipes").select("id, data").order("id", { ascending: false }),
      sb.from("recipe_deliveries").select("id, sender_id, sender_username, recipient_username, data, created_at").order("id", { ascending: false }),
    ]);
    if (history.error || deliveries.error) throw new Error("We couldn't load your recipe box. Try again.");
    const rows = deliveries.data ?? [];
    const card = (row: (typeof rows)[number]) => ({ id: row.id, from: row.sender_username, to: row.recipient_username, createdAt: row.created_at, recipe: toCard(row.data) });
    return {
      username: username ?? "",
      history: (history.data ?? []).map((row) => ({ id: row.id, recipe: toCard(row.data) })),
      inbox: rows.filter((row) => row.sender_id !== context.userId).map(card),
      sent: rows.filter((row) => row.sender_id === context.userId).map(card),
    };
  });

export const shareRecipe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.number().int().positive(), recipient: z.string().max(150) }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const name = data.recipient.trim();
    const notFound = { ok: false as const, message: "Enter the exact username of another PantryPal user." };
    // Only the sender's own saved recipes can be sent (row rules apply to this read).
    const { data: recipe } = await sb.from("saved_recipes").select("id, data").eq("id", data.id).maybeSingle();
    const sender = await getUsername(sb);
    if (!recipe || !sender) return { ok: false as const, message: "That recipe is no longer in your recipe box." };
    if (!name) return notFound;
    const db = await adminClient();
    const { data: recipient } = await db.from("profiles").select("user_id, username").eq("username", name).neq("user_id", context.userId).maybeSingle();
    if (!recipient) return notFound;
    // The recipient keeps this copy even after the sender's rolling history is pruned.
    const { error } = await db.from("recipe_deliveries").insert({
      sender_id: context.userId,
      recipient_id: recipient.user_id,
      sender_username: sender,
      recipient_username: recipient.username,
      original_recipe_id: recipe.id,
      data: recipe.data,
    });
    if (error && error.code !== "23505") {
      console.error("recipe send failed", error.message);
      return { ok: false as const, message: "Could not send the recipe. Try again." };
    }
    return { ok: true as const, message: error ? `${name} already has this recipe.` : `Recipe sent to ${name}.` };
  });
