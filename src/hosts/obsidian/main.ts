import type { EditorView } from '@codemirror/view';
import { Plugin, moment } from 'obsidian';
import type { Editor, MarkdownFileInfo, MarkdownView } from 'obsidian';

import type { LanguageModel } from '../../app/ports';
import { Suggester } from '../../app/suggester';
import { TraceLog, formatTrace } from '../../app/trace';
import type { Suggestion } from '../../core/model';
import { createLanguageModel } from '../../llm/modelChoice';
import { maybeLines } from './editor/maybeLine';
import { openSuggestionMenu } from './editor/menu';
import { pauseTrigger } from './editor/trigger';
import { obsidianPost } from './http';
import { stringsFor } from './i18n';
import type { Strings } from './i18n';
import { LastRunModal } from './lastRunModal';
import { PluginDataMemory } from './memory/pluginDataMemory';
import { pluginDataFile } from './pluginData';
import type { DataFile } from './memory/pluginDataMemory';
import { Runner } from './runner';
import { choiceOf, defaultSettings, isReady, settingsFrom } from './settings';
import type { PluginSettings } from './settings';
import { TopicScoutSettingTab } from './settingsTab';
import type { SettingsStore } from './settingsTab';
import { Status } from './status';
import { ObsidianWorkspace } from './workspace/obsidianWorkspace';

/**
 * The plugin's entry point: every part is built and wired here by hand
 * (no container, no event bus), so the whole graph reads top to bottom.
 */
export default class TopicScoutPlugin extends Plugin {
  private readonly strings: Strings = stringsFor(moment.locale());
  private choices: PluginSettings = defaultSettings(this.strings.topicFolder);
  private readonly traces = new TraceLog(() => this.choices.verboseLog);
  private readonly dataFile: DataFile = pluginDataFile(
    () => this.loadData(),
    (data) => this.saveData(data),
  );

  override async onload(): Promise<void> {
    await this.loadSettings();
    const runner = this.buildRunner();
    this.registerEditorExtension([
      pauseTrigger((file, view, lines) => runner.onPause(file, view, lines)),
      maybeLines(this.strings.maybe, (view, suggestion, event) => this.openMenu(runner, view, suggestion, event)),
    ]);
    this.addCommands(runner);
    this.addSettingTab(new TopicScoutSettingTab(this.app, this, this.settingsStore(), this.strings.settings));
  }

  private async loadSettings(): Promise<void> {
    const saved = (await this.dataFile.read()).settings;
    this.choices = settingsFrom(saved, defaultSettings(this.strings.topicFolder));
  }

  private buildRunner(): Runner {
    const workspace = new ObsidianWorkspace(this.app, () => this.choices.topicFolder);
    const ports = { workspace, model: this.languageModel(), memory: new PluginDataMemory(this.dataFile) };
    const status = new Status(this.addStatusBarItem(), this.strings);
    status.el.addClass('mod-clickable');
    status.el.addEventListener('click', () => this.showLastRun());
    const suggester = new Suggester(ports, this.traces);
    return new Runner({ workspace, suggester, status, strings: this.strings, apiKey: () => choiceOf(this.choices).apiKey, isReady: () => isReady(this.choices) });
  }

  /** Built anew on each request from the current settings, so a changed key or model counts at once. */
  private languageModel(): LanguageModel {
    return {
      generateJson: (request) => createLanguageModel(choiceOf(this.choices), obsidianPost).generateJson(request),
    };
  }

  private openMenu(runner: Runner, view: EditorView, suggestion: Suggestion, event: MouseEvent): void {
    openSuggestionMenu(event, {
      strings: this.strings,
      suggestion,
      label: this.strings.linkTo(suggestion.target.name),
      topicFolder: this.choices.topicFolder,
      onAccept: () => void runner.accept(view, suggestion),
      onDecline: () => void runner.decline(view, suggestion),
    });
  }

  private addCommands(runner: Runner): void {
    this.addCommand({
      id: 'find-topics',
      name: this.strings.findTopicsCommand,
      editorCallback: (editor, context) => findTopics(runner, editor, context),
    });
    this.addCommand({ id: 'show-last-run', name: this.strings.showLastRunCommand, callback: () => this.showLastRun() });
  }

  private showLastRun(): void {
    const run = this.traces.last();
    new LastRunModal(this.app, this.strings.lastRun, run ? formatTrace(run) : undefined).open();
  }

  private settingsStore(): SettingsStore {
    return {
      current: () => this.choices,
      save: async (patch: Partial<PluginSettings>) => {
        this.choices = { ...this.choices, ...patch };
        await this.dataFile.writeKey('settings', this.choices);
      },
    };
  }
}

/** "Find topics for this note": every line of the open file, at once. */
function findTopics(runner: Runner, editor: Editor, context: MarkdownView | MarkdownFileInfo): void {
  // Obsidian's `Editor` wraps the CodeMirror view as `cm`; it is not in the public types.
  const view = (editor as unknown as { cm?: EditorView }).cm;
  if (!view) return;
  const lines = Array.from({ length: editor.lineCount() }, (_, line) => line);
  runner.onPause(context.file, view, lines);
}
