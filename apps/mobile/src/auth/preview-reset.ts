import Constants from 'expo-constants';
import { reloadAppAsync } from 'expo';
import { router } from 'expo-router';
import type { QueryClient } from '@tanstack/react-query';
import { guestSessionManager, discardGuestSessionForPreview } from './client';
import { onboardingStore } from '../onboarding/store';
import { runPreviewUserReset } from './preview-reset-core';

export async function startAsNewPreviewUser(cache: QueryClient) {
  await runPreviewUserReset(Constants.expoConfig?.extra?.appVariant, {
    prepare: async () => {
      await cache.cancelQueries();
      guestSessionManager.setAutoRefresh(false);
    },
    discardSession: discardGuestSessionForPreview,
    resetOnboarding: async () => {
      await onboardingStore.getState().hydrate();
      onboardingStore.getState().reset();
      await onboardingStore.getState().flush();
      if (onboardingStore.getState().storageError)
        throw new Error('Unable to save the new onboarding state.');
    },
    clearCache: () => cache.clear(),
    restart: async () => {
      router.replace('/');
      await reloadAppAsync('Start as a new Preview guest');
    },
  });
}
