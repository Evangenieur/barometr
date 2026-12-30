import { useState, useSyncExternalStore } from 'react';

const KEY = 'barometr.favorites';
const EMPTY: string[] = [];
const listeners = new Set<() => void>();
let favorites: string[] | null = null;

function load(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((c): c is string => typeof c === 'string') : [];
  } catch {
    return []; // storage blocked or unreadable
  }
}

function subscribe(listener: () => void): () => void {
  // Another tab changed the list
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    favorites = null;
    listener();
  };
  listeners.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Country codes starred on this device, in the order they were added */
export function useFavorites(): string[] {
  return useSyncExternalStore(subscribe, () => (favorites ??= load()), () => EMPTY);
}

export function toggleFavorite(geoCode: string): void {
  // From memory, so that the list also works when storage is blocked
  const current = favorites ?? load();
  favorites = current.includes(geoCode) ? current.filter((c) => c !== geoCode) : [...current, geoCode];
  try {
    localStorage.setItem(KEY, JSON.stringify(favorites));
  } catch { /* storage blocked: the list lasts for this visit */ }
  listeners.forEach((l) => l());
}

const OPEN_KEY = 'barometr.favorites.open';
let isOpen = false;

/** Whether the favourites are unfolded in the rankings: folded at first, then as last left on this device */
export function useFavoritesOpen(): [boolean, () => void] {
  const [open, setOpen] = useState(() => {
    try {
      isOpen = localStorage.getItem(OPEN_KEY) === '1';
    } catch { /* storage blocked: the choice lasts for this visit */ }
    return isOpen;
  });
  const toggle = () => {
    isOpen = !open;
    setOpen(isOpen);
    try {
      localStorage.setItem(OPEN_KEY, isOpen ? '1' : '0');
    } catch { /* storage blocked: the choice lasts for this visit */ }
  };
  return [open, toggle];
}
