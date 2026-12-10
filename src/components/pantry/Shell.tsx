import { Link, useLocation, useRouter } from "@tanstack/react-router";
import {
  BookHeart,
  Carrot,
  LogOut,
  MessageCircle,
  SlidersHorizontal,
  UserRound,
  UserRoundPlus,
  Utensils,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { lovable } from "@/integrations/lovable-client";
import { flash, markFlashSeen, useFlash } from "@/lib/flash";

export type PantryView = "pantry" | "meals";

/** On phones the pantry page shows one column at a time; the URL hash picks which. */
export function usePantryView(): PantryView {
  const hash = useLocation({ select: (location) => location.hash });
  const [view, setView] = useState<PantryView>("pantry");
  useEffect(() => {
    setView(hash === "recipes" || hash === "ai" ? "meals" : "pantry");
  }, [hash]);
  return view;
}

type Tab = "pantry" | "meals" | "box" | "chat" | "more";

function useCurrentTab(): Tab | null {
  const { pathname } = useLocation();
  const view = usePantryView();
  if (pathname === "/pantry") return view;
  if (pathname.startsWith("/items")) return "pantry";
  if (pathname.startsWith("/recipes")) return "meals";
  if (pathname.startsWith("/recipe-box")) return "box";
  if (pathname.startsWith("/chef")) return "chat";
  if (
    pathname.startsWith("/preferences") ||
    pathname.startsWith("/team") ||
    pathname.startsWith("/account") ||
    pathname.startsWith("/consent")
  )
    return "more";
  return null;
}

const current = (tab: Tab | null, wanted: Tab) =>
  tab === wanted ? ({ "aria-current": "page", "data-current": "true" } as const) : {};

export function Header({ nav = false }: { nav?: boolean }) {
  const { data: session } = lovable.auth.useSession();
  const router = useRouter();
  const tab = useCurrentTab();
  const who = session?.user.name || session?.user.email || "";

  return (
    <header className="top">
      <Link className="brand" to={session ? "/pantry" : "/"}>
        <span className="brand-mark" aria-hidden="true">
          ✳
        </span>
        PantryPal
      </Link>
      {session && nav ? (
        <nav className="top-nav" aria-label="Main navigation">
          <Link
            className="top-link"
            to="/pantry"
            {...(tab === "pantry" || tab === "meals"
              ? ({ "aria-current": "page", "data-current": "true" } as const)
              : {})}
          >
            <Carrot size={18} aria-hidden="true" /> Pantry
          </Link>
          <Link className="top-link" to="/chef" {...current(tab, "chat")}>
            <MessageCircle size={18} aria-hidden="true" /> Chat
          </Link>
          <Link className="top-link" to="/recipe-box" {...current(tab, "box")}>
            <BookHeart size={18} aria-hidden="true" /> Recipe box
          </Link>
          <Link className="top-link" to="/preferences" {...current(tab, "more")}>
            <SlidersHorizontal size={18} aria-hidden="true" /> Preferences
          </Link>
        </nav>
      ) : null}
      {session ? (
        <div className="top-actions">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="avatar-button" type="button" aria-label="Account menu">
                {who ? who.charAt(0).toUpperCase() : <UserRound size={20} aria-hidden="true" />}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {who ? (
                <>
                  <DropdownMenuLabel className="truncate" title={who}>
                    {who}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuItem asChild>
                <Link to="/team/invite" className="no-underline">
                  <UserRoundPlus aria-hidden="true" /> Invite a teammate
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  const { error } = lovable.auth.openAccount({ locale: "en" });
                  if (error)
                    flash(error.message || "The account page could not be opened.", true, true);
                }}
              >
                <UserRound aria-hidden="true" /> Manage account
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => {
                  void lovable.auth.signOut({ callbackURL: "/" }).then(({ error }) => {
                    if (error) flash(error.message || "Sign out did not complete.", true, true);
                    else void router.invalidate();
                  });
                }}
              >
                <LogOut aria-hidden="true" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}
    </header>
  );
}

export function Shell({ children, nav = false }: { children: ReactNode; nav?: boolean }) {
  const notice = useFlash();
  const { pathname } = useLocation();
  const tab = useCurrentTab();
  useEffect(() => {
    markFlashSeen(pathname);
  }, [pathname, notice?.id]);

  return (
    <>
      <Header nav={nav} />
      <main className="shell">
        {notice ? (
          <div
            className={notice.error ? "notice errors" : "notice"}
            role={notice.error ? "alert" : "status"}
          >
            {notice.text}
          </div>
        ) : null}
        {children}
      </main>
      {nav ? (
        <nav className="bottom-nav" aria-label="Quick navigation">
          <Link
            to="/pantry"
            hash="pantry"
            activeOptions={{ includeHash: true }}
            {...current(tab, "pantry")}
          >
            <Carrot size={22} aria-hidden="true" /> Pantry
          </Link>
          <Link
            to="/pantry"
            hash="recipes"
            activeOptions={{ includeHash: true }}
            {...current(tab, "meals")}
          >
            <Utensils size={22} aria-hidden="true" /> Meals
          </Link>
          <Link to="/chef" {...current(tab, "chat")}>
            <MessageCircle size={22} aria-hidden="true" /> Chat
          </Link>
          <Link to="/recipe-box" {...current(tab, "box")}>
            <BookHeart size={22} aria-hidden="true" /> Box
          </Link>
          <Link to="/preferences" {...current(tab, "more")}>
            <SlidersHorizontal size={22} aria-hidden="true" /> More
          </Link>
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
