import { createFileRoute, redirect } from "@tanstack/react-router";

// The original app had its own /login/ page; sign-in now starts from the home page.
export const Route = createFileRoute("/login")({
  beforeLoad: () => {
    throw redirect({ to: "/" });
  },
});
