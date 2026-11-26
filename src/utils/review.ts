import { Platform } from 'react-native';
import * as StoreReview from 'expo-store-review';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { track } from '../backend/analytics';

// Uygulama içi değerlendirme (Google Play In-App Review).
// Sadece "mutlu an"da sorulur: iyi bir sonuç görüldükten sonra.
// Kurallar: en az 2 mutlu an birikmeli, iki istek arası 60 gün,
// toplamda en fazla 3 kez. Google zaten kendi kotasını uygular;
// pencere çıkmasa bile hata değildir, kullanıcı akışı hiç bozulmaz.

const KEY = 'hp_review_v1';
const MIN_HAPPY = 2;
const GAP_MS = 60 * 24 * 60 * 60 * 1000;
const MAX_ASKS = 3;

type State = { happy: number; asks: number; last: number };

async function load(): Promise<State> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) return { happy: 0, asks: 0, last: 0, ...JSON.parse(raw) };
  } catch {}
  return { happy: 0, asks: 0, last: 0 };
}

async function save(s: State) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

/** Mutlu bir an yaşandığında çağır; uygunsa değerlendirme penceresini açar. */
export async function noteHappyMoment(source: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const s = await load();
    s.happy += 1;
    const now = Date.now();
    const eligible =
      s.happy >= MIN_HAPPY && s.asks < MAX_ASKS && now - s.last > GAP_MS;
    if (!eligible || !(await StoreReview.isAvailableAsync())) {
      await save(s);
      return;
    }
    s.asks += 1;
    s.last = now;
    await save(s);
    track('degerlendirme_istendi', { source, n: s.asks });
    await StoreReview.requestReview();
  } catch (e) {
    console.log('Değerlendirme açılamadı:', e);
  }
}
