import instruction from '../../shared/placement-instruction.md';
import schema from '../../shared/placement-schema.json';
import type { NoteToPlace, PromptRequest } from './model';
import { noteAlias } from './reply/aliases';
import type { TableOfContents } from './toc';

/**
 * The whole request: the shared instruction, the shared schema, and a prompt
 * of `## Table of contents`, the outline, then `## Notes to file` and one line
 * per note: `[n1] (paragraph; under the heading: X; filed today under: t2) text`.
 * Backend: `placement/prompt.build_prompt`. Notes are aliased by `noteAlias`.
 * Instruction and schema come from `shared/` and are never edited here.
 */
export function buildPrompt(toc: TableOfContents, notes: NoteToPlace[]): PromptRequest {
  const lines = notes.map((note, index) => noteLine(note, noteAlias(index), toc));
  const prompt = `## Table of contents\n${toc.render()}\n\n## Notes to file\n${lines.join('\n')}`;
  return { system: instruction, prompt, schema };
}

/** One note as the model reads it, with where it is filed today. */
function noteLine(note: NoteToPlace, alias: string, toc: TableOfContents): string {
  const details: string[] = [note.kind];
  if (note.heading) details.push(`under the heading: ${note.heading}`);
  const current = note.topicIds.map((id) => toc.aliasOf(id)).filter((found): found is string => Boolean(found));
  if (current.length > 0) details.push(`filed today under: ${current.join(', ')}`);
  return `[${alias}] (${details.join('; ')}) ${note.text}`;
}
