import { describe, expect, it } from 'vitest';

import type { RunTrace } from '../../src/app/trace';
import { KEPT_RUNS, TraceLog, formatTrace } from '../../src/app/trace';

function finishedRun(): RunTrace {
  return {
    id: 'r-7',
    documentId: 'Daily/2026-12-01.md',
    startedAt: '2026-12-01T09:30:00.000Z',
    notes: [
      { id: 'a1', text: 'Toplantı uzun sürdü.', kind: 'paragraph', topicIds: [], role: 'context' },
      { id: 'b2', text: 'Ayşe ile fiyatları konuştuk.', kind: 'task', heading: 'Müşteriler', topicIds: ['ayse'], role: 'decide' },
    ],
    prompt: '## Notes to file\n[n2] (task) Ayşe ile fiyatları konuştuk.',
    rawReply: { new_entries: [], placements: [{ note: 'n2', entries: ['t1', 't9'] }] },
    dropped: ['n2: unknown entry t9'],
    suggestions: [
      {
        noteId: 'b2',
        target: {
          kind: 'new',
          name: 'Fiyatlar',
          description: 'Price talks',
          parent: { kind: 'existing', topicId: 'ayse', name: 'Ayşe' },
        },
      },
    ],
    outcome: 'shown',
  };
}

describe('formatTrace', () => {
  it('writes every part of a run a bug report needs', () => {
    const text = formatTrace(finishedRun());
    expect(text).toContain('## Run r-7');
    expect(text).toContain('- Document: Daily/2026-12-01.md');
    expect(text).toContain('- Started: 2026-12-01T09:30:00.000Z');
    expect(text).toContain('- Outcome: shown');
    expect(text).toContain('- context `a1` (paragraph) Toplantı uzun sürdü.');
    expect(text).toContain('- decide `b2` (task; under the heading: Müşteriler; linked to: ayse) Ayşe ile');
    expect(text).toContain('```text\n## Notes to file\n[n2] (task) Ayşe ile fiyatları konuştuk.\n```');
    expect(text).toContain('```json\n{\n  "new_entries": []');
    expect(text).toContain('- n2: unknown entry t9');
    expect(text).toContain('- `b2` → new page "Fiyatlar" (Price talks), under Ayşe (`ayse`)');
  });

  it('shows the error and marks what never happened', () => {
    const run: RunTrace = {
      ...finishedRun(),
      prompt: undefined,
      rawReply: undefined,
      dropped: [],
      suggestions: [],
      outcome: 'error',
      error: { kind: 'quota', message: '429: You exceeded your current quota' },
    };
    const text = formatTrace(run);
    expect(text).toContain('- Error: quota: 429: You exceeded your current quota');
    expect(text).toContain('### Prompt\n\n(not sent)');
    expect(text).toContain('### Reply\n\n(no reply)');
    expect(text).toContain('### Dropped\n\n(none)');
    expect(text).toContain('### Suggestions\n\n(none)');
  });

  it('fences a prompt that holds a code block with a longer fence', () => {
    const text = formatTrace({ ...finishedRun(), prompt: 'before\n```js\ncode\n```\nafter' });
    expect(text).toContain('````text\nbefore\n```js\ncode\n```\nafter\n````');
  });
});

describe('TraceLog', () => {
  it(`keeps the last ${KEPT_RUNS} runs, newest last`, () => {
    const log = new TraceLog();
    for (let index = 0; index < KEPT_RUNS + 2; index += 1) log.begin(`doc-${index}`);
    expect(log.last()?.id).toBe(`r-${KEPT_RUNS + 2}`);
    expect(log.last()?.documentId).toBe(`doc-${KEPT_RUNS + 1}`);
  });
});
