import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { LoadError, Loading } from "@/components/pantry/Shell";
import { flash } from "@/lib/flash";
import { pageHead } from "@/lib/head";
import { getItemForm, removeItem } from "@/lib/pantry.functions";

export const Route = createFileRoute("/_authenticated/items/$id/remove")({
  head: () => pageHead("Remove ingredient", "Remove an ingredient from your pantry."),
  component: RemoveItem,
});

function RemoveItem() {
  const { id } = Route.useParams();
  const itemId = /^\d+$/.test(id) ? Number(id) : 0;
  const fetchForm = useServerFn(getItemForm);
  const remove = useServerFn(removeItem);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const form = useQuery({
    queryKey: ["item-form", itemId],
    queryFn: () => fetchForm({ data: { id: itemId } }),
    enabled: itemId > 0,
    gcTime: 0,
  });

  if (itemId > 0 && form.isPending) return <Loading />;
  if (form.isError) return <LoadError message="We couldn't load your pantry. Try again." onRetry={() => void form.refetch()} />;
  const item = form.data?.item;
  if (!item) {
    return (
      <section className="form-card card">
        <h1>Ingredient not found</h1>
        <p className="muted">It may have been removed on another device.</p>
        <Link className="button secondary" to="/pantry" hash="pantry">
          Back to pantry
        </Link>
      </section>
    );
  }

  const confirm = () => {
    setBusy(true);
    remove({ data: { id: item.id } })
      .then(async (result) => {
        if (!result.ok) {
          setError(result.error);
          return;
        }
        flash(result.message);
        await queryClient.invalidateQueries({ queryKey: ["home"] });
        await navigate({ to: "/pantry", hash: "pantry" });
      })
      .catch(() => setError("Could not remove item. Try again."))
      .finally(() => setBusy(false));
  };

  return (
    <section className="form-card card">
      <p className="eyebrow">YOUR PANTRY</p>
      <h1>Remove {item.displayName}?</h1>
      <p className="muted">This will remove this entry from your pantry.</p>
      {error ? (
        <p className="errors" role="alert">
          {error}
        </p>
      ) : null}
      <div className="actions">
        <button className="button danger" type="button" disabled={busy} onClick={confirm}>
          {error ? "Try again" : "Remove ingredient"}
        </button>
        <Link className="button secondary" to="/pantry" hash="pantry">
          Keep it
        </Link>
      </div>
    </section>
  );
}
