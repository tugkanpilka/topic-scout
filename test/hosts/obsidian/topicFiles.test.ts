import { describe, expect, it } from 'vitest';

import {
  isTopicPath,
  topicFileContent,
  topicPath,
  topicsFrom,
} from '../../../src/hosts/obsidian/workspace/topicFiles';

describe('topicsFrom', () => {
  it('reads only files in the topic folder, with front matter', () => {
    const topics = topicsFrom(
      [
        { path: 'Daily/2026-12-01.md', basename: '2026-12-01' },
        {
          path: 'Topics/Ayşe.md',
          basename: 'Ayşe',
          frontmatter: { description: 'A colleague in sales.', aliases: ['Ayşe Y.', 3, 'AY'] },
        },
      ],
      'Topics',
    );
    expect(topics).toEqual([
      { id: 'Topics/Ayşe.md', name: 'Ayşe', description: 'A colleague in sales.', formerNames: ['Ayşe Y.', 'AY'] },
    ]);
  });

  it('reads a single alias string and ignores a non-string description', () => {
    const [topic] = topicsFrom(
      [{ path: 'Topics/東京.md', basename: '東京', frontmatter: { description: 42, aliases: 'Tokyo' } }],
      'Topics/',
    );
    expect(topic).toMatchObject({ description: '', formerNames: ['Tokyo'] });
  });

  it('gives a section the page one folder up as parent, when it exists', () => {
    const topics = topicsFrom(
      [
        { path: 'Topics/Ayşe.md', basename: 'Ayşe' },
        { path: 'Topics/Ayşe/Pricing.md', basename: 'Pricing' },
        { path: 'Topics/Orphan/Child.md', basename: 'Child' },
      ],
      'Topics',
    );
    expect(topics.map((topic) => topic.parentId)).toEqual([undefined, 'Topics/Ayşe.md', undefined]);
  });

  it('works with a nested topic folder', () => {
    const topics = topicsFrom(
      [
        { path: 'Notes/Topics/A.md', basename: 'A' },
        { path: 'Notes/Topics/A/B.md', basename: 'B' },
      ],
      'Notes/Topics',
    );
    expect(topics.map((topic) => topic.parentId)).toEqual([undefined, 'Notes/Topics/A.md']);
  });
});

describe('isTopicPath', () => {
  it('is true only inside the folder, trailing slashes or not', () => {
    expect(isTopicPath('Topics/A.md', 'Topics')).toBe(true);
    expect(isTopicPath('Topics/A/B.md', 'Topics//')).toBe(true);
    expect(isTopicPath('TopicsOld/A.md', 'Topics')).toBe(false);
    expect(isTopicPath('A.md', 'Topics')).toBe(false);
  });

  it('is false when no folder is set', () => {
    expect(isTopicPath('A.md', '')).toBe(false);
  });
});

describe('topicPath', () => {
  it('puts a page at the top of the folder', () => {
    expect(topicPath('Topics/', 'Ayşe')).toBe('Topics/Ayşe.md');
  });

  it('puts a section in the folder named after its parent', () => {
    expect(topicPath('Topics', 'Fiyatlandırma', 'Topics/Ayşe.md')).toBe('Topics/Ayşe/Fiyatlandırma.md');
  });

  it('strips characters Obsidian forbids and collapses spaces', () => {
    expect(topicPath('Topics', 'AC/DC: "Live" [2024] #1 ^x | a*b?<c>\\d')).toBe('Topics/AC DC Live 2024 1 x a b c d.md');
  });

  it('falls back when nothing is left of the name', () => {
    expect(topicPath('Topics', '###')).toBe('Topics/Untitled.md');
  });
});

describe('topicFileContent', () => {
  it('writes front matter with a safely quoted description and no aliases', () => {
    expect(topicFileContent('Ayşe: "the" colleague')).toBe(
      '---\ndescription: "Ayşe: \\"the\\" colleague"\naliases: []\n---\n',
    );
  });
});
