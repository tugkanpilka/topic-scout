import { describe, expect, it } from 'vitest';

import instruction from '../../shared/placement-instruction.md';
import schema from '../../shared/placement-schema.json';
import { buildPrompt } from '../../src/core/prompt';
import { TableOfContents } from '../../src/core/toc';
import { decide, topic } from './fixtures';

describe('buildPrompt', () => {
  const toc = new TableOfContents([topic('a', 'Ayşe'), topic('p', 'Prices')]);

  it('sends the shared instruction and schema', () => {
    const request = buildPrompt(toc, []);
    expect(request.system).toBe(instruction);
    expect(request.schema).toEqual(schema);
  });

  it('lists the outline, then one line per note', () => {
    const notes = [
      { ...decide('x', { text: 'Called Ayşe.', heading: 'Monday', topicIds: ['p', 'gone'] }), role: 'context' as const },
      decide('y', { kind: 'task', text: 'Send the list.' }),
    ];
    expect(buildPrompt(toc, notes).prompt).toBe(
      [
        '## Table of contents',
        '- [t1] Ayşe — Ayşe description',
        '- [t2] Prices — Prices description',
        '',
        '## Notes to file',
        '[n1] (paragraph; under the heading: Monday; filed today under: t2) Called Ayşe.',
        '[n2] (task) Send the list.',
      ].join('\n'),
    );
  });
});
