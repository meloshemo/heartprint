import AsyncStorage from '@react-native-async-storage/async-storage';
import { countResults, getMyQuizzes } from '../backend/quizzes';

// "Testini çözen var" rozeti. Push bildirimi izin, uygulama ve Cloud Function
// ister; web'de hiç yoktur. Rozet bunların hiçbirine bağlı değildir: kurucu
// geri döndüğünde yeni çözümleri ana ekranda görür.

const HAS_TESTS = 'hp_has_tests';
const SEEN = 'hp_seen_results_v1';
const MAX_CHECKED = 10; // en yeni 10 test yeter, sorgu sayısı sınırlı kalsın

type Seen = Record<string, number>;

async function loadSeen(): Promise<Seen> {
  try {
    return JSON.parse((await AsyncStorage.getItem(SEEN)) ?? '{}');
  } catch {
    return {};
  }
}

/** Bu cihazda test oluşturuldu; ana ekran artık yeni sonuç arayabilir. */
export function markHasTests(): void {
  AsyncStorage.setItem(HAS_TESTS, '1').catch(() => {});
}

/** Görülmemiş çözüm sayısı. Hiç test oluşturmamış kullanıcıda ağa çıkmaz. */
export async function countNewResults(): Promise<number> {
  try {
    if ((await AsyncStorage.getItem(HAS_TESTS)) !== '1') return 0;
    const quizzes = (await getMyQuizzes()).slice(0, MAX_CHECKED);
    const seen = await loadSeen();
    const counts = await Promise.all(quizzes.map((q) => countResults(q.id)));
    return quizzes.reduce(
      (sum, q, i) => sum + Math.max(0, counts[i] - (seen[q.id] ?? 0)),
      0
    );
  } catch {
    return 0;
  }
}

// Birden çok test satırı aynı anda yazabildiği için yazmalar sıraya girer.
let writing: Promise<void> = Promise.resolve();

/** Kurucu bu testin sayısını "Testlerim"de gördü. */
export function markSeen(quizId: string, count: number): void {
  writing = writing
    .then(async () => {
      const seen = await loadSeen();
      seen[quizId] = count;
      await AsyncStorage.setItem(SEEN, JSON.stringify(seen));
    })
    .catch(() => {});
}
