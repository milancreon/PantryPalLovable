// One-shot notices shown at the top of the next page (like "Ingredient updated.").
import { useSyncExternalStore } from "react";

export interface Flash {
  id: number;
  text: string;
  error: boolean;
  seenPath: string | null;
  fromPath: string | null;
}

let current: Flash | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/**
 * Show a notice. By default it is meant for the page the app is about to open;
 * pass `stay` when the person remains on the current page.
 */
export function flash(text: string, error = false, stay = false): void {
  const here = typeof window === "undefined" ? null : window.location.pathname;
  current = { id: nextId++, text, error, seenPath: stay ? here : null, fromPath: stay ? null : here };
  emit();
}

/** Keep the notice while the page that shows it is open; drop it on the next navigation. */
export function markFlashSeen(path: string): void {
  if (!current) return;
  if (current.seenPath === null) {
    if (path !== current.fromPath) current.seenPath = path;
  } else if (current.seenPath !== path) {
    current = null;
    emit();
  }
}

export function useFlash(): Flash | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => null,
  );
}
