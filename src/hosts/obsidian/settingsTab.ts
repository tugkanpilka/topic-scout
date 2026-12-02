import { PluginSettingTab, Setting } from 'obsidian';
import type { App, Plugin } from 'obsidian';

import { PROVIDERS, PROVIDER_INFO, isProvider } from '../../llm/modelChoice';
import type { SettingsStrings } from './i18n';
import type { PluginSettings } from './settings';

/** How the tab reads and saves the settings; `main.ts` keeps the one copy. */
export interface SettingsStore {
  current(): PluginSettings;
  save(patch: Partial<PluginSettings>): Promise<void>;
}

/**
 * The plugin's settings: which AI service, the person's own key, the model, the
 * topic folder and the verbose log. Each row says in one plain sentence what
 * it does; the top says where notes go, since that is the first question.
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

  override display(): void {
    this.containerEl.empty();
    this.containerEl.createEl('p', { text: this.strings.intro });
    this.containerEl.createEl('p', { text: this.strings.privacy, cls: 'setting-item-description' });
    this.providerRow();
    if (PROVIDER_INFO[this.store.current().provider].needsKey) this.keyRow();
    else this.serverRow();
    this.modelRow();
    this.folderRow();
    this.verboseRow();
  }

  private providerRow(): void {
    new Setting(this.containerEl)
      .setName(this.strings.providerName)
      .setDesc(this.strings.providerDesc)
      .addDropdown((dropdown) => {
        PROVIDERS.forEach((provider) => dropdown.addOption(provider, PROVIDER_INFO[provider].label));
        dropdown.setValue(this.store.current().provider).onChange((value) => void this.switchTo(value));
      });
  }

  /** Another service shows its own key, model and key page, so the tab is drawn again. */
  private async switchTo(value: string): Promise<void> {
    if (!isProvider(value)) return;
    await this.store.save({ provider: value });
    this.display();
  }

  private keyRow(): void {
    const { provider, apiKeys } = this.store.current();
    const info = PROVIDER_INFO[provider];
    const desc = createFragment((fragment) => {
      fragment.appendText(this.strings.keyDesc(info.label));
      linkTo(fragment, info.setupUrl);
    });
    new Setting(this.containerEl)
      .setName(this.strings.keyName)
      .setDesc(desc)
      .addText((text) => {
        text.inputEl.type = 'password';
        text.setValue(apiKeys[provider] ?? '').onChange((value) => this.saveKey(value));
      });
  }

  /** A service on this computer has no key; it has an address instead. */
  private serverRow(): void {
    const desc = createFragment((fragment) => {
      fragment.appendText(this.strings.serverDesc);
      linkTo(fragment, PROVIDER_INFO[this.store.current().provider].setupUrl);
    });
    new Setting(this.containerEl)
      .setName(this.strings.serverName)
      .setDesc(desc)
      .addText((text) =>
        text.setValue(this.store.current().ollamaUrl).onChange((value) => this.store.save({ ollamaUrl: value.trim() })),
      );
  }

  private modelRow(): void {
    const { provider, models } = this.store.current();
    const fallback = PROVIDER_INFO[provider].defaultModel;
    new Setting(this.containerEl)
      .setName(this.strings.modelName)
      .setDesc(this.strings.modelDesc(fallback))
      .addText((text) =>
        text.setPlaceholder(fallback).setValue(models[provider] ?? '').onChange((value) => this.saveModel(value)),
      );
  }

  /** The key is kept under the service it belongs to. */
  private saveKey(value: string): Promise<void> {
    const { provider, apiKeys } = this.store.current();
    return this.store.save({ apiKeys: { ...apiKeys, [provider]: value.trim() } });
  }

  /** An empty model means the service's default. */
  private saveModel(value: string): Promise<void> {
    const { provider, models } = this.store.current();
    return this.store.save({ models: { ...models, [provider]: value.trim() } });
  }

  private folderRow(): void {
    new Setting(this.containerEl)
      .setName(this.strings.folderName)
      .setDesc(this.strings.folderDesc)
      .addText((text) =>
        text.setValue(this.store.current().topicFolder).onChange((value) => this.saveFolder(value)),
      );
  }

  private verboseRow(): void {
    new Setting(this.containerEl)
      .setName(this.strings.verboseName)
      .setDesc(this.strings.verboseDesc)
      .addToggle((toggle) =>
        toggle.setValue(this.store.current().verboseLog).onChange((value) => this.store.save({ verboseLog: value })),
      );
  }

  /** A folder is kept without slashes at its ends; an empty one keeps the old folder. */
  private saveFolder(value: string): Promise<void> {
    const folder = value.trim().replace(/^\/+|\/+$/g, '');
    return folder ? this.store.save({ topicFolder: folder }) : Promise.resolve();
  }
}

/** A link shown as its host and path: "aistudio.google.com/apikey". */
function linkTo(fragment: DocumentFragment, url: string): void {
  const { host, pathname } = new URL(url);
  fragment.createEl('a', { text: host + pathname, href: url });
}
