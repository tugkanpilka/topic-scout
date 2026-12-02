import { PluginSettingTab } from 'obsidian';
import type { App, Plugin, SettingDefinitionItem } from 'obsidian';

import { PROVIDERS, PROVIDER_INFO, isProvider } from '../../llm/modelChoice';
import type { Provider } from '../../llm/modelChoice';
import type { SettingsStrings } from './i18n';
import type { PluginSettings } from './settings';

/** How the tab reads and saves the settings; `main.ts` keeps the one copy. */
export interface SettingsStore {
  current(): PluginSettings;
  save(patch: Partial<PluginSettings>): Promise<void>;
}

/** Control keys that hold one value per service: `key.gemini`, `model.ollama`. */
const KEY_PREFIX = 'key.';
const MODEL_PREFIX = 'model.';

/**
 * The plugin's settings, declared so Obsidian draws them and finds them in
 * its settings search: which AI service, its key (kept in Obsidian's
 * keychain), its model, the topic folder and the verbose log. Each service
 * has its own key and model rows; only the chosen service's are shown.
 */
export class TopicScoutSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    plugin: Plugin,
    private readonly store: SettingsStore,
    private readonly strings: SettingsStrings,
  ) {
    super(app, plugin);
  }

  override getSettingDefinitions(): SettingDefinitionItem[] {
    return [
      { name: this.strings.intro, desc: this.strings.privacy },
      this.providerItem(),
      ...PROVIDERS.flatMap((provider) => this.serviceItems(provider)),
      { name: this.strings.folderName, desc: this.strings.folderDesc, control: { type: 'folder', key: 'topicFolder' } },
      ...this.autoLinkItems(),
      { name: this.strings.gatherName, desc: this.strings.gatherDesc, control: { type: 'toggle', key: 'gatherNotes' } },
      { name: this.strings.verboseName, desc: this.strings.verboseDesc, control: { type: 'toggle', key: 'verboseLog' } },
    ];
  }

  override getControlValue(key: string): unknown {
    const settings = this.store.current();
    const service = serviceOf(key);
    if (service && key.startsWith(KEY_PREFIX)) return settings.keySecrets[service] ?? '';
    if (service) return settings.models[service] ?? '';
    return settings[key as keyof PluginSettings];
  }

  override async setControlValue(key: string, value: unknown): Promise<void> {
    await this.store.save(this.patchFor(key, value));
    // Rows shown only for one service, or only while linking on its own is on.
    if (key === 'provider' || key === 'autoLink') this.refreshDomState();
  }

  /** Linking on its own, and opening new pages on its own (shown only while the first is on). */
  private autoLinkItems(): SettingDefinitionItem[] {
    const { strings } = this;
    return [
      { name: strings.autoLinkName, desc: strings.autoLinkDesc, control: { type: 'toggle', key: 'autoLink' } },
      {
        name: strings.autoCreateName,
        desc: strings.autoCreateDesc,
        visible: () => this.store.current().autoLink,
        control: { type: 'toggle', key: 'autoCreatePages' },
      },
    ];
  }

  private providerItem(): SettingDefinitionItem {
    const options = Object.fromEntries(PROVIDERS.map((provider) => [provider, PROVIDER_INFO[provider].label]));
    return { name: this.strings.providerName, desc: this.strings.providerDesc, control: { type: 'dropdown', key: 'provider', options } };
  }

  /** The rows of one service, shown only while it is the chosen one. */
  private serviceItems(provider: Provider): SettingDefinitionItem[] {
    const visible = () => this.store.current().provider === provider;
    const info = PROVIDER_INFO[provider];
    const access: SettingDefinitionItem = info.needsKey
      ? { name: this.strings.keyName, desc: linked(this.strings.keyDesc(info.label), info.setupUrl), visible, control: { type: 'secret', key: `${KEY_PREFIX}${provider}` } }
      : { name: this.strings.serverName, desc: linked(this.strings.serverDesc, info.setupUrl), visible, control: { type: 'text', key: 'ollamaUrl' } };
    const model: SettingDefinitionItem = {
      name: this.strings.modelName,
      desc: this.strings.modelDesc(info.defaultModel),
      visible,
      control: { type: 'text', key: `${MODEL_PREFIX}${provider}`, placeholder: info.defaultModel },
    };
    return [access, model];
  }

  /** The settings change one control's value makes. */
  private patchFor(key: string, value: unknown): Partial<PluginSettings> {
    const settings = this.store.current();
    const service = serviceOf(key);
    const text = typeof value === 'string' ? value.trim() : '';
    if (service && key.startsWith(KEY_PREFIX)) return { keySecrets: { ...settings.keySecrets, [service]: text } };
    if (service) return { models: { ...settings.models, [service]: text } };
    return key === 'topicFolder' ? folderPatch(text) : ({ [key]: value } as Partial<PluginSettings>);
  }
}

/** A folder is kept without slashes at its ends; an empty one keeps the old folder. */
function folderPatch(text: string): Partial<PluginSettings> {
  const folder = text.replace(/^\/+|\/+$/g, '');
  return folder ? { topicFolder: folder } : {};
}

/** The service a per-service control key names, if it is one. */
function serviceOf(key: string): Provider | undefined {
  const name = key.startsWith(KEY_PREFIX) ? key.slice(KEY_PREFIX.length) : key.startsWith(MODEL_PREFIX) ? key.slice(MODEL_PREFIX.length) : '';
  return isProvider(name) ? name : undefined;
}

/** A description that ends in a link shown as its host and path: "aistudio.google.com/apikey". */
function linked(text: string, url: string): DocumentFragment {
  return createFragment((fragment) => {
    const { host, pathname } = new URL(url);
    fragment.appendText(text);
    fragment.createEl('a', { text: host + pathname, href: url });
  });
}
