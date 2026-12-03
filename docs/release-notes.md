Fixes from testing with a local model through Ollama:
- Topic Scout now tells Ollama how much text a run needs. Before, on Macs with less memory, Ollama could quietly cut a large vault's topic list, and suggestions got worse.
- A topic page with no linked notes no longer gets an empty "Notes" heading.
- The README says what to expect from Ollama: about half a minute per suggestion and about 7 GB of free memory.
