import { useEffect, useRef } from 'react';
import { Alert, Platform } from 'react-native';
import { S } from '../i18n/strings';

// Donanım geri tuşu App.tsx'te dinlenir ve ana ekrana döner. Yarım kalan bir
// test varken bu, bütün cevapları siliyordu. Ekran kendi davranışını buraya
// yazar; true dönerse App karışmaz.
let current: (() => boolean) | null = null;

export function runBackGuard(): boolean {
  return current ? current() : false;
}

export function useBackGuard(fn: () => boolean): void {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const mine = () => ref.current();
    current = mine;
    return () => {
      if (current === mine) current = null;
    };
  }, []);
}

/** Cevaplar silinmeden önce sorar. */
export function confirmLeave(onLeave: () => void): void {
  if (Platform.OS === 'web') {
    if (window.confirm(S.leaveSub)) onLeave();
    return;
  }
  Alert.alert(S.leaveTitle, S.leaveSub, [
    { text: S.leaveStay, style: 'cancel' },
    { text: S.leaveGo, style: 'destructive', onPress: onLeave },
  ]);
}
