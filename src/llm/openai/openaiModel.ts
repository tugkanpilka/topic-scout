import { LlmError } from '../../app/errors';
import type { LanguageModel } from '../../app/ports';
import type { PromptRequest } from '../../core/model';
import { answerJson, envelopeOf, errorMessageOf, exchange, statusKind } from '../exchange';
import type { ServiceReader } from '../exchange';
import type { HttpPost } from '../http';
import { REPLY_TOKENS, THINKING_ROOM } from '../limits';
import { strictSchema } from '../schemas';

/** OpenAI's Responses API. */
export const OPENAI_API = 'https://api.openai.com/v1/responses';

/** The name OpenAI asks a JSON schema to carry. */
const SCHEMA_NAME = 'placement';
/** How OpenAI says a reply ran into the output limit. */
const CUT_AT_OUTPUT_LIMIT = 'max_output_tokens';

interface OpenAiContent {
  type?: string;
  text?: string;
  refusal?: string;
}

interface OpenAiEnvelope {
  status?: string;
  incomplete_details?: { reason?: string };
  output?: { type?: string; content?: OpenAiContent[] }[];
}

/**
 * OpenAI through the Responses API: the shared instruction, the prompt, and
 * a strict JSON schema (every field required, the optional ones nullable).
 * Reasoning models count their reasoning against the output limit, so it
 * gets room on top, as with Gemini. No temperature: reasoning models refuse it.
 */
export class OpenAiModel implements LanguageModel {
  constructor(
    private readonly settings: { apiKey: string; model: string },
    private readonly post: HttpPost,
  ) {}

  generateJson(request: PromptRequest): Promise<unknown> {
    const { apiKey, model } = this.settings;
    const headers = { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` };
    return exchange(this.post, { url: OPENAI_API, headers, body: requestBody(model, request) }, openAiReader, apiKey);
  }
}

export function requestBody(model: string, request: PromptRequest): Record<string, unknown> {
  return {
    model,
    instructions: request.system,
    input: request.prompt,
    max_output_tokens: REPLY_TOKENS + THINKING_ROOM,
    text: { format: { type: 'json_schema', name: SCHEMA_NAME, schema: strictSchema(request.schema), strict: true } },
  };
}

/** A reply cut at the output limit is `cutOff`; a refusal is `rejected`; the rest is the JSON answer. */
function replyOf(text: string): unknown {
  const envelope = envelopeOf<OpenAiEnvelope>(text);
  if (envelope.incomplete_details?.reason === CUT_AT_OUTPUT_LIMIT) {
    throw new LlmError('cutOff', 'The reply ran into the output limit.');
  }
  const parts = (envelope.output ?? []).flatMap((item) => (item.type === 'message' ? (item.content ?? []) : []));
  const refusal = parts.find((part) => part.type === 'refusal');
  if (refusal) throw new LlmError('rejected', `The model declined: ${refusal.refusal ?? ''}`);
  const answer = parts.map((part) => (part.type === 'output_text' ? (part.text ?? '') : '')).join('');
  return answerJson(answer, `status: ${envelope.status ?? 'none'}`);
}

/** How OpenAI's answers are read. */
export const openAiReader: ServiceReader = { kindOf: statusKind, messageOf: errorMessageOf, replyOf };
