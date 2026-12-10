import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { DeckId, Filter } from './decks';
import { DECKS, NEW_DAYS, applyFilter, fieldsOf, getDeck, isRecent, levelsOf } from './decks';
import type { QuizMode } from './types';
import { MODE_LABEL } from './types';
import type { Cards } from './srs';
import { countDue, countNew, loadCards } from './srs';
import type { ModelStatus } from './embedding';
import { SECTION, SRS, deckIcon, fieldIcon, levelIcon } from './icons';
import NewBadge from './NewBadge';
import { C, S } from './theme';

const LEVEL_LABEL: Record<number, string> = {
  1: '기초',
  2: '일반',
  3: '면접 우선',
};

export type StartConfig = {
  deckId: DeckId;
  filter: Filter;
  modes: QuizMode[];
  count: number;
};

const COUNTS = [10, 20, 30];

export default function StartScreen({
  onStart,
  onOpenList,
  modelStatus,
}: {
  onStart: (config: StartConfig) => void;
  onOpenList: () => void;
  modelStatus: ModelStatus;
}) {
  const [deckId, setDeckId] = useState<DeckId>('it-terms');
  const [levels, setLevels] = useState<number[]>([]);
  const [fields, setFields] = useState<string[]>([]);
  const [recentOnly, setRecentOnly] = useState(false);
  // 기본값은 처음 덱이 지원하는 방식 전부
  const [modes, setModes] = useState<QuizMode[]>(DECKS[0].modes);
  const [count, setCount] = useState(10);

  /**
   * 간격 반복 기록. 복습·처음 개수를 세는 데만 쓴다.
   *
   * `loadCards` 는 캐시된 객체를 그대로 돌려주고 QuizScreen 은 그걸
   * 제자리에서 고친다(`cards.current[w] = ...`). 참조가 같으면 리렌더가
   * 걸리지 않으므로 **얕게 복사해서** 넣는다.
   */
  const [cards, setCards] = useState<Cards>({});

  // 이 화면은 문제를 풀러 갈 때 통째로 unmount 된다(App.tsx 의 config 분기).
  // 돌아오면 다시 mount 되므로 이 effect 가 다시 돌아 숫자가 갱신된다.
  useEffect(() => {
    let alive = true;
    loadCards()
      // 참조가 같아도 리렌더가 걸리도록 얕게 복사한다
      .then((c) => { if (alive) setCards({ ...c }); })
      .catch(() => {});   // 못 읽으면 복습 줄을 숨긴다 — 학습을 막지 않는다
    return () => { alive = false; };
  }, []);

  const deck = getDeck(deckId);
  const availableLevels = useMemo(() => levelsOf(deck), [deck]);
  const availableFields = useMemo(() => fieldsOf(deck), [deck]);
  const recentCount = useMemo(() => deck.words.filter((w) => isRecent(w)).length, [deck]);
  // 원격 목록이 바뀌어 새 용어가 사라졌는데 켜 둔 채면 0개가 된다
  const recentOn = recentOnly && recentCount > 0;
  const pool = useMemo(
    () => applyFilter(deck, { levels, fields, recentOnly: recentOn }),
    [deck, levels, fields, recentOn],
  );
  const matched = pool.length;

  // 필터·덱이 바뀌면 그 범위 안에서만 다시 센다
  const { due, fresh } = useMemo(() => {
    const names = pool.map((w) => w.word);
    return {
      due: countDue(cards, deckId, names),
      fresh: countNew(cards, deckId, names),
    };
  }, [pool, cards, deckId]);

  // 덱을 바꾸면 이전 덱의 분야·레벨이 남아 0개가 되는 일이 없도록 초기화한다.
  // 출제 방식도 마찬가지다 — 덱마다 쓸 수 있는 방식이 다르다.
  const pickDeck = (id: DeckId) => {
    setDeckId(id);
    setLevels([]);
    setFields([]);
    setRecentOnly(false);
    setModes(getDeck(id).modes);
  };

  const toggle = <T,>(list: T[], v: T, set: (x: T[]) => void) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const canStart = matched > 0 && modes.length > 0;

  // 모델을 쓰는 건 '주관식 · 용어→뜻' 하나뿐이다 (gradeAsync). 뜻→용어는
  // aliases 정확 일치로만 채점하고, 객관식 둘은 문자열 비교다.
  const usesModel = deck.modes.includes('type-term-to-meaning');

  return (
    <View style={S.flex}>
    <ScrollView
      style={S.flex}
      contentContainerStyle={[S.screen, { paddingBottom: 16 }]}
      showsVerticalScrollIndicator={true}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ gap: 4, flex: 1 }}>
          <Text style={S.h1}>무엇을 외울까요</Text>
          {/*
            AI 채점은 주관식에서만 쓰인다. 객관식뿐인 덱에서는 이 표시가
            뜻을 잃으므로 숨긴다 — 안 쓰는 기능을 준비됐다고 알릴 이유가 없다.
          */}
          {/*
            세 상태를 각각 말한다. 'failed' 를 '로딩 중' 과 같은 문구로
            두면 끝나지 않는 로딩으로 읽혀서 앱이 고장난 것처럼 보인다
            (이슈 #23). 실패도 **쓸 수 있는 상태**라는 걸 전달해야 한다.
          */}
          {usesModel && (
            <Text style={S.sub}>
              {modelStatus === 'ready' ? '● AI 채점 준비됨'
               : modelStatus === 'failed' ? '○ 규칙 기반으로 채점합니다'
               : '○ 모델 로딩 중 — 지금 시작해도 됩니다'}
            </Text>
          )}
        </View>
        <Pressable onPress={onOpenList} hitSlop={10} style={S.chip}>
          <Text style={S.chipText}>목록 보기</Text>
        </Pressable>
      </View>

      <Section title="단어장" icon={SECTION.deck}>
        {DECKS.map((d) => (
          <Pressable
            key={d.id}
            onPress={() => pickDeck(d.id)}
            style={[
              {
                borderWidth: 1, borderRadius: 12, padding: 14, gap: 2,
                borderColor: deckId === d.id ? C.blue : C.line,
                backgroundColor: deckId === d.id ? '#eff6ff' : '#fff',
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: C.text }}>
                {deckIcon(d.id)}  {d.name}
                <Text style={{ fontWeight: '400', color: C.faint }}>
                  {'  '}{d.words.length}개
                </Text>
              </Text>
              {(() => {
                const n = d.words.filter((w) => isRecent(w)).length;
                return n > 0 ? <NewBadge count={n} /> : null;
              })()}
            </View>
            <Text style={S.sub}>{d.description}</Text>
          </Pressable>
        ))}
      </Section>

      {/* 최근 추가된 용어가 있을 때만 보인다. 없을 때 빈 칩을 두면 고장으로 읽힌다. */}
      {recentCount > 0 && (
        <Section title="새 용어" hint={`최근 ${NEW_DAYS}일 안에 추가`}>
          <View style={S.chipRow}>
            <Pressable
              onPress={() => setRecentOnly(!recentOnly)}
              style={[S.chip, recentOn && S.chipOn,
                { flexDirection: 'row', alignItems: 'center', gap: 6 }]}
            >
              <NewBadge small />
              <Text style={[S.chipText, recentOn && S.chipTextOn]}>
                새 용어만 {recentCount}개
              </Text>
            </Pressable>
          </View>
        </Section>
      )}

      {availableLevels.length > 0 && (
        <Section title="난이도" hint="안 고르면 전체" icon={SECTION.level}>
          <View style={S.chipRow}>
            {availableLevels.map((lv) => (
              <Chip
                key={lv}
                on={levels.includes(lv)}
                label={`${levelIcon(lv)} ${LEVEL_LABEL[lv] ?? `레벨 ${lv}`}`}
                onPress={() => toggle(levels, lv, setLevels)}
              />
            ))}
          </View>
        </Section>
      )}

      <Section title="분야" hint="안 고르면 전체" icon={SECTION.field}>
        <View style={S.chipRow}>
          {availableFields.map((f) => (
            <Chip
              key={f}
              on={fields.includes(f)}
              label={`${fieldIcon(f)} ${f}`}
              onPress={() => toggle(fields, f, setFields)}
            />
          ))}
        </View>
      </Section>

      <Section title="출제 방식" icon={SECTION.mode}>
        <View style={S.chipRow}>
          {deck.modes.map((m) => (
            <Chip
              key={m}
              on={modes.includes(m)}
              label={MODE_LABEL[m]}
              onPress={() => toggle(modes, m, setModes)}
            />
          ))}
        </View>
        {modes.length === 0 && (
          <Text style={{ color: C.no, fontSize: 13 }}>
            하나 이상 골라야 합니다
          </Text>
        )}
      </Section>

      <Section title="문항 수" icon={SECTION.count}>
        <View style={S.chipRow}>
          {COUNTS.map((n) => (
            <Chip
              key={n}
              on={count === n}
              label={`${n}문제`}
              onPress={() => setCount(n)}
            />
          ))}
        </View>
      </Section>

    </ScrollView>

    {/* 시작 버튼은 하단에 고정한다. 선택지가 많아 스크롤이 길어지는데
        버튼이 맨 아래에만 있으면 매번 끝까지 내려가야 한다. */}
    <View style={{
      paddingHorizontal: 24, paddingTop: 10, paddingBottom: 14, gap: 8,
      borderTopWidth: 1, borderTopColor: C.line, backgroundColor: '#fff',
    }}>
      <Text style={[S.sub, { textAlign: 'center' }]}>
        조건에 맞는 단어 {matched}개
        {matched > 0 && matched < count ? ` — ${matched}문제만 출제됩니다` : ''}
      </Text>
      {/*
        복습 0개면 그 자리를 비운다 — '복습 0개'는 정보가 아니다.
        둘 다 0이면(기록이 없거나 다 외운 범위) 줄 자체를 안 그린다.
      */}
      {(due > 0 || fresh > 0) && (
        <Text style={[S.sub, { textAlign: 'center', fontSize: 13 }]}>
          {due > 0 ? `${SRS.due} 복습 ${due}개` : ''}
          {due > 0 && fresh > 0 ? '  ·  ' : ''}
          {fresh > 0 ? `${SRS.fresh} 처음 ${fresh}개` : ''}
        </Text>
      )}
      <Pressable
        style={[S.button, !canStart && S.buttonOff]}
        disabled={!canStart}
        onPress={() => onStart({ deckId, filter: { levels, fields, recentOnly: recentOn }, modes, count })}
      >
        <Text style={S.buttonText}>시작</Text>
      </Pressable>
    </View>
    </View>
  );
}

function Section({
  title, hint, icon, children,
}: { title: string; hint?: string; icon?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text style={S.h2}>{icon ? `${icon} ${title}` : title}</Text>
        {hint && <Text style={{ fontSize: 12, color: C.faint }}>{hint}</Text>}
      </View>
      {children}
    </View>
  );
}

function Chip({
  on, label, onPress,
}: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[S.chip, on && S.chipOn]}>
      <Text style={[S.chipText, on && S.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}
