import { describe, expect, it, vi } from 'vitest';

import { LlmError } from '../../src/app/errors';
import type { PromptRequest } from '../../src/core/model';
import type { HttpPost } from '../../src/llm/http';
import { OPENAI_API, OpenAiModel } from '../../src/llm/openai/openaiModel';

const REQUEST: PromptRequest = {
  system: 'instruction',
  prompt: 'notes',
  schema: { type: 'object', properties: { a: { type: 'string' } }, required: [] },
};
const KEY = 'sk-secret';

function answering(status: number, body: unknown): ReturnType<typeof vi.fn<HttpPost>> {
  return vi.fn<HttpPost>().mockResolvedValue({ status, text: JSON.stringify(body) });
}

function ask(post: HttpPost): Promise<unknown> {
  return new OpenAiModel({ apiKey: KEY, model: 'gpt-5-mini' }, post).generateJson(REQUEST);
}

const message = (parts: unknown[]) => ({
  status: 'completed',
  output: [{ type: 'reasoning', summary: [] }, { type: 'message', content: parts }],
});

describe('OpenAiModel', () => {
  it('asks the Responses API with a strict schema and the key as a bearer token', async () => {
    const post = answering(200, message([{ type: 'output_text', text: '{"a":"x"}' }]));

    await expect(ask(post)).resolves.toEqual({ a: 'x' });

    const sent = post.mock.calls[0]![0];
    const body = JSON.parse(sent.body);
    expect(sent.url).toBe(OPENAI_API);
    expect(sent.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(body).toMatchObject({ model: 'gpt-5-mini', instructions: 'instruction', input: 'notes' });
    expect(body.text.format).toMatchObject({ type: 'json_schema', strict: true });
    expect(body.text.format.schema.required).toEqual(['a']);
    expect(body).not.toHaveProperty('temperature');
  });

  it('reads a reply cut at the output limit as cutOff', async () => {
    const post = answering(200, { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [] });
    await expect(ask(post)).rejects.toMatchObject({ kind: 'cutOff' });
  });

  it('reads a refusal as rejected', async () => {
    const post = answering(200, message([{ type: 'refusal', refusal: 'no' }]));
    await expect(ask(post)).rejects.toMatchObject({ kind: 'rejected' });
  });

  it('reads words that are not JSON as badJson, so they are asked again', async () => {
    const post = answering(200, message([{ type: 'output_text', text: 'Sure! Here it is' }]));
    await expect(ask(post)).rejects.toMatchObject({ kind: 'badJson' });
  });

  it.each([
    [401, 'auth'],
    [429, 'quota'],
    [503, 'network'],
    [404, 'rejected'],
  ])('reads status %i as %s, without the key in the message', async (status, kind) => {
    const post = answering(status, { error: { message: `bad key ${KEY}` } });

    const error = (await ask(post).catch((caught: unknown) => caught)) as LlmError;

    expect(error).toBeInstanceOf(LlmError);
    expect(error.kind).toBe(kind);
    expect(error.message).not.toContain(KEY);
  });
});
