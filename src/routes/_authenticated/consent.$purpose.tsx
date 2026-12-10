import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import type { ConsentNext } from "@/hooks/use-consent";
import { flash } from "@/lib/flash";
import { pageHead } from "@/lib/head";
import { allowConsent, getConsent } from "@/lib/pantry.functions";
import { AI_PROVIDER, AI_PROVIDER_LABEL, type Purpose } from "@/lib/rules";

const NEXT: ConsentNext[] = ["/pantry", "/chef", "/items/scan", "/preferences"];

const COPY: Record<Purpose, { title: string; sends: string; never: string }> = {
  recipe_generation: {
    title: "Generate recipes with AI",
    sends:
      "ingredient names, including exclusions, which ingredients to use soon, your cooking filters, and recent messages when you use recipe chat",
    never: "account profile details, calendar dates or storage locations as separate fields",
  },
  image_processing: {
    title: "Scan food photos with AI",
    sends: "the one photo you choose for each scan",
    never: "account profile details or your pantry list with the photo. PantryPal discards the photo after the scan",
  },
};

const isPurpose = (value: string): value is Purpose => value in COPY;

export const Route = createFileRoute("/_authenticated/consent/$purpose")({
  validateSearch: (search: Record<string, unknown>): { next?: ConsentNext } => {
    const next = NEXT.find((path) => path === search["next"]);
    return next ? { next } : {};
  },
  beforeLoad: ({ params }) => {
    if (!isPurpose(params.purpose)) throw notFound();
  },
  head: () => pageHead("AI permission", "Choose whether PantryPal may send data to its AI provider for this feature."),
  component: Consent,
});

function Consent() {
  const { purpose: raw } = Route.useParams();
  const purpose: Purpose = isPurpose(raw) ? raw : "recipe_generation";
  const next = Route.useSearch().next ?? "/pantry";
  const copy = COPY[purpose];
  const check = useServerFn(getConsent);
  const allow = useServerFn(allowConsent);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const status = useQuery({ queryKey: ["consent", purpose], queryFn: () => check({ data: { purpose } }) });

  const grant = () => {
    setBusy(true);
    allow({ data: { purpose, provider: AI_PROVIDER } })
      .then(async (result) => {
        if (!result.ok) {
          setError("Could not save this permission. Try again.");
          return;
        }
        flash(result.message);
        await queryClient.invalidateQueries();
        await navigate({ to: next });
      })
      .catch(() => setError("Could not save this permission. Try again."))
      .finally(() => setBusy(false));
  };

  return (
    <section className="form-card card">
      <Link className="back" to={next}>
        ← Back
      </Link>
      <p className="eyebrow">BEFORE WE START</p>
      <h1>{copy.title}</h1>
      <p>
        To do this, PantryPal sends {copy.sends} to <strong>{AI_PROVIDER_LABEL}</strong>.
      </p>
      <p className="muted">
        It never sends {copy.never}. You can withdraw this permission any time in Preferences, and you can always add items and
        find curated recipes without AI.
      </p>
      {purpose === "recipe_generation" ? (
        <p>Your five most recent recipes are saved to your account. Sending one to a teammate gives them a copy.</p>
      ) : null}
      {status.data?.active ? <p className="notice-soft">You have already allowed this.</p> : null}
      {error ? (
        <p className="errors" role="alert">
          {error}
        </p>
      ) : null}
      <div className="actions">
        <button className="button primary" type="button" disabled={busy} onClick={grant}>
          Allow and continue
        </button>
        <Link className="button secondary" to="/pantry">
          Not now
        </Link>
      </div>
    </section>
  );
}
