import { createFileRoute, redirect } from "@tanstack/react-router";

// Invite links from the original app land on the sign-in page, where anyone can create an account.
export const Route = createFileRoute("/join/$invitation")({
  beforeLoad: () => {
    throw redirect({ to: "/" });
  },
});
