import { RangeSetBuilder, StateField } from '@codemirror/state';
import type { EditorState, Line } from '@codemirror/state';
import { Decoration, EditorView } from '@codemirror/view';
import type { DecorationSet } from '@codemirror/view';
import { editorLivePreviewField } from 'obsidian';

import { pageMarkOf } from '../../../core/page/pageMarks';

const hidden = Decoration.replace({});
const hiddenLine = Decoration.replace({ block: true });

/**
 * Hides the plugin's marks on topic pages in Live Preview, the way reading
 * view does. A line the cursor is on shows them, so nothing is ever edited
 * unseen. Source mode shows everything. Decorations only: the text is untouched.
 */
export const pageMarks = StateField.define<DecorationSet>({
  create: (state) => marksIn(state),
  update: (marks, tr) => (tr.docChanged || tr.selection || livePreviewChanged(tr.startState, tr.state) ? marksIn(tr.state) : marks),
  provide: (field) => EditorView.decorations.from(field),
});

function livePreviewChanged(before: EditorState, after: EditorState): boolean {
  return before.field(editorLivePreviewField, false) !== after.field(editorLivePreviewField, false);
}

function marksIn(state: EditorState): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  if (!state.field(editorLivePreviewField, false) || !state.doc.toString().includes('topic-scout:')) return builder.finish();
  const touched = new Set(state.selection.ranges.flatMap((range) => linesBetween(state, range.from, range.to)));
  for (let number = 1; number <= state.doc.lines; number++) {
    if (!touched.has(number)) addMark(builder, state.doc.line(number));
  }
  return builder.finish();
}

function addMark(builder: RangeSetBuilder<Decoration>, line: Line): void {
  const mark = pageMarkOf(line.text);
  if (mark?.kind === 'line') builder.add(line.from, line.to, hiddenLine);
  else if (mark) builder.add(line.from + mark.from, line.from + mark.to, hidden);
}

function linesBetween(state: EditorState, from: number, to: number): number[] {
  const first = state.doc.lineAt(from).number;
  const last = state.doc.lineAt(to).number;
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}
