import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/_authenticated/team/invite")({
  head: () => pageHead("Invite a teammate", "Share a link so teammates can create their own PantryPal account."),
  component: TeamInvite,
});

function TeamInvite() {
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState("");
  const field = useRef<HTMLInputElement | null>(null);
  useEffect(() => setUrl(`${window.location.origin}/signup`), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Link copied.");
    } catch {
      field.current?.select();
      setStatus("Copy the selected link.");
    }
  };

  return (
    <section className="form-card card">
      <h1>Invite a teammate</h1>
      <p>Share this link with your team. Each person can create a private pantry and a recipe inbox.</p>
      <label htmlFor="invite-url">Team sign-up link</label>
      <input id="invite-url" type="url" readOnly value={url} ref={field} />
      <button type="button" className="button secondary" id="copy-invite" onClick={() => void copy()}>
        Copy invite link
      </button>{" "}
      <span role="status" id="copy-status">
        {status}
      </span>
    </section>
  );
}
