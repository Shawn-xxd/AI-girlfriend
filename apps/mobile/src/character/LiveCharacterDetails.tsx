import { useRef } from 'react';
import { Alert } from 'react-native';
import { router, Stack } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMobileViewer, discoverPreview } from '../api/queries';
import { useCharacterCatalog } from '../api/character-catalog';
import { blockingLoadError } from '../api/loading-policy';
import { mobileApi } from '../api/client';
import { preloadChat } from '../api/preload-chat';
import { resumeHistoryActions } from '../chat/history-actions';
import { openPreviewConversation } from '../chat/preview';
import { previewCharacters } from '../discover/preview';
import { CharacterProfileScreen } from './CharacterProfileScreen';

/** A catalog ID is not a conversation ID. Merely viewing a role never opens a chat. */
export function LiveCharacterDetails({ id }: { id: string }) {
  const { guest, viewer, userId, viewerUnavailable, catalogOwner } =
    useMobileViewer({ refreshOnMount: false });
  const catalog = useCharacterCatalog(catalogOwner);
  const cache = useQueryClient();
  const lock = useRef(false);
  const character = discoverPreview
    ? previewCharacters.find((item) => item.id === id)
    : userId
      ? catalog.data?.characters.find((item) => item.id === id)
      : undefined;
  const unavailable =
    !discoverPreview &&
    (guest.status === 'error' ||
      viewerUnavailable ||
      blockingLoadError(catalog.error, catalog.data));
  const loading =
    !discoverPreview && !unavailable && (!userId || catalog.isPending);
  const open = useMutation({
    mutationFn: async () => {
      await resumeHistoryActions(userId!, cache);
      return mobileApi.openConversation(userId!, id);
    },
    retry: false,
  });
  function chat() {
    if (!character || lock.current || open.isPending || unavailable) return;
    if (discoverPreview) {
      lock.current = true;
      openPreviewConversation(id);
      router.replace({ pathname: '/conversation/[id]', params: { id } });
      return;
    }
    if (!userId) return;
    lock.current = true;
    open.mutate(undefined, {
      onSuccess: (conversation) => {
        preloadChat(cache, userId, conversation.id, {
          ...conversation,
          character,
        });
        void cache.invalidateQueries({
          queryKey: ['mobile-api', userId, 'conversations'],
        });
        router.replace({
          pathname: '/conversation/[id]',
          params: { id: conversation.id },
        });
      },
      onError: () => {
        lock.current = false;
        Alert.alert('Unable to open chat', 'Please try again.');
      },
    });
  }
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !open.isPending }} />
      <CharacterProfileScreen
        character={unavailable ? undefined : character}
        loading={loading}
        unavailable={unavailable || (!loading && !character)}
        onBack={() =>
          router.canGoBack() ? router.back() : router.replace('/(tabs)')
        }
        onChat={chat}
        actionBusy={open.isPending}
        chatLabel={open.isPending ? 'OPENING…' : 'START CHAT'}
        onRetry={() => {
          if (guest.status !== 'ready')
            void guest.retry().catch(() => undefined);
          else {
            void viewer.refetch();
            void catalog.refetch();
          }
        }}
      />
    </>
  );
}
