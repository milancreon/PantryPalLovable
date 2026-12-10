// Shared PantryPal rules and labels (client-safe).

export const USE_SOON_DAYS = 3; // "use soon" is today through three days ahead.
export const MIN_MINUTES = 1;
export const MAX_MINUTES = 120;
export const TIME_ZONE = "America/Los_Angeles";

export const MODE_HAVE = "have";
export const MODE_EXTRA = "extra";
export type Mode = typeof MODE_HAVE | typeof MODE_EXTRA;
export const MODES: { value: Mode; label: string }[] = [
  { value: MODE_HAVE, label: "Only what I have" },
  { value: MODE_EXTRA, label: "Allow extra ingredients" },
];

export const SOURCE_CREATE = "create";
export const SOURCE_ONLINE = "online";
export type Source = typeof SOURCE_CREATE | typeof SOURCE_ONLINE;
export const SOURCES: { value: Source; label: string }[] = [
  { value: SOURCE_CREATE, label: "Create new recipes" },
  { value: SOURCE_ONLINE, label: "Find recipes online" },
];

export const LOCATIONS = [
  { value: "pantry", label: "Pantry" },
  { value: "fridge", label: "Fridge" },
  { value: "freezer", label: "Freezer" },
] as const;
export type StorageLocation = (typeof LOCATIONS)[number]["value"];

export const EFFORT_LABELS: Record<string, string> = {
  low: "Low effort",
  medium: "Medium effort",
  high: "High effort",
};
export const CLEANUP_LABELS: Record<string, string> = {
  minimal: "Minimal cleanup",
  moderate: "Moderate cleanup",
  heavy: "Heavy cleanup",
};

export const PURPOSES = [
  { value: "image_processing", label: "Image processing" },
  { value: "recipe_generation", label: "Recipe generation" },
] as const;
export type Purpose = (typeof PURPOSES)[number]["value"];

export const AI_PROVIDER = "gemini";
export const AI_PROVIDER_LABEL = "Google, through the Gemini models on Lovable AI (with Google Search for online recipes)";
export const SCAN_MAX_BYTES = 3_500_000;
export const MAX_MESSAGE_CHARS = 500;
export const MAX_EXCLUSIONS = 50;

export const TIME_ERROR = `Enter a whole number of minutes from ${MIN_MINUTES} to ${MAX_MINUTES}, or clear the time filter.`;

export function parseMode(raw: unknown): Mode {
  return raw === MODE_EXTRA ? MODE_EXTRA : MODE_HAVE;
}

/** Validate the optional cooking-time limit. */
export function parseTimeLimit(raw: string | null | undefined): { minutes: number | null; error: string } {
  let value = (raw ?? "").trim();
  if (!value) return { minutes: null, error: "" };
  value = value.replace(/^0+/, "") || "0";
  if (value.length > String(MAX_MINUTES).length || !/^[0-9]+$/.test(value)) {
    return { minutes: null, error: TIME_ERROR };
  }
  const minutes = Number(value);
  if (minutes < MIN_MINUTES || minutes > MAX_MINUTES) return { minutes: null, error: TIME_ERROR };
  return { minutes, error: "" };
}

/** Today's calendar date (YYYY-MM-DD) in the app's time zone. */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function daysLeft(expirationDate: string | null, today: string): number | null {
  if (!expirationDate) return null;
  const a = Date.parse(`${expirationDate}T00:00:00Z`);
  const b = Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((a - b) / 86_400_000);
}

export function isUseSoon(days: number | null): boolean {
  return days !== null && days >= 0 && days <= USE_SOON_DAYS;
}

export function dateLabel(days: number | null): string {
  if (days === null) return "No date entered";
  if (days < 0) return "Entered date has passed";
  if (days === 0) return "Use soon · today";
  if (days <= USE_SOON_DAYS) return "Use soon";
  return "Date entered";
}

export function formatDate(iso: string): string {
  const date = new Date(iso.length <= 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: iso.length <= 10 ? "UTC" : TIME_ZONE,
  }).format(date);
}

export function capFirst(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

export const USERNAME_PATTERN = /^[A-Za-z0-9@.+_-]{1,150}$/;
