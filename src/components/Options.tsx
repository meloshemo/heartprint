import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';

/**
 * Dört şık. Seçilen şık kısa süre renklenir, sonra ilerlenir. İlk dokunuştan
 * sonra kilitlenir: hızlı çift dokunuş eskiden sıradaki soruyu da okunmadan
 * cevaplıyordu. Her soruda yeniden kurulmalı (key={step}).
 */
export function Options({
  options,
  color,
  onPick,
}: {
  options: readonly string[];
  color: string;
  onPick: (index: number) => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const locked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const press = (i: number) => {
    if (locked.current) return;
    locked.current = true;
    setPicked(i);
    timer.current = setTimeout(() => onPick(i), 180);
  };

  return (
    <View style={{ gap: 12 }}>
      {options.map((opt, i) => {
        const on = picked === i;
        return (
          <Pressable
            key={i}
            accessibilityRole="button"
            onPress={() => press(i)}
            style={({ pressed }) => [
              styles.option,
              {
                borderColor: on || pressed ? color : theme.cardBorder,
                backgroundColor: on ? color : theme.card,
                transform: [{ scale: on || pressed ? 0.97 : 1 }],
              },
            ]}
          >
            <Text style={[styles.text, on && styles.textOn]}>{opt}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  option: {
    borderWidth: 1.5,
    borderRadius: theme.radius,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  text: { color: theme.text, fontSize: 16, fontWeight: '600' },
  textOn: { color: '#14142A', fontWeight: '800' },
});
