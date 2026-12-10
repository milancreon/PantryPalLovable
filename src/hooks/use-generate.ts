import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";

import { generateRecipe, type GenerateResult } from "@/lib/pantry.functions";
import { parseMode } from "@/lib/rules";

export const AI_RECIPE_KEY = ["ai-recipe"] as const;

/** Runs one AI recipe request and opens the result page. Cancel drops a late reply. */
export function useGenerate() {
  const generate = useServerFn(generateRecipe);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const run = useRef(0);

  const show = (result: GenerateResult) => {
    queryClient.setQueryData(AI_RECIPE_KEY, result);
    void queryClient.invalidateQueries({ queryKey: ["recipe-box"] });
    void navigate({ to: "/recipes/generate" });
  };

  const start = (mode: string, time: string) => {
    const id = ++run.current;
    setBusy(true);
    generate({ data: { mode, time } })
      .then((result) => {
        if (run.current !== id) return;
        setBusy(false);
        if (result.kind === "consent") {
          void navigate({ to: "/consent/$purpose", params: { purpose: "recipe_generation" }, search: { next: "/pantry" } });
        } else show(result);
      })
      .catch(() => {
        if (run.current !== id) return;
        setBusy(false);
        show({
          kind: "unavailable",
          error: "AI recipe generation is unavailable. Try again.",
          recipe: null,
          fallback: [],
          empty: false,
          mode: parseMode(mode),
          time,
        });
      });
  };

  const cancel = () => {
    run.current += 1;
    setBusy(false);
  };

  return { busy, start, cancel };
}
