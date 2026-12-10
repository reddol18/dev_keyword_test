import type { QuizMode, Word } from './types';
import { ALL_MODES } from './types';

// 앱에 넣는 것은 원본(it_terms.json)이 아니라 출시 때 떠 둔 사본이다.
// 원본은 원격 배포본(remote/it_terms.v1.json)이 되고, 그 사이 늘어난
// 용어는 앱이 켜질 때 받아 온다. 사본 갱신: npm run bundle-terms
import itTerms from '../data/it_terms.bundled.json';
import itWords from '../data/it_words.json';

export type DeckId = 'it-terms' | 'it-words';

export type Deck = {
  id: DeckId;
  name: string;
  /** 시작 화면에서 한 줄로 보여줄 설명 */
  description: string;
  /** 이 덱에서 쓸 수 있는 출제 방식 */
  modes: QuizMode[];
  words: Word[];
};

/**
 * 뜻이 서술형인 덱에서 쓰는 방식.
 *
 * IT 용어의 뜻은 문장이다 — 301개의 meanings[0] 이 중간값 22자, 15자
 * 이상이 93%, 최대 40자다("고객 현장에 들어가 제품을 맞춰 붙이고 요구를
 * 개발팀에 전달하는 엔지니어"). 받아쓸 수 있는 길이가 아니라서, 뜻을
 * 알아도 자기 말로 짧게 쓰게 되고 유사도가 0.85 를 못 넘어 오답이 된다.
 * 아는데 틀리는 구조라 주관식을 뺀다.
 *
 * 뜻→용어 주관식도 함께 뺀다. 복수/단수형을 인정하려면 끝의 s 를 떼야
 * 하는데 그러면 DevOp·Kubernete·regardles 같은 없는 말을 정답으로 받는다.
 * 예외 규칙을 쌓아 덮을 수는 있지만 하나를 맞히려고 다른 걸 틀리게 할
 * 위험이 더 크다.
 */
const CHOICE_ONLY: QuizMode[] = ['choice-term-to-meaning', 'choice-meaning-to-term'];

export const DECKS: Deck[] = [
  {
    id: 'it-terms',
    name: 'IT 개발 용어',
    description: '면접에서 바로 나오는 용어·약어',
    modes: CHOICE_ONLY,
    // 앱을 켜면 원격 목록으로 바뀔 수 있다 (setTermWords)
    words: itTerms as Word[],
  },
  {
    id: 'it-words',
    // 뜻이 짧고(10자 이하가 56%) 80개 전부 near 를 들고 있어서
    // 표현이 달라도 데이터로 잡힌다. 주관식이 제대로 동작한다.
    name: 'IT 문서 영단어',
    description: '기술 문서·에러 메시지에 자주 쓰이는 어휘',
    modes: ALL_MODES,
    words: itWords as Word[],
  },
];

/** 앱에 들어 있는 IT 용어 목록. 원격 목록을 고를 때 기준이 된다. */
export const BUNDLED_TERMS = itTerms as Word[];

/**
 * IT 용어 덱의 단어를 바꾼다 (`remoteTerms.ts` 가 부른다).
 *
 * 덱 객체를 **새로 만들어** 끼운다. 화면들이 `useMemo(..., [deck])` 로
 * 분야·레벨 목록을 기억하고 있어서, 안의 `words` 만 바꾸면 객체가 같아
 * 다시 계산되지 않는다. 이미 시작한 시험은 시작 시점의 목록을 그대로 쓴다.
 */
export function setTermWords(words: Word[]): void {
  const i = DECKS.findIndex((d) => d.id === 'it-terms');
  DECKS[i] = { ...DECKS[i], words };
}

/** 덱이 지원하지 않는 방식을 걸러낸다. 저장된 설정에 남아 있을 수 있다. */
export function allowedModes(deck: Deck, modes: QuizMode[]): QuizMode[] {
  return modes.filter((m) => deck.modes.includes(m));
}

export function getDeck(id: DeckId): Deck {
  const deck = DECKS.find((d) => d.id === id);
  if (!deck) throw new Error(`unknown deck: ${id}`);
  return deck;
}

/** 덱에 들어 있는 분야 목록 (등장 순서 유지) */
export function fieldsOf(deck: Deck): string[] {
  const seen: string[] = [];
  for (const w of deck.words) {
    if (!seen.includes(w.partOfSpeech)) seen.push(w.partOfSpeech);
  }
  return seen;
}

/** 덱에 들어 있는 레벨 목록 (오름차순) */
export function levelsOf(deck: Deck): number[] {
  const seen = new Set<number>();
  for (const w of deck.words) {
    if (w.level != null) seen.add(w.level);
  }
  return [...seen].sort((a, b) => a - b);
}

/** 이 기간 안에 추가된 용어를 '새 용어' 로 본다 */
export const NEW_DAYS = 30;

/**
 * 최근에 추가된 용어인가. `added` 가 없으면(처음부터 있던 용어) 아니다.
 * 날짜는 기기 시계 기준이다. 시계가 틀리면 표시가 하루 이틀 어긋날 뿐이다.
 */
export function isRecent(w: Word, now: Date = new Date()): boolean {
  if (!w.added) return false;
  const t = Date.parse(`${w.added}T00:00:00`);
  if (Number.isNaN(t)) return false;
  return now.getTime() - t < NEW_DAYS * 24 * 60 * 60 * 1000;
}

export type Filter = {
  /** 비어 있으면 전체 */
  levels: number[];
  /** 비어 있으면 전체 */
  fields: string[];
  /** true 면 최근 추가된 용어만 */
  recentOnly?: boolean;
};

export function applyFilter(deck: Deck, filter: Filter, now: Date = new Date()): Word[] {
  return deck.words.filter((w) => {
    if (filter.recentOnly && !isRecent(w, now)) return false;
    if (filter.levels.length > 0) {
      if (w.level == null || !filter.levels.includes(w.level)) return false;
    }
    if (filter.fields.length > 0) {
      if (!filter.fields.includes(w.partOfSpeech)) return false;
    }
    return true;
  });
}
