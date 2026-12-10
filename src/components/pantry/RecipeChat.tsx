import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Generating } from "@/components/pantry/Generating";
import { Loading } from "@/components/pantry/Shell";
import {
  clearChef,
  getChef,
  removeChefIngredient,
  sendChef,
  type ChefState,
} from "@/lib/pantry.functions";
import { MAX_MESSAGE_CHARS, MODES, SOURCES, capFirst, type Mode, type Source } from "@/lib/rules";

const CHEF_KEY = ["chef"] as const;

/** The recipe assistant, shown on the meals part of the pantry page. */
export function RecipeChat() {
  const fetchChef = useServerFn(getChef);
  const chef = useQuery({ queryKey: CHEF_KEY, queryFn: () => fetchChef() });

  if (chef.isError) {
    return (
      <section className="card panel" id="chat">
        <p className="errors" role="alert">
          We couldn't load the recipe assistant. Try again.
        </p>
        <button className="button secondary" type="button" onClick={() => void chef.refetch()}>
          Try again
        </button>
      </section>
    );
  }
  if (chef.isPending) {
    return (
      <section className="card panel" id="chat">
        <Loading label="Loading the recipe assistant…" />
      </section>
    );
  }
  if (!chef.data.consent) {
    return (
      <section className="card panel" id="chat">
        <p className="eyebrow">RECIPE ASSISTANT</p>
        <h2>Chat with the recipe assistant</h2>
        <p className="muted">
          Tell it what you have, ask for something specific, or have it find recipes online.
        </p>
        <p className="hint">
          <Link
            className="button primary"
            to="/consent/$purpose"
            params={{ purpose: "recipe_generation" }}
            search={{ next: "/pantry" }}
          >
            Allow AI recipes to start
          </Link>
        </p>
      </section>
    );
  }
  return <Chat state={chef.data.state} excluded={chef.data.excluded} />;
}

function Chat({ state, excluded }: { state: ChefState; excluded: string[] }) {
  const send = useServerFn(sendChef);
  const clear = useServerFn(clearChef);
  const removeIngredient = useServerFn(removeChefIngredient);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState<Mode>(state.prefs.mode);
  const [source, setSource] = useState<Source>(state.prefs.source);
  const [usePantry, setUsePantry] = useState(state.prefs.usePantry);
  const [time, setTime] = useState(state.prefs.time);
  const [errors, setErrors] = useState<{ message?: string; time?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const run = useRef(0);
  const latest = useRef<HTMLDivElement | null>(null);
  const count = state.messages.length;

  // Only a new reply scrolls into view; opening the page stays where it is.
  const seen = useRef(count);
  useEffect(() => {
    if (count > seen.current) latest.current?.scrollIntoView({ block: "start" });
    seen.current = count;
  }, [count]);

  const update = (next: ChefState) => {
    queryClient.setQueryData(CHEF_KEY, { consent: true as const, state: next, excluded });
    void queryClient.invalidateQueries({ queryKey: ["recipe-box"] });
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    const id = ++run.current;
    setErrors({});
    setBusy(true);
    send({ data: { message, mode, source, usePantry, time } })
      .then((result) => {
        if (run.current !== id) {
          // Cancelled: the late reply is not shown now. It is in the saved conversation next time.
          void queryClient.invalidateQueries({ queryKey: CHEF_KEY, refetchType: "none" });
          return;
        }
        setBusy(false);
        if (result.ok) {
          setMessage("");
          update(result.state);
        } else if (!result.consent) {
          void navigate({
            to: "/consent/$purpose",
            params: { purpose: "recipe_generation" },
            search: { next: "/pantry" },
          });
        } else {
          setErrors({
            ...(result.messageError ? { message: result.messageError } : {}),
            ...(result.timeError ? { time: result.timeError } : {}),
          });
        }
      })
      .catch(() => {
        if (run.current !== id) return;
        setBusy(false);
        setErrors({ form: "AI recipe generation is unavailable. Try again." });
      });
  };

  return (
    <>
      <section className="card panel" id="chat">
        <div className="chat-head">
          <div>
            <p className="eyebrow">RECIPE ASSISTANT · GEMINI</p>
            <h2>Chat with the recipe assistant</h2>
            <p className="muted">
              Tell me what you have, or ask for something specific. I'll check every recipe against
              your exclusions
              {excluded.length ? ` (${excluded.join(", ")})` : ""} and filters before showing it.
            </p>
          </div>
          {count ? (
            <button
              className="button secondary compact"
              type="button"
              onClick={() => void clear().then(update)}
            >
              New chat
            </button>
          ) : null}
        </div>

        <div className="chat-log" aria-live="polite">
          {count ? (
            state.messages.map((m, index) => (
              <div
                key={index}
                className={`bubble ${m.role}${m.error ? " error" : ""}`}
                ref={index === count - 1 ? latest : undefined}
                id={index === count - 1 ? "latest" : undefined}
              >
                {m.role === "user" ? (
                  <>
                    <p>{m.text}</p>
                    {m.meta ? <span className="bubble-meta">{m.meta}</span> : null}
                  </>
                ) : (
                  <>
                    <p role={m.error ? "alert" : undefined}>{m.text}</p>
                    {(m.recipes ?? []).map((r, i) => (
                      <article className="chat-recipe" key={i}>
                        <div className="recipe-header">
                          <div>
                            <h3>{r.title}</h3>
                            <p className="item-meta">
                              {r.est_cook_minutes} min
                              {r.effort_level ? ` · ${capFirst(r.effort_level)} effort` : ""}
                              {r.cleanup_level ? ` · ${capFirst(r.cleanup_level)} cleanup` : ""}
                            </p>
                          </div>
                          {r.origin === "online" ? (
                            <span className="recipe-tag web-tag">Found online</span>
                          ) : (
                            <span className="recipe-tag ai-tag">AI-generated</span>
                          )}
                        </div>
                        <p className="ingredient-line">
                          {r.have.map((name) => (
                            <span key={name}>{name}</span>
                          ))}
                          {r.extra.map((name) => (
                            <span key={name} className="missing-buy">
                              {name}
                            </span>
                          ))}
                        </p>
                        {r.extra.length ? (
                          <p className="item-meta">
                            To buy: <strong>{r.extra.join(", ")}</strong>
                          </p>
                        ) : null}
                        {r.source_name || r.source_url ? (
                          <p className="item-meta">
                            Source:{" "}
                            {r.source_url ? (
                              <a
                                href={r.source_url}
                                target="_blank"
                                rel="noopener noreferrer nofollow"
                              >
                                {r.source_name || r.source_url} ↗
                              </a>
                            ) : (
                              r.source_name
                            )}
                          </p>
                        ) : null}
                        <details>
                          <summary>View preparation</summary>
                          <ol>
                            {r.steps.map((step, s) => (
                              <li key={s}>{step}</li>
                            ))}
                          </ol>
                        </details>
                      </article>
                    ))}
                    {m.recipes?.length ? (
                      <>
                        <Link to="/recipe-box">Open recipe box to share</Link>
                        <span className="bubble-meta">
                          AI recipes are not reviewed by the team. Cook food through and check
                          labels for allergens.
                        </span>
                      </>
                    ) : null}
                  </>
                )}
              </div>
            ))
          ) : (
            <div className="empty chat-empty">
              <strong>Start with what's in your kitchen.</strong>
              <p>
                Try "I have eggs, rice and spinach" or "something warm with chickpeas in 20
                minutes".
              </p>
            </div>
          )}
        </div>

        {state.ingredients.length ? (
          <div className="chat-ingredients" id="ingredients">
            <span className="item-meta">Ingredients from this chat:</span>
            {state.ingredients.map((name) => (
              <button
                key={name}
                className="chip"
                type="button"
                aria-label={`Remove ${name}`}
                onClick={() => void removeIngredient({ data: { name } }).then(update)}
              >
                {name} <span aria-hidden="true">×</span>
              </button>
            ))}
          </div>
        ) : null}

        <form className="composer" id="composer" onSubmit={submit}>
          {errors.form ? (
            <div className="errors" role="alert">
              {errors.form}
            </div>
          ) : null}
          <div className="composer-options">
            <fieldset className="segmented">
              <legend>Ingredients</legend>
              {MODES.map((option) => (
                <label key={option.value}>
                  <input
                    type="radio"
                    name="mode"
                    checked={mode === option.value}
                    onChange={() => setMode(option.value)}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </fieldset>
            <fieldset className="segmented">
              <legend>Recipes</legend>
              {SOURCES.map((option) => (
                <label key={option.value}>
                  <input
                    type="radio"
                    name="source"
                    checked={source === option.value}
                    onChange={() => setSource(option.value)}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </fieldset>
            <div className="composer-row">
              <label className="check">
                <input
                  type="checkbox"
                  checked={usePantry}
                  onChange={(event) => setUsePantry(event.target.checked)}
                />{" "}
                Include my saved pantry
              </label>
              <label className="inline-time">
                Time limit (minutes, optional){" "}
                <input
                  type="number"
                  min={1}
                  max={120}
                  step={1}
                  inputMode="numeric"
                  placeholder="Any"
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                />
              </label>
            </div>
            {errors.time ? (
              <div className="errors" role="alert">
                {errors.time}
              </div>
            ) : null}
            <p className="help">"Only what I have" assumes water, salt, pepper and cooking oil.</p>
          </div>
          <label className="visually-hidden" htmlFor="chef-message">
            Message
          </label>
          <div className="composer-input">
            <textarea
              id="chef-message"
              rows={2}
              maxLength={MAX_MESSAGE_CHARS}
              placeholder="e.g. I have chicken, rice and broccoli. Something spicy?"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  submit();
                }
              }}
            />
            <button className="button primary" type="submit" disabled={busy}>
              Send
            </button>
          </div>
          {errors.message ? (
            <div className="errors" role="alert">
              {errors.message}
            </div>
          ) : null}
        </form>
      </section>
      {busy ? (
        <Generating
          label="Finding recipes…"
          onCancel={() => {
            run.current += 1;
            setBusy(false);
          }}
        />
      ) : null}
    </>
  );
}
