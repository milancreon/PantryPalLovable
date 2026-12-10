import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";

import { Generating } from "@/components/pantry/Generating";
import { RecipeMatch } from "@/components/pantry/RecipeCards";
import { AI_RECIPE_KEY, useGenerate } from "@/hooks/use-generate";
import { pageHead } from "@/lib/head";
import type { GenerateResult } from "@/lib/pantry.functions";
import { capFirst } from "@/lib/rules";

export const Route = createFileRoute("/_authenticated/recipes/generate")({
  head: () =>
    pageHead(
      "Generated recipe",
      "An AI recipe from your saved ingredients, checked against your pantry and filters.",
    ),
  component: AiRecipe,
});

function AiRecipe() {
  // The result is placed here by the Generate button; opening this page directly shows the prompt below.
  const { data: result } = useQuery<GenerateResult | null>({
    queryKey: AI_RECIPE_KEY,
    queryFn: () => null,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const generate = useGenerate();

  if (!result) {
    return (
      <section className="form-card card wide">
        <Link className="back" to="/pantry" hash="ai">
          ← Back to meals
        </Link>
        <p className="eyebrow">AI RECIPE</p>
        <h1>Generate a recipe</h1>
        <p className="muted">Ask AI for a new idea from your saved ingredients.</p>
        <div className="actions">
          <button
            className="button primary"
            type="button"
            disabled={generate.busy}
            onClick={() => generate.start("have", "")}
          >
            Generate
          </button>
          <Link className="button secondary" to="/chef">
            Open recipe chat
          </Link>
        </div>
        {generate.busy ? <Generating onCancel={generate.cancel} /> : null}
      </section>
    );
  }

  const { kind, recipe } = result;
  return (
    <section className="form-card card wide">
      <Link className="back" to="/pantry" hash="ai">
        ← Back to meals
      </Link>
      {kind === "ok" && recipe ? (
        <>
          <p className="eyebrow">AI-GENERATED RECIPE</p>
          <h1>{recipe.title}</h1>
          <Link to="/recipe-box">View or share in recipe box</Link>
          <p className="item-meta">
            {recipe.est_cook_minutes} min
            {recipe.effort_level ? ` · ${capFirst(recipe.effort_level)} effort` : ""}
            {recipe.cleanup_level ? ` · ${capFirst(recipe.cleanup_level)} cleanup` : ""}
          </p>
          <span className="recipe-tag ai-tag">
            AI-generated ·{" "}
            {result.mode === "extra"
              ? "checked against your exclusions"
              : "checked against your pantry"}
          </span>
          <h2 className="subhead">Ingredients</h2>
          <p className="ingredient-line">
            {recipe.have.map((name) => (
              <span key={name}>{name}</span>
            ))}
            {recipe.extra.map((name) => (
              <span key={name} className="missing-buy">
                {name}
              </span>
            ))}
          </p>
          {recipe.extra.length ? (
            <p className="item-meta">
              To buy: <strong>{recipe.extra.join(", ")}</strong>
            </p>
          ) : null}
          <h2 className="subhead">Preparation</h2>
          <ol className="steps">
            {recipe.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          <p className="footnote">
            AI recipes are not reviewed by the team. Use your judgement, cook food through, and
            check labels for allergens.
          </p>
        </>
      ) : (
        <>
          <p className="eyebrow">AI RECIPE</p>
          <h1>
            {kind === "unavailable"
              ? "AI is unavailable"
              : kind === "rejected"
                ? "No matching recipe"
                : "Can't generate yet"}
          </h1>
          <p className="errors" role="alert">
            {result.error}
          </p>
          {result.empty ? (
            <p>
              <Link className="button secondary" to="/items/add">
                Add pantry items
              </Link>
            </p>
          ) : null}
        </>
      )}

      {kind !== "input" ? (
        <div className="actions">
          <button
            className={`button ${kind === "ok" ? "secondary" : "primary"}`}
            type="button"
            disabled={generate.busy}
            onClick={() => generate.start(result.mode, result.time)}
          >
            {kind === "ok" ? "Generate another" : "Try again"}
          </button>
          <Link className="button secondary" to="/chef">
            Open recipe chat
          </Link>
        </div>
      ) : null}

      {kind === "unavailable" ? (
        <>
          <h2 className="subhead">Curated recipes you can make instead</h2>
          {result.fallback.length ? (
            result.fallback.map((match) => <RecipeMatch key={match.recipe.id} match={match} />)
          ) : (
            <p className="muted">No curated recipes match your pantry and filters right now.</p>
          )}
        </>
      ) : null}
      {generate.busy ? <Generating onCancel={generate.cancel} /> : null}
    </section>
  );
}
