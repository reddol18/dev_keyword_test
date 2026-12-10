import AsyncStorage from '@react-native-async-storage/async-storage';
import master from '../data/it_terms.json';
import itTerms from '../data/it_terms.bundled.json';
import published from '../remote/it_terms.v1.json';
import type { Word } from './types';
import { chooseTerms, parseTerms, syncTerms } from './remoteTerms';

const BUNDLED = itTerms as Word[];
const w = (word: string): Word => ({ word, meanings: ['뜻'], partOfSpeech: '기초' });

describe('parseTerms', () => {
  it('내장 목록을 그대로 통과시킨다', () => {
    expect(parseTerms(BUNDLED)).toHaveLength(BUNDLED.length);
  });

  it.each([
    ['배열이 아님', { a: 1 }],
    ['빈 배열', []],
    ['word 없음', [{ meanings: ['a'], partOfSpeech: 'x' }]],
    ['meanings 비어 있음', [{ word: 'A', meanings: [], partOfSpeech: 'x' }]],
    ['level 범위 밖', [{ word: 'A', meanings: ['a'], partOfSpeech: 'x', level: 4 }]],
    ['near 가 문자열', [{ word: 'A', meanings: ['a'], partOfSpeech: 'x', near: 'b' }]],
    ['용어 중복', [w('A'), w('A')]],
    ['added 형식 틀림', [{ ...w('A'), added: '12/10' }]],
  ])('%s → 통째로 버린다', (_, raw) => {
    expect(parseTerms(raw)).toBeNull();
  });

  it('added 를 옮긴다', () => {
    expect(parseTerms([{ ...w('A'), added: '2026-12-10' }])![0].added).toBe('2026-12-10');
  });

  it('모르는 필드는 버린다', () => {
    const [r] = parseTerms([{ ...w('A'), extra: 1 }])!;
    expect(r).toEqual(w('A'));
  });
});

describe('chooseTerms', () => {
  const bundled = [w('A'), w('B')];
  const more = [w('A'), w('B'), w('C')];
  const fewer = [w('A')];

  it('원격이 내장 이상이면 원격', () => {
    expect(chooseTerms(bundled, null, more)).toBe(more);
  });
  it('원격이 내장보다 적으면 내장 (예전 목록이 새 앱을 덮지 않게)', () => {
    expect(chooseTerms(bundled, fewer, fewer)).toBe(bundled);
  });
  it('못 받았으면 저장해 둔 목록', () => {
    expect(chooseTerms(bundled, more, null)).toBe(more);
  });
});

describe('syncTerms', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });
  beforeEach(() => AsyncStorage.clear());

  const mockFetch = (body: string, ok = true) => {
    globalThis.fetch = jest.fn(async () => ({ ok, text: async () => body })) as never;
  };

  it('받은 목록을 적용하고 저장한다 → 다음엔 오프라인이어도 쓴다', async () => {
    const more = [...BUNDLED, w('새용어')];
    mockFetch(JSON.stringify(more));
    const apply = jest.fn();
    await syncTerms(BUNDLED, apply);
    expect(apply).toHaveBeenLastCalledWith(more);

    globalThis.fetch = jest.fn(async () => { throw new Error('offline'); }) as never;
    const apply2 = jest.fn();
    await syncTerms(BUNDLED, apply2);
    expect(apply2).toHaveBeenCalledWith(more);
  });

  it('깨진 응답이면 아무것도 바꾸지 않는다', async () => {
    mockFetch('{not json');
    const apply = jest.fn();
    await syncTerms(BUNDLED, apply);
    expect(apply).not.toHaveBeenCalled();
  });

  it('404 면 아무것도 바꾸지 않는다', async () => {
    mockFetch('Not Found', false);
    const apply = jest.fn();
    await syncTerms(BUNDLED, apply);
    expect(apply).not.toHaveBeenCalled();
  });
});

/**
 * 실제로 배포되는 파일(`remote/it_terms.v1.json`) 검사.
 * 이 파일이 깨지면 앱은 조용히 내장 목록으로 돌아가므로, 여기서 막는다.
 */
describe('배포 파일 remote/it_terms.v1.json', () => {
  it('앱이 읽을 수 있다', () => {
    expect(parseTerms(published)).not.toBeNull();
  });

  // 배포 파일은 `npm run publish-terms` 로 data/it_terms.json 을 복사해서만
  // 만든다. 둘이 같아야 data.test.ts 의 덱 규칙 검사가 배포 파일에도 걸린다.
  it('data/it_terms.json 과 같다 (publish-terms 를 빼먹지 않았다)', () => {
    expect(published).toEqual(master);
  });

  // 원격이 내장보다 적으면 앱이 원격을 버린다(chooseTerms). 그러면 새 용어가
  // 조용히 안 보인다. 또 내장에 있던 용어가 원격에서 빠지면 그 용어의 복습이 끊긴다.
  it('앱에 넣은 사본(it_terms.bundled.json)의 용어를 전부 담고 있다', () => {
    const names = new Set((published as Word[]).map((x) => x.word));
    expect(BUNDLED.filter((x) => !names.has(x.word))).toEqual([]);
  });
});
