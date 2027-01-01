import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Board } from '../backend/quizzes';
import { S } from '../i18n/strings';
import { LANG } from '../i18n/locale';
import { theme } from '../theme';

export const pct = (n: number) => (LANG === 'tr' ? `%${n}` : `${n}%`);

/** Aynı puan aynı sırayı paylaşır: 92, 75, 75, 50 → 1, 2, 2, 4. */
export function rankOf(rows: { percent: number }[], i: number): number {
  return rows.filter((r) => r.percent > rows[i].percent).length + 1;
}

export const medal = (rank: number) => ['🥇', '🥈', '🥉'][rank - 1] ?? String(rank);

/** Çözen kişinin sonuç ekranındaki sıralama. */
export function BoardList({
  board,
  targetName,
  myName,
  myPercent,
}: {
  board: Board;
  targetName: string;
  myName: string | null;
  myPercent: number;
}) {
  const rows = board.top;
  const me = rows.findIndex(
    (r) => r.percent === myPercent && (r.name ?? '') === (myName ?? '')
  );
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{S.boardTitle(targetName)}</Text>
      <Text style={styles.sub}>
        {board.total <= 1 ? S.boardFirst : S.boardRank(board.rank ?? 1, board.total)}
      </Text>
      {board.total > 1 &&
        rows.map((r, i) => (
          <View key={i} style={[styles.row, i === me && styles.rowMe]}>
            <Text style={styles.rank}>{medal(rankOf(rows, i))}</Text>
            <Text style={styles.name} numberOfLines={1}>
              {r.name ?? S.someone}
              {i === me ? ` (${S.boardYou})` : ''}
            </Text>
            <Text style={styles.pct}>{pct(r.percent)}</Text>
          </View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginTop: 16,
    backgroundColor: theme.card,
    borderColor: theme.cardBorder,
    borderWidth: 1,
    borderRadius: theme.radius,
    padding: 16,
  },
  title: { color: theme.text, fontSize: 17, fontWeight: '900' },
  sub: { color: theme.textDim, fontSize: 14, marginTop: 4, marginBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  rowMe: { backgroundColor: 'rgba(255,206,79,0.16)' },
  rank: { width: 28, textAlign: 'center', color: theme.textDim, fontSize: 17, fontWeight: '800' },
  name: { flex: 1, color: theme.text, fontSize: 15, fontWeight: '700' },
  pct: { color: '#FFCE4F', fontSize: 15, fontWeight: '900' },
});
