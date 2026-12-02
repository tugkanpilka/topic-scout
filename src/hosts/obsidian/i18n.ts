import { LlmError, WorkspaceError } from '../../app/errors';
import type { LlmErrorKind, WorkspaceErrorKind } from '../../app/errors';
import type { TopicRef } from '../../core/model';

/** The plugin's name as people see it; keep it equal to `manifest.json`'s `name`. */
export const PLUGIN_NAME = 'Topic Scout';

/**
 * Every word the plugin shows, in English and Turkish. Kept free of Obsidian
 * so it is unit-tested; `main.ts` picks the language from `moment.locale()`,
 * which follows Obsidian's own language setting.
 *
 * Turkish never bends a topic's name with a suffix ("Ayşe sayfasına bağla",
 * not "Ayşe'ye bağla"): a name can be any word in any language, and a wrong
 * suffix reads worse than none.
 */

export type ErrorKind = LlmErrorKind | WorkspaceErrorKind | 'unknown';

export interface Strings {
  /** The caption's quiet start, before the action: "Maybe: ". */
  maybe: string;
  linkTo: (name: string) => string;
  /** On the status bar for a moment after a link is written on its own. */
  linkedTo: (name: string) => string;
  notThis: string;
  /** A menu label for a topic that has no page yet: where the page will be made. */
  newPageIn: (place: string) => string;
  /** The default topic folder for this language. */
  topicFolder: string;
  /** The heading of the "Notes" part on a topic page. */
  notesHeading: string;
  findTopicsCommand: string;
  showLastRunCommand: string;
  statusWorking: string;
  statusError: string;
  /** One sentence per error, shown on the status bar and in notices. */
  errors: Record<ErrorKind, string>;
  noKeyNotice: string;
  /** A quote changed on a topic page whose note line changed or went meanwhile: the page edit is not written. */
  quoteNotCarried: (words: string) => string;
  lastRun: LastRunStrings;
  pageEdit: PageEditStrings;
  editPageCommand: string;
  settings: SettingsStrings;
}

export interface LastRunStrings {
  title: string;
  copy: string;
  copied: string;
  staysLocal: string;
  noRun: string;
}

/** The words of "Edit this page" and its preview. */
export interface PageEditStrings {
  title: (page: string) => string;
  newSections: string;
  summary: string;
  apply: string;
  cancel: string;
  nothing: string;
  done: string;
}

export interface SettingsStrings {
  intro: string;
  privacy: string;
  providerName: string;
  providerDesc: string;
  keyName: string;
  /** The service's name goes in: "Your own Gemini key. Get one at ". */
  keyDesc: (service: string) => string;
  /** For a service on this computer: where it listens, and where to get it. */
  serverName: string;
  serverDesc: string;
  modelName: string;
  /** The service's default model goes in. */
  modelDesc: (defaultModel: string) => string;
  folderName: string;
  folderDesc: string;
  gatherName: string;
  gatherDesc: string;
  autoLinkName: string;
  autoLinkDesc: string;
  autoCreateName: string;
  autoCreateDesc: string;
  verboseName: string;
  verboseDesc: string;
}

const EN_ERRORS: Record<ErrorKind, string> = {
  auth: `The AI service did not accept your key. Check it in the ${PLUGIN_NAME} settings.`,
  quota: "The AI service's limit was reached. It will try again on your next pause.",
  cutOff: 'The answer was too long and was cut off. Try again with a shorter note.',
  network: 'The AI service did not answer. Check your connection, or that Ollama is open if you use it.',
  badJson: 'The AI service answered in a form the plugin could not read.',
  rejected: `The AI service refused this request. Check the model name in the ${PLUGIN_NAME} settings.`,
  stale: 'The note changed meanwhile, so nothing was linked.',
  notFound: 'The note is gone.',
  unknown: 'Something went wrong. "Show the last run" has the details.',
};

const TR_ERRORS: Record<ErrorKind, string> = {
  auth: `Yapay zekâ hizmeti anahtarınızı kabul etmedi. ${PLUGIN_NAME} ayarlarından kontrol edin.`,
  quota: 'Yapay zekâ hizmetinin sınırı doldu. Eklenti bir sonraki duraklamanızda yeniden dener.',
  cutOff: 'Yanıt çok uzun olduğu için kesildi. Daha kısa bir notla yeniden deneyin.',
  network: 'Yapay zekâ hizmeti yanıt vermedi. Bağlantınızı ya da kullanıyorsanız Ollama’nın açık olduğunu kontrol edin.',
  badJson: 'Yapay zekâ hizmeti eklentinin okuyamadığı bir yanıt verdi.',
  rejected: `Yapay zekâ hizmeti bu isteği reddetti. ${PLUGIN_NAME} ayarlarındaki model adını kontrol edin.`,
  stale: 'Not bu arada değişti, bu yüzden hiçbir şey bağlanmadı.',
  notFound: 'Not artık yok.',
  unknown: 'Bir şeyler ters gitti. Ayrıntılar "Son çalışmayı göster" içinde.',
};

const EN: Strings = {
  maybe: 'Maybe: ',
  linkTo: (name) => `Link to ${name}`,
  linkedTo: (name) => `Linked to ${name}`,
  notThis: 'Not This',
  newPageIn: (place) => `New page in ${place}`,
  topicFolder: 'Topics',
  notesHeading: 'Notes',
  findTopicsCommand: 'Find topics for this note',
  showLastRunCommand: 'Show the last run',
  statusWorking: `${PLUGIN_NAME} …`,
  statusError: `${PLUGIN_NAME} ⚠`,
  errors: EN_ERRORS,
  noKeyNotice: `${PLUGIN_NAME} needs a key for the AI service you picked. Add one in its settings.`,
  quoteNotCarried: (words) => `${PLUGIN_NAME}: the note line changed at the same time, so the note was kept. Your edit on the topic page was not saved: "${words}"`,
  editPageCommand: 'Edit this page: sections and summary',
  pageEdit: {
    title: (page) => `Edit ${page}`,
    newSections: 'New sections',
    summary: 'Summary',
    apply: 'Apply',
    cancel: 'Cancel',
    nothing: 'Nothing to change on this page.',
    done: 'Page updated.',
  },
  lastRun: {
    title: 'The last run',
    copy: 'Copy',
    copied: 'Copied.',
    staysLocal: 'This record stays on this computer. It is never sent anywhere.',
    noRun: 'No run yet.',
  },
  settings: {
    intro: `${PLUGIN_NAME} reads what you write and offers to link each line to a topic page.`,
    privacy: 'Your notes go only to the AI service you choose, with your own key. Nothing else receives them.',
    providerName: 'AI service',
    providerDesc: 'The service that reads your notes. Each keeps its own key.',
    keyName: 'API key',
    keyDesc: (service) => `Your own ${service} key. Get one at `,
    serverName: 'Server address',
    serverDesc: 'Where Ollama runs on this computer. Nothing leaves your computer. Get Ollama at ',
    modelName: 'Model',
    modelDesc: (defaultModel) => `The model that reads your notes. Empty means ${defaultModel}.`,
    folderName: 'Topic folder',
    folderDesc: 'Topic pages live in this folder. New pages are made here.',
    gatherName: 'Gather notes on topic pages',
    gatherDesc: 'Each topic page gets a "Notes" part that shows every paragraph linked to it, newest first. Your own text on the page is never touched.',
    autoLinkName: 'Link on its own',
    autoLinkDesc: 'Links a paragraph to an existing topic page without asking. Undo with Ctrl+Z; an undone link is never suggested again.',
    autoCreateName: 'Open new pages on its own',
    autoCreateDesc: 'Also opens a page for a topic that has none. Off: new pages are offered as a "Maybe" line.',
    verboseName: 'Verbose log',
    verboseDesc: 'Writes every step of every run to the developer console.',
  },
};

const TR: Strings = {
  maybe: 'Belki: ',
  linkTo: (name) => `${name} sayfasına bağla`,
  linkedTo: (name) => `${name} sayfasına bağlandı`,
  notThis: 'Bu değil',
  newPageIn: (place) => `${place} içinde yeni sayfa`,
  topicFolder: 'Konular',
  notesHeading: 'Notlar',
  findTopicsCommand: 'Bu notun konularını bul',
  showLastRunCommand: 'Son çalışmayı göster',
  statusWorking: `${PLUGIN_NAME} …`,
  statusError: `${PLUGIN_NAME} ⚠`,
  errors: TR_ERRORS,
  noKeyNotice: `Konu önerebilmek için seçtiğiniz yapay zekâ hizmetinin anahtarı gerekiyor. ${PLUGIN_NAME} ayarlarından ekleyin.`,
  quoteNotCarried: (words) => `${PLUGIN_NAME}: nottaki satır aynı anda değişti, notunuz korundu. Konu sayfasındaki düzeltmeniz kaydedilmedi: "${words}"`,
  editPageCommand: 'Bu sayfayı düzenle: bölümler ve özet',
  pageEdit: {
    title: (page) => `${page} sayfasını düzenle`,
    newSections: 'Yeni bölümler',
    summary: 'Özet',
    apply: 'Uygula',
    cancel: 'Vazgeç',
    nothing: 'Bu sayfada değiştirilecek bir şey yok.',
    done: 'Sayfa güncellendi.',
  },
  lastRun: {
    title: 'Son çalışma',
    copy: 'Kopyala',
    copied: 'Kopyalandı.',
    staysLocal: 'Bu kayıt bu bilgisayarda kalır, hiçbir yere gönderilmez.',
    noRun: 'Henüz çalışma yok.',
  },
  settings: {
    intro: `${PLUGIN_NAME} yazdıklarınızı okur ve her satırı bir konu sayfasına bağlamayı önerir.`,
    privacy: 'Notlarınız yalnızca seçtiğiniz yapay zekâ hizmetine, kendi anahtarınızla gider. Başka hiçbir yere gitmez.',
    providerName: 'Yapay zekâ hizmeti',
    providerDesc: 'Notlarınızı okuyan hizmet. Her birinin anahtarı ayrı saklanır.',
    keyName: 'API anahtarı',
    keyDesc: (service) => `Kendi ${service} anahtarınız. Buradan alabilirsiniz: `,
    serverName: 'Sunucu adresi',
    serverDesc: 'Ollama’nın bu bilgisayarda çalıştığı adres. Notlarınız bilgisayarınızdan çıkmaz. Ollama’yı buradan indirebilirsiniz: ',
    modelName: 'Model',
    modelDesc: (defaultModel) => `Notlarınızı okuyan model. Boş bırakırsanız ${defaultModel} kullanılır.`,
    folderName: 'Konu klasörü',
    folderDesc: 'Konu sayfaları bu klasörde durur. Yeni sayfalar buraya açılır.',
    gatherName: 'Notları konu sayfalarında topla',
    gatherDesc: 'Her konu sayfasına, ona bağlı her paragrafı yeniden eskiye gösteren bir "Notlar" bölümü eklenir. Sayfaya kendi yazdıklarınıza dokunulmaz.',
    autoLinkName: 'Kendiliğinden bağla',
    autoLinkDesc: 'Paragrafı sormadan var olan bir konu sayfasına bağlar. Ctrl+Z ile geri alınır; geri alınan bağlantı bir daha önerilmez.',
    autoCreateName: 'Yeni sayfaları da kendiliğinden aç',
    autoCreateDesc: 'Sayfası olmayan bir konu için de sayfa açar. Kapalıysa yeni sayfalar "Belki" satırıyla önerilir.',
    verboseName: 'Ayrıntılı kayıt',
    verboseDesc: 'Her çalışmanın her adımını geliştirici konsoluna yazar.',
  },
};

/** Turkish for any Turkish locale (`tr`, `tr-TR`), English for every other one. */
export function stringsFor(locale: string): Strings {
  return locale.toLowerCase().startsWith('tr') ? TR : EN;
}

/** The name a suggestion is shown under: the page's name, or the new page's. */
export function topicNameOf(target: TopicRef): string {
  return target.name;
}

/**
 * Where a topic's page is, as a folder path: an existing page's path without
 * `.md`, a new page's parent place plus its name, the topic folder at the top.
 */
export function placeOf(ref: TopicRef | undefined, folder: string): string {
  if (!ref) return folder;
  if (ref.kind === 'existing') return ref.topicId.replace(/\.md$/, '');
  return `${placeOf(ref.parent, folder)}/${ref.name}`;
}

/** The menu's label for a new page ("New page in Topics/Ayşe"); none for a page that exists. */
export function newPageLabel(strings: Strings, target: TopicRef, folder: string): string | undefined {
  return target.kind === 'new' ? strings.newPageIn(placeOf(target.parent, folder)) : undefined;
}

/** The error's kind, for the one sentence shown; anything unexpected is `unknown`. */
export function errorKindOf(error: unknown): ErrorKind {
  if (error instanceof LlmError || error instanceof WorkspaceError) return error.kind;
  return 'unknown';
}
