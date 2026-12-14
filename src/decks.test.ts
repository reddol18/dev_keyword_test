import master from '../data/it_terms.json';
import type { Word } from './types';
import { NEW_DAYS, applyFilter, isRecent } from './decks';
import type { Deck } from './decks';

const w = (word: string, added?: string): Word => ({
  word, meanings: ['뜻'], partOfSpeech: '기초', level: 2, ...(added ? { added } : {}),
});
const day = (s: string) => new Date(`${s}T12:00:00`);

describe('isRecent', () => {
  it('날짜가 없으면(처음부터 있던 용어) 새 용어가 아니다', () => {
    expect(isRecent(w('A'), day('2026-12-10'))).toBe(false);
  });
  it(`추가한 날부터 ${NEW_DAYS}일 안이면 새 용어`, () => {
    expect(isRecent(w('A', '2026-12-10'), day('2026-12-10'))).toBe(true);
    expect(isRecent(w('A', '2026-12-10'), day('2027-01-08'))).toBe(true);
  });
  it(`${NEW_DAYS}일이 지나면 아니다`, () => {
    expect(isRecent(w('A', '2026-12-10'), day('2027-01-10'))).toBe(false);
  });
  it('날짜가 깨져 있으면 아니다', () => {
    expect(isRecent(w('A', 'not-a-date'), day('2026-12-10'))).toBe(false);
  });
});

describe('applyFilter recentOnly', () => {
  const deck: Deck = {
    id: 'it-terms', name: '', description: '', modes: [],
    words: [w('A'), w('B', '2026-12-10')],
  };
  it('새 용어만 고른다', () => {
    const now = day('2026-12-11');
    expect(applyFilter(deck, { levels: [], fields: [], recentOnly: true }, now).map((x) => x.word))
      .toEqual(['B']);
    expect(applyFilter(deck, { levels: [], fields: [] }, now)).toHaveLength(2);
  });
});

describe('데이터의 added', () => {
  it('12/10 에 넣은 34개 + 원격 1주차 Langflow 에 날짜가 붙어 있다', () => {
    expect((master as Word[]).filter((x) => x.added === '2026-12-10')).toHaveLength(35);
  });
  it('원격 2주차 17개에 12/14 날짜가 붙어 있다', () => {
    expect((master as Word[]).filter((x) => x.added === '2026-12-14')).toHaveLength(17);
  });
  it('원격 3주차 21개에 12/15 날짜가 붙어 있다', () => {
    expect((master as Word[]).filter((x) => x.added === '2026-12-15')).toHaveLength(21);
  });
});
