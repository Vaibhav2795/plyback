'use client';

// Which bottom sheet is open (only one at a time), and how many dialogs are showing.
import { useSyncExternalStore } from 'react';

let sheet: string | null = null;
let dialogs = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Opens a sheet by name, closing any other. */
export function openSheet(name: string) {
  sheet = name;
  notify();
}
export function closeSheet(name: string) {
  if (sheet !== name) return;
  sheet = null;
  notify();
}
/** Dialogs report themselves while mounted, so automatic prompts can wait for them. */
export function registerDialog() {
  dialogs++;
  notify();
  return () => {
    dialogs--;
    notify();
  };
}
export const currentSheet = () => sheet;
export const anyOverlayOpen = () => sheet !== null || dialogs > 0;

/** Whether the named sheet is open, with functions to open and close it. */
export function useSheet(name: string) {
  const open = useSyncExternalStore(
    subscribe,
    () => sheet === name,
    () => false,
  );
  return { open, show: () => openSheet(name), hide: () => closeSheet(name) };
}

/** Re-renders when any sheet or dialog opens or closes. */
export const useOverlayState = () => useSyncExternalStore(subscribe, anyOverlayOpen, () => false);
