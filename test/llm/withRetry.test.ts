import type { Mock } from 'vitest';
import { describe, expect, it, vi } from 'vitest';

import { LlmError } from '../../src/app/errors';
import type { PromptRequest } from '../../src/core/model';
import { JSON_ATTEMPTS, RetryingModel } from '../../src/llm/withRetry';

const REQUEST: PromptRequest = { system: 's', prompt: 'p', schema: {} };
const REPLY = { new_entries: [], placements: [] };

/** A model that answers each call with the next outcome: a reply, or an error thrown. */
function modelAnswering(...outcomes: unknown[]): { generateJson: Mock } {
  const generateJson = vi.fn();
  for (const outcome of outcomes) {
    if (outcome instanceof Error) generateJson.mockRejectedValueOnce(outcome);
    else generateJson.mockResolvedValueOnce(outcome);
  }
  return { generateJson };
}

describe('RetryingModel', () => {
  it('passes a good reply through after one call', async () => {
    const inner = modelAnswering(REPLY);
    await expect(new RetryingModel(inner).generateJson(REQUEST)).resolves.toEqual(REPLY);
    expect(inner.generateJson).toHaveBeenCalledTimes(1);
  });

  it('asks again after broken JSON', async () => {
    const inner = modelAnswering(new LlmError('badJson', 'not JSON'), REPLY);
    await expect(new RetryingModel(inner).generateJson(REQUEST)).resolves.toEqual(REPLY);
    expect(inner.generateJson).toHaveBeenCalledTimes(2);
  });

  it(`gives up after ${JSON_ATTEMPTS} broken replies with the last error`, async () => {
    const inner = modelAnswering(new LlmError('badJson', 'first'), new LlmError('badJson', 'second'), REPLY);
    await expect(new RetryingModel(inner).generateJson(REQUEST)).rejects.toMatchObject({
      kind: 'badJson',
      message: 'second',
    });
    expect(inner.generateJson).toHaveBeenCalledTimes(JSON_ATTEMPTS);
  });

  it.each(['cutOff', 'auth', 'quota', 'network', 'rejected'] as const)('never asks again after %s', async (kind) => {
    const inner = modelAnswering(new LlmError(kind, kind), REPLY);
    await expect(new RetryingModel(inner).generateJson(REQUEST)).rejects.toMatchObject({ kind });
    expect(inner.generateJson).toHaveBeenCalledTimes(1);
  });

  it('never asks again after an error that is not an LlmError', async () => {
    const inner = modelAnswering(new TypeError('bug'), REPLY);
    await expect(new RetryingModel(inner).generateJson(REQUEST)).rejects.toBeInstanceOf(TypeError);
    expect(inner.generateJson).toHaveBeenCalledTimes(1);
  });
});
