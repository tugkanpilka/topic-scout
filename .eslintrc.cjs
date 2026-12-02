/**
 * Two jobs: keep the layers' arrows pointing inward, and hold every function
 * to the Quality Kit's targets (15 lines, 8 statements).
 *
 *   core/            imports nothing
 *   app/             core
 *   llm/             app, core
 *   hosts/obsidian/  app, core, llm — never another host
 *
 * Only hosts/obsidian may import `obsidian` and CodeMirror.
 */
const HOST_PACKAGES = {
  paths: ['obsidian', 'electron'],
  patterns: ['@codemirror/*', '@lezer/*'],
};

module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: { project: './tsconfig.json', tsconfigRootDir: __dirname },
  plugins: ['@typescript-eslint', 'import'],
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended'],
  settings: { 'import/resolver': { typescript: { project: './tsconfig.json' } } },
  env: { es2022: true, browser: true, node: true },
  ignorePatterns: ['main.js', 'node_modules', 'coverage', '*.cjs', '*.mjs'],
  rules: {
    'import/no-restricted-paths': [
      'error',
      {
        zones: [
          { target: './src/core', from: ['./src/app', './src/llm', './src/hosts'], message: 'core imports nothing.' },
          { target: './src/app', from: ['./src/llm', './src/hosts'], message: 'app imports only core.' },
          { target: './src/llm', from: './src/hosts', message: 'llm never imports a host.' },
          {
            target: './src/hosts/obsidian',
            from: './src/hosts',
            except: ['./obsidian'],
            message: 'A host never imports another host.',
          },
        ],
      },
    ],
    '@typescript-eslint/consistent-type-imports': 'error',
  },
  overrides: [
    {
      files: ['src/**/*.ts'],
      excludedFiles: ['src/hosts/obsidian/**'],
      rules: { 'no-restricted-imports': ['error', HOST_PACKAGES] },
    },
    {
      files: ['src/**/*.ts'],
      rules: {
        'max-lines-per-function': ['error', { max: 15, skipBlankLines: true, skipComments: true }],
        'max-statements': ['error', 8],
        complexity: ['error', 6],
      },
    },
  ],
};
