import { describe, expect, it } from "vitest";

import { isExcluded, ingredientKey, keyOf, suggest } from "@/lib/matching";
import { recommend, blockedIngredientIds, type CatalogRecipe, type PantryEntry } from "@/lib/recipes";
import { dateLabel, daysLeft, isUseSoon, parseTimeLimit } from "@/lib/rules";
import { RecipeRejected, validateRecipe } from "@/lib/validate";

const ING: Record<string, number> = { eggs: 1, rice: 2, spinach: 3, "soy sauce": 4, tomatoes: 5, "black beans": 6, cheese: 7, onions: 8 };
const recipe = (id: number, title: string, minutes: number, required: string[], optional: string[] = []): CatalogRecipe => ({
  id, title, minutes, effort: "low", cleanup: "minimal", steps: ["Cook."],
  lines: [
    ...required.map((name) => ({ ingredientId: ING[name] ?? 99, name, isRequired: true })),
    ...optional.map((name) => ({ ingredientId: ING[name] ?? 99, name, isRequired: false })),
  ],
});
const CATALOG = [
  recipe(1, "Spinach egg rice bowl", 15, ["eggs", "rice", "spinach"], ["soy sauce"]),
  recipe(2, "Black bean rice bowl", 15, ["black beans", "rice", "tomatoes"], ["cheese"]),
  recipe(3, "Tomato & egg skillet", 20, ["eggs", "tomatoes", "spinach"], ["onions"]),
];
const pantry = (...names: string[]): PantryEntry[] => names.map((n) => ({ ingredientId: ING[n] ?? 99, ingredientName: n, useSoon: false }));

describe("ingredient names", () => {
  it("links singular and plural forms regardless of case and spacing", () => {
    expect(keyOf(" EGG ")).toBe(keyOf("eggs"));
    expect(keyOf("tomato")).toBe(keyOf("tomatoes"));
    expect(keyOf("berry")).toBe(keyOf("berries"));
    expect(keyOf("Black   Beans")).toBe(keyOf("black bean"));
  });

  it('asks "Did you mean spinach?" for a likely typo, and not for a known name', () => {
    expect(suggest("spinch", ["spinach", "rice", "eggs"])).toBe("spinach");
    expect(suggest("Eggs", ["spinach", "rice", "eggs"])).toBeNull();
    expect(suggest("dragonfruit", ["spinach", "rice", "eggs"])).toBeNull();
  });
});

describe("exclusions", () => {
  it("match whole words and plurals", () => {
    expect(isExcluded("nuts", [ingredientKey("nut")])).toBe(true);
    expect(isExcluded("nutmeg", [ingredientKey("nut")])).toBe(false);
    expect(isExcluded("bell peppers", [ingredientKey("pepper")])).toBe(true);
    expect(isExcluded("eggplant", [ingredientKey("egg")])).toBe(false);
  });

  it("hide a curated recipe when a required ingredient is excluded", () => {
    const blocked = blockedIngredientIds([ingredientKey("egg")], Object.entries(ING).map(([name, id]) => ({ id, name })));
    const titles = recommend(pantry("eggs", "rice", "spinach", "black beans", "tomatoes"), blocked, CATALOG).map((m) => m.recipe.title);
    expect(titles).toEqual(["Black bean rice bowl"]);
  });
});

describe("curated matches", () => {
  it('"Only what I have" needs every required ingredient', () => {
    const titles = recommend(pantry("eggs", "rice", "spinach"), new Set(), CATALOG).map((m) => m.recipe.title);
    expect(titles).toEqual(["Spinach egg rice bowl"]);
  });

  it('"Allow extra ingredients" allows up to three missing, fewest missing first', () => {
    const matches = recommend(pantry("eggs", "rice", "spinach"), new Set(), CATALOG, null, "extra");
    expect(matches.map((m) => m.recipe.title)).toEqual(["Spinach egg rice bowl", "Tomato & egg skillet", "Black bean rice bowl"]);
    expect(matches[1]?.missing).toEqual(["tomatoes"]);
  });

  it("respects the time limit and ranks use-soon matches first", () => {
    expect(recommend(pantry("eggs", "rice", "spinach"), new Set(), CATALOG, 10)).toEqual([]);
    const items = pantry("eggs", "rice", "spinach", "tomatoes");
    const tomatoes = items[3];
    if (tomatoes) tomatoes.useSoon = true;
    expect(recommend(items, new Set(), CATALOG)[0]?.recipe.title).toBe("Tomato & egg skillet");
  });
});

describe("time limit and dates", () => {
  it("accepts 1 to 120 whole minutes or empty", () => {
    expect(parseTimeLimit("")).toEqual({ minutes: null, error: "" });
    expect(parseTimeLimit("1").minutes).toBe(1);
    expect(parseTimeLimit("120").minutes).toBe(120);
    expect(parseTimeLimit("0").error).not.toBe("");
    expect(parseTimeLimit("121").error).not.toBe("");
    expect(parseTimeLimit("12.5").error).not.toBe("");
  });

  it('labels "use soon" from today through three days ahead', () => {
    const today = "2026-12-10";
    expect(isUseSoon(daysLeft("2026-12-10", today))).toBe(true);
    expect(isUseSoon(daysLeft("2026-12-13", today))).toBe(true);
    expect(isUseSoon(daysLeft("2026-12-14", today))).toBe(false);
    expect(dateLabel(daysLeft("2026-12-09", today))).toBe("Entered date has passed");
    expect(dateLabel(daysLeft(null, today))).toBe("No date entered");
  });
});

describe("AI recipe checks", () => {
  const proposal = { title: "Egg rice", est_cook_minutes: 15, effort_level: "low", cleanup_level: "minimal", ingredients: ["Eggs", "rice", "garlic"], instructions: ["Cook."] };

  it("rejects ingredients you do not have in pantry-only mode", () => {
    expect(() => validateRecipe(proposal, ["egg", "rice"], [])).toThrow(RecipeRejected);
  });

  it("lists extras to buy when extras are allowed, up to five", () => {
    const ok = validateRecipe(proposal, ["egg", "rice"], [], { allowExtra: true });
    expect(ok.have).toEqual(["eggs", "rice"]);
    expect(ok.extra).toEqual(["garlic"]);
    const many = { ...proposal, ingredients: ["eggs", "a", "b", "c", "d", "e", "f"] };
    expect(() => validateRecipe(many, ["eggs"], [], { allowExtra: true })).toThrow(RecipeRejected);
  });

  it("rejects excluded ingredients and recipes over the time limit", () => {
    expect(() => validateRecipe(proposal, ["eggs", "rice", "garlic"], [ingredientKey("garlic")])).toThrow(RecipeRejected);
    expect(() => validateRecipe(proposal, ["eggs", "rice", "garlic"], [], { maxMinutes: 10 })).toThrow(RecipeRejected);
  });

  it("assumes water, salt, pepper and cooking oil in recipe chat", () => {
    const withStaples = { ...proposal, ingredients: ["eggs", "salt", "cooking oil"] };
    expect(validateRecipe(withStaples, ["eggs"], [], { allowStaples: true }).extra).toEqual([]);
  });
});
