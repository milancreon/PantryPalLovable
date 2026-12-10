import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";

import { lovable } from "@/integrations/lovable-client";
import { pageHead } from "@/lib/head";
import { deleteAccount, getMe } from "@/lib/pantry.functions";

export const Route = createFileRoute("/_authenticated/account/delete")({
  head: () => pageHead("Delete account", "Permanently remove your PantryPal account and its data."),
  component: DeleteAccount,
});

function DeleteAccount() {
  const fetchMe = useServerFn(getMe);
  const remove = useServerFn(deleteAccount);
  const me = useQuery({ queryKey: ["me"], queryFn: () => fetchMe(), staleTime: Infinity });
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ loginRemoved: boolean } | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    remove({ data: { confirm } })
      .then((result) => {
        if (result.ok) setDone({ loginRemoved: result.loginRemoved });
        else setError(result.error);
      })
      .catch(() => setError("Could not delete your account. Please try again."))
      .finally(() => setBusy(false));
  };

  if (done) {
    return (
      <section className="form-card card">
        <p className="eyebrow">ACCOUNT</p>
        <h1>Your account has been deleted.</h1>
        <p className="muted">
          Your pantry items, preferences, permissions and recipes have been permanently removed.
          {done.loginRemoved ? "" : " Your sign-in could not be removed automatically; you can remove it from the account page."}
        </p>
        <button className="button primary" type="button" onClick={() => void lovable.auth.signOut({ callbackURL: "/" }).then(() => window.location.assign("/"))}>
          Finish
        </button>
      </section>
    );
  }

  return (
    <section className="form-card card">
      <Link className="back" to="/preferences">
        ← Back to preferences
      </Link>
      <p className="eyebrow">ACCOUNT</p>
      <h1>Delete your account?</h1>
      <p className="muted">Your account, pantry items, and saved preferences will be permanently removed.</p>
      <form onSubmit={submit}>
        <div className="form-field">
          <label htmlFor="confirm-username">
            Type your username{me.data?.username ? ` (${me.data.username})` : ""} to confirm
          </label>
          <input
            id="confirm-username"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            autoCapitalize="none"
            autoComplete="off"
            required
          />
          {error ? (
            <p className="errors" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <div className="actions">
          <button className="button danger" type="submit" disabled={busy}>
            Delete account
          </button>
          <Link className="button secondary" to="/preferences">
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}
