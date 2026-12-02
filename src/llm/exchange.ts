import { LlmError } from '../app/errors';
import type { LlmErrorKind } from '../app/errors';
import type { HttpPost } from './http';

/**
 * What every model service has in common: one JSON POST, statuses read the
 * same way, messages kept short and free of the key, and the model's JSON
 * answer parsed. Each adapter adds only what its service says differently.
 */

/** The longest piece of the service's own error text kept in a message. */
export const MESSAGE_LIMIT = 300;

const HTTP_OK_FIRST = 200;
const HTTP_OK_LAST = 299;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR = 500;
/** 401 and 403: the key is wrong, or not allowed to use this model. */
const HTTP_AUTH = new Set([401, 403]);

/** How one service reads its own answers. */
export interface ServiceReader {
  /** The error kind a failed status stands for (`statusKind` unless the service says more). */
  kindOf(status: number, text: string): LlmErrorKind;
  /** The service's own error message inside a failed body. */
  messageOf(text: string): string;
  /** The model's parsed JSON answer from a successful body. Fails only with `LlmError`. */
  replyOf(text: string): unknown;
}

/** One request to a service, ready to send. */
export interface ServiceRequest {
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

/**
 * Sends one request and reads the answer. No answer at all is `network`; a
 * failed status is the reader's kind; the key never travels in a message.
 */
export async function exchange(
  post: HttpPost,
  request: ServiceRequest,
  reader: ServiceReader,
  apiKey: string,
): Promise<unknown> {
  try {
    const response = await sendOrNetwork(post, request);
    if (!isSuccess(response.status)) throw failure(response, reader);
    return reader.replyOf(response.text);
  } catch (error) {
    throw error instanceof LlmError ? new LlmError(error.kind, hideKey(error.message, apiKey)) : error;
  }
}

async function sendOrNetwork(post: HttpPost, request: ServiceRequest): Promise<{ status: number; text: string }> {
  try {
    return await post({ url: request.url, headers: request.headers, body: JSON.stringify(request.body) });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new LlmError('network', `No answer from the model service: ${reason}`);
  }
}

function isSuccess(status: number): boolean {
  return status >= HTTP_OK_FIRST && status <= HTTP_OK_LAST;
}

function failure(response: { status: number; text: string }, reader: ServiceReader): LlmError {
  const words = shorten(reader.messageOf(response.text));
  return new LlmError(reader.kindOf(response.status, response.text), `${response.status}: ${words}`);
}

/** The kind most services mean by a status. */
export function statusKind(status: number): LlmErrorKind {
  if (HTTP_AUTH.has(status)) return 'auth';
  if (status === HTTP_TOO_MANY_REQUESTS) return 'quota';
  if (status >= HTTP_SERVER_ERROR) return 'network';
  return 'rejected';
}

/** `error.message` when the body is the usual `{ error: { message } }` JSON, else the body. */
export function errorMessageOf(text: string): string {
  try {
    const message = (JSON.parse(text) as { error?: { message?: unknown } }).error?.message;
    return typeof message === 'string' ? message : text;
  } catch {
    return text;
  }
}

/** Keeps a message short enough to show and to paste into a bug report. */
export function shorten(text: string): string {
  const flat = text.trim();
  return flat.length > MESSAGE_LIMIT ? `${flat.slice(0, MESSAGE_LIMIT)}…` : flat;
}

/** Blanks the key out of a message, in case the service repeated it. */
export function hideKey(message: string, apiKey: string): string {
  return apiKey ? message.split(apiKey).join('***') : message;
}

/** A service's reply envelope; one that is not JSON is a broken answer, not a bad reply. */
export function envelopeOf<T>(text: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new LlmError('network', `The service sent an unreadable answer: ${shorten(text)}`);
  }
}

/**
 * The model's JSON answer. Empty words are `network` (`why` says what the
 * service told us); words that are not JSON are `badJson`, the one failure
 * worth asking again.
 */
export function answerJson(answer: string, why: string): unknown {
  if (!answer.trim()) throw new LlmError('network', `The reply had no text (${why}).`);
  try {
    return JSON.parse(answer) as unknown;
  } catch {
    throw new LlmError('badJson', `The reply was not JSON: ${shorten(answer)}`);
  }
}
