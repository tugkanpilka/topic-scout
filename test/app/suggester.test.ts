/**
 * The Suggester against the real core and fake ports. It runs once the core
 * contracts (selectNotes, TableOfContents, buildPrompt, parseDecision,
 * toSuggestions) are written; the fakes stand in for the vault, the model and
 * the plugin's saved data.
 */
import { describe, expect, it, vi } from 'vitest';

import { LlmError, WorkspaceError } from '../../src/app/errors';
import type { LanguageModel, Memory, Workspace } from '../../src/app/ports';
import { Suggester } from '../../src/app/suggester';
import { TraceLog } from '../../src/app/trace';
import type { MemorySnapshot, Note, Suggestion, Topic } from '../../src/core/model';
import { memoryKey } from '../../src/core/suggestions';

const DOC = 'Daily/2026-12-01.md';
const CONTEXT: Note = { id: 'a1', text: 'Toplantı uzun sürdü.', kind: 'paragraph', topicIds: [] };
const CHANGED: Note = { id: 'b2', text: 'Ayşe ile fiyatları konuştuk.', kind: 'paragraph', topicIds: [] };
const EDITED: Note = { ...CHANGED, id: 'b3', text: 'Ayşe ile fiyatları konuştuk, anlaştık.' };
const AYSE: Topic = { id: 'ayse', name: 'Ayşe', description: 'Customer, price talks', formerNames: [] };
/** `n2` is the changed note: the note above it goes first, as context. */
const FILED_UNDER_AYSE = { new_entries: [], placements: [{ note: 'n2', entries: ['t1'] }] };
const TO_AYSE: Suggestion = { noteId: 'b2', target: { kind: 'existing', topicId: 'ayse', name: 'Ayşe' } };

class FakeWorkspace implements Workspace {
  readonly links: [string, string, string][] = [];
  readonly created: { name: string; description: string; parentId?: string }[] = [];
  /** Each read returns the next list; the last one repeats. */
  constructor(
    private readonly reads: Note[][],
    readonly topics: Topic[] = [AYSE],
  ) {}

  readNotes = vi.fn(async (): Promise<Note[]> => (this.reads.length > 1 ? this.reads.shift()! : this.reads[0]!));

  async listTopics(): Promise<Topic[]> {
    return [...this.topics];
  }

  async createTopic(topic: { name: string; description: string }, parentId?: string): Promise<string> {
    const id = `topic-${this.created.length + 1}`;
    this.created.push({ ...topic, parentId });
    this.topics.push({ ...topic, id, parentId, formerNames: [] });
    return id;
  }

  async link(documentId: string, noteId: string, topicId: string): Promise<void> {
    this.links.push([documentId, noteId, topicId]);
  }
}

class FakeMemory implements Memory {
  constructor(public snapshot: MemorySnapshot = { declined: [], accepted: [] }) {}

  async load(): Promise<MemorySnapshot> {
    return structuredClone(this.snapshot);
  }

  async save(snapshot: MemorySnapshot): Promise<void> {
    this.snapshot = structuredClone(snapshot);
  }
}

function answering(reply: unknown): LanguageModel & { generateJson: ReturnType<typeof vi.fn> } {
  return { generateJson: vi.fn(async () => reply) };
}

function setUp(parts: { workspace?: FakeWorkspace; model?: LanguageModel; memory?: FakeMemory } = {}) {
  const workspace = parts.workspace ?? new FakeWorkspace([[CONTEXT, CHANGED]]);
  const model = parts.model ?? answering(FILED_UNDER_AYSE);
  const memory = parts.memory ?? new FakeMemory();
  const traces = new TraceLog();
  return { workspace, model, memory, traces, suggester: new Suggester({ workspace, model, memory }, traces) };
}

describe('Suggester.suggest', () => {
  it('suggests the topic the model picked and traces every step', async () => {
    const { suggester, traces } = setUp();
    await expect(suggester.suggest(DOC, ['b2'])).resolves.toEqual([TO_AYSE]);
    const run = traces.last()!;
    expect(run.outcome).toBe('shown');
    expect(run.documentId).toBe(DOC);
    expect(run.notes.map((note) => [note.id, note.role])).toEqual([
      ['a1', 'context'],
      ['b2', 'decide'],
    ]);
    expect(run.prompt).toContain('Ayşe ile fiyatları konuştuk.');
    expect(run.rawReply).toEqual(FILED_UNDER_AYSE);
    expect(run.dropped).toEqual([]);
    expect(run.suggestions).toEqual([TO_AYSE]);
  });

  it('brings a new topic with the page it goes under', async () => {
    const reply = {
      new_entries: [{ ref: 'new1', title: 'Fiyatlar', parent: 't1', description: 'Price talks with Ayşe' }],
      placements: [{ note: 'n2', entries: ['new1'] }],
    };
    const { suggester } = setUp({ model: answering(reply) });
    await expect(suggester.suggest(DOC, ['b2'])).resolves.toEqual([
      {
        noteId: 'b2',
        target: {
          kind: 'new',
          name: 'Fiyatlar',
          description: 'Price talks with Ayşe',
          parent: { kind: 'existing', topicId: 'ayse', name: 'Ayşe' },
        },
      },
    ]);
  });

  it('traces what the reply check threw away', async () => {
    const reply = { new_entries: [], placements: [{ note: 'n2', entries: ['t1', 't9'] }] };
    const { suggester, traces } = setUp({ model: answering(reply) });
    await expect(suggester.suggest(DOC, ['b2'])).resolves.toEqual([TO_AYSE]);
    expect(traces.last()!.dropped.length).toBeGreaterThan(0);
  });

  it('asks nothing when no changed note is in the document', async () => {
    const { suggester, model, traces } = setUp();
    await expect(suggester.suggest(DOC, ['gone'])).resolves.toEqual([]);
    expect(model.generateJson).not.toHaveBeenCalled();
    expect(traces.last()!.outcome).toBe('empty');
  });

  it('leaves out a pair memory holds', async () => {
    const memory = new FakeMemory({ declined: [memoryKey('b2', 'ayşe')], accepted: [] });
    const { suggester, traces } = setUp({ memory });
    await expect(suggester.suggest(DOC, ['b2'])).resolves.toEqual([]);
    expect(traces.last()!.outcome).toBe('empty');
  });

  it('drops suggestions for a note edited while the model thought', async () => {
    const workspace = new FakeWorkspace([[CONTEXT, CHANGED], [CONTEXT, EDITED]]);
    const { suggester, traces } = setUp({ workspace });
    await expect(suggester.suggest(DOC, ['b2'])).resolves.toEqual([]);
    expect(workspace.readNotes).toHaveBeenCalledTimes(2);
    expect(traces.last()!.outcome).toBe('stale');
    expect(traces.last()!.suggestions).toEqual([]);
  });

  it('traces a model failure and passes it on', async () => {
    const model = { generateJson: vi.fn().mockRejectedValue(new LlmError('quota', '429: quota')) };
    const { suggester, traces } = setUp({ model });
    await expect(suggester.suggest(DOC, ['b2'])).rejects.toBeInstanceOf(LlmError);
    expect(traces.last()!.outcome).toBe('error');
    expect(traces.last()!.error).toEqual({ kind: 'quota', message: '429: quota' });
    expect(traces.last()!.prompt).toContain('## Notes to file');
  });

  it('traces a workspace failure and an unknown one', async () => {
    const gone = new FakeWorkspace([[]]);
    gone.readNotes.mockRejectedValueOnce(new WorkspaceError('notFound', 'no such document'));
    const first = setUp({ workspace: gone });
    await expect(first.suggester.suggest(DOC, ['b2'])).rejects.toBeInstanceOf(WorkspaceError);
    expect(first.traces.last()!.error).toEqual({ kind: 'notFound', message: 'no such document' });

    const broken = setUp({ model: { generateJson: vi.fn().mockRejectedValue(new TypeError('bug')) } });
    await expect(broken.suggester.suggest(DOC, ['b2'])).rejects.toBeInstanceOf(TypeError);
    expect(broken.traces.last()!.error).toEqual({ kind: 'unknown', message: 'bug' });
  });
});

describe('Suggester.accept', () => {
  it('links an existing page and remembers the pair', async () => {
    const { suggester, workspace, memory } = setUp();
    await suggester.accept(DOC, TO_AYSE);
    expect(workspace.links).toEqual([[DOC, 'b2', 'ayse']]);
    expect(workspace.created).toEqual([]);
    expect(memory.snapshot.accepted).toEqual([memoryKey('b2', 'Ayşe')]);
  });

  it('opens new parents first, then the page under them', async () => {
    const { suggester, workspace } = setUp();
    await suggester.accept(DOC, {
      noteId: 'b2',
      target: {
        kind: 'new',
        name: 'Fiyatlar',
        description: 'Price talks',
        parent: { kind: 'new', name: 'Satış', description: 'Sales' },
      },
    });
    expect(workspace.created).toEqual([
      { name: 'Satış', description: 'Sales', parentId: undefined },
      { name: 'Fiyatlar', description: 'Price talks', parentId: 'topic-1' },
    ]);
    expect(workspace.links).toEqual([[DOC, 'b2', 'topic-2']]);
  });

  it('reuses a page of the same name under the same parent', async () => {
    const prices: Topic = { id: 'prices', name: 'FİYATLAR ', description: '', parentId: 'ayse', formerNames: [] };
    const workspace = new FakeWorkspace([[CONTEXT, CHANGED]], [AYSE, prices]);
    const { suggester } = setUp({ workspace });
    const parent = { kind: 'existing', topicId: 'ayse', name: 'Ayşe' } as const;
    await suggester.accept(DOC, { noteId: 'b2', target: { kind: 'new', name: 'fiyatlar', description: 'x', parent } });
    expect(workspace.created).toEqual([]);
    expect(workspace.links).toEqual([[DOC, 'b2', 'prices']]);
  });

  it('opens a page when the same name sits under another parent', async () => {
    const prices: Topic = { id: 'prices', name: 'Fiyatlar', description: '', parentId: 'ayse', formerNames: [] };
    const workspace = new FakeWorkspace([[CONTEXT, CHANGED]], [AYSE, prices]);
    const { suggester } = setUp({ workspace });
    await suggester.accept(DOC, { noteId: 'b2', target: { kind: 'new', name: 'Fiyatlar', description: 'x' } });
    expect(workspace.created).toEqual([{ name: 'Fiyatlar', description: 'x', parentId: undefined }]);
  });

  it('remembers a pair once, however often it is accepted', async () => {
    const { suggester, memory } = setUp();
    await suggester.accept(DOC, TO_AYSE);
    await suggester.accept(DOC, TO_AYSE);
    expect(memory.snapshot.accepted).toEqual([memoryKey('b2', 'Ayşe')]);
  });

  it('remembers nothing when the note is gone', async () => {
    const { suggester, workspace, memory } = setUp();
    workspace.link = vi.fn().mockRejectedValue(new WorkspaceError('stale', 'note changed'));
    await expect(suggester.accept(DOC, TO_AYSE)).rejects.toBeInstanceOf(WorkspaceError);
    expect(memory.snapshot.accepted).toEqual([]);
  });
});

describe('Suggester.decline', () => {
  it('remembers the pair as declined, once', async () => {
    const { suggester, memory, workspace } = setUp();
    await suggester.decline(TO_AYSE);
    await suggester.decline(TO_AYSE);
    expect(memory.snapshot).toEqual({ declined: [memoryKey('b2', 'Ayşe')], accepted: [] });
    expect(workspace.links).toEqual([]);
  });
});
