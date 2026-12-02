import { Menu } from 'obsidian';

import type { Suggestion } from '../../../core/model';
import { newPageLabel } from '../i18n';
import type { Strings } from '../i18n';

/** What the caption's menu needs to say and do. */
export interface SuggestionMenu {
  strings: Strings;
  suggestion: Suggestion;
  /** The action, as the caption says it: "Link to Ayşe". */
  label: string;
  topicFolder: string;
  onAccept: () => void;
  onDecline: () => void;
}

/**
 * The caption's menu, as the offer menu has it: "Link to Ayşe", a
 * divider, "Not This". A topic without a page says first where its page will
 * be made, so accepting never makes a file by surprise. Obsidian's own
 * `Menu`, so it looks and moves like every other menu in the app.
 */
export function openSuggestionMenu(event: MouseEvent, menu: SuggestionMenu): void {
  const { strings, suggestion } = menu;
  const place = newPageLabel(strings, suggestion.target, menu.topicFolder);
  const shown = new Menu();
  if (place) shown.addItem((item) => item.setTitle(place).setIsLabel(true));
  shown.addItem((item) => item.setTitle(menu.label).setIcon('link').onClick(menu.onAccept));
  shown.addSeparator();
  shown.addItem((item) => item.setTitle(strings.notThis).setIcon('x').onClick(menu.onDecline));
  shown.showAtMouseEvent(event);
}
