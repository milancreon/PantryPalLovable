/** "Generating…" state with Cancel. After Cancel a late reply is never shown. */
export function Generating({
  label = "Generating…",
  onCancel,
}: {
  label?: string;
  onCancel: () => void;
}) {
  return (
    <div className="overlay">
      <div className="overlay-card card" role="status" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <h2>{label}</h2>
        <p className="muted">This can take up to 30 seconds.</p>
        <button className="button secondary full" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
