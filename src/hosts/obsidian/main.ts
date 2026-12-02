import type { EditorView } from '@codemirror/view';
import { Notice, Plugin, moment } from 'obsidian';
import type { Editor, MarkdownFileInfo, MarkdownView } from 'obsidian';

import type { LanguageModel } from '../../app/ports';
import { Suggester } from '../../app/suggester';
import { TraceLog, formatTrace } from '../../app/trace';
import type { Suggestion } from '../../core/model';
import { createLanguageModel } from '../../llm/modelChoice';
import type { Provider } from '../../llm/modelChoice';
import { maybeLines } from './editor/maybeLine';
import { pageMarks } from './editor/pageMarks';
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
import { choiceOf, defaultSettings, isReady, plainKeysIn, secretIdFor, settingsFrom } from './settings';
import type { PluginSettings } from './settings';
import { TopicScoutSettingTab } from './settingsTab';
import type { SettingsStore } from './settingsTab';
import { Status } from './status';
import { ObsidianWorkspace } from './workspace/obsidianWorkspace';
import { isTopicPath } from './workspace/topicFiles';
import { LinkedNotes } from './pages/linkedNotes';
import { NotesKeeper } from './pages/notesKeeper';
import { BackSync } from './pages/backSync';
import { PageWrites } from './pages/pageWrites';
import { ObsidianPageStore } from './pages/obsidianPageStore';
import { PageEditFlow } from './pageEditFlow';
import { PageEditor } from '../../app/pageEditor';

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

  private keeper: NotesKeeper | undefined;
  private readonly pageWrites = new PageWrites();
  private status: Status | undefined;
  private readonly workspace = new ObsidianWorkspace(this.app, () => this.choices.topicFolder);

  override async onload(): Promise<void> {
    await this.loadSettings();
    this.status = this.buildStatus();
    const runner = this.buildRunner(this.status);
    this.registerEditorExtension([
      pauseTrigger((file, view, lines) => runner.onPause(file, view, lines)),
      maybeLines(this.strings.maybe, (view, suggestion, event) => this.openMenu(runner, view, suggestion, event)),
      pageMarks,
    ]);
    this.addCommands(runner);
    this.addEditPageCommand(this.pageEditFlow(this.status));
    this.addSettingTab(new TopicScoutSettingTab(this.app, this, this.settingsStore(), this.strings.settings));
    this.startNotesKeeper();
  }

  /** Both directions of the "Notes" part: notes to pages, and edits on a page back to its notes. */
  private startNotesKeeper(): void {
    const keeper = this.notesKeeper();
    this.keeper = keeper;
    keeper.start(this);
    const isTopicPage = (path: string) => isTopicPath(path, this.choices.topicFolder);
    const backSync = new BackSync({ app: this.app, isTopicPage, topicPages: () => keeper.topicPages(), writes: this.pageWrites, refreshLater: (path) => keeper.schedule(path), notCarried: (words) => new Notice(this.strings.quoteNotCarried(words), 15000) });
    backSync.start(this);
    this.app.workspace.onLayoutReady(() => void backSync.syncAll().then(() => keeper.refreshAll()));
  }

  /** Keeps the "Notes" part of every topic page up to date. */
  private notesKeeper(): NotesKeeper {
    const isTopicPage = (path: string) => isTopicPath(path, this.choices.topicFolder);
    const dayFormat = new Intl.DateTimeFormat(moment.locale(), { day: 'numeric', month: 'short', year: 'numeric' });
    return new NotesKeeper({
      app: this.app,
      linkedNotes: new LinkedNotes(this.app, isTopicPage),
      isTopicPage,
      topicFolder: () => this.choices.topicFolder,
      enabled: () => this.choices.gatherNotes,
      heading: this.strings.notesHeading,
      formatDay: (day) => dayFormat.format(day),
      writes: this.pageWrites,
    });
  }

  private async loadSettings(): Promise<void> {
    const saved = (await this.dataFile.read()).settings;
    this.choices = settingsFrom(saved, defaultSettings(this.strings.topicFolder));
    await this.moveKeysToKeychain(plainKeysIn(saved));
  }

  /**
   * Keys older versions kept in plain text go into Obsidian's keychain once;
   * the settings are then saved without them.
   */
  private async moveKeysToKeychain(plainKeys: Partial<Record<Provider, string>>): Promise<void> {
    const entries = Object.entries(plainKeys) as [Provider, string][];
    if (entries.length === 0) return;
    const keySecrets = { ...this.choices.keySecrets };
    for (const [provider, key] of entries) {
      this.app.secretStorage.setSecret(secretIdFor(provider), key);
      keySecrets[provider] ??= secretIdFor(provider);
    }
    await this.settingsStore().save({ keySecrets });
  }

  /** Reads a key from Obsidian's keychain. */
  private readonly secretOf = (id: string): string | null => this.app.secretStorage.getSecret(id);

  private buildRunner(status: Status): Runner {
    const { workspace } = this;
    const ports = { workspace, model: this.languageModel(), memory: new PluginDataMemory(this.dataFile) };
    const suggester = new Suggester(ports, this.traces);
    return new Runner({
      workspace,
      suggester,
      status,
      strings: this.strings,
      apiKey: () => choiceOf(this.choices, this.secretOf).apiKey,
      isReady: () => isReady(this.choices, this.secretOf),
      policy: () => this.choices,
    });
  }

  /** The status bar item; clicking it opens the last run. */
  private buildStatus(): Status {
    const status = new Status(this.addStatusBarItem(), this.strings);
    status.el.addClass('mod-clickable');
    status.el.addEventListener('click', () => this.showLastRun());
    return status;
  }

  /** Built anew on each request from the current settings, so a changed key or model counts at once. */
  private languageModel(): LanguageModel {
    return {
      generateJson: (request) => createLanguageModel(choiceOf(this.choices, this.secretOf), obsidianPost).generateJson(request),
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

  /** "Edit this page": new sections and a summary for the open topic page, after a preview. */
  private pageEditFlow(status: Status): PageEditFlow {
    const linkedNotes = new LinkedNotes(this.app, (path) => this.workspace.isTopicPage(path));
    const pages = new ObsidianPageStore(this.app, this.workspace, linkedNotes);
    const editor = new PageEditor({ pages, model: this.languageModel() }, this.traces);
    return new PageEditFlow(this.app, editor, status, this.strings);
  }

  /** Offered only on a topic page. */
  private addEditPageCommand(flow: PageEditFlow): void {
    this.addCommand({
      id: 'edit-page',
      name: this.strings.editPageCommand,
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || !this.workspace.isTopicPage(file.path)) return false;
        if (!checking) void flow.run(file);
        return true;
      },
    });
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
        // Turned on later: fill every page now rather than on its next change.
        if (patch.gatherNotes === true) this.keeper?.refreshAll();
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
