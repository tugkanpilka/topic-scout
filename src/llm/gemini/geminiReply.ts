import { LlmError } from '../../app/errors';
import type { LlmErrorKind } from '../../app/errors';
import { answerJson, envelopeOf, errorMessageOf, statusKind } from '../exchange';
import type { ServiceReader } from '../exchange';

export { MESSAGE_LIMIT, hideKey, shorten } from '../exchange';

/** How Gemini says the key is wrong when it answers 400. */
const INVALID_KEY_REASON = 'API_KEY_INVALID';
const HTTP_BAD_REQUEST = 400;
/** How Gemini says a reply ran into the output limit. */
const CUT_AT_OUTPUT_LIMIT = 'MAX_TOKENS';

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiEnvelope {
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}

/** Gemini's statuses: a wrong key can also come back as 400 `API_KEY_INVALID`. */
function kindOf(status: number, text: string): LlmErrorKind {
  if (status === HTTP_BAD_REQUEST && text.includes(INVALID_KEY_REASON)) return 'auth';
  return statusKind(status);
}

/**
 * The parsed JSON of a successful reply. A reply cut at the output limit is
 * `cutOff` even when it holds text; no text is `network`; text that is not
 * JSON is `badJson`.
 */
export function replyOf(text: string): unknown {
  const envelope = envelopeOf<GeminiEnvelope>(text);
  const candidate = envelope.candidates?.[0];
  if (candidate?.finishReason === CUT_AT_OUTPUT_LIMIT) {
    throw new LlmError('cutOff', 'The reply ran into the output limit.');
  }
  return answerJson(answerText(candidate?.content?.parts ?? []), emptyReason(envelope));
}

/** The reply's words: every part joined, its thinking left out. */
function answerText(parts: GeminiPart[]): string {
  return parts
    .filter((part) => part.thought !== true)
    .map((part) => part.text ?? '')
    .join('');
}

/** Why a reply came back empty, as far as Gemini says. */
function emptyReason(envelope: GeminiEnvelope): string {
  const blocked = envelope.promptFeedback?.blockReason;
  if (blocked) return `blocked: ${blocked}`;
  return `finish reason: ${envelope.candidates?.[0]?.finishReason ?? 'none'}`;
}

/** How Gemini's answers are read. */
export const geminiReader: ServiceReader = { kindOf, messageOf: errorMessageOf, replyOf };
