import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";

import { SavedRecipeCard } from "@/components/pantry/RecipeCards";
import { LoadError, Loading } from "@/components/pantry/Shell";
import { flash } from "@/lib/flash";
import { pageHead } from "@/lib/head";
import { getRecipeBox, shareRecipe } from "@/lib/pantry.functions";
import { formatDate } from "@/lib/rules";

export const Route = createFileRoute("/_authenticated/recipe-box")({
  head: () => pageHead("Recipe box", "Your latest AI recipes, and recipes sent to and from teammates."),
  component: RecipeBox,
});

function ShareForm({ recipeId }: { recipeId: number }) {
  const share = useServerFn(shareRecipe);
  const queryClient = useQueryClient();
  const [recipient, setRecipient] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    share({ data: { id: recipeId, recipient } })
      .then(async (result) => {
        flash(result.message, !result.ok, true);
        if (result.ok) setRecipient("");
        await queryClient.invalidateQueries({ queryKey: ["recipe-box"] });
        window.scrollTo({ top: 0 });
      })
      .catch(() => flash("Could not send the recipe. Try again.", true, true))
      .finally(() => setBusy(false));
  };

  return (
    <form className="share-form" onSubmit={submit}>
      <label htmlFor={`recipient-${recipeId}`}>Send to teammate</label>
      <div className="filter-row">
        <input
          id={`recipient-${recipeId}`}
          value={recipient}
          onChange={(event) => setRecipient(event.target.value)}
          placeholder="Teammate username"
          maxLength={150}
          autoCapitalize="none"
          required
        />
        <button className="button primary" type="submit" disabled={busy}>
          Send recipe
        </button>
      </div>
    </form>
  );
}

function RecipeBox() {
  const fetchBox = useServerFn(getRecipeBox);
  const box = useQuery({ queryKey: ["recipe-box"], queryFn: () => fetchBox() });
  if (box.isPending) return <Loading />;
  if (box.isError) return <LoadError message="We couldn't load your recipe box. Try again." onRetry={() => void box.refetch()} />;
  const { username, history, inbox, sent } = box.data;

  return (
    <section className="form-card card wide">
      <h1>Recipe box</h1>
      <p className="muted">
        Teammates can send recipes to <strong>{username}</strong>.
      </p>
      <div className="actions">
        <a className="button secondary" href="#history">
          My recipes
        </a>
        <a className="button secondary" href="#inbox">
          Inbox
        </a>
        <a className="button secondary" href="#sent">
          Sent
        </a>
      </div>
      <h2 id="history">My last five AI recipes</h2>
      {history.length ? (
        history.map((saved) => (
          <article className="recipe" key={saved.id}>
            <SavedRecipeCard recipe={saved.recipe} />
            <ShareForm recipeId={saved.id} />
          </article>
        ))
      ) : (
        <p className="muted">Generate a recipe or ask the recipe assistant for one. Your latest five appear here.</p>
      )}
      <h2 id="inbox">Inbox</h2>
      {inbox.length ? (
        inbox.map((delivery) => (
          <article className="recipe" key={delivery.id}>
            <p className="item-meta">
              From <strong>{delivery.from}</strong> · {formatDate(delivery.createdAt)}
            </p>
            <SavedRecipeCard recipe={delivery.recipe} />
          </article>
        ))
      ) : (
        <p className="muted">Recipes your teammates send will appear here.</p>
      )}
      <h2 id="sent">Sent</h2>
      {sent.length ? (
        sent.map((delivery) => (
          <article className="recipe" key={delivery.id}>
            <p className="item-meta">
              To <strong>{delivery.to}</strong> · {formatDate(delivery.createdAt)}
            </p>
            <SavedRecipeCard recipe={delivery.recipe} />
          </article>
        ))
      ) : (
        <p className="muted">You haven’t sent any recipes yet.</p>
      )}
    </section>
  );
}
