import { describe, expect, it } from 'vitest';

import { pageMarkOf } from '../../../src/core/page/pageMarks';
import { quotedLine } from '../../../src/core/page/quotedLine';

describe('pageMarkOf', () => {
  it('hides the lines that open and close a part', () => {
    expect(pageMarkOf('<!-- topic-scout:notes -->')).toEqual({ kind: 'line' });
    expect(pageMarkOf('<!-- /topic-scout:summary -->')).toEqual({ kind: 'line' });
  });

  it('hides only the note id at the end of a quote, with the space before it', () => {
    const line = quotedLine('Dec 3, 2026', 'Ayşe aradı.', '2026-12-03#^ts-1', '1f83ca55064564#2');
    const mark = pageMarkOf(line);
    expect(mark).toEqual({ kind: 'range', from: line.indexOf(' %%'), to: line.length });
  });

  it("leaves the person's own lines and comments alone", () => {
    expect(pageMarkOf('<!-- my note -->')).toBeUndefined();
    expect(pageMarkOf('Ayşe %%secret%% aradı')).toBeUndefined();
    expect(pageMarkOf('- a [[x]] %%not-hex%%')).toBeUndefined();
    expect(pageMarkOf('text <!-- topic-scout:notes -->')).toBeUndefined();
  });
});
