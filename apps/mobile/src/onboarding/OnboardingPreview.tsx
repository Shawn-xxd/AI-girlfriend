import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useStore } from 'zustand';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DiscoverIcon } from '../discover/Icons';
import { OnboardingScreen } from './OnboardingScreen';
import { createOnboardingPreviewStore } from './store-core';

/** Reuses the actual onboarding UI with a temporary, non-persisted state machine. */
export function OnboardingPreview() {
  const [store] = useState(createOnboardingPreviewStore);
  const completed = useStore(store, (state) => state.completed);
  const insets = useSafeAreaInsets();
  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/me');
  }, []);
  useEffect(() => {
    void store.getState().hydrate();
  }, [store]);
  useEffect(() => {
    if (completed) close();
  }, [completed, close]);
  return (
    <View style={styles.screen}>
      <OnboardingScreen stateStore={store} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Exit onboarding preview"
        onPress={close}
        style={[styles.close, { top: Math.max(insets.top, 16) + 8 }]}
      >
        <DiscoverIcon name="close" size={22} />
      </Pressable>
    </View>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#111112' },
  close: {
    position: 'absolute',
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#111112b3',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
