import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { accountDeletion, deleteCurrentAccount } from './account-deletion';

/** Resume only an explicitly confirmed deletion; ordinary lost sessions never reset identity. */
export function AccountDeletionGate({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(
    accountDeletion.subscribe,
    accountDeletion.getSnapshot,
    accountDeletion.getSnapshot,
  );
  const cache = useQueryClient();
  useEffect(() => {
    void accountDeletion.load();
  }, []);
  useEffect(() => {
    if (state.loaded && state.intent && !state.busy && !state.error)
      void deleteCurrentAccount(cache).catch(() => undefined);
  }, [state.loaded, state.intent, state.busy, state.error, cache]);
  if (state.loaded && !state.intent) return children;
  return (
    <View style={s.screen}>
      {state.busy || !state.error ? <ActivityIndicator color="#fff" /> : null}
      {state.intent && (
        <Text accessibilityRole="header" style={s.title}>
          {state.intent.serverDeleted
            ? 'Finishing deletion'
            : 'Deleting account'}
        </Text>
      )}
      {state.error && (
        <>
          <Text style={s.body}>
            {state.intent?.serverDeleted
              ? 'Your account has been deleted. Please retry to finish clearing this device.'
              : 'Unable to complete account deletion. Please retry.'}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void (
                state.loaded
                  ? deleteCurrentAccount(cache)
                  : accountDeletion.load()
              ).catch(() => undefined);
            }}
            style={s.retry}
          >
            <Text style={s.label}>Try again</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#141318',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 20,
  },
  title: { color: '#fff', fontSize: 24, fontWeight: '800' },
  body: { color: '#d6cfd8', fontSize: 17, lineHeight: 25, textAlign: 'center' },
  retry: {
    backgroundColor: '#ff3514',
    minHeight: 52,
    paddingHorizontal: 32,
    justifyContent: 'center',
    borderRadius: 14,
  },
  label: { color: '#fff', fontSize: 17, fontWeight: '800' },
});
