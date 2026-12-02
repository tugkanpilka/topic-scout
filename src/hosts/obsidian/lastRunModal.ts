import { Modal, Notice } from 'obsidian';
import type { App } from 'obsidian';

import type { LastRunStrings } from './i18n';

/**
 * The last run, step by step, to explain a wrong or missing suggestion in a
 * minute: shown as text the person can copy into a bug report. It says that
 * the record stays on this computer, because it holds the person's notes.
 */
export class LastRunModal extends Modal {
  constructor(
    app: App,
    private readonly strings: LastRunStrings,
    private readonly trace: string | undefined,
  ) {
    super(app);
  }

  override onOpen(): void {
    this.titleEl.setText(this.strings.title);
    if (this.trace === undefined) {
      this.contentEl.createEl('p', { text: this.strings.noRun });
      return;
    }
    this.contentEl.createEl('p', { text: this.strings.staysLocal, cls: 'topic-scout-last-run-note' });
    this.contentEl.createEl('pre', { text: this.trace, cls: 'topic-scout-last-run' });
    this.addCopyButton(this.trace);
  }

  override onClose(): void {
    this.contentEl.empty();
  }

  private addCopyButton(trace: string): void {
    const row = this.contentEl.createDiv({ cls: 'modal-button-container' });
    const button = row.createEl('button', { text: this.strings.copy, cls: 'mod-cta' });
    button.addEventListener('click', () => {
      void navigator.clipboard.writeText(trace).then(() => new Notice(this.strings.copied));
    });
  }
}
