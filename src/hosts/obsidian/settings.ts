import { PROVIDER_INFO, isProvider } from '../../llm/modelChoice';
import { DEFAULT_OLLAMA_URL } from '../../llm/ollama/ollamaModel';
import type { ModelChoice, Provider } from '../../llm/modelChoice';

/** What the person sets. Saved under `settings` in the plugin's data. */
export interface PluginSettings {
  provider: Provider;
  /** One key per service, so switching services never loses a key. */
  apiKeys: Partial<Record<Provider, string>>;
  /** One model per service; an empty one means the service's default. */
  models: Partial<Record<Provider, string>>;
  /** Where Ollama listens on this computer. */
  ollamaUrl: string;
  /** Where topic pages live. Default by language: `Topics`, `Konular`. */
  topicFolder: string;
  /** Write every step of every run to the developer console. */
  verboseLog: boolean;
}

export function defaultSettings(topicFolder: string): PluginSettings {
  return { provider: 'gemini', apiKeys: {}, models: {}, ollamaUrl: DEFAULT_OLLAMA_URL, topicFolder, verboseLog: false };
}

/** The chosen service with its key and model, as the model adapters take it. */
export function choiceOf(settings: PluginSettings): ModelChoice {
  const { provider } = settings;
  const model = settings.models[provider]?.trim() || PROVIDER_INFO[provider].defaultModel;
  const baseUrl = provider === 'ollama' ? settings.ollamaUrl.trim() || DEFAULT_OLLAMA_URL : undefined;
  return { provider, apiKey: settings.apiKeys[provider]?.trim() ?? '', model, baseUrl };
}

/** Whether the chosen service can be asked: it has a key, or it needs none. */
export function isReady(settings: PluginSettings): boolean {
  return !PROVIDER_INFO[settings.provider].needsKey || choiceOf(settings).apiKey !== '';
}

/**
 * Saved settings read into this version's shape. Version 0.1 kept one
 * `apiKey` and one `model`, both Gemini's: they move under `gemini`, so a key
 * typed before keeps working.
 */
export function settingsFrom(saved: unknown, defaults: PluginSettings): PluginSettings {
  const old = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
  const { apiKey, model, ...rest } = old;
  const merged = { ...defaults, ...rest } as PluginSettings;
  return {
    ...merged,
    provider: isProvider(merged.provider) ? merged.provider : defaults.provider,
    apiKeys: withOld(merged.apiKeys, apiKey),
    models: withOld(merged.models, model),
  };
}

/** A per-service map, with a 0.1 value under `gemini` when the map has none there. */
function withOld(map: unknown, old: unknown): Partial<Record<Provider, string>> {
  const current = typeof map === 'object' && map !== null ? (map as Partial<Record<Provider, string>>) : {};
  return typeof old === 'string' && old && !current.gemini ? { ...current, gemini: old } : current;
}
