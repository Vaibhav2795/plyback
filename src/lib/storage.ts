// A small typed wrapper over localStorage. Every call is safe when storage is unavailable.

/** The parsed value, or null when missing, unreadable or not JSON. */
export function readStorage<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

const fullListeners = new Set<() => void>();

/** Calls `listener` whenever a save fails because storage is full. Returns an unsubscribe. */
export function onStorageFull(listener: () => void) {
  fullListeners.add(listener);
  return () => {
    fullListeners.delete(listener);
  };
}

/** Whether an error from setItem means the browser's storage is full. */
export const isQuotaError = (error: unknown) =>
  error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED' || error.code === 22);

/**
 * Saves a value. When storage is full nothing is deleted behind the visitor's back:
 * the save fails and onStorageFull listeners are told, so the app can offer to clear old reviews.
 */
export function writeStorage(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    if (isQuotaError(error)) fullListeners.forEach((listener) => listener());
    return false;
  }
}

/** Deletes a key. */
export function removeStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to remove when storage is unavailable.
  }
}
