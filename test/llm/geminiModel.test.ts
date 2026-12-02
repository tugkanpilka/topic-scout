import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { LlmError } from '../../src/app/errors';
import type { PromptRequest } from '../../src/core/model';
import {
  GEMINI_API,
  GeminiModel,
  MODEL_DECIDES,
  REPLY_TOKENS,
  THINKING_ROOM,
} from '../../src/llm/gemini/geminiModel';
import { MESSAGE_LIMIT } from '../../src/llm/gemini/geminiReply';
import type { HttpPost } from '../../src/llm/http';

const KEY = 'AIzaSy-test-key';
const MODEL = 'gemini-3.5-flash-lite';
const REQUEST: PromptRequest = {
  system: 'You file notes.',
  prompt: '## Notes to file\n[n1] (paragraph) Ayşe ile fiyatları konuştuk.',
  schema: { type: 'object' },
};

function fixture(name: string): string {
  return readFileSync(join(__dirname, 'fixtures', name), 'utf8');
}

function answering(status: number, text: string): HttpPost {
  return vi.fn<HttpPost>().mockResolvedValue({ status, text });
}

function gemini(post: HttpPost, apiKey = KEY): GeminiModel {
  return new GeminiModel({ apiKey, model: MODEL }, post);
}

async function failure(model: GeminiModel): Promise<LlmError> {
  const error: unknown = await model.generateJson(REQUEST).catch((thrown: unknown) => thrown);
  expect(error).toBeInstanceOf(LlmError);
  return error as LlmError;
}

describe('GeminiModel request', () => {
  it('posts to generateContent with the key in a header, never in the URL', async () => {
    const post = answering(200, fixture('reply-with-thoughts.json'));
    await gemini(post).generateJson(REQUEST);
    const sent = vi.mocked(post).mock.calls[0]![0];
    expect(sent.url).toBe(`${GEMINI_API}/${MODEL}:generateContent`);
    expect(sent.url).not.toContain(KEY);
    expect(sent.headers['x-goog-api-key']).toBe(KEY);
    expect(sent.headers['content-type']).toBe('application/json');
  });

  it('asks for schema-shaped JSON at temperature 0 with thinking room on top of the reply limit', async () => {
    const post = answering(200, fixture('reply-with-thoughts.json'));
    await gemini(post).generateJson(REQUEST);
    const body = JSON.parse(vi.mocked(post).mock.calls[0]![0].body);
    expect(body).toEqual({
      systemInstruction: { parts: [{ text: REQUEST.system }] },
      contents: [{ role: 'user', parts: [{ text: REQUEST.prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: REQUEST.schema,
        temperature: 0,
        maxOutputTokens: REPLY_TOKENS + THINKING_ROOM,
        thinkingConfig: { thinkingBudget: MODEL_DECIDES },
      },
    });
    expect(body.generationConfig.maxOutputTokens).toBe(49_152);
  });
});

describe('GeminiModel reply', () => {
  it('joins the text parts and leaves the thinking out', async () => {
    const reply = await gemini(answering(200, fixture('reply-with-thoughts.json'))).generateJson(REQUEST);
    expect(reply).toEqual({ new_entries: [], placements: [{ note: 'n1', entries: ['t1'] }] });
  });

  it('calls a reply cut at the output limit cutOff, even with text in it', async () => {
    const error = await failure(gemini(answering(200, fixture('reply-cut-off.json'))));
    expect(error.kind).toBe('cutOff');
  });

  it('calls an empty reply network and says why it was empty', async () => {
    const error = await failure(gemini(answering(200, fixture('reply-blocked.json'))));
    expect(error.kind).toBe('network');
    expect(error.message).toContain('PROHIBITED_CONTENT');
  });

  it('calls text that is not JSON badJson', async () => {
    const error = await failure(gemini(answering(200, fixture('reply-not-json.json'))));
    expect(error.kind).toBe('badJson');
  });

  it('calls an envelope that is not JSON network', async () => {
    const error = await failure(gemini(answering(200, '<html>proxy error</html>')));
    expect(error.kind).toBe('network');
  });
});

describe('GeminiModel failures', () => {
  it.each([
    [400, 'error-invalid-key.json', 'auth', 'API key not valid'],
    [401, 'error-invalid-key.json', 'auth', 'API key not valid'],
    [403, 'error-bad-request.json', 'auth', 'unsupported keyword'],
    [429, 'error-quota.json', 'quota', 'exceeded your current quota'],
    [503, 'error-overloaded.json', 'network', 'overloaded'],
    [500, 'error-overloaded.json', 'network', 'overloaded'],
    [400, 'error-bad-request.json', 'rejected', 'unsupported keyword'],
    [404, 'error-bad-request.json', 'rejected', 'unsupported keyword'],
  ])('reads %i (%s) as %s with the service message', async (status, file, kind, words) => {
    const error = await failure(gemini(answering(status, fixture(file))));
    expect(error.kind).toBe(kind);
    expect(error.message).toContain(words);
    expect(error.message).toContain(String(status));
  });

  it('calls no answer at all network', async () => {
    const post = vi.fn<HttpPost>().mockRejectedValue(new Error('net::ERR_INTERNET_DISCONNECTED'));
    const error = await failure(gemini(post));
    expect(error.kind).toBe('network');
    expect(error.message).toContain('ERR_INTERNET_DISCONNECTED');
  });

  it('keeps a long service message short', async () => {
    const long = JSON.stringify({ error: { message: 'x'.repeat(MESSAGE_LIMIT * 3) } });
    const error = await failure(gemini(answering(400, long)));
    expect(error.message.length).toBeLessThan(MESSAGE_LIMIT + 20);
  });

  it('never puts the key in a message, even when the service repeats it', async () => {
    const echoed = JSON.stringify({ error: { message: `API key ${KEY} not valid. API_KEY_INVALID` } });
    const status = await failure(gemini(answering(400, echoed)));
    const thrown = await failure(gemini(vi.fn<HttpPost>().mockRejectedValue(new Error(`refused ${KEY}`))));
    expect(status.kind).toBe('auth');
    expect(status.message).not.toContain(KEY);
    expect(thrown.message).not.toContain(KEY);
  });
});
