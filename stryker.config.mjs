/**
 * Mutation testing for the code that writes the person's notes: the two-way
 * "Notes" part and the line edits under it. Every surviving mutant is a bug
 * the tests would not catch. Run with `npm run test:mutation`.
 */
export default {
  testRunner: 'vitest',
  vitest: { configFile: 'vitest.config.ts' },
  mutate: [
    'src/core/page/quotedLine.ts',
    'src/core/page/notesSection.ts',
    'src/hosts/obsidian/pages/pageWrites.ts',
    'src/hosts/obsidian/pages/backSync.ts',
    'src/hosts/obsidian/pages/notesKeeper.ts',
    'src/hosts/obsidian/pages/linkedNotes.ts',
    'src/hosts/obsidian/workspace/openFiles.ts',
    'src/core/page/sourceLine.ts',
    'src/core/page/blockIds.ts',
    'src/hosts/obsidian/workspace/paragraphs.ts',
  ],
  reporters: ['clear-text', 'progress', 'html'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  // 88.6% on 2026-12-02 (after the refactor); what survives is mostly equivalent regex variants in the line parser.
  thresholds: { high: 90, low: 85, break: 85 },
  concurrency: 4,
  coverageAnalysis: 'perTest',
};
