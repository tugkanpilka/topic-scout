import { describe, expect, it } from 'vitest';

import instruction from '../../shared/summary/summary-instruction.md';
import schema from '../../shared/summary/summary-schema.json';
import type { PageView } from '../../src/core/model';
import { buildSummaryPrompt, parseSummary } from '../../src/core/summary';
import { topic } from './fixtures';

const view: PageView = {
  topic: topic('p', 'Tokyo trip', { description: 'The family trip to Tokyo in April.' }),
  sections: [topic('h', 'Otel', { parentId: 'p' })],
  notes: [
    { id: 'a', day: '2026-11-01', text: 'Flights booked for 3 April.' },
    { id: 'b', day: '2026-11-02', text: '浅草の宿を予約した。', sectionId: 'h' },
    { id: 'c', text: 'Otel kahvaltı dahil değil.', sectionId: 'h' },
    { id: 'd', day: '2026-11-03', text: 'Bütçe 90.000 TL.' },
  ],
};

describe('buildSummaryPrompt', () => {
  it('sends the shared instruction and schema', () => {
    const request = buildSummaryPrompt(view);
    expect(request.system).toBe(instruction);
    expect(request.schema).toEqual(schema);
  });

  it('shows the page as the Backend summary does', () => {
    expect(buildSummaryPrompt(view).prompt).toBe(
      [
        '## The page',
        'Page: Tokyo trip',
        'About: The family trip to Tokyo in April.',
        '',
        '- Tokyo trip',
        '    [n1] (2026-11-01) Flights booked for 3 April.',
        '    [n2] (2026-11-03) Bütçe 90.000 TL.',
        '  - Otel',
        '      [n3] (2026-11-02) 浅草の宿を予約した。',
        '      [n4] (undated) Otel kahvaltı dahil değil.',
      ].join('\n'),
    );
  });

  it('leaves out the About line when the page has no description', () => {
    const bare = { ...view, topic: topic('p', 'Tokyo', { description: ' ' }), notes: [] };
    expect(buildSummaryPrompt(bare).prompt).toBe('## The page\nPage: Tokyo\n\n- Tokyo\n  - Otel');
  });
});

describe('parseSummary', () => {
  it('maps cited aliases back to note ids, in the cited order, each once', () => {
    const raw = {
      paragraphs: [
        { sentences: [{ text: 'Uçuşlar 3 Nisan için alındı [n1].', notes: ['n1', 'n2', 'n1'] }] },
        { sentences: [{ text: '浅草に泊まる。', notes: ['[n3]', 'n4'] }] },
      ],
    };
    expect(parseSummary(raw, view)).toEqual({
      paragraphs: [
        [{ text: 'Uçuşlar 3 Nisan için alındı.', noteIds: ['a', 'd'] }],
        [{ text: '浅草に泊まる。', noteIds: ['b', 'c'] }],
      ],
      dropped: [],
    });
  });

  it('drops sentences without a known citation or text, and paragraphs left empty', () => {
    const raw = {
      paragraphs: [
        { sentences: [{ text: 'You should also visit Kyoto.', notes: ['n9'] }, { text: 42, notes: ['n1'] }] },
        { sentences: [{ text: 'The budget is 90,000 TL.', notes: ['n2'] }, { text: 'No source.', notes: [] }] },
      ],
    };
    const summary = parseSummary(raw, view);
    expect(summary.paragraphs).toEqual([[{ text: 'The budget is 90,000 TL.', noteIds: ['d'] }]]);
    expect(summary.dropped).toEqual([
      'unknown note n9',
      'sentence citing no note on the page: "You should also visit Kyoto."',
      'sentence without text',
      'sentence citing no note on the page: "No source."',
    ]);
  });

  it('keeps at most three paragraphs', () => {
    const paragraph = { sentences: [{ text: 'Bütçe belli.', notes: ['n2'] }] };
    const summary = parseSummary({ paragraphs: [paragraph, paragraph, paragraph, paragraph] }, view);
    expect(summary.paragraphs).toHaveLength(3);
    expect(summary.dropped).toEqual(['1 paragraph(s) over 3']);
  });

  it('never throws on a malformed reply', () => {
    expect(parseSummary(null, view)).toEqual({ paragraphs: [], dropped: ['reply is not an object'] });
    expect(parseSummary({ paragraphs: 'x' }, view)).toEqual({ paragraphs: [], dropped: [] });
    expect(parseSummary({ paragraphs: [{ sentences: [{ text: 'x', notes: 'n1' }] }] }, view).paragraphs).toEqual([]);
  });
});
