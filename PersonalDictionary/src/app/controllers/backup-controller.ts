import type { AppRuntime } from '../core/runtime-contract';
import { createBackup, downloadBackup, parseBackup } from '../../data/backup';

export class BackupController {
  constructor(private readonly runtime: AppRuntime) {}

  triggerPicker(): void {
    this.runtime.root.querySelector<HTMLInputElement>('#backup-file')?.click();
  }

  async handleChange(event: Event): Promise<void> {
    const target = event.target as HTMLInputElement;
    if (target.type !== 'file' || target.id !== 'backup-file') return;
    const file = target.files?.[0];
    if (!file) return;

    try {
      const payload = await parseBackup(file);
      this.runtime.state.modal = { type: 'import', payload, filename: file.name };
      this.runtime.render();
    } catch (error) {
      this.runtime.notify(error instanceof Error ? error.message : 'Could not import the backup.', 'error');
    } finally {
      target.value = '';
    }
  }

  requestLegacyImport(): void {
    if (!this.runtime.store.hasUnassignedLegacyLibrary()) {
      this.runtime.notify('No unassigned older library is available.', 'info');
      return;
    }
    if (this.runtime.state.entries.length > 0 || this.runtime.state.collections.length > 0) {
      this.runtime.notify('This account already has a library. The older device data has been kept separate.', 'info');
      return;
    }
    this.runtime.state.modal = { type: 'legacy-import' };
    this.runtime.render();
  }

  async confirmLegacyImport(): Promise<void> {
    if (this.runtime.state.modal?.type !== 'legacy-import') return;
    try {
      await this.runtime.store.importUnassignedLegacyLibrary();
      await this.runtime.refresh();
      this.runtime.state.modal = null;
      this.runtime.state.view = 'library';
      this.runtime.state.exerciseId = this.runtime.state.entries[0]?.id;
      this.runtime.notify('The older library was imported into this account.');
    } catch (error) {
      this.runtime.notify(error instanceof Error ? error.message : 'Could not import the older library.', 'error');
    }
  }

  async confirmImport(): Promise<void> {
    if (this.runtime.state.modal?.type !== 'import') return;
    try {
      const payload = this.runtime.state.modal.payload;
      await this.runtime.store.replaceAll(payload.entries, payload.collections, { ...payload.settings, seeded: true });
      await this.runtime.refresh();
      this.runtime.state.modal = null;
      this.runtime.state.view = 'library';
      this.runtime.state.exerciseId = this.runtime.state.entries[0]?.id;
      this.runtime.notify('Backup imported and validated successfully.');
    } catch (error) {
      this.runtime.notify(error instanceof Error ? error.message : 'Could not replace the library.', 'error');
    }
  }

  async exportBackup(): Promise<void> {
    try {
      const [entries, collections, settings] = await Promise.all([
        this.runtime.store.listEntries(),
        this.runtime.store.listCollections(),
        this.runtime.store.getSettings(),
      ]);
      downloadBackup(createBackup(entries, collections, settings));
      await this.runtime.store.saveSettings({ ...settings, lastBackupAt: new Date().toISOString() });
      await this.runtime.refresh();
      this.runtime.notify('Backup is ready to save.');
    } catch (error) {
      this.runtime.notify(error instanceof Error ? error.message : 'Could not export the backup.', 'error');
    }
  }
}
