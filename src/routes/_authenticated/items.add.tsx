import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import { ItemForm } from "@/components/pantry/ItemForm";
import { pageHead } from "@/lib/head";
import { getItemForm } from "@/lib/pantry.functions";

export const Route = createFileRoute("/_authenticated/items/add")({
  validateSearch: (search: Record<string, unknown>): { name?: string; scanned?: boolean } => {
    const name = search["name"];
    return {
      ...(typeof name === "string" && name.trim() ? { name: name.trim().slice(0, 100) } : {}),
      ...(search["scanned"] === true || search["scanned"] === "1" ? { scanned: true } : {}),
    };
  },
  head: () => pageHead("Add an ingredient", "Add an ingredient to your pantry."),
  component: AddItem,
});

function AddItem() {
  const search = Route.useSearch();
  const fetchForm = useServerFn(getItemForm);
  const form = useQuery({ queryKey: ["item-form", null], queryFn: () => fetchForm({ data: { id: null } }) });
  const scanned = search.scanned === true;
  return (
    <ItemForm
      key={`${search.name ?? ""}-${scanned}`}
      title={scanned ? "Confirm scanned item" : "Add an ingredient"}
      scanned={scanned}
      initialName={search.name ?? ""}
      catalog={form.data?.catalog ?? []}
    />
  );
}
