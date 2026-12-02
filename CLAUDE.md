# Topic Scout

An Obsidian plugin that suggests a topic page for each paragraph as you write
("Maybe: Link to Ayşe") and links it in one click. Free and open source.

## Layers (the lint rule enforces the arrows)

| Folder | Imports | Holds |
|---|---|---|
| `src/core/` | nothing | pure functions: table of contents, prompt, reply check, note selection, suggestions |
| `src/app/` | core | ports (`LanguageModel`, `Workspace`, `Memory`), errors, run trace, `Suggester` |
| `src/llm/` | app, core | model adapters (`gemini/`, `openai/`, `anthropic/`, `ollama/`) on one `exchange()`, retry |
| `src/hosts/obsidian/` | app, core, llm | the only place that imports `obsidian` / CodeMirror |

- Logic goes into pure functions; Obsidian glue stays thin.
- No registries, DI libraries or event buses. `main.ts` wires by hand.
- Functions: at most 15 lines, 8 statements, complexity 6 (eslint fails above).
- Errors crossing a port are `LlmError` / `WorkspaceError` only.
- `shared/` (instruction, reply schema, golden cases) is copied from its
  upstream source by `yarn sync:shared`; never edit it by hand.
- The plugin's name lives in `manifest.json` and `PLUGIN_NAME`; a test keeps them equal.

## Commands

`yarn typecheck`, `yarn lint`, `yarn test`, `yarn build` (writes `main.js`),
`yarn verify` (all of them plus the quality ratchet). Try it in the sample
vault: `sh scripts/install-to-vault.sh test-vault`.

## Releasing

Bump `version` in `manifest.json` and `package.json`, add the version to
`versions.json`, build, then create a GitHub release whose tag is exactly the
version (no `v`) with `main.js`, `manifest.json` and `styles.css` attached.
