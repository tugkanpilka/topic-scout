import { Modal } from 'obsidian';
import type { App } from 'obsidian';

import type { PageProposal } from '../../app/pageEditor';
import type { PageView, SectionPlan } from '../../core/model';
import type { PageEditStrings } from './i18n';

/** How much of a note the preview shows. */
const SNIPPET_LENGTH = 90;

/**
 * What "Edit this page" would change, before anything changes: the new
 * sections with the notes that move into them, and the summary. "Apply"
 * writes it all; closing or "Cancel" leaves the page as it is.
 */
export class PageEditModal extends Modal {
  constructor(
    app: App,
    private readonly strings: PageEditStrings,
    private readonly proposal: PageProposal,
    private readonly onApply: () => void,
  ) {
    super(app);
  }

  override onOpen(): void {
    this.titleEl.setText(this.strings.title(this.proposal.view.topic.name));
    this.renderSections();
    this.renderSummary();
    this.renderButtons();
  }

  override onClose(): void {
    this.contentEl.empty();
  }

  private renderSections(): void {
    const { newSections } = this.proposal.edit;
    if (newSections.length === 0) return;
    this.contentEl.createEl('h3', { text: this.strings.newSections });
    newSections.forEach((section) => this.renderSection(section));
  }

  private renderSection(section: SectionPlan): void {
    const box = this.contentEl.createDiv({ cls: 'topic-scout-preview-section' });
    box.createEl('p').createEl('strong', { text: section.name });
    if (section.description) box.createEl('p', { text: section.description, cls: 'setting-item-description' });
    const list = box.createEl('ul');
    notesOf(this.proposal.view, section).forEach((text) => list.createEl('li', { text }));
  }

  private renderSummary(): void {
    const { paragraphs } = this.proposal.summary;
    if (paragraphs.length === 0) return;
    this.contentEl.createEl('h3', { text: this.strings.summary });
    paragraphs.forEach((sentences) => this.contentEl.createEl('p', { text: sentences.map((sentence) => sentence.text).join(' ') }));
  }

  private renderButtons(): void {
    const row = this.contentEl.createDiv({ cls: 'modal-button-container' });
    row.createEl('button', { text: this.strings.cancel }).addEventListener('click', () => this.close());
    const apply = row.createEl('button', { text: this.strings.apply, cls: 'mod-cta' });
    apply.addEventListener('click', () => {
      this.close();
      this.onApply();
    });
  }
}

/** The words of the notes that move into a section, shortened. */
function notesOf(view: PageView, section: SectionPlan): string[] {
  return view.notes
    .filter((note) => section.noteIds.includes(note.id))
    .map((note) => (note.text.length > SNIPPET_LENGTH ? `${note.text.slice(0, SNIPPET_LENGTH)}…` : note.text));
}
