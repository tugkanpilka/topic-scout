/**
 * The only errors that cross into the application. Each adapter turns its
 * tool's own failures into one of these at its edge, so nothing above it ever
 * sees "Gemini" or "Obsidian" in an error. The host shows one sentence per kind.
 */

/**
 * `auth`: the key is wrong or missing. `quota`: rate or spending limit.
 * `cutOff`: the reply hit the output limit (never asked again).
 * `network`: no answer, a server error or an empty reply. `badJson`: the reply
 * is not JSON (asked once more). `rejected`: the service refused the request.
 */
export type LlmErrorKind = 'auth' | 'quota' | 'cutOff' | 'network' | 'badJson' | 'rejected';

export class LlmError extends Error {
  constructor(
    readonly kind: LlmErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'LlmError';
  }
}

/** `stale`: the note changed or is gone. `notFound`: the document is gone. */
export type WorkspaceErrorKind = 'stale' | 'notFound';

export class WorkspaceError extends Error {
  constructor(
    readonly kind: WorkspaceErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'WorkspaceError';
  }
}
