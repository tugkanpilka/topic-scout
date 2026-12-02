import { buildPageEditPrompt, parsePageEdit } from '../core/pageEdit';
import type { PageEditPlan, PageSummary, PageView, SectionPlan } from '../core/model';
import { buildSummaryPrompt, parseSummary } from '../core/summary';
import type { LanguageModel, PageStore } from './ports';
import type { RunTrace, TraceLog } from './trace';

/** What "Edit this page" offers: new sections and a summary, shown before anything changes. */
export interface PageProposal {
  view: PageView;
  edit: PageEditPlan;
  summary: PageSummary;
}

/**
 * "Edit this page": asks the model for new sections and a summary of one
 * topic page, then applies them only once the person said yes. Nothing is
 * written by `propose`.
 */
export class PageEditor {
  constructor(
    private readonly ports: { pages: PageStore; model: LanguageModel },
    private readonly traces: TraceLog,
  ) {}

  async propose(topicId: string): Promise<PageProposal> {
    const trace = this.traces.begin(topicId);
    const view = await this.ports.pages.readPage(topicId);
    const edit = parsePageEdit(await this.ask(trace, buildPageEditPrompt(view)), view);
    const summary = parseSummary(await this.ask(trace, buildSummaryPrompt(view)), view);
    trace.dropped = [...edit.dropped, ...summary.dropped];
    trace.outcome = isEmpty(edit, summary) ? 'empty' : 'shown';
    return { view, edit, summary };
  }

  /** New sections first (their notes move into them), then the summary. */
  async apply(proposal: PageProposal): Promise<void> {
    for (const section of proposal.edit.newSections) await this.openSection(proposal.view, section);
    if (proposal.summary.paragraphs.length > 0) await this.ports.pages.writeSummary(proposal.view.topic.id, proposal.summary);
  }

  private async ask(trace: RunTrace, request: Parameters<LanguageModel['generateJson']>[0]): Promise<unknown> {
    trace.prompt = [trace.prompt, request.prompt].filter(Boolean).join('\n\n');
    const raw = await this.ports.model.generateJson(request);
    trace.rawReply = trace.rawReply === undefined ? raw : [trace.rawReply, raw];
    return raw;
  }

  /** The section opens where its notes are filed (the page, or one of its sections). */
  private async openSection(view: PageView, section: SectionPlan): Promise<void> {
    const notes = view.notes.filter((note) => section.noteIds.includes(note.id));
    const parentId = notes[0]?.sectionId ?? view.topic.id;
    const sectionId = await this.ports.pages.createTopic({ name: section.name, description: section.description }, parentId);
    for (const note of notes) await this.ports.pages.relink(note.id, note.sectionId ?? view.topic.id, sectionId);
  }
}

/** Whether there is anything to offer. */
export function isEmpty(edit: PageEditPlan, summary: PageSummary): boolean {
  return edit.newSections.length === 0 && summary.paragraphs.length === 0;
}
