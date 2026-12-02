import type { Note, NoteToPlace, Topic } from '../../src/core/model';

/** A topic with only what a test cares about filled in. */
export function topic(id: string, name: string, extra: Partial<Topic> = {}): Topic {
  return { id, name, description: `${name} description`, formerNames: [], ...extra };
}

/** A plain paragraph with no links. */
export function note(id: string, extra: Partial<Note> = {}): Note {
  return { id, text: `text of ${id}`, kind: 'paragraph', topicIds: [], ...extra };
}

export function decide(id: string, extra: Partial<Note> = {}): NoteToPlace {
  return { ...note(id, extra), role: 'decide' };
}
