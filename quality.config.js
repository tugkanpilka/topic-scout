/**
 * What quality-kit needs to know about this plugin. The targets are the
 * Frontend's: a function at most 15 lines and 8 statements, CRAP at most 6.
 * Mutation testing, when asked for, covers `src/core/` only: that is where the
 * logic lives.
 */
module.exports = {
  sourceRoots: ['src'],
  testRoots: ['test'],
  lintRoots: ['src', 'test', 'scripts'],
  coverageReports: ['coverage/lcov.info'],
  targets: {
    functionLines: 15,
    functionStatements: 8,
    crap: 6,
  },
};
