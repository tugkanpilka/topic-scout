/**
 * Copies the shared instruction, schema and golden-case files from their
 * upstream source and says what changed. Run it after the source changes:
 * `npm run sync:shared -- [path/to/source]`.
 *
 * Never edit `shared/` by hand: the next sync would undo it, and the plugin
 * would quietly ask the model differently from its source.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** Each upstream folder and where its files go in `shared/`. */
const SOURCES = [
  { from: 'src/application/workflows/topic_analysis/placement/shared', to: '.' },
  { from: 'src/application/workflows/topic_analysis/editor/shared', to: 'editor' },
  { from: 'src/application/workflows/topic_summaries/shared', to: 'summary' },
];

const upstream = resolve(process.argv[2] ?? '../Backend');
const target = resolve('shared');

function read(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
}

/** The instruction and schema files of a folder, and its golden cases. */
function filesIn(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const top = readdirSync(dir).filter((name) => /\.(md|json)$/.test(name) && name !== 'README.md');
  const casesDir = join(dir, 'cases');
  const cases = existsSync(casesDir) ? readdirSync(casesDir).map((name) => join('cases', name)) : [];
  return [...top, ...cases];
}

function sync(fromDir: string, toDir: string): void {
  const wanted = filesIn(fromDir);
  for (const file of wanted) {
    const destination = join(toDir, file);
    const before = read(destination);
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(join(fromDir, file), destination);
    if (before !== read(destination)) console.log(`${before === undefined ? 'added  ' : 'changed'} ${destination}`);
  }
  for (const file of filesIn(toDir).filter((file) => !wanted.includes(file))) {
    rmSync(join(toDir, file));
    console.log(`removed ${join(toDir, file)}`);
  }
}

const missing = SOURCES.filter((source) => !existsSync(join(upstream, source.from)));
if (missing.length > 0) {
  console.error(`Missing at ${upstream}: ${missing.map((source) => source.from).join(', ')}. Pass the source's path.`);
  process.exit(1);
}
SOURCES.forEach((source) => sync(join(upstream, source.from), join(target, source.to)));
console.log(`Synced from ${upstream}. Review with: git diff shared/`);
