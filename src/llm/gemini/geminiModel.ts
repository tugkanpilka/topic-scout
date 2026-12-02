import type { LanguageModel } from '../../app/ports';
import type { PromptRequest } from '../../core/model';
import { exchange } from '../exchange';
import type { HttpPost } from '../http';
import { REPLY_TOKENS, THINKING_ROOM } from '../limits';
import { geminiReader } from './geminiReply';

export { REPLY_TOKENS, THINKING_ROOM } from '../limits';

/** Gemini's REST endpoint; the model name and `:generateContent` follow. */
export const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta/models';

/** The thinking budget that lets the model decide how long it thinks. */
export const MODEL_DECIDES = -1;

/**
 * Gemini through its REST API (`generateContent`), asked the way the Backend
 * asks it (`services/llm/gemini_service.py`): a JSON reply following the
 * schema, temperature 0, the model left to decide how long it thinks, and a
 * reply limit with thinking room on top. Every failure leaves as an
 * `LlmError`; nothing Gemini-shaped crosses this file.
 */
export class GeminiModel implements LanguageModel {
  constructor(
    private readonly settings: { apiKey: string; model: string },
    private readonly post: HttpPost,
  ) {}

  generateJson(request: PromptRequest): Promise<unknown> {
    const { apiKey, model } = this.settings;
    const url = `${GEMINI_API}/${encodeURIComponent(model)}:generateContent`;
    const headers = { 'content-type': 'application/json', 'x-goog-api-key': apiKey };
    return exchange(this.post, { url, headers, body: requestBody(request) }, geminiReader, apiKey);
  }
}

/**
 * The request as Gemini reads it. Temperature 0 so the same notes are filed
 * the same way each time (Backend measured it: 6 different trees in 6 runs
 * at 0.1, 2 at 0).
 */
export function requestBody(request: PromptRequest): Record<string, unknown> {
  return {
    systemInstruction: { parts: [{ text: request.system }] },
    contents: [{ role: 'user', parts: [{ text: request.prompt }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: request.schema,
      temperature: 0,
      maxOutputTokens: REPLY_TOKENS + THINKING_ROOM,
      thinkingConfig: { thinkingBudget: MODEL_DECIDES },
    },
  };
}
