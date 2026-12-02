/**
 * Two jobs: keep the layers' arrows pointing inward, and hold every function
 * to small sizes (15 lines, 8 statements, complexity 6).
 *
 *   core/            imports nothing
 *   app/             core
 *   llm/             app, core
 *   hosts/obsidian/  app, core, llm
 *
 * Only hosts/obsidian may import `obsidian` and CodeMirror.
 */
const HOST_PACKAGES = [
  { group: ['obsidian', 'electron'], message: 'Only src/hosts/obsidian talks to Obsidian.' },
  { group: ['@codemirror/*', '@lezer/*'], message: 'Only src/hosts/obsidian talks to the editor.' },
];

/** The layers a folder must not import, as import-path patterns. */
function forbidden(layers, message) {
  return { group: layers.map((layer) => `**/${layer}/**`), message };
}

function boundary(files, layers, message) {
  return {
    files,
    rules: { 'no-restricted-imports': ['error', { patterns: [...HOST_PACKAGES, forbidden(layers, message)] }] },
  };
}

module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: { project: './tsconfig.json', tsconfigRootDir: __dirname },
  plugins: ['@typescript-eslint'],
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended'],
  env: { es2022: true, browser: true, node: true },
  ignorePatterns: ['main.js', 'node_modules', 'coverage', '*.cjs', '*.mjs'],
  rules: { '@typescript-eslint/consistent-type-imports': 'error' },
  overrides: [
    boundary(['src/core/**/*.ts'], ['app', 'llm', 'hosts'], 'core imports nothing.'),
    boundary(['src/app/**/*.ts'], ['llm', 'hosts'], 'app imports only core.'),
    boundary(['src/llm/**/*.ts'], ['hosts'], 'llm never imports a host.'),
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
