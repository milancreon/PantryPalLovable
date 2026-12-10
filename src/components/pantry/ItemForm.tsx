import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState, type FormEvent } from "react";

import { flash } from "@/lib/flash";
import { saveItem, type SaveItemResult } from "@/lib/pantry.functions";
import { LOCATIONS } from "@/lib/rules";

interface Props {
  title: string;
  catalog: string[];
  scanned?: boolean;
  item?: {
    id: number;
    displayName: string;
    storageLocation: string;
    expirationDate: string | null;
  };
  initialName?: string;
}

const LOCATION_ICONS: Record<string, string> = { pantry: "🥫", fridge: "🥗", freezer: "❄️" };

type Problem = Extract<SaveItemResult, { ok: false }>;
type Choice = { useSuggestion?: string; keepAsTyped?: boolean; confirmDuplicate?: string };

/** Manual entry, scan confirmation and edit share this form. */
export function ItemForm({ title, catalog, scanned = false, item, initialName = "" }: Props) {
  const save = useServerFn(saveItem);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState(item?.displayName ?? initialName);
  const [location, setLocation] = useState(item?.storageLocation ?? "pantry");
  const [date, setDate] = useState(item?.expirationDate ?? "");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  // One ID per confirmation step makes a double tap or a retried Confirm safe.
  const requestId = useRef<string | null>(null);

  const submit = (choice: Choice = {}) => {
    if (busy) return;
    if (!item) requestId.current ??= crypto.randomUUID();
    setBusy(true);
    save({
      data: {
        id: item?.id ?? null,
        requestId: item ? null : requestId.current,
        displayName: name,
        storageLocation: location,
        expirationDate: date || null,
        useSuggestion: choice.useSuggestion ?? null,
        keepAsTyped: choice.keepAsTyped ?? false,
        confirmDuplicate: choice.confirmDuplicate ?? null,
      },
    })
      .then(async (result) => {
        if (!result.ok) {
          setProblem(result);
          if (result.displayName) setName(result.displayName);
          return;
        }
        flash(result.message);
        await queryClient.invalidateQueries({ queryKey: ["home"] });
        await navigate({ to: "/pantry", hash: "pantry" });
      })
      .catch(() =>
        setProblem({ ok: false, displayName: name, formError: "Could not save item. Try again." }),
      )
      .finally(() => setBusy(false));
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  return (
    <section className="form-card card">
      <Link className="back" to="/pantry" hash="pantry">
        ← Back to pantry
      </Link>
      <p className="eyebrow">YOUR INGREDIENTS</p>
      <h1>{title}</h1>
      {scanned ? (
        <p className="notice-soft">
          Suggested from your photo. Check and edit it. Nothing is saved until you press Confirm.
        </p>
      ) : (
        <p className="muted">Dates are optional and are reminders only.</p>
      )}
      <form onSubmit={onSubmit}>
        {problem?.formError ? (
          <div className="errors" role="alert">
            {problem.formError}
          </div>
        ) : null}
        <div className="form-field">
          <label htmlFor="display_name">Ingredient</label>
          <input
            id="display_name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setProblem(null);
            }}
            placeholder="e.g. chickpeas"
            autoComplete="off"
            list="ingredient-catalog"
            maxLength={100}
          />
          {problem?.nameError ? (
            <div className="errors" role="alert">
              {problem.nameError}
            </div>
          ) : null}
        </div>
        <fieldset className="segmented form-field">
          <legend>Store in</legend>
          {LOCATIONS.map((option) => (
            <label key={option.value}>
              <input
                type="radio"
                name="storage_location"
                value={option.value}
                checked={location === option.value}
                onChange={() => setLocation(option.value)}
              />
              <span>
                <span aria-hidden="true">{LOCATION_ICONS[option.value]}</span> {option.label}
              </span>
            </label>
          ))}
        </fieldset>
        <div className="form-field">
          <label htmlFor="expiration_date">Date (optional)</label>
          <input
            id="expiration_date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>
        <div className="actions">
          {problem?.suggestion ? (
            <>
              <button
                className="button primary"
                type="button"
                disabled={busy}
                onClick={() => submit({ useSuggestion: problem.suggestion ?? "" })}
              >
                Use "{problem.suggestion}"
              </button>
              <button
                className="button secondary"
                type="button"
                disabled={busy}
                onClick={() => submit({ keepAsTyped: true })}
              >
                Keep "{problem.typedName}"
              </button>
            </>
          ) : problem?.duplicate ? (
            <button
              className="button primary"
              type="button"
              disabled={busy}
              onClick={() => submit({ confirmDuplicate: problem.duplicate ?? "" })}
            >
              Save another entry
            </button>
          ) : (
            <button className="button primary" type="submit" disabled={busy}>
              {scanned ? "Confirm and save" : item ? "Save changes" : "Save ingredient"}
            </button>
          )}
          <Link className="button secondary" to="/pantry" hash="pantry">
            Cancel
          </Link>
        </div>
      </form>
      <datalist id="ingredient-catalog">
        {catalog.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
    </section>
  );
}
