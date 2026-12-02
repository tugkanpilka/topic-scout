import type { PageSummary } from '../../../core/model';

/** How a source link after a sentence reads: a small arrow to the note. */
const SOURCE_LABEL = '↗';

/**
 * The summary part of a topic page: its paragraphs, each sentence followed by
 * links to the notes it rests on (a note id is also an Obsidian link to it).
 */
export function summaryBody(summary: PageSummary): string {
  return summary.paragraphs
    .map((sentences) => sentences.map((sentence) => `${sentence.text} ${sources(sentence.noteIds)}`.trim()).join(' '))
    .join('\n\n');
}

function sources(noteIds: string[]): string {
  return noteIds.map((id) => `[[${id}|${SOURCE_LABEL}]]`).join(' ');
}
