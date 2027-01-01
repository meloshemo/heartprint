import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getCategory } from '../data/categories';
import { hasBoard, countResults, deleteQuiz, getMyQuizzes, listenResults, MyQuiz, QuizResult } from '../backend/quizzes';
import { quizItems, guessText } from '../data/questions';
import { showRewarded } from '../ads/ads';
import { markHasTests, markSeen } from '../utils/newResults';
import { theme } from '../theme';
import { BackLink, BigButton, Card, FadeIn, Screen, Subtitle, Title } from '../components/ui';
import { Avatar } from '../components/Avatar';
import { S } from '../i18n/strings';
import * as Clipboard from 'expo-clipboard';
import ViewShot, { ViewShotRef } from 'react-native-view-shot';
import { BrandIcon } from '../components/BrandIcon';
import { BoardCard } from '../components/BoardCard';
import { medal, pct, rankOf } from '../components/BoardList';
import { track } from '../backend/analytics';
import { quizLink } from '../config';
import { inviteMessage } from '../utils/invite';
import { shareImage, shareTextWhatsApp } from '../utils/share';

/** Bir çözümün yanlışları — ödüllü reklamdan sonra açılır. */
function Mismatches({
  quiz,
  result,
}: {
  quiz: MyQuiz;
  result: QuizResult;
}) {
  const isAnon = quiz.cat === 'anonim';
  const rows: { text: string; correct: string; guessed: string }[] = [];
  for (const { question: q, answer: c, index } of quizItems(quiz)) {
    const g = result.guesses[index];
    if (g === undefined || g < 0 || g === c) continue;
    rows.push({
      text: guessText(q.textGuess, quiz.name, isAnon),
      correct: q.options[c],
      guessed: q.options[g],
    });
  }
  if (!rows.length) {
    return <Text style={styles.empty}>{S.noMismatches}</Text>;
  }
  return (
    <View style={styles.mismatchBox}>
      {rows.map((w, i) => (
        <View key={i} style={[styles.mismatchItem, i === 0 && { borderTopWidth: 0 }]}>
          <Text style={styles.mismatchQ}>{w.text}</Text>
          <Text style={styles.mismatchCorrect}>{S.correctLabel}{w.correct}</Text>
          <Text style={styles.mismatchGuess}>{S.guessedLabel}{w.guessed}</Text>
        </View>
      ))}
    </View>
  );
}

/** Çözen sayısı: sunucudan sayılır, sayılamazsa kayıtlı sayaca düşer. */
function SolvedCount({ quiz }: { quiz: MyQuiz }) {
  const [count, setCount] = useState(quiz.playCount);
  useEffect(() => {
    let active = true;
    countResults(quiz.id)
      .then((n) => {
        if (!active) return;
        setCount(n);
        markSeen(quiz.id, n);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [quiz.id]);
  return <Text style={styles.quizMeta}>{S.solvedCount(count)}</Text>;
}

/** Linki tekrar gönder: çözülmeyen testin kurtulma yolu (eskiden hiç yoktu). */
function ResendRow({ quiz }: { quiz: MyQuiz }) {
  const [copied, setCopied] = useState(false);
  const link = quizLink(quiz.id);
  return (
    <View style={styles.resendRow}>
      <Pressable
        onPress={() => {
          track('test_paylasildi', { cat: quiz.cat, via: 'tekrar_whatsapp' });
          shareTextWhatsApp(inviteMessage(quiz.cat, quiz.name, link));
        }}
        style={({ pressed }) => [styles.resendWa, { opacity: pressed ? 0.8 : 1 }]}
      >
        <BrandIcon brand="whatsapp" size={20} color="#06280F" />
        <Text style={styles.resendWaText}>{S.resend}</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          Clipboard.setStringAsync(link);
          track('test_paylasildi', { cat: quiz.cat, via: 'tekrar_kopya' });
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
        style={({ pressed }) => [styles.resendCopy, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Text style={styles.resendCopyText}>{copied ? S.copied : S.copyLink}</Text>
      </Pressable>
    </View>
  );
}

/** Story'lik sıralama kartı + paylaş düğmesi. */
function BoardShare({ quiz, rows }: { quiz: MyQuiz; rows: { name: string; percent: number }[] }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<ViewShotRef>(null);
  const share = async () => {
    setBusy(true);
    try {
      track('test_paylasildi', { cat: quiz.cat, via: 'siralama' });
      const msg = S.boardShareMsg(quiz.name, quizLink(quiz.id));
      const uri = await ref.current?.capture?.();
      if (uri) await shareImage(uri, msg);
      else await shareTextWhatsApp(msg);
    } catch (e) {
      console.log('Sıralama paylaşılamadı:', e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 10, marginTop: 10 }}>
      <Pressable
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.revealBtn, { marginTop: 0, opacity: pressed ? 0.6 : 1 }]}
      >
        <Text style={styles.revealText}>{open ? S.boardHide : S.boardShow}</Text>
      </Pressable>
      {open && (
        <>
          <View style={styles.boardPreview}>
            <ViewShot
              ref={ref}
              options={{ format: 'png', quality: 1, width: 1080, height: 1920 }}
              style={{ width: '100%' }}
            >
              <BoardCard cat={quiz.cat} name={quiz.name} rows={rows} />
            </ViewShot>
          </View>
          <BigButton
            label={busy ? S.preparing : S.boardShare}
            gradient
            disabled={busy}
            onPress={share}
          />
        </>
      )}
    </View>
  );
}

function ResultsList({ quiz, isAnon }: { quiz: MyQuiz; isAnon: boolean }) {
  const [results, setResults] = useState<QuizResult[] | null>(null);
  // Hangi sonucun yanlışları açıldı (ödüllü reklam izlendi)
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = listenResults(quiz.id, setResults);
    return unsub;
  }, [quiz.id]);

  const reveal = async (id: string) => {
    setLoadingId(id);
    try {
      const earned = await showRewarded();
      if (earned) setRevealed((m) => ({ ...m, [id]: true }));
    } finally {
      setLoadingId(null);
    }
  };

  if (results === null) {
    return <ActivityIndicator color={theme.accent} style={{ marginVertical: 16 }} />;
  }
  if (results.length === 0) {
    return (
      <Text style={styles.empty}>{S.noneSolved}</Text>
    );
  }
  // Sıralamalı testlerde en iyi bilen üstte; diğerlerinde en yeni üstte.
  const ranked = hasBoard(quiz.cat) && results.length > 1;
  const list = ranked ? [...results].sort((a, b) => b.percent - a.percent) : results;
  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      {list.map((r, i) => {
        const name = isAnon ? S.mysteryOne : r.guesserName || S.someone;
        const color =
          r.percent >= 70 ? theme.success : r.percent >= 45 ? '#FFB703' : theme.accent;
        const wrongCount = Math.max(r.total - r.correct, 0);
        // Eski sonuçlarda guesses yok → yanlışlar gösterilemez
        const canReveal = wrongCount > 0 && r.guesses.length > 0;
        const isOpen = revealed[r.id];
        return (
          <View key={r.id}>
            <View style={styles.resultRow}>
              {ranked && <Text style={styles.medal}>{medal(rankOf(list, i))}</Text>}
              <Text style={styles.resultName}>{name}</Text>
              <Text style={styles.resultScore}>
                {r.correct}/{r.total}
              </Text>
              <Text style={[styles.resultPct, { color }]}>{pct(r.percent)}</Text>
            </View>
            {canReveal && !isOpen && (
              <Pressable
                onPress={() => reveal(r.id)}
                disabled={loadingId === r.id}
                style={({ pressed }) => [
                  styles.revealBtn,
                  { opacity: pressed || loadingId === r.id ? 0.6 : 1 },
                ]}
              >
                <Text style={styles.revealText}>
                  {loadingId === r.id ? S.adLoading : S.revealWrong(wrongCount)}
                </Text>
              </Pressable>
            )}
            {isOpen && <Mismatches quiz={quiz} result={r} />}
          </View>
        );
      })}
      {ranked && (
        <BoardShare
          quiz={quiz}
          rows={list.map((r) => ({ name: r.guesserName || S.someone, percent: r.percent }))}
        />
      )}
      {results.length >= 50 && (
        <Text style={styles.empty}>{S.showingLast50}</Text>
      )}
    </View>
  );
}

export function MyTestsScreen({
  focusQuizId,
  onBack,
}: {
  focusQuizId?: string;
  onBack: () => void;
}) {
  const [quizzes, setQuizzes] = useState<MyQuiz[] | null>(null);
  const [openId, setOpenId] = useState<string | undefined>(focusQuizId);
  const [error, setError] = useState(false);

  const removeQuiz = (id: string) => {
    deleteQuiz(id)
      .then(() =>
        setQuizzes((list) => (list ? list.filter((q) => q.id !== id) : list))
      )
      .catch(() => {
        if (Platform.OS === 'web') window.alert(S.deleteFailed);
        else Alert.alert('!', S.deleteFailed);
      });
  };

  // Silmeden önce onay — web'de window.confirm, native'de Alert.
  const confirmDelete = (id: string) => {
    if (Platform.OS === 'web') {
      if (window.confirm(S.deleteConfirm)) removeQuiz(id);
      return;
    }
    Alert.alert(S.deleteTitle, S.deleteConfirm, [
      { text: S.deleteCancel, style: 'cancel' },
      { text: S.deleteDo, style: 'destructive', onPress: () => removeQuiz(id) },
    ]);
  };

  useEffect(() => {
    let active = true;
    getMyQuizzes()
      .then((list) => {
        if (!active) return;
        setQuizzes(list);
        // Rozetten önce test oluşturmuş kullanıcılar da rozeti alsın
        if (list.length) markHasTests();
      })
      .catch(() => active && setError(true));
    return () => {
      active = false;
    };
  }, []);

  return (
    <Screen>
      <BackLink onPress={onBack} />
      <FadeIn>
        <Title>{S.myTestsTitle}</Title>
        <Subtitle>{S.myTestsSub}</Subtitle>
      </FadeIn>

      {quizzes === null && !error && (
        <ActivityIndicator color={theme.accent} style={{ marginTop: 32 }} />
      )}

      {error && (
        <Text style={styles.empty}>{S.loadFailed}</Text>
      )}

      {quizzes && quizzes.length === 0 && (
        <Text style={styles.empty}>{S.noTests}</Text>
      )}

      {quizzes && quizzes.length > 0 && (
        <FlatList
          data={quizzes}
          keyExtractor={(q) => q.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: 8, gap: 12 }}
          renderItem={({ item }) => {
            const cat = getCategory(item.cat);
            const open = openId === item.id;
            return (
              <Card style={{ borderColor: open ? cat.color : theme.cardBorder }}>
                <Pressable
                  onPress={() => setOpenId(open ? undefined : item.id)}
                  style={styles.quizHead}
                >
                  <Avatar cat={item.cat} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.quizTitle}>{cat.title}</Text>
                    <SolvedCount quiz={item} />
                  </View>
                  <Text style={[styles.chevron, { color: cat.color }]}>
                    {open ? '▾' : '›'}
                  </Text>
                </Pressable>
                {open && (
                  <>
                    <ResultsList quiz={item} isAnon={item.cat === 'anonim'} />
                    <ResendRow quiz={item} />
                    <Pressable
                      onPress={() => confirmDelete(item.id)}
                      style={({ pressed }) => [
                        styles.deleteBtn,
                        { opacity: pressed ? 0.6 : 1 },
                      ]}
                    >
                      <Text style={styles.deleteText}>{S.deleteTest}</Text>
                    </Pressable>
                  </>
                )}
              </Card>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  medal: { width: 26, textAlign: 'center', color: theme.textDim, fontSize: 16, fontWeight: '800' },
  boardPreview: {
    width: '100%',
    maxWidth: 320,
    alignSelf: 'center',
    borderRadius: 22,
    overflow: 'hidden',
  },
  resendRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  resendWa: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#25D366',
    borderRadius: 14,
    paddingVertical: 12,
  },
  resendWaText: { color: '#06280F', fontSize: 14, fontWeight: '900' },
  resendCopy: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 14,
    paddingVertical: 12,
  },
  resendCopyText: { color: theme.text, fontSize: 14, fontWeight: '700' },
  empty: {
    color: theme.textDim,
    fontSize: 15,
    textAlign: 'center',
    marginTop: 32,
    lineHeight: 22,
  },
  quizHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  quizEmoji: {
    fontSize: 28,
  },
  quizTitle: {
    color: theme.text,
    fontSize: 17,
    fontWeight: '700',
  },
  quizMeta: {
    color: theme.textDim,
    fontSize: 13,
    marginTop: 2,
  },
  chevron: {
    fontSize: 24,
    fontWeight: '700',
  },
  deleteBtn: {
    marginTop: 12,
    alignSelf: 'flex-start',
    paddingVertical: 6,
  },
  deleteText: {
    color: theme.textDim,
    fontSize: 13,
    fontWeight: '700',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.bg,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  resultName: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  resultScore: {
    color: theme.textDim,
    fontSize: 14,
  },
  resultPct: {
    fontSize: 16,
    fontWeight: '800',
    width: 56,
    textAlign: 'right',
  },
  revealBtn: {
    marginTop: 6,
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  revealText: {
    color: theme.accent,
    fontSize: 13,
    fontWeight: '700',
  },
  mismatchBox: {
    marginTop: 6,
    backgroundColor: theme.bg,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  mismatchItem: {
    borderTopWidth: 1,
    borderTopColor: theme.cardBorder,
    paddingVertical: 10,
    gap: 3,
  },
  mismatchQ: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '700',
  },
  mismatchCorrect: { color: theme.success, fontSize: 13 },
  mismatchGuess: { color: theme.accent, fontSize: 13 },
});
