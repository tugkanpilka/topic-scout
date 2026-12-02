import { StateEffect, StateField } from '@codemirror/state';
import type { ChangeDesc, Text } from '@codemirror/state';
import { Decoration, EditorView, WidgetType } from '@codemirror/view';
import type { DecorationSet } from '@codemirror/view';

import { fingerprint } from '../../../core/fingerprint';
import type { Suggestion } from '../../../core/model';
import { memoryKey } from '../../../core/suggestions';
import { plainText } from '../workspace/paragraphs';

/**
 * The "Maybe: Link to Ayşe" captions under the lines they are for:
 * decorations only, never the note's text, so nothing of them is ever saved
 * into the file.
 */

/** One caption on screen. */
export interface ShownSuggestion {
  /** The end of the line it stands under. */
  pos: number;
  suggestion: Suggestion;
  /** The action, as the caption and its menu say it: "Link to Ayşe". */
  label: string;
  /** The line's words when it was shown; once they change the caption goes. */
  wordsKey: string;
}

/** What a pressed caption hands back: the editor, its suggestion, and the click (for the menu). */
export type PressHandler = (view: EditorView, suggestion: Suggestion, event: MouseEvent) => void;

/** Shows these captions; one already shown (same note, same topic name) is left as it is. */
export const addSuggestions = StateEffect.define<ShownSuggestion[]>();

/** Takes away the caption of this suggestion. */
export const removeSuggestion = StateEffect.define<Suggestion>();

/** The key two captions are the same under: the note and the topic's name. */
export function suggestionKey(suggestion: Suggestion): string {
  return memoryKey(suggestion.noteId, suggestion.target.name);
}

/** The words of a line, as the caption remembers them: its trailing links do not count. */
export function wordsKeyOf(lineText: string): string {
  return fingerprint(plainText(lineText));
}

/** A caption for `suggestion` under the 0-based `line` of `doc`. */
export function shownAt(doc: Text, line: number, suggestion: Suggestion, label: string): ShownSuggestion {
  const at = doc.line(line + 1);
  return { pos: at.to, suggestion, label, wordsKey: wordsKeyOf(at.text) };
}

/**
 * A caption carried through an edit: kept at the end of its line while the
 * line's words stay the same (a link added at its end keeps it), dropped
 * once they change. Its position sticks to the text before it, so Enter
 * pressed at the end of the line leaves the caption on that line instead of
 * carrying it to the new, empty one.
 */
function carried(item: ShownSuggestion, changes: ChangeDesc, doc: Text): ShownSuggestion | undefined {
  const line = doc.lineAt(changes.mapPos(item.pos, -1));
  return wordsKeyOf(line.text) === item.wordsKey ? { ...item, pos: line.to } : undefined;
}

function withAdded(items: ShownSuggestion[], added: ShownSuggestion[]): ShownSuggestion[] {
  const shown = new Set(items.map((item) => suggestionKey(item.suggestion)));
  const fresh = added.filter((item) => !shown.has(suggestionKey(item.suggestion)));
  return fresh.length > 0 ? [...items, ...fresh] : items;
}

function without(items: ShownSuggestion[], gone: Suggestion): ShownSuggestion[] {
  const key = suggestionKey(gone);
  return items.filter((item) => suggestionKey(item.suggestion) !== key);
}

/** The captions after a transaction: carried through its edits, then its effects applied. */
export function nextSuggestions(
  items: ShownSuggestion[],
  changes: ChangeDesc,
  doc: Text,
  effects: readonly StateEffect<unknown>[],
): ShownSuggestion[] {
  let next = changes.empty ? items : items.flatMap((item) => carried(item, changes, doc) ?? []);
  for (const effect of effects) {
    if (effect.is(addSuggestions)) next = withAdded(next, effect.value);
    if (effect.is(removeSuggestion)) next = without(next, effect.value);
  }
  return next;
}

/** The caption's look and press, in Obsidian's colours. */
class MaybeWidget extends WidgetType {
  constructor(
    private readonly item: ShownSuggestion,
    private readonly maybe: string,
    private readonly onPress: PressHandler,
  ) {
    super();
  }

  override eq(other: MaybeWidget): boolean {
    return other.item.label === this.item.label && suggestionKey(other.item.suggestion) === suggestionKey(this.item.suggestion);
  }

  toDOM(view: EditorView): HTMLElement {
    const caption = document.createElement('div');
    caption.className = 'topic-scout-maybe';
    caption.append(this.button(view));
    return caption;
  }

  override ignoreEvent(): boolean {
    return true;
  }

  private button(view: EditorView): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'menu');
    button.append(this.maybe, boldText(this.item.label));
    // A press must neither move the caret nor take the editor's focus.
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', (event) => this.onPress(view, this.item.suggestion, event));
    return button;
  }
}

function boldText(text: string): HTMLElement {
  const bold = document.createElement('b');
  bold.textContent = text;
  return bold;
}

function decorationsOf(items: ShownSuggestion[], maybe: string, onPress: PressHandler): DecorationSet {
  const widgets = items.map((item) =>
    Decoration.widget({ widget: new MaybeWidget(item, maybe, onPress), block: true, side: 1 }).range(item.pos),
  );
  return Decoration.set(widgets, true);
}

/**
 * The editor extension holding the captions. `maybe` is the caption's start
 * in the person's language ("Maybe: ", "Belki: "). Block widgets must come
 * from a state field, not a view plugin, so this is one.
 */
export function maybeLines(maybe: string, onPress: PressHandler): StateField<ShownSuggestion[]> {
  return StateField.define<ShownSuggestion[]>({
    create: () => [],
    update: (items, tr) => nextSuggestions(items, tr.changes, tr.newDoc, tr.effects),
    provide: (field) => EditorView.decorations.from(field, (items) => decorationsOf(items, maybe, onPress)),
  });
}
