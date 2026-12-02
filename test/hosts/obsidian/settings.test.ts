import { describe, expect, it } from 'vitest';

import { PROVIDER_INFO } from '../../../src/llm/modelChoice';
import { choiceOf, defaultSettings, isReady, settingsFrom } from '../../../src/hosts/obsidian/settings';

const DEFAULTS = defaultSettings('Topics');

describe('settingsFrom', () => {
  it('moves a 0.1 Gemini key and model under gemini', () => {
    const settings = settingsFrom({ provider: 'gemini', apiKey: 'old-key', model: 'gemini-3.8-flash' }, DEFAULTS);

    expect(settings.apiKeys).toEqual({ gemini: 'old-key' });
    expect(settings.models).toEqual({ gemini: 'gemini-3.8-flash' });
    expect(settings).not.toHaveProperty('apiKey');
  });

  it('keeps per-service keys and falls back to Gemini for an unknown service', () => {
    const settings = settingsFrom({ provider: 'mistral', apiKeys: { openai: 'o' }, topicFolder: 'Konular' }, DEFAULTS);

    expect(settings.provider).toBe('gemini');
    expect(settings.apiKeys).toEqual({ openai: 'o' });
    expect(settings.topicFolder).toBe('Konular');
  });

  it('reads nothing saved as the defaults', () => {
    expect(settingsFrom(undefined, DEFAULTS)).toEqual(DEFAULTS);
  });
});

describe('choiceOf', () => {
  it('gives the chosen service its own key and its default model when none is set', () => {
    const settings = { ...DEFAULTS, provider: 'anthropic' as const, apiKeys: { gemini: 'g', anthropic: ' a ' } };

    expect(choiceOf(settings)).toEqual({
      provider: 'anthropic',
      apiKey: 'a',
      model: PROVIDER_INFO.anthropic.defaultModel,
      baseUrl: undefined,
    });
  });

  it('gives Ollama its address and no key', () => {
    const settings = { ...DEFAULTS, provider: 'ollama' as const, ollamaUrl: 'http://127.0.0.1:9999' };

    expect(choiceOf(settings)).toMatchObject({ provider: 'ollama', apiKey: '', baseUrl: 'http://127.0.0.1:9999' });
  });
});

describe('isReady', () => {
  it('needs a key for a service on the internet, none for Ollama', () => {
    expect(isReady(DEFAULTS)).toBe(false);
    expect(isReady({ ...DEFAULTS, apiKeys: { gemini: 'k' } })).toBe(true);
    expect(isReady({ ...DEFAULTS, provider: 'ollama' })).toBe(true);
  });
});
