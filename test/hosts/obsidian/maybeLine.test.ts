import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';

import type { Suggestion } from '../../../src/core/model';
import {
  addSuggestions,
  maybeLines,
  removeSuggestion,
  shownAt,
} from '../../../src/hosts/obsidian/editor/maybeLine';

const field = maybeLines('Maybe: ', () => undefined);
const ayse: Suggestion = { noteId: 'n-1', target: { kind: 'existing', topicId: 'Topics/Ayşe.md', name: 'Ayşe' } };
const acme: Suggestion = { noteId: 'n-1', target: { kind: 'existing', topicId: 'Topics/Acme.md', name: 'Acme' } };

function withCaptions(): EditorState {
  const state = EditorState.create({ doc: 'Ayşe ile fiyatları konuştuk.\nAnlaştık.', extensions: [field] });
  const items = [shownAt(state.doc, 0, ayse, 'Link to Ayşe'), shownAt(state.doc, 0, acme, 'Link to Acme')];
  return state.update({ effects: addSuggestions.of(items) }).state;
}

describe('maybeLines', () => {
  it('shows each suggestion once, at the end of its line', () => {
    const state = withCaptions();
    const again = state.update({ effects: addSuggestions.of([shownAt(state.doc, 0, ayse, 'Link to Ayşe')]) }).state;
    expect(again.field(field).map((item) => item.pos)).toEqual([28, 28]);
  });

  it('keeps the line\'s other captions when a link is appended, at the new line end', () => {
    const state = withCaptions();
    const linked = state.update({ changes: { from: 28, insert: ' [[Ayşe]]' }, effects: removeSuggestion.of(ayse) }).state;
    expect(linked.field(field).map((item) => [item.suggestion.target.name, item.pos])).toEqual([['Acme', 37]]);
  });

  it('drops the captions once the line\'s words change', () => {
    const state = withCaptions();
    const edited = state.update({ changes: { from: 0, insert: 'Dün ' } }).state;
    expect(edited.field(field)).toEqual([]);
  });

  it('keeps the captions on their line when Enter is pressed at its end', () => {
    const state = withCaptions();
    const split = state.update({ changes: { from: 28, insert: '\n' } }).state;
    expect(split.field(field).map((item) => item.pos)).toEqual([28, 28]);
  });

  it('moves the captions with their line when a line is added above', () => {
    const state = withCaptions();
    const moved = state.update({ changes: { from: 0, insert: '# Work\n' } }).state;
    expect(moved.field(field).map((item) => item.pos)).toEqual([35, 35]);
  });
});
