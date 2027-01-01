import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { pickQuestions, swapQuestion } from '../data/questions';
import { theme } from '../theme';
import { Category, Quiz } from '../types';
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
import { Avatar } from '../components/Avatar';
import { Options } from '../components/Options';
import { useBackGuard } from '../utils/backGuard';
import { loadMyName, saveMyName } from '../utils/myName';
import { S } from '../i18n/strings';

export function CreateQuizScreen({
  category,
  onDone,
  onBack,
}: {
  category: Category;
  onDone: (quiz: Quiz) => void;
  onBack: () => void;
}) {
  const [name, setName] = useState('');
  const [step, setStep] = useState(-1); // -1: isim ekranı, 0..n-1: sorular
  const [answers, setAnswers] = useState<number[]>([]);
  // Bu test için rastgele 12 soru — bir kez seçilir, sabit kalır
  const [questions, setQuestions] = useState(() => pickQuestions(category.id, 12));

  // Adını daha önce yazdıysa hazır gelsin
  useEffect(() => {
    loadMyName().then((n) => n && setName((cur) => cur || n));
  }, []);

  const goBack = () => {
    if (step === -1) onBack();
    else if (step === 0) {
      setStep(-1);
      setAnswers([]);
    } else {
      setStep(step - 1);
      setAnswers(answers.slice(0, -1));
    }
  };
  useBackGuard(() => {
    if (step === -1) return false;
    goBack();
    return true;
  });

  if (step === -1) {
    return (
      <Screen>
        <BackLink onPress={onBack} />
        <FadeIn>
          <View style={styles.catBadgeRow}>
            <Avatar cat={category.id} size={40} />
            <Text style={styles.catBadge}>{category.title}</Text>
          </View>
          <Title>{S.createNameTitle}</Title>
          <Subtitle>{S.createNameSub}</Subtitle>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={S.yourName}
              placeholderTextColor={theme.textDim}
              style={styles.input}
              maxLength={20}
            />
            <BigButton
              label={S.toQuestions}
              gradient
              disabled={name.trim().length < 2}
              onPress={() => setStep(0)}
            />
          </KeyboardAvoidingView>
        </FadeIn>
      </Screen>
    );
  }

  const question = questions[step];

  const pick = (index: number) => {
    const next = [...answers, index];
    if (step + 1 < questions.length) {
      setAnswers(next);
      setStep(step + 1);
    } else {
      saveMyName(name);
      onDone({
        v: 1,
        cat: category.id,
        name: name.trim(),
        answers: next,
        q: questions.map((q) => q.id),
      });
    }
  };

  return (
    <Screen>
      <BackLink onPress={goBack} />
      <ProgressBar step={step} total={questions.length} color={category.color} />
      <ScrollBody key={step}>
      <FadeIn slideFrom={40}>
        <Text style={[styles.progress, { color: category.color }]}>
          {S.progress(step + 1, questions.length)}
        </Text>
        <Title>{question.text}</Title>
        <Subtitle>{S.createHint}</Subtitle>
        <Options
          key={question.id}
          options={question.options}
          color={category.color}
          onPick={pick}
        />
        <Pressable
          onPress={() =>
            setQuestions((list) =>
              list.map((q, i) => (i === step ? swapQuestion(category.id, list) : q))
            )
          }
          hitSlop={8}
          style={({ pressed }) => [styles.swap, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={styles.swapText}>{S.swapQuestion}</Text>
        </Pressable>
      </FadeIn>
      </ScrollBody>
    </Screen>
  );
}

const styles = StyleSheet.create({
  catBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  catBadge: {
    color: theme.text,
    fontSize: 17,
    fontWeight: '800',
  },
  input: {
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
  swap: { alignSelf: 'center', paddingVertical: 18 },
  swapText: { color: theme.textDim, fontSize: 14, fontWeight: '700' },
});
