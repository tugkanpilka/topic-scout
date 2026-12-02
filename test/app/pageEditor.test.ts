import { describe, expect, it, vi } from 'vitest';

import { PageEditor } from '../../src/app/pageEditor';
import type { LanguageModel, PageStore } from '../../src/app/ports';
import { TraceLog } from '../../src/app/trace';
import type { PageView } from '../../src/core/model';

const VIEW: PageView = {
  topic: { id: 'Topics/Ayşe.md', name: 'Ayşe', description: 'Customer', formerNames: [] },
  sections: [],
  notes: [
    { id: 'd1#^a', day: '2026-11-01', text: 'Ayşe fiyat istedi.' },
    { id: 'd2#^b', day: '2026-11-05', text: 'Fiyatta yüzde 10 indirim.' },
    { id: 'd3#^c', day: '2026-11-09', text: 'Yeni fiyat listesi gönderildi.' },
    { id: 'd4#^d', day: '2026-11-12', text: 'Ayşe ile öğle yemeği.' },
    { id: 'd5#^e', day: '2026-11-20', text: 'Ayşe tatilde.' },
  ],
};

const EDIT_REPLY = {
  merges: [],
  moves: [],
  new_sections: [{ under: 't1', title: 'Fiyat', description: 'Price talks', notes: ['n1', 'n2', 'n3'] }],
};
const SUMMARY_REPLY = { paragraphs: [{ sentences: [{ text: 'Fiyatta yüzde 10 indirimde anlaşıldı.', notes: ['n2'] }] }] };

function fakeStore(): PageStore & { [K in keyof PageStore]: ReturnType<typeof vi.fn> } {
  return {
    readPage: vi.fn().mockResolvedValue(VIEW),
    createTopic: vi.fn().mockResolvedValue('Topics/Ayşe/Fiyat.md'),
    relink: vi.fn().mockResolvedValue(undefined),
    writeSummary: vi.fn().mockResolvedValue(undefined),
  };
}

function modelAnswering(...replies: unknown[]): LanguageModel {
  const generateJson = vi.fn();
  replies.forEach((reply) => generateJson.mockResolvedValueOnce(reply));
  return { generateJson };
}

describe('PageEditor', () => {
  it('proposes without writing anything', async () => {
    const pages = fakeStore();
    const editor = new PageEditor({ pages, model: modelAnswering(EDIT_REPLY, SUMMARY_REPLY) }, new TraceLog());

    const proposal = await editor.propose('Topics/Ayşe.md');

    expect(proposal.summary.paragraphs).toHaveLength(1);
    expect(pages.createTopic).not.toHaveBeenCalled();
    expect(pages.relink).not.toHaveBeenCalled();
    expect(pages.writeSummary).not.toHaveBeenCalled();
  });

  it('applies: opens each section under the page, moves its notes, then writes the summary', async () => {
    const pages = fakeStore();
    const editor = new PageEditor({ pages, model: modelAnswering(EDIT_REPLY, SUMMARY_REPLY) }, new TraceLog());
    const proposal = await editor.propose('Topics/Ayşe.md');

    await editor.apply(proposal);

    expect(pages.createTopic).toHaveBeenCalledWith({ name: 'Fiyat', description: 'Price talks' }, 'Topics/Ayşe.md');
    expect(pages.relink).toHaveBeenCalledTimes(3);
    expect(pages.relink).toHaveBeenCalledWith('d1#^a', 'Topics/Ayşe.md', 'Topics/Ayşe/Fiyat.md');
    expect(pages.writeSummary).toHaveBeenCalledWith('Topics/Ayşe.md', proposal.summary);
  });
});
