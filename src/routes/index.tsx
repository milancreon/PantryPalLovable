import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { Shell } from "@/components/pantry/Shell";
import { lovable } from "@/integrations/lovable-client";
import { pageHead } from "@/lib/head";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { error?: string; error_description?: string } => {
    const error = search["error"];
    const description = search["error_description"];
    return {
      ...(typeof error === "string" ? { error } : {}),
      ...(typeof description === "string" ? { error_description: description } : {}),
    };
  },
  beforeLoad: ({ context }) => {
    if (context.session) throw redirect({ to: "/pantry" });
  },
  head: () =>
    pageHead(
      "PantryPal",
      "Keep a private pantry, find recipes that use up food first, and get AI meal ideas.",
    ),
  component: SignIn,
});

function SignIn() {
  const search = Route.useSearch();
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);

  const finish = ({ error }: { error?: { message?: string } | null }) => {
    if (error) setFailure(error.message || "Please try again.");
    else void router.invalidate().then(() => router.navigate({ to: "/pantry" }));
  };
  const options = { callbackURL: "/pantry", errorCallbackURL: "/", locale: "en" };
  const failed = failure !== null || search.error !== undefined;
  const detail =
    failure ??
    search.error_description ??
    (search.error === "access_denied"
      ? "Access to PantryPal is limited. Ask a teammate for an invite."
      : "");

  return (
    <Shell>
      <div className="welcome">
        <div>
          <p className="eyebrow">YOUR KITCHEN, SIMPLIFIED</p>
          <h1>
            Cook what you've <em>already got.</em>
          </h1>
          <p className="muted">
            Keep track of what's in your kitchen and find a meal that fits before anything goes to
            waste.
          </p>
          <ul className="perks">
            <li>
              <span aria-hidden="true">🥕</span> A pantry that reminds you what to use soon
            </li>
            <li>
              <span aria-hidden="true">🍳</span> Recipes matched to the ingredients you have
            </li>
            <li>
              <span aria-hidden="true">✨</span> AI meal ideas and a recipe chat
            </li>
            <li>
              <span aria-hidden="true">📷</span> Add items by snapping a photo
            </li>
          </ul>
        </div>
        <section className="auth card">
          <h2>Welcome back.</h2>
          <p className="muted">Sign in to see your pantry and meal ideas.</p>
          {failed ? (
            <div className="errors form-field" role="alert">
              Sign-in did not complete.{detail ? ` ${detail}` : ""}
            </div>
          ) : null}
          <div className="form-field">
            <button
              className="button primary full"
              type="button"
              onClick={() => void lovable.auth.signIn(options).then(finish)}
            >
              {failed ? "Try signing in again" : "Sign in"}
            </button>
          </div>
          <p className="form-footer">
            New here?{" "}
            <button
              className="link-button"
              type="button"
              onClick={() => void lovable.auth.signUp(options).then(finish)}
            >
              Create an account
            </button>
          </p>
        </section>
      </div>
    </Shell>
  );
}
