import { applyEdit, blockIdFor, linkEdits, withoutBlockId } from '../../../core/page/blockIds';
import { WorkspaceError } from '../../../app/errors';
import { fingerprint } from '../../../core/fingerprint';
import type { Note, NoteKind } from '../../../core/model';
import { oneLine } from '../../../core/text';

/**
 * A markdown file cut into notes, without Obsidian: plain text in, plain data
 * out, so all of it is unit-tested.
 *
 * Every non-empty line outside the front matter and code fences is one note:
 * a list item (`- `, `* `, `+ `, `1. `), a task (`- [ ] `) or a paragraph line
 * (a `> ` quote marker is dropped). Headings are not notes; each note carries
 * the nearest heading above it. Horizontal rules (`---`) are skipped. Lines
 * are counted from 0, the way Obsidian's `Editor` counts them.
 */
export interface Block {
  line: number;
  kind: NoteKind;
  /** The line without its list or task marker, links and all. */
  content: string;
  heading?: string;
  /** `[[target]]` and `[[target|label]]` targets on the line, `#section` cut. */
  links: string[];
  /**
   * The last line of the markdown block the line belongs to. Lines written one
   * under the other with no blank line between are one paragraph to Obsidian,
   * and only its last line can carry a block id; a list item is its own block.
   */
  end: number;
}

const FRONT_MATTER_FENCE = /^---\s*$/;
const FRONT_MATTER_END = /^(?:---|\.\.\.)\s*$/;
const CODE_FENCE = /^\s*(`{3,}|~{3,})/;
const HEADING = /^\s{0,3}#{1,6}(?:\s+(.*?))?(?:\s+#+)?\s*$/;
const HORIZONTAL_RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE_MARKER = /^\s*>\s?/;
const CALLOUT_MARKER = /^\[![^\]]*\][+-]?\s*/;
const TASK = /^\s*[-*+]\s+\[[ xX]\](?:\s+(.*))?$/;
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])(?:\s+(.*))?$/;
const WIKILINK = /(!?)\[\[([^\]]*)\]\]/g;
const TRAILING_LINKS = /(?:\s*(?<!!)\[\[[^\]]*\]\])+\s*$/;
const EMBED = /!\[\[[^\]]*\]\]/g;
const LABELLED_LINK = /\[\[[^\]|]*\|([^\]]*)\]\]/g;
const PLAIN_LINK = /\[\[([^\]#]*)(?:#[^\]]*)?\]\]/g;
/** The first copy of a paragraph has no suffix; the second is `#2`. */
const FIRST_REPEAT = 2;

/** Where one pass over the lines stands: inside a fence or not, under which heading. */
interface ReadState {
  fence?: string;
  heading?: string;
}

/**
 * Blocks in reading order. Front matter and fenced code are never notes:
 * they are data and code, not what the person wrote about a topic.
 */
export function readBlocks(markdown: string): Block[] {
  const lines = markdown.split('\n').map((line) => line.replace(/\r$/, ''));
  const state: ReadState = {};
  const blocks: Block[] = [];
  for (let index = frontMatterEnd(lines); index < lines.length; index++) {
    const block = readLine(lines[index] ?? '', index, state);
    if (block) blocks.push(block);
  }
  return withParagraphEnds(blocks);
}

/** Runs of paragraph lines with no gap share their last line as `end`. */
function withParagraphEnds(blocks: Block[]): Block[] {
  for (let index = blocks.length - 2; index >= 0; index--) {
    const block = blocks[index] as Block;
    const next = blocks[index + 1] as Block;
    if (block.kind === 'paragraph' && next.kind === 'paragraph' && next.line === block.line + 1) block.end = next.end;
  }
  return blocks;
}

/** The first line after the front matter, or 0 when the file has none (or never closes it). */
function frontMatterEnd(lines: string[]): number {
  if (!FRONT_MATTER_FENCE.test(lines[0] ?? '')) return 0;
  const close = lines.findIndex((line, index) => index > 0 && FRONT_MATTER_END.test(line));
  return close < 0 ? 0 : close + 1;
}

/** One line's block, or `undefined` for fences, code, headings, rules and blank lines. */
function readLine(line: string, index: number, state: ReadState): Block | undefined {
  if (skipFenced(line, state)) return undefined;
  const heading = HEADING.exec(line);
  if (heading) {
    state.heading = heading[1] ?? '';
    return undefined;
  }
  if (line.trim() === '' || HORIZONTAL_RULE.test(line)) return undefined;
  return blockOf(line, index, state.heading);
}

/** Opens and closes code fences; true while the line belongs to one. */
function skipFenced(line: string, state: ReadState): boolean {
  const marker = CODE_FENCE.exec(line)?.[1];
  if (state.fence !== undefined) {
    if (marker && marker[0] === state.fence[0] && marker.length >= state.fence.length) {
      state.fence = undefined;
    }
    return true;
  }
  if (marker) state.fence = marker;
  return marker !== undefined;
}

/** A non-empty line as a task, a list item or a paragraph, quote and callout marks dropped. */
function blockOf(line: string, index: number, heading: string | undefined): Block | undefined {
  const unquoted = stripQuote(line);
  if (unquoted.trim() === '') return undefined;
  const { kind, content } = classify(unquoted);
  const block: Block = { line: index, kind, content, links: linksIn(content), end: index };
  if (heading !== undefined) block.heading = heading;
  return block;
}

/** Task before list item: every task line also looks like a list item. */
const MARKERS: [NoteKind, RegExp][] = [
  ['task', TASK],
  ['list item', LIST_ITEM],
];

/** The line's kind and its words without the marker that gave the kind. */
function classify(text: string): { kind: NoteKind; content: string } {
  for (const [kind, pattern] of MARKERS) {
    const match = pattern.exec(text);
    if (match) return { kind, content: (match[1] ?? '').trim() };
  }
  return { kind: 'paragraph', content: text.trim() };
}

/** The line without its `>` quote marks (nested too) and a callout's `[!type]`. */
function stripQuote(line: string): string {
  if (!QUOTE_MARKER.test(line)) return line;
  let rest = line;
  while (QUOTE_MARKER.test(rest)) rest = rest.replace(QUOTE_MARKER, '');
  return rest.replace(CALLOUT_MARKER, '');
}

/** Wikilink targets, embeds (`![[...]]`) left out: an embedded image is not a topic. */
function linksIn(content: string): string[] {
  const links: string[] = [];
  for (const match of content.matchAll(WIKILINK)) {
    const target = targetOf(match[2] ?? '');
    if (match[1] !== '!' && target !== '') links.push(target);
  }
  return links;
}

/** `target|label` and `target#section` as `target`; `#section` alone (this file) as ''. */
function targetOf(inside: string): string {
  const [target = ''] = inside.split(/[|#]/);
  return target.trim();
}

/**
 * The note's words as the model sees them and as its id is taken from: the
 * run of `[[links]]` at the end of the line removed (the plugin puts its links
 * there, so accepting one never changes the id), other links as their label.
 * Embeds are dropped: an image is not words.
 */
export function plainText(content: string): string {
  const words = withoutBlockId(content)
    .replace(TRAILING_LINKS, '')
    .replace(EMBED, ' ')
    .replace(LABELLED_LINK, '$1')
    .replace(PLAIN_LINK, '$1');
  return oneLine(words);
}

/** A block with its note. */
export interface PlacedNote {
  line: number;
  note: Note;
}

/**
 * Notes for blocks. A note's id is `fingerprint(plainText)`; a second block
 * with the same words gets `#2`, a third `#3`. `topicOf` turns a link target
 * into a topic id, or `undefined` when it is not a topic page.
 */
export function toNotes(blocks: Block[], topicOf: (link: string) => string | undefined): PlacedNote[] {
  const seen = new Map<string, number>();
  const placed: PlacedNote[] = [];
  for (const block of blocks) {
    const text = plainText(block.content);
    if (text === '') continue;
    placed.push({ line: block.line, note: noteOf(block, text, uniqueId(fingerprint(text), seen), topicOf) });
  }
  return placed;
}

/** The id for the next copy of these words, counting copies as it goes. */
function uniqueId(base: string, seen: Map<string, number>): string {
  const count = (seen.get(base) ?? 0) + 1;
  seen.set(base, count);
  return count < FIRST_REPEAT ? base : `${base}#${count}`;
}

function noteOf(block: Block, text: string, id: string, topicOf: (link: string) => string | undefined): Note {
  const topics = block.links.map(topicOf).filter((topic): topic is string => topic !== undefined);
  const note: Note = { id, text, kind: block.kind, topicIds: [...new Set(topics)] };
  if (block.heading !== undefined) note.heading = block.heading;
  return note;
}

/** The line a note sits on now, or `undefined` when its words changed. */
export function lineOfNote(markdown: string, noteId: string): number | undefined {
  return toNotes(readBlocks(markdown), () => undefined).find((placed) => placed.note.id === noteId)?.line;
}

/** The note's line and the last line of its markdown block, or `undefined` when its words changed. */
export function placeOfNote(markdown: string, noteId: string): { line: number; end: number } | undefined {
  const blocks = readBlocks(markdown);
  const line = toNotes(blocks, () => undefined).find((placed) => placed.note.id === noteId)?.line;
  const block = blocks.find((candidate) => candidate.line === line);
  return line === undefined || !block ? undefined : { line, end: block.end };
}

/**
 * The markdown with ` link` added at the end of the note's line.
 * Throws `WorkspaceError('stale')` when the note is gone.
 */
export function withLinkAppended(markdown: string, noteId: string, link: string): string {
  const place = placeOfNote(markdown, noteId);
  if (!place) throw new WorkspaceError('stale', `The note ${noteId} is no longer there.`);
  const lines = markdown.split('\n');
  const bare = lines.map((line) => line.replace(/\r$/, ''));
  linkEdits(bare, place, link, blockIdFor(noteId)).forEach((edit) => {
    bare[edit.line] = applyEdit(bare[edit.line] ?? '', edit);
  });
  return bare.map((line, index) => (lines[index]?.endsWith('\r') ? `${line}\r` : line)).join('\n');
}
