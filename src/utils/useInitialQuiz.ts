import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import { decodeQuiz, extractCode } from './encoding';
import { getQuiz, hasSolved } from '../backend/quizzes';
import { track } from '../backend/analytics';
import { Quiz } from '../types';

// Backend kısa ID'si: sadece büyük harf + 2-9, 5-10 karakter (quizzes.ts ALPHABET)
const SHORT_ID = /^[A-HJ-NP-Z2-9]{5,10}$/;
// Bir URL test linki mi? (?q= / #q= / &q= içeriyorsa)
const HAS_CODE = /[?#&]q=/;

export interface InitialQuiz {
  quiz: Quiz;
  quizId: string | null; // backend ID (sonuç kaydı için); base64 legacy'de null
}

/**
 * Uygulama bir test linkiyle açıldıysa testi yükler ve karşılama ekranına götürür.
 * Kısa ID → Firestore'dan çeker (sonuç kaydı + bildirim için quizId taşınır).
 * Uzun base64 → çevrimdışı çözer (legacy/yedek).
 * notFound: bir test linkiyle gelindi ama test yüklenemedi (silinmiş/bozuk/ağ).
 */
export function useInitialQuiz(): {
  data: InitialQuiz | null;
  pending: boolean;
  notFound: boolean;
  alreadySolved: boolean;
} {
  const [data, setData] = useState<InitialQuiz | null>(null);
  // Yalnızca bir test linki yüklenirken true. Web'de adres ilk çizimden önce
  // bilinir, böylece ana ekran hiç görünmeden yükleme ekranı çıkar.
  const [pending, setPending] = useState(
    () => Platform.OS === 'web' && HAS_CODE.test(window.location.href)
  );
  const [notFound, setNotFound] = useState(false);
  const [alreadySolved, setAlreadySolved] = useState(false);

  useEffect(() => {
    let active = true;

    const tryLoad = async (url: string | null): Promise<void> => {
      if (!url) return;
      const code = extractCode(url);
      const looksLikeLink = HAS_CODE.test(url) || SHORT_ID.test(code);
      if (!code) return;

      if (SHORT_ID.test(code)) {
        try {
          // İkisi birlikte istenir: davet ekranı bir tur daha erken açılır
          const [quiz, solved] = await Promise.all([getQuiz(code), hasSolved(code)]);
          if (!active) return;
          if (quiz) {
            // Huninin en üstü: link gerçekten açıldı (bitirilmese de sayılır)
            track('link_acildi', { cat: quiz.cat });
            if (solved) {
              setNotFound(false);
              // Bu cihaz bu testi zaten çözmüş — "bulunamadı" değil, ayrı mesaj
              setAlreadySolved(true);
              return;
            }
            setNotFound(false);
            setAlreadySolved(false);
            setData({ quiz, quizId: code });
            return;
          }
          // Kısa ID ama backend'de yok → silinmiş/bozuk
          setNotFound(true);
          return;
        } catch {
          // Ağ hatası: base64 dener; o da olmazsa link'se notFound
        }
      }

      const decoded = decodeQuiz(code);
      if (!active) return;
      if (decoded) {
        setNotFound(false);
        setData({ quiz: decoded, quizId: null });
        return;
      }

      // Bir test linkiyle gelindi ama hiçbir şekilde çözülemedi
      if (looksLikeLink) setNotFound(true);
    };

    const open = async (url: string | null) => {
      if (url && HAS_CODE.test(url)) setPending(true);
      try {
        await tryLoad(url);
      } finally {
        if (active) setPending(false);
      }
    };

    Linking.getInitialURL()
      .then(open)
      .catch(() => {
        if (active) setPending(false);
      });

    // YALNIZCA NATIVE. expo-linking web'de 'url' olayını window 'message'
    // olayına bağlar: sayfaya gelen her postMessage (tarayıcı eklentisi,
    // gömülü tarayıcı, Firebase) aynı linki baştan yüklüyordu. Testi bitiren
    // kişi sonucunu görürken "zaten çözdün" ekranına atılıyordu ve
    // link_acildi sayısı şişiyordu (2026-11/12 verisi bu yüzden güvenilmez).
    const sub =
      Platform.OS === 'web'
        ? null
        : Linking.addEventListener('url', ({ url }) => {
            open(url).catch(() => {});
          });
    return () => {
      active = false;
      sub?.remove();
    };
  }, []);

  return { data, pending, notFound, alreadySolved };
}
