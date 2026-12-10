import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Word } from './types';

/**
 * IT 용어 덱을 앱 출시 없이 늘리기 위한 원격 목록.
 *
 * 매주 용어를 더할 때마다 빌드·심사를 거치면 쇼츠에서 "앱에 있어요"라고
 * 말한 시점과 실제 반영 시점이 어긋난다. 그래서 용어 **데이터만** 공개
 * 저장소의 JSON 에서 받아 온다. 코드는 받지 않는다.
 *
 * 우선순위 (가장 앞의 "쓸 수 있는" 것을 고른다):
 *   ① 방금 받은 원격 목록
 *   ② 지난번에 받아 저장해 둔 목록 (오프라인일 때)
 *   ③ 앱에 들어 있는 목록 (`data/it_terms.bundled.json`)
 * 단, ①② 가 ③ 보다 용어 수가 적으면 쓰지 않는다. 앱을 업데이트해 내장
 * 목록이 더 커졌는데 예전에 받아 둔 목록이 그걸 덮는 일을 막기 위해서다.
 * (그래서 용어를 **빼는** 것은 원격만으로 되지 않는다. 앱 출시가 필요하다.)
 *
 * ★ 파일 형식을 호환되지 않게 바꿀 때는 경로의 `v1` 을 올린 새 파일을
 *   만든다. 이미 깔린 앱은 계속 v1 을 읽는다.
 */
export const REMOTE_TERMS_URL =
  'https://raw.githubusercontent.com/reddol18/dev_keyword_test/main/remote/it_terms.v1.json';

const CACHE_KEY = 'remote-terms-v1';
const FETCH_TIMEOUT_MS = 8000;
/** 이보다 큰 응답은 뭔가 잘못된 것이다. 458개 목록이 약 180KB 다. */
const MAX_BYTES = 2_000_000;

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);

/**
 * 받은 JSON 을 검사해 Word[] 로 만든다. 하나라도 틀리면 통째로 버린다(null).
 * 일부만 살리면 덱이 조용히 줄어들어 문제를 알아채기 어렵다.
 * 모르는 필드는 버리고 아는 필드만 옮긴다.
 */
export function parseTerms(raw: unknown): Word[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const out: Word[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) return null;
    const r = item as Record<string, unknown>;
    if (!isStr(r.word) || !isStrArr(r.meanings) || r.meanings.length === 0) return null;
    if (!isStr(r.partOfSpeech)) return null;
    if (r.level != null && r.level !== 1 && r.level !== 2 && r.level !== 3) return null;
    for (const k of ['near', 'aliases', 'confusable'] as const) {
      if (r[k] != null && !isStrArr(r[k])) return null;
    }
    if (r.added != null && !(typeof r.added === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.added))) {
      return null;
    }
    if (seen.has(r.word)) return null;
    seen.add(r.word);

    const w: Word = { word: r.word, meanings: r.meanings, partOfSpeech: r.partOfSpeech };
    if (r.level != null) w.level = r.level as 1 | 2 | 3;
    if (r.near != null) w.near = r.near as string[];
    if (r.aliases != null) w.aliases = r.aliases as string[];
    if (r.confusable != null) w.confusable = r.confusable as string[];
    if (r.added != null) w.added = r.added as string;
    out.push(w);
  }
  return out;
}

/** 위 우선순위대로 쓸 목록을 고른다. */
export function chooseTerms(
  bundled: Word[],
  cached: Word[] | null,
  fetched: Word[] | null,
): Word[] {
  for (const c of [fetched, cached]) {
    if (c && c.length >= bundled.length) return c;
  }
  return bundled;
}

async function readCache(): Promise<Word[] | null> {
  try {
    const s = await AsyncStorage.getItem(CACHE_KEY);
    return s ? parseTerms(JSON.parse(s)) : null;
  } catch {
    return null;
  }
}

async function fetchRemote(): Promise<Word[] | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(REMOTE_TERMS_URL, { signal: ctrl.signal });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > MAX_BYTES) return null;
    return parseTerms(JSON.parse(text));
  } catch {
    // 오프라인·시간 초과·깨진 JSON 모두 "못 받음"으로 본다
    return null;
  } finally {
    clearTimeout(t);
  }
}

/**
 * 저장된 목록을 먼저 적용하고, 원격을 받아 오면 다시 적용한다.
 * `apply` 는 최대 두 번 불린다. 실패해도 던지지 않는다 — 내장 목록으로 동작한다.
 */
export async function syncTerms(
  bundled: Word[],
  apply: (words: Word[]) => void,
): Promise<void> {
  const cached = await readCache();
  const fromCache = chooseTerms(bundled, cached, null);
  if (fromCache !== bundled) apply(fromCache);

  const fetched = await fetchRemote();
  if (!fetched) return;
  const chosen = chooseTerms(bundled, cached, fetched);
  if (chosen === fetched) {
    apply(fetched);
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify(fetched)).catch(() => {});
  }
}
