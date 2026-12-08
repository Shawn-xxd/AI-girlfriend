import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { reloadAppAsync } from 'expo';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { z } from 'zod';
import type { QueryClient } from '@tanstack/react-query';
import {
  accountDeletionPreviewResult,
  deleteAccountResult,
} from '@companion/shared';
import {
  ensureGuestSession,
  discardDeletedGuestSession,
  guestSessionManager,
} from './client';
import { createMobileApi } from '../api/core';
import { pendingStore, pendingStorage } from '../chat/pending';
import { historyCacheKey, purgeAccountHistory } from '../cache/history-core';
import { historyNamespace, historyStorage } from '../cache/history-storage';
import { onboardingStore } from '../onboarding/store';
import {
  finishAccountDeletion,
  type AccountDeletionIntent,
} from './account-deletion-core';

const key = 'account.deletion.v1';
const intentSchema = z
  .object({
    owner: z.uuid(),
    token: z.string().min(1),
    conversations: z.array(z.uuid()),
    serverDeleted: z.boolean(),
  })
  .strict();
const listeners = new Set<() => void>();
let snapshot: {
  loaded: boolean;
  intent: AccountDeletionIntent | null;
  busy: boolean;
  error: boolean;
} = { loaded: false, intent: null, busy: false, error: false };
let running: Promise<void> | undefined;
const publish = (changes: Partial<typeof snapshot>) => {
  snapshot = { ...snapshot, ...changes };
  listeners.forEach((notify) => notify());
};
export const accountDeletion = {
  getSnapshot: () => snapshot,
  subscribe: (notify: () => void) => {
    listeners.add(notify);
    return () => {
      listeners.delete(notify);
    };
  },
  async load() {
    if (snapshot.loaded) return;
    try {
      const stored = await pendingStorage.getItem(key);
      publish({
        loaded: true,
        intent: stored ? intentSchema.parse(JSON.parse(stored)) : null,
        error: false,
      });
    } catch {
      // Storage errors do not permit exposing an account with an unknown deletion state.
      publish({ error: true });
    }
  },
};
async function saveIntent(intent: AccountDeletionIntent) {
  // pendingStorage is chunked SecureStore on native; no chat text or token in AsyncStorage.
  await pendingStorage.setItem(key, JSON.stringify(intentSchema.parse(intent)));
  publish({ loaded: true, intent });
}
export function deleteCurrentAccount(cache: QueryClient): Promise<void> {
  if (running) return running;
  running = (async () => {
    publish({ busy: true, error: false });
    await accountDeletion.load();
    if (!snapshot.loaded) throw new Error('Unable to read deletion state.');
    let intent = snapshot.intent;
    if (!intent) {
      const session = await ensureGuestSession();
      const request = createMobileApi(
        process.env.EXPO_PUBLIC_API_URL,
        async () => session,
        fetch,
        typeof __DEV__ !== 'undefined' && __DEV__,
      );
      // Includes archived chats and all pages, so their SecureStore drafts are erased too.
      const list = await request(
        '/v1/me/deletion',
        accountDeletionPreviewResult,
        { userId: session.user.id },
      );
      intent = {
        owner: session.user.id,
        token: session.access_token,
        conversations: list.conversationIds,
        serverDeleted: false,
      };
      await saveIntent(intent);
    }
    guestSessionManager.setAutoRefresh(false);
    await cache.cancelQueries();
    await finishAccountDeletion(intent, {
      eraseRemote: async (current) => {
        const request = createMobileApi(
          process.env.EXPO_PUBLIC_API_URL,
          async () => ({
            access_token: current.token,
            user: { id: current.owner },
          }),
          fetch,
          typeof __DEV__ !== 'undefined' && __DEV__,
        );
        await request('/v1/me', deleteAccountResult, {
          method: 'DELETE',
          body: { confirmation: 'DELETE' },
          userId: current.owner,
          timeoutMs: 30000,
        });
      },
      saveIntent,
      clearLocal: async (current) => {
        await purgeAccountHistory(cache, current.owner);
        await historyStorage.removeItem(
          historyCacheKey(historyNamespace, current.owner),
        );
        await Promise.all(
          current.conversations.map((id) =>
            pendingStore.discard(current.owner, id),
          ),
        );
        await pendingStorage.removeItem(
          `history.actions.${historyNamespace}.${current.owner}`,
        );
        const keys = await AsyncStorage.getAllKeys();
        const owned = keys.filter((k) =>
          k.startsWith(
            `tempta.opened-photo.v1.${encodeURIComponent(current.owner)}.`,
          ),
        );
        await AsyncStorage.multiRemove(owned);
        if (Platform.OS !== 'web') {
          await Image.clearMemoryCache();
          if (!(await Image.clearDiskCache()))
            throw new Error('Unable to clear photo cache.');
        }
        cache.clear();
      },
      discardSession: discardDeletedGuestSession,
      resetOnboarding: async () => {
        await onboardingStore.getState().hydrate();
        onboardingStore.getState().reset();
        await onboardingStore.getState().flush();
        if (onboardingStore.getState().storageError)
          throw new Error('Unable to reset onboarding.');
      },
      clearIntent: async () => {
        await pendingStorage.removeItem(key);
        publish({ intent: null });
      },
      restart: async () => {
        router.replace('/');
        await reloadAppAsync('Account deleted');
      },
    });
  })()
    .catch((error: unknown) => {
      publish({ error: true });
      throw error;
    })
    .finally(() => {
      running = undefined;
      publish({ busy: false });
    });
  return running;
}
