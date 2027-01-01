import React, { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HomeScreen } from './src/screens/HomeScreen';
import { CreateQuizScreen } from './src/screens/CreateQuizScreen';
import { ShareScreen } from './src/screens/ShareScreen';
import { EnterCodeScreen } from './src/screens/EnterCodeScreen';
import { PlayQuizScreen } from './src/screens/PlayQuizScreen';
import { ResultScreen } from './src/screens/ResultScreen';
import { MyTestsScreen } from './src/screens/MyTestsScreen';
import { LinkErrorScreen } from './src/screens/LinkErrorScreen';
import { Category, CategoryId, Quiz } from './src/types';
import { getCategory } from './src/data/categories';
import { runBackGuard } from './src/utils/backGuard';
import { useInitialQuiz } from './src/utils/useInitialQuiz';
import { useNotificationNav } from './src/utils/useNotificationNav';
import { SmartBanner } from './src/components/SmartBanner';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { Screen } from './src/components/ui';
import { S } from './src/i18n/strings';
import { theme } from './src/theme';
import { initAds, maybeShowInterstitial } from './src/ads/ads';

// Çözen kişi aynı ilişki türünde karşılık verebilir mi? Anne/baba testini çözen
// kişi ebeveyndir, anonimde ilişki belli değil: onlar ana ekrandan seçer.
const LOOP_CATS: CategoryId[] = ['sevgili', 'bff', 'kardes', 'eski', 'grup'];

type Route =
  | { name: 'home' }
  | { name: 'create'; category: Category }
  | { name: 'share'; quiz: Quiz }
  | { name: 'enterCode' }
  | {
      name: 'play';
      quiz: Quiz;
      quizId: string | null;
      invited?: boolean;
      /** Kurucu kendi telefonunda oynatıyor → cihaz başına tek çözüm kuralı
          uygulanmaz (telefonu birden çok arkadaşa uzatabilsin). */
      samePhone?: boolean;
    }
  | {
      name: 'result';
      quiz: Quiz;
      correctCount: number;
      quizId: string | null;
      guesserName: string | null;
      guesses: number[];
      samePhone?: boolean;
    }
  | { name: 'myTests'; focusQuizId?: string }
  | { name: 'linkError'; reason: 'notFound' | 'alreadySolved' };

export default function App() {
  const [route, setRoute] = useState<Route>({ name: 'home' });
  const { data: invited, pending, notFound, alreadySolved } = useInitialQuiz();

  // Linkin sonucu geldi ama yönlendirme henüz çizilmedi: o tek karede de
  // ana ekran yerine yükleme ekranı kalsın.
  const [linkRouted, setLinkRouted] = useState(false);
  const opening =
    pending || (!linkRouted && (!!invited || notFound || alreadySolved));

  // Reklam SDK'sını başta hazırla (web'de no-op)
  useEffect(() => {
    initAds();
  }, []);

  // Bir test linkiyle açıldıysa doğrudan teste başlat
  useEffect(() => {
    if (invited) {
      setLinkRouted(true);
      setRoute({
        name: 'play',
        quiz: invited.quiz,
        quizId: invited.quizId,
        invited: true,
      });
    }
  }, [invited]);

  // Link vardı ama test yüklenemedi → dostça hata ekranı
  useEffect(() => {
    if (!notFound) return;
    setLinkRouted(true);
    setRoute({ name: 'linkError', reason: 'notFound' });
  }, [notFound]);

  // Bu cihaz testi zaten çözmüş → ayrı mesaj (bulunamadı değil)
  useEffect(() => {
    if (!alreadySolved) return;
    setLinkRouted(true);
    setRoute({ name: 'linkError', reason: 'alreadySolved' });
  }, [alreadySolved]);

  // Bildirime dokunulunca "Testlerim" ekranını ilgili teste odaklı aç
  useNotificationNav((quizId) => {
    setRoute({ name: 'myTests', focusQuizId: quizId });
  });

  // Donanım geri tuşu: ana ekran değilse uygulamadan çıkmak yerine ana ekrana dön
  useEffect(() => {
    const onBack = () => {
      if (runBackGuard()) return true;
      if (route.name !== 'home') {
        setRoute({ name: 'home' });
        return true; // geri tuşunu biz ele aldık
      }
      return false; // ana ekranda: varsayılan (uygulamadan çık)
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => sub.remove();
  }, [route.name]);

  return (
    <SafeAreaProvider>
    <ErrorBoundary>
    <View style={{ flex: 1 }}>
      <StatusBar style="light" />
      {/* "Uygulamada aç" çubuğu test OYNANIRKEN gizlenir (2026-12-31).
          Linke tıklayan yabancının gördüğü ilk ekranda, henüz hiçbir değer
          almadan önüne mağazaya çıkan bir düğme koymak huniden kaçış
          yaratıyordu. Banner artık değeri gördükten sonraki ekranlarda
          (ana ekran, sonuç, testlerim) çıkıyor. */}
      {route.name !== 'play' && !opening && <SmartBanner />}
      {/* Linkle gelen kişi test yüklenirken alakasız ana ekranı görmesin */}
      {route.name === 'home' && opening && (
        <Screen>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
            <ActivityIndicator size="large" color={theme.accent} />
            <Text style={{ color: theme.textDim, fontSize: 16 }}>{S.openingTest}</Text>
          </View>
        </Screen>
      )}
      {route.name === 'home' && !opening && (
        <HomeScreen
          onSelectCategory={(category) => setRoute({ name: 'create', category })}
          onEnterCode={() => setRoute({ name: 'enterCode' })}
          onMyTests={() => setRoute({ name: 'myTests' })}
        />
      )}
      {route.name === 'create' && (
        <CreateQuizScreen
          category={route.category}
          onDone={(quiz) => setRoute({ name: 'share', quiz })}
          onBack={() => setRoute({ name: 'home' })}
        />
      )}
      {route.name === 'share' && (
        <ShareScreen
          quiz={route.quiz}
          onPlaySamePhone={(quizId) =>
            // Aynı telefonda da link gelmiş gibi: karşılama + isim ekranı göster
            setRoute({
              name: 'play',
              quiz: route.quiz,
              quizId,
              invited: true,
              samePhone: true,
            })
          }
          onBack={() => setRoute({ name: 'home' })}
        />
      )}
      {route.name === 'enterCode' && (
        <EnterCodeScreen
          onQuizLoaded={(quiz, quizId) =>
            setRoute({ name: 'play', quiz, quizId, invited: true })
          }
          onBack={() => setRoute({ name: 'home' })}
        />
      )}
      {route.name === 'play' && (
        <PlayQuizScreen
          quiz={route.quiz}
          invited={route.invited}
          samePhone={route.samePhone}
          onDone={async (correctCount, guesserName, guesses) => {
            const q = route.quiz;
            const qid = route.quizId;
            const sp = route.samePhone;
            // Sonucu göstermeden önce geçiş reklamı (ilk oyun hariç, web'de no-op)
            await maybeShowInterstitial();
            setRoute({
              name: 'result',
              quiz: q,
              correctCount,
              quizId: qid,
              guesserName,
              guesses,
              samePhone: sp,
            });
          }}
          onBack={() => setRoute({ name: 'home' })}
        />
      )}
      {route.name === 'result' && (
        <ResultScreen
          quiz={route.quiz}
          correctCount={route.correctCount}
          quizId={route.quizId}
          guesserName={route.guesserName}
          guesses={route.guesses}
          samePhone={route.samePhone}
          onRestart={() => setRoute({ name: 'home' })}
          onLoop={() =>
            setRoute(
              LOOP_CATS.includes(route.quiz.cat) && !route.samePhone
                ? { name: 'create', category: getCategory(route.quiz.cat) }
                : { name: 'home' }
            )
          }
        />
      )}
      {route.name === 'myTests' && (
        <MyTestsScreen
          focusQuizId={route.focusQuizId}
          onBack={() => setRoute({ name: 'home' })}
        />
      )}
      {route.name === 'linkError' && (
        <LinkErrorScreen
          reason={route.reason}
          onHome={() => setRoute({ name: 'home' })}
        />
      )}
    </View>
    </ErrorBoundary>
    </SafeAreaProvider>
  );
}
