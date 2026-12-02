import instruction from '../../shared/summary/summary-instruction.md';
import schema from '../../shared/summary/summary-schema.json';
import type { PageSummary, PageView, PromptRequest, SummarySentence } from './model';
import type { PageEntry } from './pageView';
import { aliasPage, INDENT, NOTE_INDENT, noteLine } from './pageView';
import { isRecord, readItems, readNoteAlias } from './reply/aliases';

/** Backend `topic_summaries/reply.MAX_PARAGRAPHS`: the instruction asks for at most three. */
export const MAX_PARAGRAPHS = 3;

// A note id the model wrote into a sentence anyway, like " [n3]" or "[n1, n4]".
const ALIAS_IN_TEXT = /\s*\[\s*n\p{Nd}+(?:\s*,\s*n\p{Nd}+)*\s*\]/gu;

/**
 * The summary's request for one page: the shared instruction, the shared
 * schema, and `## The page` as the Backend's summary shows it
 * (`topic_summaries/aliased_page.AliasedPage.render`): `Page: name`,
 * `About: description` when there is one, then the page and its sections as
 * an outline with each note under the entry it is filed on, oldest first:
 * `[n1] (2026-05-01) text`.
 */
export function buildSummaryPrompt(view: PageView): PromptRequest {
  const page = aliasPage(view);
  const about = view.topic.description.trim();
  const head = [`Page: ${view.topic.name}`, ...(about ? [`About: ${about}`] : []), ''];
  const prompt = `## The page\n${[...head, ...page.entries.flatMap(entryLines)].join('\n')}`;
  return { system: instruction, prompt, schema };
}

function entryLines(entry: PageEntry): string[] {
  const indent = INDENT.repeat(entry.depth);
  return [`${indent}- ${entry.topic.name}`, ...entry.notes.map((note) => `${indent}${NOTE_INDENT}${noteLine(note)}`)];
}

/**
 * Read the model's summary, keeping only what stands on the page's notes.
 * Backend: `topic_summaries/reply.parse_summary` and `TopicSummary.cited`.
 *
 * Cited aliases map back to note ids; one the page did not hand out is
 * dropped, and so is a sentence left with no citation or no text, and a
 * paragraph left with no sentence. A note id written into a sentence's text is
 * taken out of it, and only `MAX_PARAGRAPHS` paragraphs are kept. A reply with
 * nothing left has no paragraphs. Never throws: what is thrown away is in `dropped`.
 */
export function parseSummary(raw: unknown, view: PageView): PageSummary {
  const dropped: string[] = [];
  if (!isRecord(raw)) dropped.push('reply is not an object');
  const items = readItems(isRecord(raw) ? raw.paragraphs : undefined, 'paragraph', dropped);
  if (items.length > MAX_PARAGRAPHS) dropped.push(`${items.length - MAX_PARAGRAPHS} paragraph(s) over ${MAX_PARAGRAPHS}`);
  const noteIds = aliasPage(view).noteIds;
  const paragraphs = items.slice(0, MAX_PARAGRAPHS).map((item) => readSentences(item, noteIds, dropped));
  return { paragraphs: paragraphs.filter((sentences) => sentences.length > 0), dropped };
}

function readSentences(paragraph: Record<string, unknown>, noteIds: Map<string, string>, dropped: string[]): SummarySentence[] {
  const sentences: SummarySentence[] = [];
  for (const item of readItems(paragraph.sentences, 'sentence', dropped)) {
    const sentence = readSentence(item, noteIds, dropped);
    if (sentence) sentences.push(sentence);
  }
  return sentences;
}

function readSentence(item: Record<string, unknown>, noteIds: Map<string, string>, dropped: string[]): SummarySentence | undefined {
  const text = typeof item.text === 'string' ? item.text.replace(ALIAS_IN_TEXT, '').trim() : '';
  const cited = citedIds(item.notes, noteIds, dropped);
  if (!text) dropped.push('sentence without text');
  else if (cited.length === 0) dropped.push(`sentence citing no note on the page: "${text}"`);
  return text && cited.length > 0 ? { text, noteIds: cited } : undefined;
}

/** The note ids behind the cited aliases, in the cited order, each once. */
function citedIds(values: unknown, noteIds: Map<string, string>, dropped: string[]): string[] {
  const found: string[] = [];
  for (const value of Array.isArray(values) ? values : []) {
    const id = noteIds.get(readNoteAlias(value));
    if (!id) dropped.push(`unknown note ${String(value)}`);
    else if (!found.includes(id)) found.push(id);
  }
  return found;
}
