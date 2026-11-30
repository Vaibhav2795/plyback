// One toast at a time: "Undo" after a removal, or "Refresh" when a new version is ready.
import { useSyncExternalStore } from 'react';

export interface ToastState {
  id: number;
  message: string;
  /** Without one, the toast is just a message (e.g. "Link copied ✓"). */
  actionLabel?: string;
  action?: () => void;
  /** Milliseconds before it hides by itself, or null to stay until acted on or dismissed. */
  duration: number | null;
}

export const UNDO_MS = 5000;

let current: ToastState | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/** Shows a toast, replacing any already showing. */
export function showToast(toast: Omit<ToastState, 'id'>) {
  current = { ...toast, id: nextId++ };
  emit();
}

/** Shows `message` with an Undo button for five seconds. */
export const showUndo = (message: string, undo: () => void) => showToast({ message, actionLabel: 'Undo', action: undo, duration: UNDO_MS });

/** Hides the toast, if it is still the one given. */
export function dismissToast(id?: number) {
  if (!current || (id != null && current.id !== id)) return;
  current = null;
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useToast = () =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
