import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APP_SETTINGS } from '../domain/defaults';
import {
  getLocalLibraryKey, hasUnassignedLegacyLibrary, importUnassignedLegacyLibrary,
  LEGACY_LOCAL_LIBRARY_KEY, LOCAL_LIBRARY_KEY, migrateLocalLibrary, readLocalLibrary,
  writeLocalLibrary,
} from './local-library';

const formerKey = 'lexora.library.v2';
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
let values: Map<string, string>;

beforeEach(() => {
  values = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, String(value)); },
    removeItem: (key: string) => { values.delete(key); },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('account-scoped local library storage', () => {
  it('derives distinct storage namespaces from verified account identities', () => {
    expect(getLocalLibraryKey(USER_A)).not.toBe(getLocalLibraryKey(USER_B));
    expect(getLocalLibraryKey('local-development')).toBe(LOCAL_LIBRARY_KEY);
    expect(() => getLocalLibraryKey('')).toThrow('verified Southstabr account identity');
    expect(() => getLocalLibraryKey('not-an-account')).toThrow('verified Southstabr account identity');
  });

  it('does not automatically expose or claim the old shared device library', () => {
    const legacy = {
      version: 2,
      entries: [{ id: 'saved-entry', term: 'steadfast' }],
      collections: [{ id: 'saved-dictionary', name: 'English', entryIds: ['saved-entry'] }],
      settings: { ...DEFAULT_APP_SETTINGS, seeded: true },
    };
    values.set(LEGACY_LOCAL_LIBRARY_KEY, JSON.stringify(legacy));
    values.set(formerKey, JSON.stringify({ ...legacy, entries: [{ id: 'older-copy', term: 'older' }] }));

    const accountLibrary = migrateLocalLibrary(getLocalLibraryKey(USER_A));

    expect(accountLibrary.entries).toEqual([]);
    expect(hasUnassignedLegacyLibrary()).toBe(true);
    expect(values.has(LEGACY_LOCAL_LIBRARY_KEY)).toBe(true);
    expect(values.has(formerKey)).toBe(true);
  });

  it('keeps two accounts on the same browser completely separate', () => {
    const accountAKey = getLocalLibraryKey(USER_A);
    const accountBKey = getLocalLibraryKey(USER_B);
    const entry = { id: 'private-entry', term: 'steadfast' } as never;

    writeLocalLibrary({
      version: 2, entries: [entry], collections: [],
      settings: { ...DEFAULT_APP_SETTINGS, seeded: true },
    }, accountAKey);

    expect(readLocalLibrary(accountAKey).entries).toEqual([entry]);
    expect(readLocalLibrary(accountBKey).entries).toEqual([]);
  });

  it('imports unassigned legacy data only after an explicit call and removes only the claimed source', () => {
    const previous = {
      version: 2,
      entries: [{ id: 'saved-entry', term: 'steadfast' }],
      collections: [{ id: 'saved-dictionary', name: 'English', entryIds: ['saved-entry'] }],
      settings: { ...DEFAULT_APP_SETTINGS, seeded: true },
    };
    values.set(LEGACY_LOCAL_LIBRARY_KEY, JSON.stringify(previous));
    values.set(formerKey, JSON.stringify({ ...previous, entries: [{ id: 'unclaimed-copy', term: 'older' }] }));

    const imported = importUnassignedLegacyLibrary(getLocalLibraryKey(USER_A));

    expect(imported.entries).toEqual(previous.entries);
    expect(imported.collections[0].id).toBe('saved-dictionary');
    expect(values.has(LEGACY_LOCAL_LIBRARY_KEY)).toBe(false);
    expect(values.has(formerKey)).toBe(true);
  });

  it('refuses to overwrite an existing account library when legacy data is claimed', () => {
    const accountKey = getLocalLibraryKey(USER_A);
    const current = {
      version: 2 as const,
      entries: [{ id: 'current-entry', term: 'current' }] as never[],
      collections: [],
      settings: { ...DEFAULT_APP_SETTINGS, seeded: true },
    };
    const previous = {
      version: 2,
      entries: [{ id: 'old-entry', term: 'old' }],
      collections: [],
      settings: { ...DEFAULT_APP_SETTINGS, seeded: true },
    };
    writeLocalLibrary(current, accountKey);
    values.set(LEGACY_LOCAL_LIBRARY_KEY, JSON.stringify(previous));

    expect(() => importUnassignedLegacyLibrary(accountKey)).toThrow('already has a library');
    expect(readLocalLibrary(accountKey).entries).toEqual(current.entries);
    expect(values.has(LEGACY_LOCAL_LIBRARY_KEY)).toBe(true);
  });

  it('does not report a successful import when another tab has already claimed the legacy source', () => {
    expect(() => importUnassignedLegacyLibrary(getLocalLibraryKey(USER_A))).toThrow('No unassigned older library');
    expect(readLocalLibrary(getLocalLibraryKey(USER_A)).entries).toEqual([]);
  });

  it('preserves malformed legacy data for diagnostics instead of deleting it', () => {
    values.set(LEGACY_LOCAL_LIBRARY_KEY, '{not-json');

    expect(() => importUnassignedLegacyLibrary(getLocalLibraryKey(USER_A))).toThrow('cannot be read');
    expect(values.get(LEGACY_LOCAL_LIBRARY_KEY)).toBe('{not-json');
    expect(values.has(getLocalLibraryKey(USER_A))).toBe(false);
  });
});
