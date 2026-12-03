# Topic Scout

Write as usual. When you stop typing, Topic Scout reads the paragraph you just
wrote and offers a quiet line under it. One click links it to the right topic
page.

![Typing a line, then linking it to the Ayşe page from the "Maybe" line](docs/demo.gif)

## How it works

- Stop typing for 10 seconds, or move to another paragraph. Topic Scout reads
  the paragraph you changed, plus the three above it, so a line like "Agreed,
  we start in January." is understood from what came before it.
- A faint **Maybe: Link to Ayşe** line appears under the paragraph. Click it
  and choose **Link to Ayşe** or **Not This**.
- Accepting adds `[[Ayşe]]` to the end of the paragraph. If there is no page
  for Ayşe yet, Topic Scout opens one in your topic folder (`Topics/` by
  default) with a one-line description. Everything you wrote about Ayşe then
  shows up in that page's backlinks.
- **Not This** is remembered: the same suggestion never comes back for that
  paragraph.

Each topic page keeps a **Notes** part: every paragraph linked to it, quoted,
newest first, with a link back to where you wrote it. It works both ways: edit
a line on the topic page and the line where you wrote it changes too, and the
other way round. If both change at once, the original line wins. Your own text
on the page stays as it is, even lines you add inside the Notes part.

On a topic page, **Edit this page** proposes new sections for notes about one
sub-subject and a short summary whose sentences link to their notes. You see
it all first; nothing changes until you choose Apply.

By default a link to an existing topic page is written without a click (turn
this off in the settings to get a "Maybe" line every time). Undo it with
Ctrl+Z; an undone link is never suggested again.

Topic pages are plain notes. A note in a subfolder is a section of the page
with the same name (`Topics/Ayşe/Pricing.md` sits under `Topics/Ayşe.md`). The
page's `description` and `aliases` properties help the model recognise it.

## Setup

1. Choose an AI service:
   - **Gemini**: key at <https://aistudio.google.com/apikey>
   - **OpenAI**: key at <https://platform.openai.com/api-keys>
   - **Claude**: key at <https://platform.claude.com/settings/keys>
   - **Ollama**, a model on your own computer, no key:
     install from <https://ollama.com/download>, then `ollama pull qwen3:8b`.
     It thinks before it answers, so a suggestion takes about half a minute
     on a laptop, and it needs about 7 GB of free memory.
2. Install and turn on Topic Scout under **Settings → Community plugins**.
3. In **Settings → Topic Scout**, pick the service and choose or add its key
   in Obsidian's keychain. Each service keeps its own key and model, so you
   can switch back and forth.

## Commands

- **Find topics for this note**: looks at every paragraph of the open note,
  for notes written before you installed the plugin.
- **Edit this page**: on a topic page, new sections and a summary, after a
  preview.
- **Show the last run**: what the last run sent, what came back and why a
  suggestion was or was not shown. Copy it into a bug report.

## Privacy and network use

- Topic Scout sends the paragraphs it looks at, and the names and descriptions
  of your topic pages, to the AI service you chose, using your own key. "Edit
  this page" sends that page's linked paragraphs.
- It writes to your notes only at the end of a paragraph: the `[[link]]` and a
  short block id (`^ts-…`) so the topic page can link back to it. With
  Ollama nothing leaves your computer.
- Nothing is sent anywhere else. There is no account, no telemetry and no
  payment.
- Your keys are kept in Obsidian's keychain. The "Not This" memory is stored
  in the plugin's data in your vault (`.obsidian/plugins/topic-scout/data.json`).
- The AI service may charge for its use under your own account.

The plugin speaks English and Turkish, following Obsidian's language. It runs
on desktop only for now, and needs Obsidian 1.13.2 or later.

## Development

```bash
npm install
npm run verify       # types, lint, tests
npm run build        # writes main.js
sh scripts/install-to-vault.sh test-vault
```

`CLAUDE.md` describes the layers and the rules the lint enforces.

## License

MIT
