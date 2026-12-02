/**
 * File each note that continues an earlier one where that one goes, keeping
 * its own entries beside them: a line that leans on the one before
 * it never lands on a page without the line it leans on.
 *
 * `chosen` is in reading order, so a note can only continue one before it,
 * and one continued in turn has already been joined to its own. A note that
 * names a later or unknown note continues nothing; that is listed in `dropped`.
 */
export function joinContinuations(
  chosen: Map<string, string[]>,
  continues: Map<string, string>,
  dropped: string[],
): void {
  const order = [...chosen.keys()];
  order.forEach((alias, index) => {
    const anchor = continues.get(alias);
    if (!anchor) return;
    if (order.slice(0, index).includes(anchor)) {
      chosen.set(alias, joined(chosen.get(anchor) ?? [], chosen.get(alias) ?? []));
    } else dropped.push(`${alias}: continues ${anchor}, which is not an earlier note`);
  });
}

/**
 * The entries of the note continued, then the note's own beside them. A note
 * continuing one left unfiled keeps its own entries.
 */
function joined(anchor: string[], own: string[]): string[] {
  return [...anchor, ...own.filter((alias) => !anchor.includes(alias))];
}
