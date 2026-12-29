import { useSyncExternalStore } from 'react';

let showing = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** In-memory only: set after the deletion page was opened and the local session cleared. */
export function showAccountDeletionNotice(): void {
  if (showing) return;
  showing = true;
  emit();
}

export function clearAccountDeletionNotice(): void {
  if (!showing) return;
  showing = false;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAccountDeletionNotice(): boolean {
  return useSyncExternalStore(subscribe, () => showing, () => showing);
}
