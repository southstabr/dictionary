import type { AppSettings, Collection, Entry } from '../domain/types';
import { DEFAULT_APP_SETTINGS, DEFAULT_DICTIONARY_DISPLAY, normaliseDictionaryDisplay, normaliseInterfaceLanguage, normaliseInterfaceTextScale, normalisePartOfSpeechOptions, normaliseSmallTextFont } from '../domain/defaults';

export const LOCAL_LIBRARY_KEY_PREFIX = 'personal-dictionary.library.v3:';
export const LOCAL_LIBRARY_KEY = LOCAL_LIBRARY_KEY_PREFIX + 'local-development';
export const LEGACY_LOCAL_LIBRARY_KEY = 'personal-dictionary.library.v2';
const FORMER_LOCAL_LIBRARY_KEY = 'lexora.library.v2';
const UNASSIGNED_LEGACY_KEYS = [LEGACY_LOCAL_LIBRARY_KEY, FORMER_LOCAL_LIBRARY_KEY] as const;

export interface LocalLibraryState {
  version: 2;
  entries: Entry[];
  collections: Collection[];
  settings: AppSettings;
}

export function getLocalLibraryKey(userId: string): string {
  const owner = String(userId || '').trim().toLowerCase();
  if (owner !== 'local-development' &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(owner)) {
    throw new Error('A verified Southstabr account identity is required for local dictionary storage.');
  }
  return LOCAL_LIBRARY_KEY_PREFIX + owner;
}

export function createEmptyLocalLibrary(): LocalLibraryState {
  return {
    version: 2,
    entries: [],
    collections: [],
    settings: { ...DEFAULT_APP_SETTINGS, seeded: true },
  };
}

function parseLocalLibrary(raw: string): LocalLibraryState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('The local dictionary file cannot be read. The data has been preserved for diagnostics.');
  }

  if (
    typeof parsed !== 'object' || parsed === null ||
    !('version' in parsed) || parsed.version !== 2 ||
    !('entries' in parsed) || !Array.isArray(parsed.entries) ||
    !('collections' in parsed) || !Array.isArray(parsed.collections) ||
    !('settings' in parsed) || typeof parsed.settings !== 'object' || parsed.settings === null
  ) {
    throw new Error('The local library structure does not match the current Personal Dictionary format.');
  }

  const state = parsed as LocalLibraryState;
  const savedSettings = { ...state.settings } as AppSettings & { defaultLanguage?: string; writingDirection?: string };
  delete savedSettings.defaultLanguage;
  delete savedSettings.writingDirection;
  return {
    ...state,
    collections: state.collections.map((collection) => ({
      ...collection,
      format: collection.format === 'monograph' ? 'monograph' : 'compendium',
      display: normaliseDictionaryDisplay(collection.display ?? DEFAULT_DICTIONARY_DISPLAY),
    })),
    settings: {
      ...DEFAULT_APP_SETTINGS,
      ...savedSettings,
      fontScale: normaliseInterfaceTextScale(savedSettings.fontScale),
      smallTextFont: normaliseSmallTextFont(savedSettings.smallTextFont),
      interfaceLanguage: normaliseInterfaceLanguage(savedSettings.interfaceLanguage),
      partOfSpeechOptions: normalisePartOfSpeechOptions((state.settings as AppSettings & { partOfSpeechOptions?: unknown }).partOfSpeechOptions),
    },
  };
}

/** Reads only the authenticated account's namespace; unassigned legacy keys are never fallbacks. */
export function readLocalLibrary(storageKey: string = LOCAL_LIBRARY_KEY): LocalLibraryState {
  const raw = localStorage.getItem(storageKey);
  return raw ? parseLocalLibrary(raw) : createEmptyLocalLibrary();
}

export function writeLocalLibrary(
  state: LocalLibraryState,
  storageKey: string = LOCAL_LIBRARY_KEY,
  options: { omitInterfaceLanguage?: boolean; omitTheme?: boolean } = {},
): void {
  try {
    const settings: Record<string, unknown> = {
      ...state.settings,
      partOfSpeechOptions: normalisePartOfSpeechOptions(state.settings.partOfSpeechOptions),
    };
    if (options.omitInterfaceLanguage) delete settings.interfaceLanguage;
    else settings.interfaceLanguage = normaliseInterfaceLanguage(state.settings.interfaceLanguage);
    if (options.omitTheme) delete settings.theme;
    localStorage.setItem(storageKey, JSON.stringify({
      ...state,
      collections: state.collections.map((collection) => ({
        ...collection,
        format: collection.format === 'monograph' ? 'monograph' : 'compendium',
      })),
      settings,
    }));
  } catch {
    throw new Error('Your browser could not save the local library. Check available storage and site permissions.');
  }
}

/** Initialises only the selected account namespace. It never claims the old shared device library. */
export function migrateLocalLibrary(storageKey: string = LOCAL_LIBRARY_KEY): LocalLibraryState {
  const exists = localStorage.getItem(storageKey) !== null;
  const state = readLocalLibrary(storageKey);
  if (!exists) writeLocalLibrary(state, storageKey);
  return state;
}

export function hasUnassignedLegacyLibrary(): boolean {
  return UNASSIGNED_LEGACY_KEYS.some((key) => localStorage.getItem(key) !== null);
}

/** Explicit migration only. The caller must obtain the current account's consent before invoking it. */
export function importUnassignedLegacyLibrary(storageKey: string = LOCAL_LIBRARY_KEY): LocalLibraryState {
  const existingRaw = localStorage.getItem(storageKey);
  const existing = existingRaw ? parseLocalLibrary(existingRaw) : createEmptyLocalLibrary();
  if (existing.entries.length > 0 || existing.collections.length > 0) {
    throw new Error('The current account already has a library. Export or merge the libraries manually; no data was overwritten.');
  }

  const sourceKey = UNASSIGNED_LEGACY_KEYS.find((key) => localStorage.getItem(key) !== null);
  if (!sourceKey) throw new Error('No unassigned older library is available.');

  const raw = localStorage.getItem(sourceKey);
  if (!raw) return existing;
  const legacy = parseLocalLibrary(raw);
  writeLocalLibrary(legacy, storageKey);
  const verified = readLocalLibrary(storageKey);
  if (verified.entries.length !== legacy.entries.length || verified.collections.length !== legacy.collections.length) {
    throw new Error('The legacy library copy could not be verified. The original data remains preserved.');
  }
  localStorage.removeItem(sourceKey);
  return verified;
}
