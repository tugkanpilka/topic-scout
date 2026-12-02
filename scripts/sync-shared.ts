/**
 * Copies the shared placement files from the Backend, their one source, and
 * says what changed. Run it after the Backend's instruction, schema or golden
 * cases change: `npm run sync:shared -- [path/to/source]`.
 *
 * Never edit `shared/` by hand: the next sync would undo it, and the plugin
 * would quietly ask the model differently from its source.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const BACKEND_SHARED = 'src/application/workflows/topic_analysis/placement/shared';
const backend = resolve(process.argv[2] ?? '../Backend');
const source = join(backend, BACKEND_SHARED);
const target = resolve('shared');

function read(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
}

function filesIn(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const top = readdirSync(dir).filter((name) => /\.(md|json)$/.test(name) && name !== 'README.md');
  const casesDir = join(dir, 'cases');
  const cases = existsSync(casesDir) ? readdirSync(casesDir).map((name) => join('cases', name)) : [];
  return [...top, ...cases];
}

if (!existsSync(source)) {
  console.error(`No shared placement files at ${source}. Pass the Backend's path.`);
  process.exit(1);
}

const wanted = filesIn(source);
mkdirSync(join(target, 'cases'), { recursive: true });
for (const file of wanted) {
  const before = read(join(target, file));
  copyFileSync(join(source, file), join(target, file));
  if (before !== read(join(target, file))) console.log(`${before === undefined ? 'added  ' : 'changed'} ${file}`);
}
for (const file of filesIn(target).filter((file) => !wanted.includes(file))) {
  rmSync(join(target, file));
  console.log(`removed ${file}`);
}
console.log(`Synced from ${source}. Review with: git diff shared/`);
