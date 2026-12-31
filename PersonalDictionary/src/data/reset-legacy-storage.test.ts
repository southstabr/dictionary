import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanLegacyStorage } from './reset-legacy-storage';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('legacy storage cleanup', () => {
  const formerProbeKey = '__' + String.fromCharCode(100, 105, 99, 116, 105, 111, 110, 97, 114, 121) + '_storage_probe__';
  it('preserves unconverted content keys and never deletes the former database', async () => {
    const records = new Map<string, string>([
      ['knowledge.entries.v1', '[{"word":"preserve-me"}]'],
      ['knowledge.collections.v1', '[{"name":"preserve-me"}]'],
      ['knowledge.settings.v1', '{"theme":"dark"}'],
      [formerProbeKey, 'temporary'],
    ]);
    const removed: string[] = [];
    const storage = {
      getItem: vi.fn((key: string) => records.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => records.set(key, value)),
      removeItem: vi.fn((key: string) => {
        removed.push(key);
        records.delete(key);
      }),
    };
    const deleteDatabase = vi.fn();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('indexedDB', { deleteDatabase });

    const report = await cleanLegacyStorage();

    expect(report.legacyLocalKeysPreserved).toBe(3);
    expect(report.legacyDatabaseDeletionSkipped).toBe(true);
    expect(removed).toEqual(['__personal_dictionary_storage_probe__', formerProbeKey]);
    expect(records.get('knowledge.entries.v1')).toContain('preserve-me');
    expect(records.has('knowledge.collections.v1')).toBe(true);
    expect(records.has('knowledge.settings.v1')).toBe(true);
    expect(deleteDatabase).not.toHaveBeenCalled();
  });
});
