import { Text, View } from 'react-native';
import { C } from './theme';

/**
 * 최근 추가된 용어 표시 (decks.ts 의 isRecent).
 *
 * 이모지 🆕 를 쓰지 않는 이유: 이모지는 기기 글꼴이 그린다. 샤오미 기기에서는
 * 회색 네모로 나와 눈에 띄지 않았다. 직접 그리면 어느 기기에서나 같은 모양이다.
 */
export default function NewBadge({ count, small }: { count?: number; small?: boolean }) {
  return (
    <View
      style={{
        backgroundColor: C.no,
        borderRadius: 999,
        paddingHorizontal: small ? 6 : 8,
        paddingVertical: small ? 1 : 2,
        alignSelf: 'center',
      }}
    >
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: small ? 10 : 12, letterSpacing: 0.5 }}>
        NEW{count != null ? ` ${count}` : ''}
      </Text>
    </View>
  );
}
