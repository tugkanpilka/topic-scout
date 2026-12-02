import type { Note, NoteRole, NoteToPlace } from './model';

/** How many notes above a changed one go along as context. */
export const CONTEXT_NOTES = 3;

/**
 * The notes one run sends, in reading order: each changed note as `decide`,
 * and up to `CONTEXT_NOTES` notes just above it as `context` (a note that is
 * itself changed stays `decide`). Every other note is left out.
 */
export function selectNotes(notes: Note[], changedIds: ReadonlySet<string>): NoteToPlace[] {
  const changedAt = notes.flatMap((note, index) => (changedIds.has(note.id) ? [index] : []));
  return notes.flatMap((note, index) => {
    const role = roleOf(note, index, changedAt, changedIds);
    return role ? [{ ...note, role }] : [];
  });
}

/** `decide` when changed, `context` when a changed note sits just below. */
function roleOf(note: Note, index: number, changedAt: number[], changedIds: ReadonlySet<string>): NoteRole | undefined {
  if (changedIds.has(note.id)) return 'decide';
  const below = changedAt.some((at) => at > index && at - index <= CONTEXT_NOTES);
  return below ? 'context' : undefined;
}
