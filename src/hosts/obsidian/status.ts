import type { ErrorKind, Strings } from './i18n';

/** What the status bar item shows: its text and, for an error, the sentence. */
export interface StatusLook {
  text: string;
  title?: string;
}

/** How long a short message such as "Linked to Ayşe" stays on the status bar. */
export const FLASH_MS = 3000;

/**
 * Quiet by default: nothing while idle, "Topic Scout …" while a run is going,
 * "Topic Scout ⚠" when the last one failed (the sentence on hover), and for a
 * moment a short message such as "Linked to Ayşe".
 */
export function statusLook(strings: Strings, running: number, error?: string, flash?: string): StatusLook {
  if (running > 0) return { text: strings.statusWorking };
  if (error) return { text: strings.statusError, title: error };
  return { text: flash ?? '' };
}

/**
 * The plugin's status bar item. Runs can overlap (one per file), so it counts
 * them; an error stays until the next run starts.
 */
export class Status {
  private running = 0;
  private failure: string | undefined;
  private message: string | undefined;
  private clearTimer: number | undefined;

  constructor(
    readonly el: HTMLElement,
    private readonly strings: Strings,
  ) {
    el.addClass('topic-scout-status');
    this.render();
  }

  working(): void {
    this.running += 1;
    this.failure = undefined;
    this.render();
  }

  idle(): void {
    this.running = Math.max(0, this.running - 1);
    this.render();
  }

  /** A failure, kept on the item as its one sentence; `kind` lets a theme or a test tell them apart. */
  error(kind: ErrorKind, sentence: string): void {
    this.failure = sentence;
    this.el.dataset.kind = kind;
    this.render();
  }

  /** Shows a short message for a moment; a later one replaces it. */
  flash(message: string): void {
    this.message = message;
    window.clearTimeout(this.clearTimer);
    this.clearTimer = window.setTimeout(() => this.endFlash(), FLASH_MS);
    this.render();
  }

  private endFlash(): void {
    this.message = undefined;
    this.render();
  }

  private render(): void {
    const look = statusLook(this.strings, this.running, this.failure, this.message);
    this.el.setText(look.text);
    this.el.toggleClass('topic-scout-status-error', look.title !== undefined);
    // Obsidian draws its own tooltip from `aria-label`; a `title` would show a second one.
    if (look.title) this.el.setAttribute('aria-label', look.title);
    else this.el.removeAttribute('aria-label');
  }
}
