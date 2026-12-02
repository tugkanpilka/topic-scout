/**
 * The shared golden cases (`shared/cases`, copied from the Backend): the
 * Backend's `test_shared_cases.py` runs the very same files against its own
 * `parse_decision`, so the two readers of a reply cannot drift apart.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { Decision, Note, Topic } from '../../src/core/model';
import { parseDecision } from '../../src/core/reply';
import { TableOfContents } from '../../src/core/toc';

interface CaseTopic {
  id: string;
  name: string;
  description: string;
  parent?: string;
  formerNames?: string[];
}

interface GoldenCase {
  name: string;
  topics: CaseTopic[];
  notes: { id: string; text: string; topicIds?: string[] }[];
  reply: unknown;
  expected: {
    placements: Record<string, string[]>;
    newTopics: { ref: string; title: string; description: string; parent: string | null }[];
  };
}

const CASES_DIR = join(__dirname, '../../shared/cases');

function loadCases(): [string, GoldenCase][] {
  return readdirSync(CASES_DIR)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => [file, JSON.parse(readFileSync(join(CASES_DIR, file), 'utf8')) as GoldenCase]);
}

function topicOf(item: CaseTopic): Topic {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    parentId: item.parent,
    formerNames: item.formerNames ?? [],
  };
}

function noteOf(item: GoldenCase['notes'][number]): Note {
  return { id: item.id, text: item.text, kind: 'paragraph', topicIds: item.topicIds ?? [] };
}

/** An entry alias as the case names it: a topic id, a ref, or null. */
function asCaseEntry(alias: string | undefined, toc: TableOfContents): string | null {
  if (alias === undefined) return null;
  return toc.topicId(alias) ?? alias;
}

function inCaseWords(decision: Decision, toc: TableOfContents): GoldenCase['expected'] {
  const placements = Object.fromEntries(
    [...decision.targets].map(([note, aliases]) => [note, aliases.map((alias) => asCaseEntry(alias, toc))]),
  );
  const newTopics = decision.newTopics.map((topic) => ({
    ref: topic.ref,
    title: topic.name,
    description: topic.description,
    parent: asCaseEntry(topic.parentRef, toc),
  }));
  return { placements: placements as Record<string, string[]>, newTopics };
}

describe('shared golden cases', () => {
  it('has the cases', () => {
    expect(loadCases().length).toBeGreaterThanOrEqual(15);
  });

  it.each(loadCases())('%s', (_file, golden) => {
    const toc = new TableOfContents(golden.topics.map(topicOf));

    const decision = parseDecision(golden.reply, toc, golden.notes.map(noteOf));

    expect(inCaseWords(decision, toc), golden.name).toEqual(golden.expected);
  });
});
