import type { AppSettings, Collection, Entry } from '../../domain/types';
import type { DictionaryStorageAdapter } from '../ports/storage-adapter';
import { getLocalLibraryKey, hasUnassignedLegacyLibrary, importUnassignedLegacyLibrary, migrateLocalLibrary, readLocalLibrary, writeLocalLibrary } from '../local-library';
import { readSharedPreferences, writeSharedPreferences } from '../../platform/shared-preferences';

export class LocalStorageAdapter implements DictionaryStorageAdapter {
  readonly mode = 'localstorage' as const;
  private readonly storageKey: string;

  constructor(userId: string) {
    this.storageKey = getLocalLibraryKey(userId);
  }

  private readState() {
    const state=readLocalLibrary(this.storageKey);
    const shared=readSharedPreferences();
    if(shared?.language||shared?.theme){
      state.settings={
        ...state.settings,
        ...(shared.language?{interfaceLanguage:shared.language}:{}),
        ...(shared.theme?{theme:shared.theme}:{})
      };
    }
    return state;
  }

  private writeState(state:ReturnType<typeof readLocalLibrary>):void {
    const shared=readSharedPreferences();
    writeLocalLibrary(state,this.storageKey,{
      omitInterfaceLanguage:Boolean(shared?.language),
      omitTheme:Boolean(shared?.theme)
    });
  }

  async init(): Promise<void> {
    if (typeof localStorage === 'undefined') {
      throw new Error('O armazenamento local não está disponível neste navegador.');
    }
    const probe = '__dictionary_storage_probe__';
    localStorage.setItem(probe, 'ok');
    localStorage.removeItem(probe);
    const migrated=migrateLocalLibrary(this.storageKey);
    const shared=readSharedPreferences();
    if(!shared?.language||!shared?.theme){
      writeSharedPreferences({
        ...(!shared?.language?{language:migrated.settings.interfaceLanguage,languageSource:"manual"}:{}),
        ...(!shared?.theme?{theme:migrated.settings.theme??"dark",themeSource:"manual"}:{})
      });
    }
    this.writeState(this.readState());
  }

  async listEntries(): Promise<Entry[]> { return this.readState().entries; }
  async getEntry(id: string): Promise<Entry | undefined> { return this.readState().entries.find((entry) => entry.id === id); }

  async saveEntry(entry: Entry): Promise<void> {
    const state = this.readState();
    const index = state.entries.findIndex((item) => item.id === entry.id);
    if (index < 0) state.entries.push(entry);
    else state.entries[index] = entry;
    this.writeState(state);
  }

  async deleteEntry(id: string): Promise<void> {
    const state = this.readState();
    state.entries = state.entries.filter((entry) => entry.id !== id);
    this.writeState(state);
  }

  async listCollections(): Promise<Collection[]> { return this.readState().collections; }

  async saveCollection(collection: Collection): Promise<void> {
    const state = this.readState();
    const index = state.collections.findIndex((item) => item.id === collection.id);
    if (index < 0) state.collections.push(collection);
    else state.collections[index] = collection;
    this.writeState(state);
  }

  async getSettings(): Promise<AppSettings> { return this.readState().settings; }

  async saveSettings(settings: AppSettings): Promise<void> {
    writeSharedPreferences({theme:settings.theme,themeSource:"manual"});
    const state = this.readState();
    state.settings = settings;
    const shared=readSharedPreferences();
    if(shared?.theme)state.settings={...settings,theme:shared.theme};
    this.writeState(state);
  }

  async replaceAll(entries: Entry[], collections: Collection[], settings: AppSettings): Promise<void> {
    const state={version:2 as const,entries,collections,settings};
    this.writeState(state);
  }

  hasUnassignedLegacyLibrary(): boolean {
    return hasUnassignedLegacyLibrary();
  }

  async importUnassignedLegacyLibrary(): Promise<void> {
    importUnassignedLegacyLibrary(this.storageKey);
  }
}
