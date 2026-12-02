import { builtinModules } from 'node:module';
import esbuild from 'esbuild';

const production = process.argv[2] === 'production';

const context = await esbuild.context({
  entryPoints: ['src/hosts/obsidian/main.ts'],
  bundle: true,
  // Obsidian provides these at run time; bundling them would load a second copy.
  external: ['obsidian', 'electron', '@codemirror/*', '@lezer/*', ...builtinModules],
  // The shared instruction is plain markdown, read as a string.
  loader: { '.md': 'text' },
  format: 'cjs',
  target: 'es2021',
  logLevel: 'info',
  sourcemap: production ? false : 'inline',
  treeShaking: true,
  outfile: 'main.js',
});

if (production) {
  await context.rebuild();
  process.exit(0);
} else {
  await context.watch();
}
