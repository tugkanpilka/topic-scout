# Topic Scout

An Obsidian plugin that suggests a topic page for each paragraph as you write
("Maybe: Link to Ayşe") and links it in one click. Free and open source.

## Layers (the lint rule enforces the arrows)

| Folder | Imports | Holds |
|---|---|---|
| `src/core/` | nothing | pure functions: table of contents, prompt, reply check, note selection, suggestions; `page/`: the topic page's text format (quotes, Notes part, block ids, source line words) |
| `src/app/` | core | ports (`LanguageModel`, `Workspace`, `Memory`), errors, run trace, `Suggester` |
| `src/llm/` | app, core | model adapters (`gemini/`, `openai/`, `anthropic/`, `ollama/`) on one `exchange()`, retry |
| `src/hosts/obsidian/` | app, core, llm | the only place that imports `obsidian` / CodeMirror |

- Logic goes into pure functions; Obsidian glue stays thin.
- Every change to a line of a note goes through `hosts/obsidian/workspace/openFiles.ts`
  (open editor when the file is open, else `vault.process`). Never write a second copy.
- No registries, DI libraries or event buses. `main.ts` wires by hand.
- Functions: at most 15 lines, 8 statements, complexity 6 (eslint fails above).
- Errors crossing a port are `LlmError` / `WorkspaceError` only.
- `shared/` (instruction, reply schema, golden cases) is copied from its
  upstream source by `npm run sync:shared`; never edit it by hand.
- The plugin's name lives in `manifest.json` and `PLUGIN_NAME`; a test keeps them equal.

## Commands

`npm run typecheck`, `npm run lint`, `npm test`, `npm run build` (writes
`main.js`), `npm run verify` (all of them). Try it in the sample
vault: `sh scripts/install-to-vault.sh test-vault`.

## Releasing

Bump `version` in `manifest.json` and `package.json`, add it to
`versions.json`, write `docs/release-notes.md`, commit, then push a tag that is
exactly the version (no `v`). The Release workflow builds, attests and
publishes `main.js`, `manifest.json` and `styles.css`.
