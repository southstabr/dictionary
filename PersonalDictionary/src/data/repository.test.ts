import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppSettings, Collection, Entry } from '../domain/types';
import { DEFAULT_APP_SETTINGS, DEFAULT_DICTIONARY_DISPLAY } from '../domain/defaults';
import { LocalStorageAdapter } from './adapters/local-storage-adapter';
import { LOCAL_LIBRARY_KEY, createEmptyLocalLibrary } from './local-library';
import { DictionaryRepository } from './repository';
import type { DictionaryStorageAdapter } from './ports/storage-adapter';

function createStorageMock(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key: string) => values.get(key) ?? null,
    key: (index: number) => [...values.keys()][index] ?? null,
    removeItem: (key: string) => { values.delete(key); },
    setItem: (key: string, value: string) => { values.set(key, String(value)); },
  } as Storage;
}

afterEach(() => vi.unstubAllGlobals());

describe('Dictionary single-store persistence', () => {
  it('starts with a genuinely empty library and default preferences', async () => {
    vi.stubGlobal('localStorage', createStorageMock());
    const store = new DictionaryRepository(new LocalStorageAdapter('local-development'));

    await store.init();

    expect(store.getStorageMode()).toBe('localstorage');
    expect(await store.listEntries()).toEqual([]);
    expect(await store.listCollections()).toEqual([]);
    expect(await store.getSettings()).toEqual({ ...DEFAULT_APP_SETTINGS, seeded: true });
  });

  it('moves only interface language and theme to shared cookies while keeping the library local', async () => {
    const storage = createStorageMock();
    storage.setItem(LOCAL_LIBRARY_KEY, JSON.stringify({
      version: 2,
      entries: [{ id: 'local-entry', term: 'steadfast' }],
      collections: [],
      settings: { ...DEFAULT_APP_SETTINGS, interfaceLanguage: 'es-AR', theme: 'light', fontScale: 1.12, seeded: true },
    }));
    let shared = null as { language: 'pt-BR' | 'es-AR' | 'en-CA' | null; theme: 'light' | 'dark' | null; languageSource?: string; themeSource?: string } | null;
    let notifications = 0;
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', {
      SouthstarPreferences: {
        read: () => shared,
        write: (patch: Partial<NonNullable<typeof shared>>) => { shared = { language: null, theme: null, ...shared, ...patch }; return true; },
        notify: () => { notifications += 1; return true; },
      },
    });
    const store = new DictionaryRepository(new LocalStorageAdapter('local-development'));
    await store.init();

    const settings = await store.getSettings();
    const persisted = JSON.parse(storage.getItem(LOCAL_LIBRARY_KEY) ?? '{}');
    expect(settings.interfaceLanguage).toBe('es-AR');
    expect(settings.theme).toBe('light');
    expect(settings.fontScale).toBe(1.12);
    expect(shared?.language).toBe('es-AR');
    expect(shared?.theme).toBe('light');
    expect(persisted.entries).toEqual([{ id: 'local-entry', term: 'steadfast' }]);
    expect(persisted.settings).not.toHaveProperty('interfaceLanguage');
    expect(persisted.settings).not.toHaveProperty('theme');

    await store.saveSettings({ ...settings, theme: 'dark' });
    expect((await store.getSettings()).theme).toBe('dark');
    expect(JSON.parse(storage.getItem(LOCAL_LIBRARY_KEY) ?? '{}').settings).not.toHaveProperty('theme');
    expect(notifications).toBeGreaterThan(0);
  });

  it('normalises the removed Maximum size and adds the small-text default to older local data', async () => {
    const storage = createStorageMock();
    storage.setItem(LOCAL_LIBRARY_KEY, JSON.stringify({
      version: 2,
      entries: [],
      collections: [],
      settings: { key: 'app', interfaceLanguage: 'en-CA', fontScale: 1.4, seeded: true },
    }));
    vi.stubGlobal('localStorage', storage);
    const store = new DictionaryRepository(new LocalStorageAdapter('local-development'));
    await store.init();

    const settings = await store.getSettings();
    expect(settings.fontScale).toBe(1.5);
    expect(settings.smallTextFont).toBe('legible');
  });

  it('persists entries, collections and settings in one versioned envelope', async () => {
    const storage = createStorageMock();
    vi.stubGlobal('localStorage', storage);
    const store = new DictionaryRepository(new LocalStorageAdapter('local-development'));
    await store.init();

    const entry = { id: 'entry-1', term: 'clarity' } as unknown as Entry;
    const collection = { id: 'collection-1', name: 'English', entryIds: ['entry-1'] } as unknown as Collection;
    const settings = { ...DEFAULT_APP_SETTINGS, fontScale: 1.1 } as AppSettings;

    await store.saveEntry(entry);
    await store.saveCollection(collection);
    await store.saveSettings(settings);

    const persisted = JSON.parse(storage.getItem(LOCAL_LIBRARY_KEY) ?? '{}');
    expect(persisted.version).toBe(2);
    expect(persisted.entries).toEqual([entry]);
    expect(persisted.collections).toEqual([{ ...collection, format: 'compendium', display: DEFAULT_DICTIONARY_DISPLAY }]);
    expect(persisted.settings.fontScale).toBe(1.1);
  });

  it('isolates two authenticated accounts that share one browser storage origin', async () => {
    const storage = createStorageMock();
    vi.stubGlobal('localStorage', storage);
    const first = new DictionaryRepository(new LocalStorageAdapter('11111111-1111-4111-8111-111111111111'));
    const second = new DictionaryRepository(new LocalStorageAdapter('22222222-2222-4222-8222-222222222222'));
    await first.init();
    await second.init();

    await first.saveEntry({ id: 'private-to-first', term: 'steadfast' } as unknown as Entry);

    expect(await first.listEntries()).toHaveLength(1);
    expect(await second.listEntries()).toEqual([]);
  });

  it('removes deleted entries from every collection without touching other entries', async () => {
    vi.stubGlobal('localStorage', createStorageMock());
    const store = new DictionaryRepository(new LocalStorageAdapter('local-development'));
    await store.init();
    const first = { id: 'entry-1', term: 'clarity' } as unknown as Entry;
    const second = { id: 'entry-2', term: 'nuance' } as unknown as Entry;
    const collection = { id: 'collection-1', name: 'English', entryIds: ['entry-1', 'entry-2'] } as unknown as Collection;
    await store.saveEntry(first);
    await store.saveEntry(second);
    await store.saveCollection(collection);

    await store.deleteEntry('entry-1');

    expect(await store.listEntries()).toEqual([second]);
    expect((await store.listCollections())[0].entryIds).toEqual(['entry-2']);
  });

  it('deletes an entry and its dictionary links with one atomic state replacement', async () => {
    const entry = { id: 'entry-atomic', term: 'clarity' } as Entry;
    const collection = { id: 'dictionary-atomic', name: 'English', entryIds: [entry.id] } as Collection;
    const settings = { ...DEFAULT_APP_SETTINGS, seeded: true };
    const replaceAll = vi.fn(async () => undefined);
    const deleteEntry = vi.fn(async () => undefined);
    const saveCollection = vi.fn(async () => undefined);
    const adapter = {
      mode: 'localstorage',
      listEntries: async () => [entry],
      listCollections: async () => [collection],
      getSettings: async () => settings,
      replaceAll,
      deleteEntry,
      saveCollection,
    } as unknown as DictionaryStorageAdapter;
    const store = new DictionaryRepository(adapter);

    await store.deleteEntry(entry.id);

    expect(replaceAll).toHaveBeenCalledOnce();
    expect(replaceAll).toHaveBeenCalledWith([], [{ ...collection, entryIds: [] }], settings);
    expect(deleteEntry).not.toHaveBeenCalled();
    expect(saveCollection).not.toHaveBeenCalled();
  });

  it('represents an absent library with a stable empty envelope', () => {
    expect(createEmptyLocalLibrary().entries).toEqual([]);
    expect(createEmptyLocalLibrary().collections).toEqual([]);
  });

  it('refuses to silently overwrite an invalid local envelope', async () => {
    const storage = createStorageMock();
    storage.setItem(LOCAL_LIBRARY_KEY, '{broken');
    vi.stubGlobal('localStorage', storage);
    const store = new DictionaryRepository(new LocalStorageAdapter('local-development'));
    await expect(store.init()).rejects.toThrow('cannot be read');
    expect(storage.getItem(LOCAL_LIBRARY_KEY)).toBe('{broken');
  });
});
