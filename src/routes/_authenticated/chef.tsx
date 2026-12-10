import { createFileRoute, redirect } from "@tanstack/react-router";

// The recipe assistant now lives on the pantry page; old links land there.
export const Route = createFileRoute("/_authenticated/chef")({
  beforeLoad: () => {
    throw redirect({ to: "/pantry", hash: "chat" });
  },
});
