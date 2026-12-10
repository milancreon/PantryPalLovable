import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";

import { LoadError, Loading } from "@/components/pantry/Shell";
import { lovable } from "@/integrations/lovable-client";
import { flash } from "@/lib/flash";
import { pageHead } from "@/lib/head";
import { getPreferences, removeConsent, savePreferences } from "@/lib/pantry.functions";
import { AI_PROVIDER_LABEL } from "@/lib/rules";

export const Route = createFileRoute("/_authenticated/preferences")({
  head: () => pageHead("Preferences", "Ingredients to leave out, AI permissions and your account."),
  component: Preferences,
});

type Prefs = Awaited<ReturnType<typeof getPreferences>>;

function Preferences() {
  const fetchPrefs = useServerFn(getPreferences);
  const prefs = useQuery({ queryKey: ["preferences"], queryFn: () => fetchPrefs() });
  if (prefs.isPending) return <Loading />;
  if (prefs.isError) return <LoadError message="We couldn't load your preferences. Try again." onRetry={() => void prefs.refetch()} />;
  return <PreferencesForm prefs={prefs.data} />;
}

function PreferencesForm({ prefs }: { prefs: Prefs }) {
  const save = useServerFn(savePreferences);
  const withdraw = useServerFn(removeConsent);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [exclusions, setExclusions] = useState(prefs.exclusions);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    save({ data: { exclusions } })
      .then(async (result) => {
        if (!result.ok) {
          setError(result.error);
          return;
        }
        flash(result.message);
        await queryClient.invalidateQueries();
        await navigate({ to: "/pantry", hash: "recipes" });
      })
      .catch(() => setError("Could not save your preferences. Try again."))
      .finally(() => setBusy(false));
  };

  return (
    <section className="form-card card">
      <Link className="back" to="/pantry" hash="recipes">
        ← Back to meals
      </Link>
      <p className="eyebrow">MAKE IT YOURS</p>
      <h1>Food preferences</h1>
      <p className="muted">
        Optional. Recipes that need an excluded ingredient are hidden. Exclusions match catalog names and cannot guarantee allergy
        safety.
      </p>
      <form onSubmit={submit}>
        <div className="form-field">
          <label htmlFor="exclusions">Ingredients to leave out</label>
          <input
            id="exclusions"
            value={exclusions}
            onChange={(event) => setExclusions(event.target.value)}
            placeholder="e.g. onions, milk"
            list="ingredient-catalog"
          />
          <div className="help">Separate ingredients with commas. Leave empty to clear.</div>
          {error ? (
            <div className="errors" role="alert">
              {error}
            </div>
          ) : null}
        </div>
        <div className="actions">
          <button className="button primary" type="submit" disabled={busy}>
            Save preferences
          </button>
          <Link className="button secondary" to="/pantry" hash="recipes">
            Cancel
          </Link>
        </div>
      </form>
      <datalist id="ingredient-catalog">
        {prefs.catalog.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      <hr />
      <h2 id="ai-permissions">AI permissions</h2>
      <p className="muted">AI features send data to {AI_PROVIDER_LABEL} only while you allow it.</p>
      {prefs.consents.map((consent) => (
        <div className="consent-row" key={consent.purpose}>
          <div>
            <strong>{consent.label}</strong>
            <p className="item-meta">{consent.active ? "Allowed" : "Not allowed"}</p>
          </div>
          {consent.active ? (
            <button
              className="button secondary compact"
              type="button"
              onClick={() =>
                void withdraw({ data: { purpose: consent.purpose } }).then(async (result) => {
                  flash(result.message, false, true);
                  await queryClient.invalidateQueries();
                })
              }
            >
              Withdraw
            </button>
          ) : (
            <Link className="button secondary compact" to="/consent/$purpose" params={{ purpose: consent.purpose }} search={{ next: "/preferences" }}>
              Allow
            </Link>
          )}
        </div>
      ))}

      <hr />
      <h2>Team account</h2>
      <p>
        Signed in as <strong>{prefs.username}</strong>. Teammates can send recipes to this username.
      </p>
      <div className="actions">
        <Link className="button secondary" to="/team/invite">
          Invite a teammate
        </Link>
        <button
          className="button secondary"
          type="button"
          onClick={() => {
            const { error: accountError } = lovable.auth.openAccount({ locale: "en" });
            if (accountError) flash(accountError.message || "The account page could not be opened.", true, true);
          }}
        >
          Manage account
        </button>
      </div>
      <hr />
      <p className="muted">You can also remove your account and saved pantry data.</p>
      <p>
        <Link to="/account/delete">Delete my account</Link>
      </p>
    </section>
  );
}
