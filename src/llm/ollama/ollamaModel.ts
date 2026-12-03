import { LlmError } from '../../app/errors';
import type { LanguageModel } from '../../app/ports';
import type { PromptRequest } from '../../core/model';
import { answerJson, envelopeOf, exchange, statusKind } from '../exchange';
import type { ServiceReader } from '../exchange';
import type { HttpPost } from '../http';
import { REPLY_TOKENS } from '../limits';

/** Where Ollama listens unless the person says otherwise. */
export const DEFAULT_OLLAMA_URL = 'http://localhost:11434';

interface OllamaEnvelope {
  message?: { content?: string };
  done_reason?: string;
}

/**
 * A model running on the person's own computer through Ollama's chat API:
 * no key, nothing leaves the machine. The shared schema goes in `format`, so
 * Ollama holds the reply to it; temperature 0 as everywhere else. Thinking is
 * left on: on our cases it filed far better than without it.
 */
export class OllamaModel implements LanguageModel {
  constructor(
    private readonly settings: { baseUrl: string; model: string },
    private readonly post: HttpPost,
  ) {}

  generateJson(request: PromptRequest): Promise<unknown> {
    const url = `${this.settings.baseUrl.replace(/\/+$/, '')}/api/chat`;
    const headers = { 'content-type': 'application/json' };
    return exchange(this.post, { url, headers, body: requestBody(this.settings.model, request) }, ollamaReader, '');
  }
}

export function requestBody(model: string, request: PromptRequest): Record<string, unknown> {
  return {
    model,
    stream: false,
    format: request.schema,
    options: { temperature: 0, num_predict: REPLY_TOKENS, num_ctx: contextFor(request) },
    messages: [
      { role: 'system', content: request.system },
      { role: 'user', content: request.prompt },
    ],
  };
}

/** Context windows grow in steps, so Ollama reloads the model rarely. */
const CONTEXT_STEP = 8192;

/** Characters per token, counted low so Turkish and other languages fit too. */
const CHARS_PER_TOKEN = 3;

/**
 * The context window a run needs: the words sent plus room for thinking and
 * the reply. Ollama's own default is 4K on smaller Macs, which would quietly
 * cut a large vault's table of contents.
 */
export function contextFor(request: PromptRequest): number {
  const sent = Math.ceil((request.system.length + request.prompt.length) / CHARS_PER_TOKEN);
  return Math.ceil((sent + REPLY_TOKENS) / CONTEXT_STEP) * CONTEXT_STEP;
}

/** A reply cut at `num_predict` is `cutOff`; the rest is the JSON answer. */
function replyOf(text: string): unknown {
  const envelope = envelopeOf<OllamaEnvelope>(text);
  if (envelope.done_reason === 'length') throw new LlmError('cutOff', 'The reply ran into the output limit.');
  return answerJson(envelope.message?.content ?? '', `done reason: ${envelope.done_reason ?? 'none'}`);
}

/** Ollama's errors are `{ "error": "model 'x' not found" }`: the words are the string itself. */
function messageOf(text: string): string {
  try {
    const error = (JSON.parse(text) as { error?: unknown }).error;
    return typeof error === 'string' ? error : text;
  } catch {
    return text;
  }
}

/** How Ollama's answers are read. A model not pulled yet is a 404: `rejected`. */
export const ollamaReader: ServiceReader = { kindOf: statusKind, messageOf, replyOf };
