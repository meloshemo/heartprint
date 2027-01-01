import AsyncStorage from '@react-native-async-storage/async-storage';

// Kişi adını bir kez yazsın: test yaparken ve çözerken hazır gelsin.
// Yalnızca bu cihazda durur.
const KEY = 'hp_my_name';

export async function loadMyName(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(KEY)) ?? '';
  } catch {
    return '';
  }
}

export function saveMyName(name: string): void {
  const n = name.trim();
  if (n.length >= 2) AsyncStorage.setItem(KEY, n).catch(() => {});
}
