import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { GRAD } from './Avatar';
import { Logo } from './Logo';
import { medal, pct, rankOf } from './BoardList';
import { CategoryId } from '../types';
import { S } from '../i18n/strings';

const GOLD = '#FFCE4F';
const BG = '#0A0A16';

/**
 * Kurucunun Story'de paylaştığı sıralama görseli (9:16). Arkadaşlarını
 * etiketleyip "kim birinci" tartışması başlatmak için.
 */
export function BoardCard({
  cat,
  name,
  rows,
}: {
  cat: CategoryId;
  name: string;
  rows: { name: string; percent: number }[];
}) {
  const [c0, c1] = GRAD[cat] ?? GRAD.grup;
  const top = rows.slice(0, 6);
  return (
    <LinearGradient
      colors={[c1, BG, BG, c0]}
      locations={[0, 0.42, 0.8, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.wrap}
    >
      <View style={{ alignItems: 'center' }}>
        <Text style={styles.cup}>🏆</Text>
        <Text style={styles.title} numberOfLines={3} adjustsFontSizeToFit>
          {S.boardTitle(name)}
        </Text>
        <Text style={styles.sub}>{S.boardCount(rows.length)}</Text>
      </View>
      <View style={{ width: '100%', gap: 8 }}>
        {top.map((r, i) => {
          const first = rankOf(top, i) === 1;
          return (
            <View key={i} style={[styles.row, first && styles.rowFirst]}>
              <Text style={[styles.rank, first && styles.dark]}>{medal(rankOf(top, i))}</Text>
              <Text style={[styles.name, first && styles.dark]} numberOfLines={1}>
                {r.name}
              </Text>
              <Text style={[styles.pct, first && styles.dark]}>{pct(r.percent)}</Text>
            </View>
          );
        })}
      </View>
      <View style={{ alignItems: 'center', gap: 12 }}>
        <Text style={styles.hook}>{S.boardHook}</Text>
        <View style={styles.brandRow}>
          <Logo size={18} color={GOLD} />
          <Text style={styles.brand}>HEARTPRINT</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    aspectRatio: 9 / 16,
    backgroundColor: BG,
    paddingVertical: '10%',
    paddingHorizontal: '7%',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cup: { fontSize: 46, marginBottom: 6 },
  title: { color: '#fff', fontSize: 28, fontWeight: '900', textAlign: 'center' },
  sub: { color: 'rgba(255,255,255,0.65)', fontSize: 14, fontWeight: '700', marginTop: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderRadius: 16,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  rowFirst: { backgroundColor: GOLD, paddingVertical: 15 },
  rank: { width: 30, textAlign: 'center', color: '#fff', fontSize: 20, fontWeight: '900' },
  name: { flex: 1, color: '#fff', fontSize: 18, fontWeight: '800' },
  pct: { color: GOLD, fontSize: 19, fontWeight: '900' },
  dark: { color: '#14142A' },
  hook: { color: '#fff', fontSize: 18, fontWeight: '800', textAlign: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { color: '#fff', fontSize: 12, fontWeight: '900', letterSpacing: 4.5 },
});
