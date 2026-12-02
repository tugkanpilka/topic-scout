/**
 * Mutation testing for the code that writes the person's notes: the two-way
 * "Notes" part and the line edits under it. Every surviving mutant is a bug
 * the tests would not catch. Run with `npm run test:mutation`.
 */
export default {
  testRunner: 'vitest',
  vitest: { configFile: 'vitest.config.ts' },
  mutate: [
    'src/hosts/obsidian/pages/quotedLine.ts',
    'src/hosts/obsidian/pages/notesSection.ts',
    'src/hosts/obsidian/pages/pageWrites.ts',
    'src/hosts/obsidian/pages/backSync.ts',
    'src/hosts/obsidian/pages/notesKeeper.ts',
    'src/hosts/obsidian/pages/linkedNotes.ts',
    'src/hosts/obsidian/workspace/sourceLine.ts',
    'src/hosts/obsidian/workspace/blockIds.ts',
    'src/hosts/obsidian/workspace/paragraphs.ts',
  ],
  reporters: ['clear-text', 'progress', 'html'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  thresholds: { high: 90, low: 80, break: 75 },
  concurrency: 4,
  coverageAnalysis: 'perTest',
};
