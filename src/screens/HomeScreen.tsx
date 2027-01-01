import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { CATEGORIES, getCategory } from '../data/categories';
import { theme } from '../theme';
import { Category } from '../types';
import { Screen } from '../components/ui';
import { Logo } from '../components/Logo';
import { Avatar } from '../components/Avatar';
import { S } from '../i18n/strings';
import { countNewResults } from '../utils/newResults';
import { PRIVACY_URL } from '../config';

function CategoryCard({
  item,
  index,
  onPress,
}: {
  item: Category;
  index: number;
  onPress: () => void;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(anim, {
      toValue: 1,
      delay: index * 70,
      useNativeDriver: true,
      tension: 70,
      friction: 10,
    }).start();
  }, [anim, index]);

  return (
    <Animated.View
      style={{
        opacity: anim,
        transform: [
          {
            translateY: anim.interpolate({
              inputRange: [0, 1],
              outputRange: [30, 0],
            }),
          },
        ],
      }}
    >
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.catCard,
          { transform: [{ scale: pressed ? 0.97 : 1 }] },
        ]}
      >
        <View style={[styles.catAccent, { backgroundColor: item.color }]} />
        <Avatar cat={item.id} size={52} />
        <View style={{ flex: 1 }}>
          <Text style={styles.catTitle}>{item.title}</Text>
          <Text style={styles.catSubtitle}>{item.subtitle}</Text>
        </View>
        <Text style={[styles.catArrow, { color: item.color }]}>›</Text>
      </Pressable>
    </Animated.View>
  );
}

/** Grup testi: tek linkle çok kişiye ulaşan yol, bu yüzden en üstte ve büyük. */
function GroupHero({ item, onPress }: { item: Category; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.hero, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <LinearGradient
        colors={[...theme.brand]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroInner}
      >
        <View style={styles.heroRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{S.heroTitle}</Text>
            <Text style={styles.heroSub}>{S.heroSub}</Text>
          </View>
          <Avatar cat={item.id} size={72} />
        </View>
        <Text style={styles.heroBtn}>{S.heroBtn}</Text>
      </LinearGradient>
    </Pressable>
  );
}

export function HomeScreen({
  onSelectCategory,
  onEnterCode,
  onMyTests,
}: {
  onSelectCategory: (cat: Category) => void;
  onEnterCode: () => void;
  onMyTests: () => void;
}) {
  const [fresh, setFresh] = useState(0);
  // 360'tan dar ekranda logo + "Testlerim" aynı satıra sığmıyor
  const small = useWindowDimensions().width < 360;
  useEffect(() => {
    let active = true;
    countNewResults().then((n) => active && setFresh(n));
    return () => {
      active = false;
    };
  }, []);

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <Logo size={small ? 38 : 52} gradient />
          <Text style={[styles.brand, small && { fontSize: 30 }]}>heartprint</Text>
          <View style={{ flex: 1 }} />
          <Pressable onPress={onMyTests} hitSlop={10} style={styles.myTestsBtn}>
            <Text style={styles.myTestsText}>{S.myTests}</Text>
          </Pressable>
        </View>
        <Text style={styles.tagline}>{S.homeTagline}</Text>
      </View>

      {fresh > 0 && (
        <Pressable
          onPress={onMyTests}
          style={({ pressed }) => [styles.freshCard, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Text style={styles.freshText}>{S.newResults(fresh)}</Text>
          <Text style={styles.freshText}>›</Text>
        </Pressable>
      )}

      <FlatList
        data={CATEGORIES.filter((c) => c.id !== 'grup')}
        ListHeaderComponent={
          <GroupHero
            item={getCategory('grup')}
            onPress={() => onSelectCategory(getCategory('grup'))}
          />
        }
        keyExtractor={(c) => c.id}
        showsVerticalScrollIndicator={false}
        renderItem={({ item, index }) => (
          <CategoryCard
            item={item}
            index={index}
            onPress={() => onSelectCategory(item)}
          />
        )}
      />

      <Pressable
        onPress={onEnterCode}
        style={({ pressed }) => [styles.codeButton, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Text style={styles.codeButtonText}>{S.gotCode}</Text>
      </Pressable>

      {/* Play politikası: gizlilik politikasına uygulama içinden de erişilebilmeli. */}
      <Pressable
        onPress={() => Linking.openURL(PRIVACY_URL)}
        hitSlop={8}
        style={({ pressed }) => [styles.privacyLink, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Text style={styles.privacyText}>{S.privacy}</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: theme.radius, overflow: 'hidden', marginBottom: 14 },
  heroInner: { padding: 18 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroTitle: { color: '#fff', fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  heroSub: { color: 'rgba(255,255,255,0.92)', fontSize: 14, lineHeight: 20, marginTop: 4 },
  heroBtn: {
    alignSelf: 'flex-start',
    marginTop: 14,
    backgroundColor: '#fff',
    color: theme.brand[2],
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 18,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '900',
  },
  freshCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: theme.success,
    borderRadius: theme.radius,
    paddingVertical: 14,
    paddingHorizontal: 18,
    marginBottom: 14,
  },
  freshText: {
    color: '#0F0F1A',
    fontSize: 16,
    fontWeight: '800',
    flexShrink: 1,
  },
  header: {
    marginBottom: 24,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brand: {
    color: theme.text,
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: -1.8,
  },
  tagline: {
    color: theme.textDim,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 10,
  },
  myTestsBtn: {
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  myTestsText: {
    color: theme.text,
    fontSize: 13,
    fontWeight: '700',
  },
  catCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: theme.radius,
    padding: 16,
    paddingLeft: 20,
    marginBottom: 12,
    gap: 14,
    overflow: 'hidden',
  },
  catAccent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
  },
  catEmoji: {
    fontSize: 32,
  },
  catTitle: {
    color: theme.text,
    fontSize: 17,
    fontWeight: '700',
  },
  catSubtitle: {
    color: theme.textDim,
    fontSize: 13,
    marginTop: 2,
  },
  catArrow: {
    fontSize: 28,
    fontWeight: '700',
  },
  codeButton: {
    marginTop: 8,
    borderRadius: theme.radius,
    borderWidth: 1.5,
    borderColor: theme.success,
    paddingVertical: 16,
    alignItems: 'center',
  },
  privacyLink: {
    marginTop: 10,
    alignItems: 'center',
  },
  privacyText: {
    color: theme.textDim,
    fontSize: 12,
    textDecorationLine: 'underline',
  },
  codeButtonText: {
    color: theme.success,
    fontSize: 15,
    fontWeight: '700',
  },
});
