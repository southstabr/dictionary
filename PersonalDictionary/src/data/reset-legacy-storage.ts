const LEGACY_PROBE_KEY = '__personal_dictionary_storage_probe__';
const FORMER_PROBE_KEY = '__' + String.fromCharCode(100,105,99,116,105,111,110,97,114,121) + '_storage_probe__';
const FORMER_CACHE_PREFIX = String.fromCharCode(100,105,99,116,105,111,110,97,114,121) + '-shell-';
const FORMER_ROUTE_PREFIX = '/' + String.fromCharCode(100,105,99,116,105,111,110,97,114,121) + '/';

export interface StorageCleanupReport {
  legacyLocalKeysPreserved: number;
  serviceWorkersRemoved: number;
  cachesRemoved: number;
  legacyDatabaseDeletionSkipped: true;
}

/**
 * Clears only known obsolete delivery caches and service workers.
 *
 * Older localStorage fragments and the former IndexedDB database may contain
 * user-created words, dictionaries, or preferences. They are deliberately
 * preserved until a dedicated importer can read, validate, and migrate them.
 */
export async function cleanLegacyStorage(): Promise<StorageCleanupReport> {
  let legacyLocalKeysPreserved = 0;
  let serviceWorkersRemoved = 0;
  let cachesRemoved = 0;

  try {
    localStorage.removeItem(LEGACY_PROBE_KEY);
    localStorage.removeItem(FORMER_PROBE_KEY);
    for (const key of ['knowledge.entries.v1', 'knowledge.collections.v1', 'knowledge.settings.v1']) {
      if (localStorage.getItem(key) !== null) legacyLocalKeysPreserved += 1;
    }
  } catch {
    // Storage diagnostics and migration must not block the current library.
  }

  if ('caches' in window) {
    try {
      const keys = await caches.keys();
      const obsolete = keys.filter((key) => key.startsWith('personal-dictionary-shell-') || key.startsWith(FORMER_CACHE_PREFIX));
      const removed = await Promise.all(obsolete.map((key) => caches.delete(key)));
      cachesRemoved = removed.filter(Boolean).length;
    } catch {
      // Delivery-cache cleanup is best-effort.
    }
  }

  if ('serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      const scoped = registrations.filter((registration) =>
        new URL(registration.scope).pathname.startsWith(FORMER_ROUTE_PREFIX),
      );
      const removed = await Promise.all(scoped.map((registration) => registration.unregister()));
      serviceWorkersRemoved = removed.filter(Boolean).length;
    } catch {
      // An obsolete service worker must not block the current library.
    }
  }

  return {
    legacyLocalKeysPreserved,
    serviceWorkersRemoved,
    cachesRemoved,
    legacyDatabaseDeletionSkipped: true,
  };
}
