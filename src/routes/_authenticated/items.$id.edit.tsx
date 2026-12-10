import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import { ItemForm } from "@/components/pantry/ItemForm";
import { LoadError, Loading } from "@/components/pantry/Shell";
import { pageHead } from "@/lib/head";
import { getItemForm } from "@/lib/pantry.functions";

export const Route = createFileRoute("/_authenticated/items/$id/edit")({
  head: () => pageHead("Edit ingredient", "Edit an ingredient in your pantry."),
  component: EditItem,
});

function MissingItem() {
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

function EditItem() {
  const { id } = Route.useParams();
  const itemId = /^\d+$/.test(id) ? Number(id) : 0;
  const fetchForm = useServerFn(getItemForm);
  const form = useQuery({
    queryKey: ["item-form", itemId],
    queryFn: () => fetchForm({ data: { id: itemId } }),
    enabled: itemId > 0,
    gcTime: 0,
  });
  if (itemId <= 0) return <MissingItem />;
  if (form.isPending) return <Loading />;
  if (form.isError) return <LoadError message="We couldn't load your pantry. Try again." onRetry={() => void form.refetch()} />;
  if (!form.data.item) return <MissingItem />;
  return <ItemForm key={form.data.item.id} title="Edit ingredient" item={form.data.item} catalog={form.data.catalog} />;
}
