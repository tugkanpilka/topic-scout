import type { LanguageModel } from '../app/ports';
import { AnthropicModel } from './anthropic/anthropicModel';
import { GeminiModel } from './gemini/geminiModel';
import type { HttpPost } from './http';
import { DEFAULT_OLLAMA_URL, OllamaModel } from './ollama/ollamaModel';
import { OpenAiModel } from './openai/openaiModel';
import { RetryingModel } from './withRetry';

/** The model services a person can pick. */
export const PROVIDERS = ['gemini', 'openai', 'anthropic', 'ollama'] as const;

export type Provider = (typeof PROVIDERS)[number];

/** Which model the person picked in the settings. */
export interface ModelChoice {
  provider: Provider;
  apiKey: string;
  model: string;
  /** Where a local service listens; services on the internet have a fixed address. */
  baseUrl?: string;
}

/**
 * What the settings show for each service: its name, its default model, and
 * the page to visit first: where its keys are made, or where a local service
 * is downloaded. A local service needs no key.
 */
export interface ProviderInfo {
  label: string;
  defaultModel: string;
  setupUrl: string;
  needsKey: boolean;
}

/**
 * Plain data, not a registry. The defaults: Gemini as the Backend asks it
 * (GEMINI_MODEL); a small OpenAI model; the current Claude model; for Ollama
 * a small multilingual model that follows a JSON schema. Each can be changed
 * in the settings.
 */
export const PROVIDER_INFO: Record<Provider, ProviderInfo> = {
  gemini: {
    label: 'Gemini',
    defaultModel: 'gemini-3.5-flash-lite',
    setupUrl: 'https://aistudio.google.com/apikey',
    needsKey: true,
  },
  openai: { label: 'OpenAI', defaultModel: 'gpt-5-mini', setupUrl: 'https://platform.openai.com/api-keys', needsKey: true },
  anthropic: {
    label: 'Claude',
    defaultModel: 'claude-opus-5-5',
    setupUrl: 'https://platform.claude.com/settings/keys',
    needsKey: true,
  },
  ollama: { label: 'Ollama (on this computer)', defaultModel: 'qwen3:8b', setupUrl: 'https://ollama.com/download', needsKey: false },
};

/** The model Gemini is asked when the person picks none. */
export const DEFAULT_GEMINI_MODEL = PROVIDER_INFO.gemini.defaultModel;

/** One choice, its blanks filled: the key trimmed, the default model, the default address. */
type Filled = Required<ModelChoice>;

/** How each service's adapter is made. One line per service; no registry. */
const ADAPTERS: Record<Provider, (choice: Filled, post: HttpPost) => LanguageModel> = {
  gemini: (choice, post) => new GeminiModel(choice, post),
  openai: (choice, post) => new OpenAiModel(choice, post),
  anthropic: (choice, post) => new AnthropicModel(choice, post),
  ollama: (choice, post) => new OllamaModel(choice, post),
};

/**
 * The language model for a choice, wrapped in `RetryingModel`. Another service
 * is one more entry in `PROVIDERS`, `PROVIDER_INFO` and `ADAPTERS`, and one
 * more folder under `llm/`.
 */
export function createLanguageModel(choice: ModelChoice, post: HttpPost): LanguageModel {
  const filled: Filled = {
    provider: choice.provider,
    apiKey: choice.apiKey.trim(),
    model: choice.model.trim() || PROVIDER_INFO[choice.provider].defaultModel,
    baseUrl: choice.baseUrl?.trim() || DEFAULT_OLLAMA_URL,
  };
  return new RetryingModel(ADAPTERS[choice.provider](filled, post));
}

/** Whether a saved value is a service this version knows. */
export function isProvider(value: unknown): value is Provider {
  return typeof value === 'string' && (PROVIDERS as readonly string[]).includes(value);
}
