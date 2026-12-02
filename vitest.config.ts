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
  test: {
    include: ['test/**/*.test.ts'],
    coverage: { provider: 'v8', include: ['src/**/*.ts'], reporter: ['text-summary', 'lcov'] },
  },
});
