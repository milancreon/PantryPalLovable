import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";

import { getConsent } from "@/lib/pantry.functions";
import type { Purpose } from "@/lib/rules";

export type ConsentNext = "/pantry" | "/chef" | "/items/scan" | "/preferences";

/** Sends the person to the permission screen first when this AI feature is not allowed yet. */
export function useRequireConsent(purpose: Purpose, next: ConsentNext): boolean {
  const check = useServerFn(getConsent);
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ["consent", purpose], queryFn: () => check({ data: { purpose } }) });
  // A cached answer is rechecked before it decides anything.
  const active = query.isFetching ? undefined : query.data?.active;
  useEffect(() => {
    if (active === false) void navigate({ to: "/consent/$purpose", params: { purpose }, search: { next }, replace: true });
  }, [active, navigate, purpose, next]);
  return active === true;
}
