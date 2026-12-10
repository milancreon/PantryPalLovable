import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";

import { LoadError, Loading, Shell } from "@/components/pantry/Shell";
import { getMe, setUsername } from "@/lib/pantry.functions";

// Every page under this folder needs a signed-in person. Each action checks sign-in again on the server.
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: ({ context }) => {
    if (!context.session) throw redirect({ to: "/" });
  },
  component: SignedIn,
});

function SignedIn() {
  const fetchMe = useServerFn(getMe);
  const me = useQuery({ queryKey: ["me"], queryFn: () => fetchMe(), staleTime: Infinity });

  if (me.isPending) {
    return (
      <Shell>
        <Loading />
      </Shell>
    );
  }
  if (me.isError) {
    return (
      <Shell>
        <LoadError message="We couldn't load your account. Try again." onRetry={() => void me.refetch()} />
      </Shell>
    );
  }
  if (!me.data.username) {
    return (
      <Shell>
        <ChooseUsername suggestion={me.data.suggestion} />
      </Shell>
    );
  }
  return (
    <Shell nav>
      <Outlet />
    </Shell>
  );
}

function ChooseUsername({ suggestion }: { suggestion: string }) {
  const save = useServerFn(setUsername);
  const queryClient = useQueryClient();
  const [username, setName] = useState(suggestion);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    save({ data: { username } })
      .then((result) => {
        if (result.ok) return queryClient.invalidateQueries({ queryKey: ["me"] });
        setError(result.error);
        return undefined;
      })
      .catch(() => setError("Could not save your username. Please try again."))
      .finally(() => setBusy(false));
  };

  return (
    <section className="auth card">
      <p className="eyebrow">A LITTLE LESS FOOD WASTE</p>
      <h1>Start your pantry.</h1>
      <p className="muted">Choose a username. Teammates use it to send you recipes.</p>
      <form onSubmit={submit}>
        <div className="form-field">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            value={username}
            onChange={(event) => setName(event.target.value)}
            maxLength={150}
            autoCapitalize="none"
            autoComplete="username"
            required
          />
          <div className="help">150 characters or fewer. Letters, digits and @ . + - _ only.</div>
          {error ? (
            <div className="errors" role="alert">
              {error}
            </div>
          ) : null}
        </div>
        <button className="button primary full" type="submit" disabled={busy}>
          Continue
        </button>
      </form>
    </section>
  );
}
