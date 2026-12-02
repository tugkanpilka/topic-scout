// The Turkish capital dotted I. Lower-cased alone it becomes "i" plus a
// combining dot, so "İş" and "iş" would stay different names.
const CAPITAL_DOTTED_I = /İ/g;

/**
 * The form under which two topic names are the same name.
 * Backend: `domain/topic_identity.topic_name_key`, which this must match.
 *
 * Surrounding spaces and case do not count: "Ayşe", " ayşe" and "AYŞE" are one
 * name. The capital "İ" is read as a plain "i" first. The dotless "ı" stays its
 * own letter: "I" folds to "i", as in every language but Turkish. "ß" and the
 * final "ς" fold as Python's `casefold` folds them.
 */
export function topicNameKey(name: string): string {
  return name
    .trim()
    .replace(CAPITAL_DOTTED_I, 'i')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ς/g, 'σ');
}
