import { PROVIDERS, PROVIDER_INFO, isProvider } from '../../llm/modelChoice';
import type { ModelChoice, Provider } from '../../llm/modelChoice';
import { DEFAULT_OLLAMA_URL } from '../../llm/ollama/ollamaModel';

type PerService = Partial<Record<Provider, string>>;

/** What the person sets. Saved under `settings` in the plugin's data. */
export interface PluginSettings {
  provider: Provider;
  /**
   * The keychain id of each service's key. Keys live in Obsidian's keychain,
   * never in the plugin's data; switching services never loses one.
   */
  keySecrets: PerService;
  /** One model per service; an empty one means the service's default. */
  models: PerService;
  /** Where Ollama listens on this computer. */
  ollamaUrl: string;
  /** Where topic pages live. Default by language: `Topics`, `Konular`. */
  topicFolder: string;
  /** Write links to existing pages without a click. On by default. */
  autoLink: boolean;
  /** Also open new pages without a click. Off by default. */
  autoCreatePages: boolean;
  /** Keep a "Notes" part on every topic page. On by default. */
  gatherNotes: boolean;
  /** Write every step of every run to the developer console. */
  verboseLog: boolean;
}

/** Reads a key from the keychain by its id; null when there is none. */
export type SecretReader = (id: string) => string | null;

export function defaultSettings(topicFolder: string): PluginSettings {
  return { provider: 'gemini', keySecrets: {}, models: {}, ollamaUrl: DEFAULT_OLLAMA_URL, topicFolder, autoLink: true, autoCreatePages: false, gatherNotes: true, verboseLog: false };
}

/** The keychain id a key moved out of the plugin's data is stored under. */
export function secretIdFor(provider: Provider): string {
  return `topic-scout-${provider}`;
}

/** The chosen service with its key and model, as the model adapters take it. */
export function choiceOf(settings: PluginSettings, secretOf: SecretReader): ModelChoice {
  const { provider } = settings;
  const model = settings.models[provider]?.trim() || PROVIDER_INFO[provider].defaultModel;
  const baseUrl = provider === 'ollama' ? settings.ollamaUrl.trim() || DEFAULT_OLLAMA_URL : undefined;
  const secret = settings.keySecrets[provider];
  return { provider, apiKey: (secret && secretOf(secret)?.trim()) || '', model, baseUrl };
}

/** Whether the chosen service can be asked: it has a key, or it needs none. */
export function isReady(settings: PluginSettings, secretOf: SecretReader): boolean {
  return !PROVIDER_INFO[settings.provider].needsKey || choiceOf(settings, secretOf).apiKey !== '';
}

/** Saved settings read into this version's shape; anything unknown falls back to the defaults. */
export function settingsFrom(saved: unknown, defaults: PluginSettings): PluginSettings {
  const old = recordOf(saved);
  const merged: PluginSettings = { ...defaults, ...withoutLegacy(old) };
  return {
    ...merged,
    provider: isProvider(merged.provider) ? merged.provider : defaults.provider,
    keySecrets: perService(old['keySecrets']),
    models: { ...withGemini(perService(old['models']), old['model']) },
  };
}

/**
 * Keys an older version kept in the plugin's data, in plain text: version
 * 0.1.0 had one Gemini `apiKey`, later ones an `apiKeys` map. The host moves
 * them into the keychain once and saves the settings without them.
 */
export function plainKeysIn(saved: unknown): PerService {
  const old = recordOf(saved);
  return withGemini(perService(old['apiKeys']), old['apiKey']);
}

/** Fields older versions saved that this one no longer has. */
const LEGACY_FIELDS = ['apiKey', 'apiKeys', 'model'];

function withoutLegacy(old: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(old).filter(([field]) => !LEGACY_FIELDS.includes(field)));
}

function recordOf(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

/** Only known services with non-empty text values. */
function perService(value: unknown): PerService {
  const map = recordOf(value);
  const kept = PROVIDERS.filter((provider) => typeof map[provider] === 'string' && map[provider] !== '');
  return Object.fromEntries(kept.map((provider) => [provider, map[provider] as string]));
}

/** A 0.1.0 value goes under `gemini` when the map has none there. */
function withGemini(map: PerService, old: unknown): PerService {
  return typeof old === 'string' && old && !map.gemini ? { ...map, gemini: old } : map;
}
