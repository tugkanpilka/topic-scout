import { describe, expect, it, vi } from 'vitest';

import type { LlmError } from '../../src/app/errors';
import type { PromptRequest } from '../../src/core/model';
import type { HttpPost } from '../../src/llm/http';
import { createLanguageModel } from '../../src/llm/modelChoice';
import { contextFor, OllamaModel } from '../../src/llm/ollama/ollamaModel';

const REQUEST: PromptRequest = { system: 'instruction', prompt: 'notes', schema: { type: 'object' } };

function answering(status: number, body: unknown): ReturnType<typeof vi.fn<HttpPost>> {
  return vi.fn<HttpPost>().mockResolvedValue({ status, text: JSON.stringify(body) });
}

function ask(post: HttpPost): Promise<unknown> {
  return new OllamaModel({ baseUrl: 'http://localhost:11434/', model: 'qwen3:8b' }, post).generateJson(REQUEST);
}

describe('OllamaModel', () => {
  it('asks the local chat API with the schema as its format and no key', async () => {
    const post = answering(200, { message: { role: 'assistant', content: '{"a":1}' }, done_reason: 'stop' });

    await expect(ask(post)).resolves.toEqual({ a: 1 });

    const sent = post.mock.calls[0]![0];
    const body = JSON.parse(sent.body);
    expect(sent.url).toBe('http://localhost:11434/api/chat');
    expect(sent.headers).not.toHaveProperty('authorization');
    expect(body).toMatchObject({ model: 'qwen3:8b', stream: false, format: { type: 'object' } });
    expect(body.options).toEqual({ temperature: 0, num_predict: 16_384, num_ctx: 24_576 });
    expect(body.messages).toEqual([
      { role: 'system', content: 'instruction' },
      { role: 'user', content: 'notes' },
    ]);
  });

  it('asks for a context window that holds what is sent plus the reply, in 8K steps', () => {
    const sized = (chars: number) => contextFor({ ...REQUEST, system: '', prompt: 'x'.repeat(chars) });

    expect(sized(0)).toBe(16_384);
    expect(sized(1)).toBe(24_576);
    expect(sized(3 * 8192)).toBe(24_576);
    expect(sized(3 * 8192 + 1)).toBe(32_768);
    expect(contextFor({ ...REQUEST, system: 'x'.repeat(3 * 8192), prompt: 'y' })).toBe(32_768);
  });

  it('reads a reply cut at the length limit as cutOff', async () => {
    await expect(ask(answering(200, { message: { content: '{"a":' }, done_reason: 'length' }))).rejects.toMatchObject({
      kind: 'cutOff',
    });
  });

  it('reads a model not pulled yet as rejected, with Ollama’s own words', async () => {
    const error = (await ask(answering(404, { error: "model 'qwen3:8b' not found" })).catch((e: unknown) => e)) as LlmError;

    expect(error.kind).toBe('rejected');
    expect(error.message).toContain("model 'qwen3:8b' not found");
  });

  it('reads Ollama not running as network', async () => {
    const post = vi.fn<HttpPost>().mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:11434'));
    await expect(ask(post)).rejects.toMatchObject({ kind: 'network' });
  });

  it('asks the default address when the choice gives none', async () => {
    const post = answering(200, { message: { content: '{}' }, done_reason: 'stop' });

    await createLanguageModel({ provider: 'ollama', apiKey: '', model: '' }, post).generateJson(REQUEST);

    expect(post.mock.calls[0]![0].url).toBe('http://localhost:11434/api/chat');
  });
});
