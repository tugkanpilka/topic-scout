import { describe, expect, it, vi } from 'vitest';

import type { LlmError } from '../../src/app/errors';
import type { PromptRequest } from '../../src/core/model';
import { ANTHROPIC_API, ANTHROPIC_VERSION, AnthropicModel } from '../../src/llm/anthropic/anthropicModel';
import type { HttpPost } from '../../src/llm/http';

const REQUEST: PromptRequest = {
  system: 'instruction',
  prompt: 'notes',
  schema: { type: 'object', properties: { a: { type: 'string' } }, required: ['a'] },
};
const KEY = 'sk-ant-secret';

function answering(status: number, body: unknown): ReturnType<typeof vi.fn<HttpPost>> {
  return vi.fn<HttpPost>().mockResolvedValue({ status, text: JSON.stringify(body) });
}

function ask(post: HttpPost, model = 'claude-opus-5-5'): Promise<unknown> {
  return new AnthropicModel({ apiKey: KEY, model }, post).generateJson(REQUEST);
}

const reply = (stop: string, text: string) => ({
  stop_reason: stop,
  content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }],
});

describe('AnthropicModel', () => {
  it('asks the Messages API with structured output and a closed schema', async () => {
    const post = answering(200, reply('end_turn', '{"a":"x"}'));

    await expect(ask(post)).resolves.toEqual({ a: 'x' });

    const sent = post.mock.calls[0]![0];
    const body = JSON.parse(sent.body);
    expect(sent.url).toBe(ANTHROPIC_API);
    expect(sent.headers).toMatchObject({ 'x-api-key': KEY, 'anthropic-version': ANTHROPIC_VERSION });
    expect(body).toMatchObject({ model: 'claude-opus-5-5', system: 'instruction' });
    expect(body.messages).toEqual([{ role: 'user', content: 'notes' }]);
    expect(body.output_config.format).toMatchObject({ type: 'json_schema' });
    expect(body.output_config.format.schema.additionalProperties).toBe(false);
    expect(body).not.toHaveProperty('temperature');
  });

  it('turns on the refusal fallback only for models that take it', async () => {
    const opus = answering(200, reply('end_turn', '{}'));
    const haiku = answering(200, reply('end_turn', '{}'));

    await ask(opus);
    await ask(haiku, 'claude-haiku-5-5');

    expect(JSON.parse(opus.mock.calls[0]![0].body).fallbacks).toBe('default');
    expect(opus.mock.calls[0]![0].headers['anthropic-beta']).toBe('server-side-fallback-2026-07-01');
    expect(JSON.parse(haiku.mock.calls[0]![0].body)).not.toHaveProperty('fallbacks');
    expect(haiku.mock.calls[0]![0].headers).not.toHaveProperty('anthropic-beta');
  });

  it('reads max_tokens as cutOff and a refusal as rejected', async () => {
    await expect(ask(answering(200, reply('max_tokens', '{"a":')))).rejects.toMatchObject({ kind: 'cutOff' });
    await expect(ask(answering(200, reply('refusal', '')))).rejects.toMatchObject({ kind: 'rejected' });
  });

  it.each([
    [401, 'auth'],
    [429, 'quota'],
    [529, 'network'],
    [400, 'rejected'],
  ])('reads status %i as %s, without the key in the message', async (status, kind) => {
    const post = answering(status, { type: 'error', error: { type: 'x', message: `key ${KEY}` } });

    const error = (await ask(post).catch((caught: unknown) => caught)) as LlmError;

    expect(error.kind).toBe(kind);
    expect(error.message).not.toContain(KEY);
  });
});
