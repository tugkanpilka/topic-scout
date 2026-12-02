import { LlmError } from '../app/errors';
import type { LanguageModel } from '../app/ports';
import type { PromptRequest } from '../core/model';

/** How many times a broken-JSON reply is asked for. Backend: `JSON_ATTEMPTS`. */
export const JSON_ATTEMPTS = 2;

/**
 * Asks again while the reply comes back as broken JSON (`LlmError('badJson')`).
 * Every other error passes straight through: a reply cut at the output limit
 * would be cut again at temperature 0.
 */
export class RetryingModel implements LanguageModel {
  constructor(
    private readonly model: LanguageModel,
    private readonly attempts: number = JSON_ATTEMPTS,
  ) {}

  generateJson(request: PromptRequest): Promise<unknown> {
    return this.ask(request, this.attempts);
  }

  /** One attempt; on broken JSON, the next one while any are left. */
  private async ask(request: PromptRequest, attemptsLeft: number): Promise<unknown> {
    try {
      return await this.model.generateJson(request);
    } catch (error) {
      if (attemptsLeft <= 1 || !isBadJson(error)) throw error;
      return this.ask(request, attemptsLeft - 1);
    }
  }
}

/** Only broken JSON is worth asking for again. */
function isBadJson(error: unknown): boolean {
  return error instanceof LlmError && error.kind === 'badJson';
}
