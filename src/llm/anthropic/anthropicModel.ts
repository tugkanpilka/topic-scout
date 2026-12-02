import { LlmError } from '../../app/errors';
import type { LanguageModel } from '../../app/ports';
import type { PromptRequest } from '../../core/model';
import { answerJson, envelopeOf, errorMessageOf, exchange, statusKind } from '../exchange';
import type { ServiceReader } from '../exchange';
import type { HttpPost } from '../http';
import { REPLY_TOKENS } from '../limits';
import { closedSchema } from '../schemas';

/** Anthropic's Messages API. */
export const ANTHROPIC_API = 'https://api.anthropic.com/v1/messages';
/** The API version this adapter is written against. */
export const ANTHROPIC_VERSION = '2026-10-21';
/** Turns on the server-side fallback for a request a model's safety check declines. */
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
/** Models that take `fallbacks: "default"`; others answer it with a 400. */
const FALLBACK_MODELS = /^claude-(opus-5-5|sonnet-5-5|fable-5)/;

interface AnthropicEnvelope {
  stop_reason?: string;
  content?: { type?: string; text?: string }[];
}

/**
 * Claude through the Messages API with structured outputs: the shared
 * instruction as the system prompt, the prompt as the one user message, and
 * the schema with every object closed (Anthropic requires it). Thinking is
 * left to the model; `max_tokens` counts it, so the reply limit sits on top.
 */
export class AnthropicModel implements LanguageModel {
  constructor(
    private readonly settings: { apiKey: string; model: string },
    private readonly post: HttpPost,
  ) {}

  generateJson(request: PromptRequest): Promise<unknown> {
    const { apiKey, model } = this.settings;
    const body = requestBody(model, request);
    return exchange(this.post, { url: ANTHROPIC_API, headers: headersFor(apiKey, model), body }, anthropicReader, apiKey);
  }
}

function headersFor(apiKey: string, model: string): Record<string, string> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': ANTHROPIC_VERSION,
  };
  if (FALLBACK_MODELS.test(model)) headers['anthropic-beta'] = FALLBACK_BETA;
  return headers;
}

export function requestBody(model: string, request: PromptRequest): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model,
    max_tokens: REPLY_TOKENS,
    system: request.system,
    messages: [{ role: 'user', content: request.prompt }],
    output_config: { format: { type: 'json_schema', schema: closedSchema(request.schema) } },
  };
  if (FALLBACK_MODELS.test(model)) body['fallbacks'] = 'default';
  return body;
}

/** A reply cut at `max_tokens` is `cutOff`; a refusal is `rejected`; the rest is the JSON answer. */
function replyOf(text: string): unknown {
  const envelope = envelopeOf<AnthropicEnvelope>(text);
  if (envelope.stop_reason === 'max_tokens') throw new LlmError('cutOff', 'The reply ran into the output limit.');
  if (envelope.stop_reason === 'refusal') throw new LlmError('rejected', 'The model declined this request.');
  const answer = (envelope.content ?? []).map((block) => (block.type === 'text' ? (block.text ?? '') : '')).join('');
  return answerJson(answer, `stop reason: ${envelope.stop_reason ?? 'none'}`);
}

/** How Anthropic's answers are read. Its 529 "overloaded" is a server error like any other. */
export const anthropicReader: ServiceReader = { kindOf: statusKind, messageOf: errorMessageOf, replyOf };
