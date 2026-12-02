import { Notice } from 'obsidian';
import type { App, TFile } from 'obsidian';

import type { PageEditor, PageProposal } from '../../app/pageEditor';
import { isEmpty } from '../../app/pageEditor';
import type { Strings } from './i18n';
import { errorKindOf } from './i18n';
import { PageEditModal } from './pageEditModal';
import type { Status } from './status';

/**
 * "Edit this page" from start to end: ask, show the preview, apply on yes.
 * The status bar shows the wait; a page with nothing to change says so.
 */
export class PageEditFlow {
  constructor(
    private readonly app: App,
    private readonly editor: PageEditor,
    private readonly status: Status,
    private readonly strings: Strings,
  ) {}

  async run(page: TFile): Promise<void> {
    const proposal = await this.ask(page.path);
    if (!proposal) return;
    if (isEmpty(proposal.edit, proposal.summary)) {
      new Notice(this.strings.pageEdit.nothing);
      return;
    }
    new PageEditModal(this.app, this.strings.pageEdit, proposal, () => void this.apply(proposal)).open();
  }

  private async ask(path: string): Promise<PageProposal | undefined> {
    this.status.working();
    try {
      return await this.editor.propose(path);
    } catch (error) {
      this.fail(error);
      return undefined;
    } finally {
      this.status.idle();
    }
  }

  private async apply(proposal: PageProposal): Promise<void> {
    try {
      await this.editor.apply(proposal);
      new Notice(this.strings.pageEdit.done);
    } catch (error) {
      this.fail(error);
    }
  }

  private fail(error: unknown): void {
    const kind = errorKindOf(error);
    this.status.error(kind, this.strings.errors[kind]);
    new Notice(this.strings.errors[kind]);
  }
}
