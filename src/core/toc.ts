import type { Topic } from './model';

/** One line of the outline: the topic, its alias and how deep it sits. */
interface TocEntry {
  alias: string;
  topic: Topic;
  depth: number;
}

/** Spaces the outline indents each level by. */
const INDENT = '  ';
const EMPTY_TOC = '(empty: the wiki has no entries yet)';

/**
 * The wiki's table of contents, as the model reads it. Backend: `placement/toc.py`.
 *
 * Topics get short aliases (`t1`, `t2`, …) in tree order: parents before
 * children, siblings in the order given, a topic whose parent is missing at
 * the top. `render()` is the indented outline the prompt shows:
 * `- [t3] Name (also called: A, B) — description`, two spaces per level, and
 * `(empty: the wiki has no entries yet)` when there are no topics.
 */
export class TableOfContents {
  private readonly entries: TocEntry[];
  private readonly byAlias: Map<string, TocEntry>;
  private readonly aliasByTopicId: Map<string, string>;

  constructor(topics: Topic[]) {
    this.entries = treeOrder(topics).map((entry, index) => ({ ...entry, alias: `t${index + 1}` }));
    this.byAlias = new Map(this.entries.map((entry) => [entry.alias, entry]));
    this.aliasByTopicId = new Map(this.entries.map((entry) => [entry.topic.id, entry.alias]));
  }

  /** Every alias, in tree order. */
  aliases(): string[] {
    return this.entries.map((entry) => entry.alias);
  }

  topicId(alias: string): string | undefined {
    return this.byAlias.get(alias)?.topic.id;
  }

  topic(alias: string): Topic | undefined {
    return this.byAlias.get(alias)?.topic;
  }

  aliasOf(topicId: string): string | undefined {
    return this.aliasByTopicId.get(topicId);
  }

  /** The alias of the entry this one sits under, when that entry is shown. */
  parentAlias(alias: string): string | undefined {
    const parentId = this.topic(alias)?.parentId;
    return parentId ? this.aliasOf(parentId) : undefined;
  }

  formerNames(alias: string): string[] {
    return [...(this.topic(alias)?.formerNames ?? [])];
  }

  render(): string {
    if (this.entries.length === 0) return EMPTY_TOC;
    return this.entries.map(outlineLine).join('\n');
  }
}

/** `- [t3] Name (also called: A, B) — description`, indented by depth. */
function outlineLine(entry: TocEntry): string {
  const description = entry.topic.description.trim();
  const suffix = description ? ` — ${description}` : '';
  const former = entry.topic.formerNames;
  const also = former.length > 0 ? ` (also called: ${former.join(', ')})` : '';
  return `${INDENT.repeat(entry.depth)}- [${entry.alias}] ${entry.topic.name}${also}${suffix}`;
}

/**
 * Topics in pre-order with their depth. A parent outside the set counts as
 * none, so a partial list never hides a topic; a topic is visited once, so a
 * broken parent link can never loop.
 */
function treeOrder(topics: Topic[]): Omit<TocEntry, 'alias'>[] {
  const byParent = childrenByParent(topics);
  const ordered: Omit<TocEntry, 'alias'>[] = [];
  const visited = new Set<string>();
  const walk = (topic: Topic, depth: number): void => {
    if (visited.has(topic.id)) return;
    visited.add(topic.id);
    ordered.push({ topic, depth });
    for (const child of byParent.get(topic.id) ?? []) walk(child, depth + 1);
  };
  for (const root of byParent.get(undefined) ?? []) walk(root, 0);
  return ordered;
}

/** Children by parent id, in input order; roots under `undefined`. */
function childrenByParent(topics: Topic[]): Map<string | undefined, Topic[]> {
  const ids = new Set(topics.map((topic) => topic.id));
  const byParent = new Map<string | undefined, Topic[]>();
  for (const topic of topics) {
    const key = topic.parentId && ids.has(topic.parentId) ? topic.parentId : undefined;
    byParent.set(key, [...(byParent.get(key) ?? []), topic]);
  }
  return byParent;
}
