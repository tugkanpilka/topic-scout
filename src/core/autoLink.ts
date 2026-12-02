import type { Suggestion } from './model';

/** What the person allows to happen without a click. */
export interface AutoLinkPolicy {
  /** Write links to existing pages without showing "Maybe" first. */
  autoLink: boolean;
  /** Also open new pages without asking. Only counts while `autoLink` is on. */
  autoCreatePages: boolean;
}

/**
 * Suggestions split into the ones written at once and the ones shown as
 * "Maybe" lines. A suggestion that would open a new page is written only when
 * the person allowed that too: a new file in the vault is a bigger step than
 * a link.
 */
export function splitByPolicy(
  suggestions: Suggestion[],
  policy: AutoLinkPolicy,
): { write: Suggestion[]; show: Suggestion[] } {
  const written = (suggestion: Suggestion) =>
    policy.autoLink && (suggestion.target.kind === 'existing' || policy.autoCreatePages);
  return {
    write: suggestions.filter(written),
    show: suggestions.filter((suggestion) => !written(suggestion)),
  };
}
