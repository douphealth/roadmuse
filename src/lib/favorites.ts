// Favorite drives, kept in this browser (no account), next to the engine's saved routes.
import { useSyncExternalStore } from "react";

const KEY = "rm.favorites.1";
const listeners = new Set<() => void>();
const EMPTY: readonly string[] = [];
let cache: readonly string[] | null = null;

export function parseFavorites(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return [...new Set(list.filter((x): x is string => typeof x === "string" && x.length < 60))];
  } catch {
    return [];
  }
}

/** Adds the drive when it is not a favorite yet, removes it when it is. Newest first. */
export function toggleFavorite(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [id, ...list];
}

function read(): readonly string[] {
  if (cache) return cache;
  try {
    cache = parseFavorites(window.localStorage.getItem(KEY));
  } catch {
    cache = [];
  }
  return cache;
}

/** Returns false when the browser refuses to store (private mode, full storage). */
export function setFavorite(id: string): boolean {
  const next = toggleFavorite(read(), id);
  let kept = true;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    kept = false;
  }
  cache = next;
  listeners.forEach((l) => l());
  return kept;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const other = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", other);
  };
}

/** For tests: forget what was read, so the next read comes from storage again. */
export function forgetFavorites() {
  cache = null;
}

export function useFavorites(): readonly string[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
