import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { quizItems, guessText } from '../data/questions';
import { getCategory } from '../data/categories';
import { track } from '../backend/analytics';
import { theme } from '../theme';
import { Quiz } from '../types';
import {
  BackLink,
  BigButton,
  FadeIn,
  ProgressBar,
  Screen,
  ScrollBody,
  Subtitle,
  Title,
} from '../components/ui';
import { Logo } from '../components/Logo';
import { Avatar } from '../components/Avatar';
import { S } from '../i18n/strings';
import { warmAds } from '../ads/ads';
import { Options } from '../components/Options';
import { hasBoard } from '../backend/quizzes';
import { confirmLeave, useBackGuard } from '../utils/backGuard';
import { loadMyName, saveMyName } from '../utils/myName';

export function PlayQuizScreen({
  quiz,
  invited = false,
  samePhone = false,
  onDone,
  onBack,
}: {
  quiz: Quiz;
  invited?: boolean;
  samePhone?: boolean;
  onDone: (
    correctCount: number,
    guesserName: string | null,
    guesses: number[]
  ) => void;
  onBack: () => void;
}) {
  // Link ile gelindiyse önce karşılama ekranı göster
  const [started, setStarted] = useState(!invited);
  const [guesserName, setGuesserName] = useState('');
  const [step, setStep] = useState(0);
  const [correct, setCorrect] = useState(0);
  // Testin soru sayısı kadar; -1 = bu sürümde gösterilemeyen soru.
  const [guesses, setGuesses] = useState<number[]>(() => quiz.answers.map(() => -1));
  // Test başlarken reklamı hazırla: kullanıcı 12 soruyu cevaplarken yükleme
  // arka planda biter, test bitince reklam anında açılır. Üst üste test
  // yapıldığında reklamın atlanmasını bu önler.
  useEffect(() => {
    warmAds();
  }, []);
  const category = getCategory(quiz.cat);
  const items = useMemo(() => quizItems(quiz), [quiz]);
  const total = items.length;
  const question = items[step]?.question;
  const isAnon = quiz.cat === 'anonim';
  const who = isAnon ? S.mysteryOne : quiz.name;
  // İSİM SONDA SORULUR: girişte zorunluyken linke tıklayanın gördüğü ilk şey
  // kapalı bir düğme ve boş bir formdu. Sonda ise sonucu bekliyor; kurucu da
  // "kim çözdü"yü görmeye devam ediyor. Yazmak istemeyen yine de geçebilir.
  const [finished, setFinished] = useState<{
    correct: number;
    guesses: number[];
  } | null>(null);

  // Kendi telefonuysa adı hazır gelsin; kurucunun telefonunda gelmesin.
  useEffect(() => {
    if (!samePhone) loadMyName().then((n) => n && setGuesserName((cur) => cur || n));
  }, [samePhone]);

  const leave = () => {
    if (step > 0 || finished) confirmLeave(onBack);
    else onBack();
  };
  useBackGuard(() => {
    leave();
    return true;
  });
  const nameOk = guesserName.trim().length >= 2;

  if (finished) {
    const finish = (name: string | null) => {
      if (name && !samePhone) saveMyName(name);
      onDone(finished.correct, name, finished.guesses);
    };
    return (
      <Screen>
        <FadeIn>
          <View style={styles.introIcon}>
            <Avatar cat={quiz.cat} size={92} />
          </View>
          <Title>{S.finishTitle}</Title>
          <Subtitle>{isAnon
              ? S.finishSubAnon
              : hasBoard(quiz.cat)
                ? S.finishSubBoard(who)
                : S.finishSub(who)}</Subtitle>
          <TextInput
            value={guesserName}
            onChangeText={setGuesserName}
            placeholder={S.guesserNamePlaceholder}
            placeholderTextColor={theme.textDim}
            style={styles.nameInput}
            maxLength={20}
          />
          <BigButton
            label={S.seeResult}
            gradient
            disabled={!nameOk}
            onPress={() => finish(guesserName.trim())}
          />
          <Pressable onPress={() => finish(null)} hitSlop={8} style={styles.skip}>
            <Text style={styles.skipText}>{S.seeResultNoName}</Text>
          </Pressable>
        </FadeIn>
      </Screen>
    );
  }

  if (!started) {
    return (
      <Screen>
        <FadeIn>
          <View style={styles.introTop}>
            <Logo size={64} gradient />
            <Text style={styles.introBrand}>heartprint</Text>
          </View>
          <View style={styles.introIcon}>
            <Avatar cat={quiz.cat} size={92} />
          </View>
          <Title>
            {isAnon ? S.playIntroAnonTitle : S.playIntroTitle(who)}
          </Title>
          <Subtitle>
            {isAnon ? S.playIntroAnonSub(total) : S.playIntroSub(total)}
          </Subtitle>
          <BigButton
            label={S.startQuiz}
            gradient
            onPress={() => {
              // Huninin kritik adımı: linke tıklayanların kaçı gerçekten
              // başlıyor? Bu olay olmadan bitirme oranı hesaplanamaz.
              track('test_baslatildi', { cat: quiz.cat });
              setStarted(true);
            }}
          />
        </FadeIn>
      </Screen>
    );
  }

  const pick = (index: number) => {
    const { answer, index: slot } = items[step];
    const isCorrect = index === answer;
    const nextCorrect = correct + (isCorrect ? 1 : 0);
    const nextGuesses = guesses.map((g, i) => (i === slot ? index : g));
    if (step + 1 < total) {
      setCorrect(nextCorrect);
      setGuesses(nextGuesses);
      setStep(step + 1);
    } else {
      // Yalnızca davetle gelenden ad istenir; diğer akışta ad kaydı yok.
      if (invited) setFinished({ correct: nextCorrect, guesses: nextGuesses });
      else onDone(nextCorrect, null, nextGuesses);
    }
  };

  return (
    <Screen>
      <BackLink onPress={leave} />
      <ProgressBar step={step} total={total} color={category.color} />
      <ScrollBody key={step}>
      <FadeIn slideFrom={40}>
        <Text style={[styles.progress, { color: category.color }]}>
          {S.progress(step + 1, total)}
        </Text>
        <Title>{guessText(question.textGuess, quiz.name, isAnon)}</Title>
        <Subtitle>{S.playHint}</Subtitle>
        <Options options={question.options} color={category.color} onPick={pick} />
      </FadeIn>
      </ScrollBody>
    </Screen>
  );
}

const styles = StyleSheet.create({
  skip: { alignItems: 'center', paddingVertical: 18 },
  skipText: { color: theme.textDim, fontSize: 15, fontWeight: '600' },
  introTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 40,
  },
  introBrand: {
    color: theme.text,
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  introIcon: {
    marginBottom: 16,
  },
  nameInput: {
    backgroundColor: theme.card,
    borderColor: theme.cardBorder,
    borderWidth: 1,
    borderRadius: theme.radius,
    color: theme.text,
    fontSize: 18,
    paddingHorizontal: 18,
    paddingVertical: 16,
    marginBottom: 16,
  },
  progress: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 8,
  },
});
