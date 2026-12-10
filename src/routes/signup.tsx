import { createFileRoute, redirect } from "@tanstack/react-router";

// The original app had its own /signup/ page; sign-in now starts from the home page.
export const Route = createFileRoute("/signup")({
  beforeLoad: () => {
    throw redirect({ to: "/" });
  },
});
