import type { NoteToPlace, Suggestion, TopicRef } from '../core/model';
import type { LlmErrorKind, WorkspaceErrorKind } from './errors';

/**
 * What one run did, step by step, so a wrong or missing suggestion can be
 * explained in a minute. Kept in memory only; never written or sent anywhere.
 */
export interface RunTrace {
  /** Short id, like `r-7`. */
  id: string;
  documentId: string;
  startedAt: string;
  notes: NoteToPlace[];
  prompt?: string;
  rawReply?: unknown;
  /** What the reply check threw away, and why. */
  dropped: string[];
  suggestions: Suggestion[];
  outcome: 'running' | 'shown' | 'stale' | 'empty' | 'error';
  error?: { kind: LlmErrorKind | WorkspaceErrorKind | 'unknown'; message: string };
}

/** How many runs are kept. */
export const KEPT_RUNS = 20;

/** The last `KEPT_RUNS` runs, newest last. */
export class TraceLog {
  private readonly runs: RunTrace[] = [];
  private count = 0;

  /** `verbose` is read on each step: the setting can change while running. */
  constructor(private readonly verbose: () => boolean = () => false) {}

  begin(documentId: string): RunTrace {
    this.count += 1;
    const run: RunTrace = {
      id: `r-${this.count}`,
      documentId,
      startedAt: new Date().toISOString(),
      notes: [],
      dropped: [],
      suggestions: [],
      outcome: 'running',
    };
    this.runs.push(run);
    this.runs.splice(0, Math.max(0, this.runs.length - KEPT_RUNS));
    return run;
  }

  /** Writes a step to the console when the verbose log is on. */
  step(run: RunTrace, label: string, detail?: unknown): void {
    if (this.verbose()) console.debug(`[topic-scout ${run.id}] ${label}`, detail ?? '');
  }

  last(): RunTrace | undefined {
    return this.runs[this.runs.length - 1];
  }
}

/**
 * One run as markdown a person can copy into a bug report: what went in, what
 * the model said, what was thrown away and what was shown. Nothing secret is
 * in a trace (no key), so it can be pasted as it is.
 */
export function formatTrace(run: RunTrace): string {
  return [
    `## Run ${run.id}`,
    summaryLines(run).join('\n'),
    section('Notes', bullets(run.notes.map(noteLine))),
    section('Prompt', run.prompt === undefined ? '(not sent)' : fenced('text', run.prompt)),
    section('Reply', replyBlock(run.rawReply)),
    section('Dropped', bullets(run.dropped)),
    section('Suggestions', bullets(run.suggestions.map(suggestionLine))),
  ].join('\n\n');
}

/** Which document, when, and how the run ended. */
function summaryLines(run: RunTrace): string[] {
  const lines = [
    `- Document: ${run.documentId}`,
    `- Started: ${run.startedAt}`,
    `- Outcome: ${run.outcome}`,
  ];
  if (run.error) lines.push(`- Error: ${run.error.kind}: ${run.error.message}`);
  return lines;
}

function section(title: string, body: string): string {
  return `### ${title}\n\n${body}`;
}

/** A markdown list, or `(none)` so an empty list reads as empty, not missing. */
function bullets(items: string[]): string {
  return items.length === 0 ? '(none)' : items.map((item) => `- ${item}`).join('\n');
}

/** A note with its role, id, kind, heading and current topics. */
function noteLine(note: NoteToPlace): string {
  const facts: string[] = [note.kind];
  if (note.heading) facts.push(`under the heading: ${note.heading}`);
  if (note.topicIds.length > 0) facts.push(`linked to: ${note.topicIds.join(', ')}`);
  return `${note.role} \`${note.id}\` (${facts.join('; ')}) ${note.text}`;
}

function replyBlock(rawReply: unknown): string {
  if (rawReply === undefined) return '(no reply)';
  return fenced('json', JSON.stringify(rawReply, null, 2));
}

function suggestionLine(suggestion: Suggestion): string {
  return `\`${suggestion.noteId}\` → ${targetText(suggestion.target)}`;
}

/** An existing page by name and id; a new one with the pages it goes under. */
function targetText(target: TopicRef): string {
  if (target.kind === 'existing') return `${target.name} (\`${target.topicId}\`)`;
  const under = target.parent ? `, under ${targetText(target.parent)}` : '';
  return `new page "${target.name}" (${target.description})${under}`;
}

/** Markdown's shortest code fence. */
const MIN_FENCE = 3;

/** A code block whose fence is longer than any backtick run inside it. */
function fenced(language: string, body: string): string {
  const longestRun = Math.max(0, ...(body.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(Math.max(MIN_FENCE, longestRun + 1));
  return `${fence}${language}\n${body}\n${fence}`;
}

