import type { PageSummary } from '../../../core/model';
import { linkTargetOf } from '../workspace/relink';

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

/** One link per paragraph: lines of one paragraph share its link. */
function sources(noteIds: string[]): string {
  const targets = [...new Set(noteIds.map(linkTargetOf))];
  return targets.map((target) => `[[${target}|${SOURCE_LABEL}]]`).join(' ');
}
