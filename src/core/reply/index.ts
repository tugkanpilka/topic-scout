import type { Decision, NewTopic, Note } from '../model';
import type { TableOfContents } from '../toc';
import { isRecord } from './aliases';
import type { Entries } from './newEntries';
import { readNewEntries } from './newEntries';
import { readPlacements } from './placements';

/**
 * Read the model's reply, keeping only answers that make sense.
 * Backend: `placement/reply.parse_decision`. The shared golden cases
 * (`shared/cases`) pin its behaviour; both sides run them.
 *
 * Never throws: anything thrown away is listed in `dropped` with its reason.
 * `notes` are in prompt order, so the first one is `n1` (`noteAlias`).
 */
export function parseDecision(raw: unknown, toc: TableOfContents, notes: Note[]): Decision {
  const dropped: string[] = [];
  if (!isRecord(raw)) dropped.push('reply is not an object');
  const reply = isRecord(raw) ? raw : {};
  const entries = readNewEntries(reply.new_entries, toc, dropped);
  const targets = readPlacements(reply.placements, entries, notes, dropped);
  const used = withAncestors(referencedRefs(targets, entries), entries);
  return { targets, newTopics: keptNewTopics(entries, used, dropped), dropped };
}

/**
 * New topics some note ends up in, directly or as a parent, in the order the
 * model proposed them. An unused one is never created: that is how empty
 * topics used to pile up.
 */
function keptNewTopics(entries: Entries, used: Set<string>, dropped: string[]): NewTopic[] {
  const all = [...entries.proposed.values()];
  all.filter((topic) => !used.has(topic.ref)).forEach((topic) => dropped.push(`new entry ${topic.ref}: no note uses it`));
  return all.filter((topic) => used.has(topic.ref));
}

function referencedRefs(targets: Map<string, string[]>, entries: Entries): Set<string> {
  return new Set([...targets.values()].flat().filter((alias) => entries.proposed.has(alias)));
}

/** The refs plus every proposed parent above them. */
function withAncestors(refs: Set<string>, entries: Entries): Set<string> {
  const keep = new Set<string>();
  for (const ref of refs) {
    let current: string | undefined = ref;
    while (current !== undefined && entries.proposed.has(current) && !keep.has(current)) {
      keep.add(current);
      current = entries.proposed.get(current)?.parentRef;
    }
  }
  return keep;
}
