import { describe, expect, it } from 'vitest';

import {
  choiceOf,
  defaultSettings,
  isReady,
  plainKeysIn,
  secretIdFor,
  settingsFrom,
} from '../../../src/hosts/obsidian/settings';
import { PROVIDER_INFO } from '../../../src/llm/modelChoice';

const DEFAULTS = defaultSettings('Topics');
const KEYCHAIN: Record<string, string> = { 'topic-scout-gemini': 'g', 'topic-scout-anthropic': ' a ' };
const secretOf = (id: string): string | null => KEYCHAIN[id] ?? null;

describe('settingsFrom', () => {
  it('keeps a 0.1.0 Gemini model under gemini', () => {
    const settings = settingsFrom({ provider: 'gemini', apiKey: 'old-key', model: 'gemini-3.8-flash' }, DEFAULTS);

    expect(settings.models).toEqual({ gemini: 'gemini-3.8-flash' });
    expect(settings).not.toHaveProperty('apiKey');
    expect(settings).not.toHaveProperty('apiKeys');
  });

  it('falls back to Gemini for an unknown service and drops unknown services', () => {
    const settings = settingsFrom({ provider: 'mistral', keySecrets: { openai: 'o', mistral: 'm' }, topicFolder: 'Konular' }, DEFAULTS);

    expect(settings.provider).toBe('gemini');
    expect(settings.keySecrets).toEqual({ openai: 'o' });
    expect(settings.topicFolder).toBe('Konular');
  });

  it('reads nothing saved as the defaults', () => {
    expect(settingsFrom(undefined, DEFAULTS)).toEqual(DEFAULTS);
  });
});

describe('plainKeysIn', () => {
  it('finds the keys older versions kept in plain text', () => {
    expect(plainKeysIn({ apiKey: 'old' })).toEqual({ gemini: 'old' });
    expect(plainKeysIn({ apiKeys: { openai: 'o', gemini: 'g' }, apiKey: 'older' })).toEqual({ openai: 'o', gemini: 'g' });
    expect(plainKeysIn({ keySecrets: { gemini: 'topic-scout-gemini' } })).toEqual({});
  });
});

describe('choiceOf', () => {
  it('reads the chosen service its key from the keychain and its default model when none is set', () => {
    const settings = { ...DEFAULTS, provider: 'anthropic' as const, keySecrets: { anthropic: secretIdFor('anthropic') } };

    expect(choiceOf(settings, secretOf)).toEqual({
      provider: 'anthropic',
      apiKey: 'a',
      model: PROVIDER_INFO.anthropic.defaultModel,
      baseUrl: undefined,
    });
  });

  it('gives Ollama its address and no key', () => {
    const settings = { ...DEFAULTS, provider: 'ollama' as const, ollamaUrl: 'http://127.0.0.1:9999' };

    expect(choiceOf(settings, secretOf)).toMatchObject({ provider: 'ollama', apiKey: '', baseUrl: 'http://127.0.0.1:9999' });
  });
});

describe('isReady', () => {
  it('needs a key in the keychain for a service on the internet, none for Ollama', () => {
    expect(isReady(DEFAULTS, secretOf)).toBe(false);
    expect(isReady({ ...DEFAULTS, keySecrets: { gemini: 'topic-scout-gemini' } }, secretOf)).toBe(true);
    expect(isReady({ ...DEFAULTS, keySecrets: { gemini: 'missing' } }, secretOf)).toBe(false);
    expect(isReady({ ...DEFAULTS, provider: 'ollama' }, secretOf)).toBe(true);
  });
});
