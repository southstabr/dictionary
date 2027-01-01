import { DictionaryRepository } from './repository';
import { LocalStorageAdapter } from './adapters/local-storage-adapter';
import type { DictionaryStore } from './ports/dictionary-store';

/** Composition root: local data is namespaced by the server-verified account identity. */
export function createDictionaryStore(userId: string = 'local-development'): DictionaryStore {
  return new DictionaryRepository(new LocalStorageAdapter(userId));
}
