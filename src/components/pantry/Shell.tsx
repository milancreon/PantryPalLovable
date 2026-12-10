import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { lovable } from "@/integrations/lovable-client";
import { flash, markFlashSeen, useFlash } from "@/lib/flash";

export function Header() {
  const { data: session } = lovable.auth.useSession();
  const router = useRouter();
  const who = session?.user.name || session?.user.email || "";

  return (
    <header className="top">
      <Link className="brand" to={session ? "/pantry" : "/"}>
        <span className="brand-mark" aria-hidden="true">
          ✳
        </span>
        PantryPal
      </Link>
      {session ? (
        <div className="top-actions">
          <Link className="top-link" to="/recipe-box">
            Recipe box
          </Link>
          <Link className="top-link" to="/preferences">
            Preferences
          </Link>
          {who ? (
            <span className="user-chip" title={who}>
              {who}
            </span>
          ) : null}
          <button
            className="link-button top-link"
            type="button"
            onClick={() => {
              const { error } = lovable.auth.openAccount({ locale: "en" });
              if (error) flash(error.message || "The account page could not be opened.", true, true);
            }}
          >
            Manage account
          </button>
          <button
            className="link-button"
            type="button"
            onClick={() => {
              void lovable.auth.signOut({ callbackURL: "/" }).then(({ error }) => {
                if (error) flash(error.message || "Sign out did not complete.", true, true);
                else void router.invalidate();
              });
            }}
          >
            Sign out
          </button>
        </div>
      ) : (
        <Link className="top-link" to="/">
          Sign in
        </Link>
      )}
    </header>
  );
}

export function Shell({ children, nav = false }: { children: ReactNode; nav?: boolean }) {
  const notice = useFlash();
  const { pathname } = useLocation();
  useEffect(() => {
    markFlashSeen(pathname);
  }, [pathname, notice?.id]);

  return (
    <>
      <Header />
      <main className="shell">
        {notice ? (
          <div className={notice.error ? "notice errors" : "notice"} role={notice.error ? "alert" : "status"}>
            {notice.text}
          </div>
        ) : null}
        {children}
      </main>
      {nav ? (
        <nav className="bottom-nav" aria-label="Main navigation">
          <Link to="/pantry" hash="pantry">
            My pantry
          </Link>
          <Link to="/pantry" hash="recipes">
            Find a meal
          </Link>
          <Link to="/recipe-box">Recipe box</Link>
          <Link to="/chef">Chat</Link>
          <Link to="/preferences">Preferences</Link>
        </nav>
      ) : null}
    </>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <p className="muted" role="status">
      {label}
    </p>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <section className="card panel">
      <p className="errors" role="alert">
        {message}
      </p>
      <button className="button secondary" type="button" onClick={onRetry}>
        Try again
      </button>
    </section>
  );
}
