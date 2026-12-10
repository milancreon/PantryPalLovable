import { ChefHat, Clock, Sparkles } from "lucide-react";

import type { SavedCard } from "@/lib/pantry.functions";
import type { Match } from "@/lib/recipes";
import { CLEANUP_LABELS, EFFORT_LABELS, capFirst } from "@/lib/rules";

export function RecipeMatch({ match }: { match: Match }) {
  const { recipe, cooking } = match;
  const needed = match.required.length;
  const have = needed - match.missing.length;
  return (
    <article className="recipe">
      <div className="recipe-header">
        <div>
          <h3>{recipe.title}</h3>
          <p className="recipe-facts">
            <span>
              <Clock size={15} aria-hidden="true" /> {recipe.minutes} min
            </span>
            {recipe.effort ? (
              <span>
                <ChefHat size={15} aria-hidden="true" />{" "}
                {EFFORT_LABELS[recipe.effort] ?? recipe.effort}
              </span>
            ) : null}
            {recipe.cleanup ? (
              <span>
                <Sparkles size={15} aria-hidden="true" />{" "}
                {CLEANUP_LABELS[recipe.cleanup] ?? recipe.cleanup}
              </span>
            ) : null}
          </p>
        </div>
        {match.missing.length ? (
          <span className="recipe-tag muted-tag">Need {match.missing.length} more</span>
        ) : match.usesSoon.length ? (
          <span className="recipe-tag soon-tag">Uses {match.usesSoon.join(", ")}</span>
        ) : (
          <span className="recipe-tag">Pantry match</span>
        )}
      </div>
      {needed ? (
        <div className="have">
          <div className="have-label">
            <span>
              You have {have} of {needed}
            </span>
          </div>
          <div className={`have-bar${have < needed ? " partial" : ""}`} aria-hidden="true">
            <span style={{ width: `${Math.round((have / needed) * 100)}%` }} />
          </div>
        </div>
      ) : null}
      <p className="ingredient-line">
        {match.required.map((name) => (
          <span key={name} className={match.missing.includes(name) ? "missing" : undefined}>
            {name}
          </span>
        ))}
        {match.optionalHave.map((name) => (
          <span key={name} className="optional">
            + {name}
          </span>
        ))}
      </p>
      {match.missing.length ? (
        <p className="item-meta">
          To buy: <strong>{match.missing.join(", ")}</strong>
        </p>
      ) : null}
      {match.optionalOther.length ? (
        <p className="item-meta">Optional extras: {match.optionalOther.join(", ")}</p>
      ) : null}
      {match.skipped.length ? (
        <p className="item-meta">Leave out: {match.skipped.join(", ")} (excluded)</p>
      ) : null}
      <details>
        <summary>How are we cooking?</summary>
        <div className="cooking-cue">
          <div
            className={`cook-visual ${cooking.visual}`}
            role="img"
            aria-label={`Animated illustration of a pan with a ${cooking.utensil.toLowerCase()} ${cooking.action.toLowerCase()}`}
          >
            <span className="cook-pan">
              <span className="cook-food" />
            </span>
            <span className="cook-utensil" aria-hidden="true">
              🥄
            </span>
            <span className="cook-motion" aria-hidden="true">
              ↻
            </span>
          </div>
          <div>
            <p className="cook-action">{cooking.action}</p>
            <p className="cook-detail">
              <strong>Use:</strong> {cooking.utensil}
            </p>
            <p className="cook-detail">{cooking.cue}</p>
          </div>
        </div>
        <ol>
          {recipe.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </details>
    </article>
  );
}

export function SavedRecipeCard({ recipe }: { recipe: SavedCard }) {
  return (
    <>
      <h3>{recipe.title}</h3>
      <p className="item-meta">
        {recipe.est_cook_minutes} min
        {recipe.effort_level ? ` · ${capFirst(recipe.effort_level)} effort` : ""}
      </p>
      <details>
        <summary>Ingredients and preparation</summary>
        <p>{recipe.ingredients.join(", ")}</p>
        <ol className="steps">
          {recipe.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
        {recipe.source_url ? (
          <a href={recipe.source_url} rel="noopener noreferrer">
            Recipe source
          </a>
        ) : null}
      </details>
    </>
  );
}
