import type { Topic } from '../../../core/model';
import { oneLine } from '../../../core/text';

/**
 * Topic pages as files, without Obsidian. Only files inside the topic folder
 * count as topics (Tuğkan's call for v1). A topic's id is its path.
 *
 * `Topics/Ayşe.md` is a page; `Topics/Ayşe/Pricing.md` is a section of it.
 * A section's parent is the page of the same name one folder up, when that
 * page exists; otherwise it sits at the top. The page's front matter holds
 * `description` (one sentence) and `aliases` (other names).
 */
export interface TopicFile {
  path: string;
  basename: string;
  /** The file's front matter, as Obsidian parsed it. */
  frontmatter?: Record<string, unknown>;
}

/** Characters Obsidian refuses in a file name, or that break a link to it. */
const FORBIDDEN_IN_NAME = /[\\/:*?"<>|#^[\]]/g;
const MARKDOWN_EXTENSION = /\.md$/;
/** A page whose name is nothing but forbidden characters still needs a file name. */
const FALLBACK_NAME = 'Untitled';

export function topicsFrom(files: TopicFile[], folder: string): Topic[] {
  const topicFiles = files.filter((file) => isTopicPath(file.path, folder));
  const paths = new Set(topicFiles.map((file) => file.path));
  const root = folderPath(folder);
  return topicFiles.map((file) => topicOf(file, paths, root));
}

function topicOf(file: TopicFile, paths: Set<string>, root: string): Topic {
  const topic: Topic = {
    id: file.path,
    name: file.basename,
    description: descriptionOf(file.frontmatter),
    formerNames: aliasesOf(file.frontmatter),
  };
  const parentId = parentOf(file.path, paths, root);
  if (parentId !== undefined) topic.parentId = parentId;
  return topic;
}

function descriptionOf(frontmatter: Record<string, unknown> | undefined): string {
  const description = frontmatter?.['description'];
  return typeof description === 'string' ? description.trim() : '';
}

/** Obsidian takes `aliases` as one string or a list; anything else is no alias. */
function aliasesOf(frontmatter: Record<string, unknown> | undefined): string[] {
  const aliases = frontmatter?.['aliases'];
  const list: unknown[] = Array.isArray(aliases) ? aliases : [aliases];
  return list
    .filter((alias): alias is string => typeof alias === 'string')
    .map((alias) => alias.trim())
    .filter((alias) => alias !== '');
}

/** The page one folder up with the folder's name, when the file is in a subfolder and it exists. */
function parentOf(path: string, paths: Set<string>, root: string): string | undefined {
  const directory = path.slice(0, path.lastIndexOf('/'));
  if (directory === root) return undefined;
  const parent = `${directory}.md`;
  return paths.has(parent) ? parent : undefined;
}

/** The folder without trailing slashes, as vault paths spell it. */
function folderPath(folder: string): string {
  return folder.trim().replace(/\/+$/, '');
}

/** Whether a path is inside the topic folder. An empty setting means no topic folder. */
export function isTopicPath(path: string, folder: string): boolean {
  const root = folderPath(folder);
  return root !== '' && path.startsWith(`${root}/`);
}

/** Where a new page goes: `Topics/Name.md`, or `Topics/Parent/Name.md` under a page. */
export function topicPath(folder: string, name: string, parentPath?: string): string {
  const safeName = oneLine(name.replace(FORBIDDEN_IN_NAME, ' ')) || FALLBACK_NAME;
  const base = parentPath === undefined ? folderPath(folder) : parentPath.replace(MARKDOWN_EXTENSION, '');
  return `${base}/${safeName}.md`;
}

/**
 * A new page: front matter with the description and empty aliases, nothing
 * else. The description is JSON-quoted, which YAML reads as a double-quoted
 * string, so a colon or a quote in it cannot break the front matter.
 */
export function topicFileContent(description: string): string {
  return `---\ndescription: ${JSON.stringify(description)}\naliases: []\n---\n`;
}
