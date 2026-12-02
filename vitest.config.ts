import { defineConfig } from 'vitest/config';

/** The shared instruction is markdown; the bundle reads it as text, so do the tests. */
const markdownAsText = {
  name: 'markdown-as-text',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    return id.endsWith('.md') ? `export default ${JSON.stringify(code)};` : undefined;
  },
};

export default defineConfig({
  plugins: [markdownAsText],
  // Tests never load Obsidian itself: `obsidian` is a small in-memory stand-in.
  resolve: { alias: { obsidian: new URL('./test/fakes/obsidian.ts', import.meta.url).pathname } },
  test: {
    include: ['test/**/*.test.ts'],
    coverage: { provider: 'v8', include: ['src/**/*.ts'], reporter: ['text-summary', 'lcov'] },
  },
});
