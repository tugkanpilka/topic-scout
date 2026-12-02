import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import type { PromptRequest } from '../../src/core/model';
import type { HttpPost } from '../../src/llm/http';
import { DEFAULT_GEMINI_MODEL, createLanguageModel } from '../../src/llm/modelChoice';
import { RetryingModel } from '../../src/llm/withRetry';

const REQUEST: PromptRequest = { system: 's', prompt: 'p', schema: {} };

function fixture(name: string): string {
  return readFileSync(join(__dirname, 'fixtures', name), 'utf8');
}

describe('createLanguageModel', () => {
  it('gives Gemini wrapped in the JSON retry', () => {
    const model = createLanguageModel({ provider: 'gemini', apiKey: 'k', model: 'gemini-3.8-flash' }, vi.fn());
    expect(model).toBeInstanceOf(RetryingModel);
  });

  it('asks broken JSON again through the real adapter', async () => {
    const post = vi
      .fn<HttpPost>()
      .mockResolvedValueOnce({ status: 200, text: fixture('reply-not-json.json') })
      .mockResolvedValueOnce({ status: 200, text: fixture('reply-with-thoughts.json') });
    const model = createLanguageModel({ provider: 'gemini', apiKey: 'k', model: 'gemini-3.8-flash' }, post);
    await expect(model.generateJson(REQUEST)).resolves.toMatchObject({ new_entries: [] });
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[0]![0].url).toContain('/gemini-3.8-flash:generateContent');
  });

  it('asks the default model when none is picked', async () => {
    const post = vi.fn<HttpPost>().mockResolvedValue({ status: 200, text: fixture('reply-with-thoughts.json') });
    await createLanguageModel({ provider: 'gemini', apiKey: 'k', model: ' ' }, post).generateJson(REQUEST);
    expect(post.mock.calls[0]![0].url).toContain(`/${DEFAULT_GEMINI_MODEL}:generateContent`);
  });
});
