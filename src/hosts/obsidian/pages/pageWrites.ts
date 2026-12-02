/**
 * Who changed a topic page last: the plugin or the person. The plugin's own
 * writes must not be read back as the person's edits (that would loop), and
 * the plugin must not rewrite a page the person is still editing.
 */
export class PageWrites {
  private readonly own = new Map<string, string>();
  private readonly personAt = new Map<string, number>();

  /** The plugin is about to write this content to the page. */
  markOwn(path: string, content: string): void {
    this.own.set(path, content);
  }

  /** Whether the page holds exactly what the plugin last wrote there. */
  isOwn(path: string, content: string): boolean {
    return this.own.get(path) === content;
  }

  personEdited(path: string, now: number = Date.now()): void {
    this.personAt.set(path, now);
  }

  /** Whether the person changed the page within the last `ms` milliseconds. */
  editedWithin(path: string, ms: number, now: number = Date.now()): boolean {
    return now - (this.personAt.get(path) ?? Number.NEGATIVE_INFINITY) < ms;
  }
}
