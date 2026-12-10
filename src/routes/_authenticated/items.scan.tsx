import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState, type FormEvent } from "react";

import { Generating } from "@/components/pantry/Generating";
import { Loading } from "@/components/pantry/Shell";
import { useRequireConsent } from "@/hooks/use-consent";
import { pageHead } from "@/lib/head";
import { scanPhoto } from "@/lib/pantry.functions";
import { SCAN_MAX_BYTES } from "@/lib/rules";

export const Route = createFileRoute("/_authenticated/items/scan")({
  head: () => pageHead("Scan an item", "Scan a photo of one food item to add it to your pantry."),
  component: ScanItem,
});

function ScanItem() {
  const allowed = useRequireConsent("image_processing", "/items/scan");
  const scan = useServerFn(scanPhoto);
  const navigate = useNavigate();
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = useRef(0);
  const maxMb = (SCAN_MAX_BYTES / 1_000_000).toFixed(1);

  if (!allowed) return <Loading />;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setPhotoError("");
    if (!photo) {
      setPhotoError("Choose a photo to scan.");
      return;
    }
    if (photo.size > SCAN_MAX_BYTES) {
      setPhotoError(`That photo is too large. Use one under ${maxMb} MB.`);
      return;
    }
    const id = ++run.current;
    const body = new FormData();
    body.append("photo", photo);
    setBusy(true);
    scan({ data: body })
      .then((result) => {
        if (run.current !== id) return;
        setBusy(false);
        if (result.ok) {
          // Nothing is saved yet: the suggestion opens the editable confirm screen.
          void navigate({ to: "/items/add", search: { name: result.name, scanned: true } });
        } else if (!result.consent) {
          void navigate({ to: "/consent/$purpose", params: { purpose: "image_processing" }, search: { next: "/items/scan" } });
        } else {
          setPhotoError(result.photoError ?? "");
          setError(result.error ?? "");
        }
      })
      .catch(() => {
        if (run.current !== id) return;
        setBusy(false);
        setError("Food-item scanning is unavailable. Try again or enter manually.");
      });
  };

  return (
    <>
      <section className="form-card card">
        <Link className="back" to="/pantry" hash="pantry">
          ← Back to pantry
        </Link>
        <p className="eyebrow">AI SCAN</p>
        <h1>Scan a food item</h1>
        <p className="muted">
          Take or choose one photo of a single item (JPEG, PNG, GIF or WebP, up to {maxMb} MB). You'll check the suggestion before
          anything is saved. The photo is not kept.
        </p>
        {error ? (
          <p className="errors" role="alert">
            {error}
          </p>
        ) : null}
        <form onSubmit={submit}>
          <div className="form-field">
            <label htmlFor="photo">Photo of one food item</label>
            <input
              id="photo"
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              capture="environment"
              onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
            />
            {photoError ? (
              <div className="errors" role="alert">
                {photoError}
              </div>
            ) : null}
          </div>
          <div className="actions">
            <button className="button primary" type="submit" disabled={busy}>
              Scan photo
            </button>
            <Link className="button secondary" to="/items/add">
              Enter manually
            </Link>
          </div>
        </form>
      </section>
      {busy ? (
        <Generating
          label="Scanning…"
          onCancel={() => {
            run.current += 1;
            setBusy(false);
          }}
        />
      ) : null}
    </>
  );
}
