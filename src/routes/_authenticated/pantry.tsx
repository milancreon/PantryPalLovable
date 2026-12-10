import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  CalendarClock,
  Camera,
  Carrot,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Utensils,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { Generating } from "@/components/pantry/Generating";
import { RecipeMatch } from "@/components/pantry/RecipeCards";
import { Loading, usePantryView } from "@/components/pantry/Shell";
import { foodIcon } from "@/lib/food-icon";
import { useGenerate } from "@/hooks/use-generate";
import { pageHead } from "@/lib/head";
import { getHome, type HomeData } from "@/lib/pantry.functions";
import { LOCATIONS, MODES, formatDate, parseMode, parseTimeLimit, type Mode } from "@/lib/rules";

export const Route = createFileRoute("/_authenticated/pantry")({
  validateSearch: (search: Record<string, unknown>): { mode?: "extra"; time?: string } => {
    const time = search["time"];
    const text =
      typeof time === "number"
        ? String(time)
        : typeof time === "string"
          ? time.trim().slice(0, 20)
          : "";
    return {
      ...(search["mode"] === "extra" ? { mode: "extra" as const } : {}),
      ...(text ? { time: text } : {}),
    };
  },
  head: () => pageHead("My pantry", "Keep track of what you have, and find a meal that fits."),
  component: Home,
});

function Home() {
  const search = Route.useSearch();
  const fetchHome = useServerFn(getHome);
  const mode = parseMode(search.mode);
  const time = search.time ?? "";
  // While the pantry is open it checks for changes every five seconds.
  const home = useQuery({
    queryKey: ["home", mode, time],
    queryFn: () => fetchHome({ data: { mode, time } }),
    refetchInterval: 5000,
  });

  return (
    <>
      <div className="intro">
        <div>
          <p className="eyebrow">YOUR KITCHEN, AT A GLANCE</p>
          <h1>Make something good.</h1>
          <p className="muted">Keep track of what you have, and find a meal that fits.</p>
        </div>
        <div className="intro-actions">
          <Link className="button secondary" to="/items/scan">
            <Camera size={18} aria-hidden="true" /> Scan item
          </Link>
          <Link className="button primary" to="/items/add">
            <Plus size={18} aria-hidden="true" /> Add ingredient
          </Link>
        </div>
      </div>

      {home.isPending ? (
        <Loading label="Loading your pantry…" />
      ) : home.isError || home.data.pantryError ? (
        <section className="card panel">
          <p className="errors" role="alert">
            {home.data?.pantryError || "We couldn't load your pantry. Try again."}
          </p>
          <button className="button secondary" type="button" onClick={() => void home.refetch()}>
            Try again
          </button>
        </section>
      ) : (
        <Dashboard data={home.data} mode={mode} time={time} />
      )}
      <p className="footnote">
        Date labels are reminders, not food-safety assessments. Ingredient exclusions match catalog
        names and cannot guarantee allergy safety. AI-generated recipes are not reviewed by the
        team.
      </p>
    </>
  );
}

function ModePicker({
  legend,
  name,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  value: Mode;
  onChange: (mode: Mode) => void;
}) {
  return (
    <fieldset className="segmented">
      <legend>{legend}</legend>
      {MODES.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

function Dashboard({ data, mode, time }: { data: HomeData; mode: Mode; time: string }) {
  const navigate = Route.useNavigate();
  const [draftMode, setDraftMode] = useState<Mode>(mode);
  const [draftTime, setDraftTime] = useState(time);
  const [aiMode, setAiMode] = useState<Mode>(mode);
  const [aiTime, setAiTime] = useState(time);
  const generate = useGenerate();
  const { items, matches } = data;
  const timeOk = time !== "" && !parseTimeLimit(time).error;
  const view = usePantryView();
  // Phones show one column at a time, so switching starts at the top of it.
  useEffect(() => {
    if (window.matchMedia("(max-width: 760px)").matches) window.scrollTo({ top: 0 });
  }, [view]);

  const applyFilter = (event: FormEvent) => {
    event.preventDefault();
    void navigate({
      to: ".",
      search: {
        ...(draftMode === "extra" ? { mode: "extra" as const } : {}),
        ...(draftTime.trim() ? { time: draftTime.trim() } : {}),
      },
      hash: "recipes",
    });
  };

  return (
    <>
      <div className="stats" aria-label="Pantry summary">
        <div className="stat">
          <div className="stat-icon" aria-hidden="true">
            <Carrot size={22} />
          </div>
          <span>Pantry items</span>
          <strong>{items.length}</strong>
        </div>
        <div className="stat soon">
          <div className="stat-icon" aria-hidden="true">
            <CalendarClock size={22} />
          </div>
          <span>Use soon</span>
          <strong>{data.soonCount}</strong>
        </div>
        <div className="stat meals">
          <div className="stat-icon" aria-hidden="true">
            <Utensils size={22} />
          </div>
          <span>Meal matches</span>
          <strong>{matches.length}</strong>
        </div>
      </div>
      <div className="columns" data-view={view}>
        <section className="card panel" id="pantry">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">YOUR INGREDIENTS</p>
              <h2>My pantry</h2>
              <p className="muted">Your saved ingredients, all in one place.</p>
            </div>
            <Link className="button secondary compact" to="/items/add">
              <Plus size={16} aria-hidden="true" /> Add
            </Link>
          </div>
          <Link className="fab" to="/items/add" aria-label="Add ingredient">
            <Plus size={28} aria-hidden="true" />
          </Link>
          {items.length ? (
            <div className="item-list">
              {items.map((item) => (
                <article
                  className={`item${item.useSoon ? " soon" : item.daysLeft !== null && item.daysLeft < 0 ? " passed" : ""}`}
                  key={item.id}
                >
                  <div className="item-main">
                    <div className="item-icon" aria-hidden="true">
                      {foodIcon(item.displayName, item.storageLocation)}
                    </div>
                    <div>
                      <h3>{item.displayName}</h3>
                      <p className="item-meta">
                        {LOCATIONS.find((l) => l.value === item.storageLocation)?.label ??
                          item.storageLocation}{" "}
                        ·{" "}
                        {item.expirationDate ? formatDate(item.expirationDate) : "No date entered"}
                      </p>
                      <span
                        className={`date-label${item.useSoon ? " soon" : item.daysLeft !== null && item.daysLeft < 0 ? " passed" : ""}`}
                      >
                        {item.dateLabel}
                      </span>
                    </div>
                  </div>
                  <div className="item-actions">
                    <Link
                      className="small-link"
                      to="/items/$id/edit"
                      params={{ id: String(item.id) }}
                      aria-label={`Edit ${item.displayName}`}
                    >
                      <Pencil size={18} aria-hidden="true" />
                    </Link>
                    <Link
                      className="small-link remove"
                      to="/items/$id/remove"
                      params={{ id: String(item.id) }}
                      aria-label={`Remove ${item.displayName}`}
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty">
              <div className="empty-art" aria-hidden="true">
                🧺
              </div>
              <strong>Your pantry is ready.</strong>
              <p>Add an ingredient to start finding meal ideas.</p>
              <Link className="button secondary" to="/items/add">
                Add your first ingredient
              </Link>
            </div>
          )}
        </section>

        <div className="stack">
          <section className="card panel" id="recipes">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">MADE FOR YOUR PANTRY</p>
                <h2>What can I make?</h2>
                <p className="muted">
                  Curated recipes that use ingredients you've saved. Items to use soon come first.
                </p>
              </div>
            </div>
            <form className="filter" onSubmit={applyFilter}>
              <ModePicker
                legend="Ingredients"
                name="mode"
                value={draftMode}
                onChange={setDraftMode}
              />
              <label htmlFor="time">
                Maximum cooking time <span>(optional, 1–120 minutes)</span>
              </label>
              <div className="filter-row">
                <input
                  id="time"
                  type="number"
                  min={1}
                  max={120}
                  step={1}
                  inputMode="numeric"
                  placeholder="Any time, in minutes"
                  value={draftTime}
                  onChange={(event) => setDraftTime(event.target.value)}
                />
                <button className="button secondary" type="submit">
                  Apply
                </button>
              </div>
              {data.timeError ? (
                <p className="errors" role="alert">
                  {data.timeError}
                </p>
              ) : null}
            </form>
            <div className="preference-note">
              <span>
                Leaving out:{" "}
                <strong>{data.excluded.length ? data.excluded.join(", ") : "Nothing yet"}</strong>
              </span>
              <Link to="/preferences">Edit</Link>
            </div>
            {data.exclusionError ? (
              <p className="errors" role="alert">
                {data.exclusionError}
              </p>
            ) : null}
            {matches.length ? (
              <div className="recipe-list">
                {matches.map((match) => (
                  <RecipeMatch key={match.recipe.id} match={match} />
                ))}
              </div>
            ) : (
              <div className="empty">
                <div className="empty-art" aria-hidden="true">
                  🍳
                </div>
                <strong>
                  {data.exclusionError
                    ? "Recipes are paused."
                    : data.timeError
                      ? "Check your time filter."
                      : !items.length
                        ? "Let's fill your pantry first."
                        : "No matches yet."}
                </strong>
                <p>
                  {!items.length
                    ? "Add ingredients to find sample meals."
                    : mode === "have"
                      ? "Try allowing extra ingredients, adding ingredients, or changing your filters."
                      : "Try adding ingredients or changing your filters."}
                </p>
              </div>
            )}
            {data.extraCount > 0 ? (
              <p className="hint">
                <Link
                  to="/pantry"
                  search={{ mode: "extra", ...(timeOk ? { time } : {}) }}
                  hash="recipes"
                >
                  {data.extraCount} more idea{data.extraCount === 1 ? "" : "s"} if you're happy to
                  buy an ingredient or two →
                </Link>
              </p>
            ) : null}
          </section>

          <section className="card panel" id="ai">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">AI-GENERATED</p>
                <h2>Generate a recipe</h2>
                <p className="muted">
                  Ask AI for a new idea from your saved ingredients. Results are checked against
                  your pantry, exclusions and time limit before they're shown.
                </p>
              </div>
            </div>
            <form
              className="filter"
              onSubmit={(event) => {
                event.preventDefault();
                generate.start(aiMode, aiTime);
              }}
            >
              <ModePicker
                legend="Ingredients for the AI recipe"
                name="ai-mode"
                value={aiMode}
                onChange={setAiMode}
              />
              <label htmlFor="ai-time">
                Time limit <span>(optional, 1–120 minutes)</span>
              </label>
              <div className="filter-row">
                <input
                  id="ai-time"
                  type="number"
                  min={1}
                  max={120}
                  step={1}
                  inputMode="numeric"
                  placeholder="Any time"
                  value={aiTime}
                  onChange={(event) => setAiTime(event.target.value)}
                />
                <button className="button primary" type="submit" disabled={generate.busy}>
                  <Sparkles size={18} aria-hidden="true" /> Generate
                </button>
              </div>
            </form>
            <Link className="chat-cta" to="/chef">
              <strong>Chat with the recipe assistant →</strong>
              <span>
                Tell it what you have, ask for something specific, or have it find recipes online.
              </span>
            </Link>
          </section>
        </div>
      </div>
      {generate.busy ? <Generating onCancel={generate.cancel} /> : null}
    </>
  );
}
