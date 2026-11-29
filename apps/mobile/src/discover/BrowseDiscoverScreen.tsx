import { useCallback, useRef } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { mobileApi } from '../api/client';
import { useCharacterCatalog } from '../api/character-catalog';
import { blockingLoadError, conversationsQuery } from '../api/loading-policy';
import { describeCharacterLoadFailure } from '../api/load-failure';
import { discoverPreview, useMobileViewer, useWallet } from '../api/queries';
import { useHistoryIntents } from '../chat/history-intents';
import { previewCharacters } from './preview';
import { useBrowsePosition } from './browse-position';
import { activeChatsByCharacter } from './browse-model';
import { CharacterBrowser } from './CharacterBrowser';
import type { DiscoverCharacter } from './model';

export default function BrowseDiscoverScreen() {
  const { guest, viewer, userId, viewerUnavailable, catalogOwner } =
    useMobileViewer({ refreshOnMount: false });
  const catalog = useCharacterCatalog(catalogOwner);
  const wallet = useWallet(userId);
  const chats = useQuery({
    ...conversationsQuery(userId ?? '', mobileApi.conversations),
    enabled: !!userId && !discoverPreview,
  });
  const intents = useHistoryIntents(userId);
  const activeChats = activeChatsByCharacter(
    chats.data?.conversations ?? [],
    intents.map((item) => item.conversationId),
  );
  const position = useBrowsePosition(discoverPreview ? 'preview' : userId);
  const selecting = useRef(false);
  useFocusEffect(
    useCallback(() => {
      selecting.current = false;
    }, []),
  );
  const unavailable =
    !discoverPreview &&
    (guest.status === 'error' ||
      viewerUnavailable ||
      blockingLoadError(catalog.error, catalog.data));
  const failure = describeCharacterLoadFailure(
    guest,
    viewer.error,
    catalog.error,
  );
  const loading =
    !unavailable &&
    (!position.ready || (!discoverPreview && (!userId || catalog.isPending)));
  const items = discoverPreview
    ? previewCharacters
    : (catalog.data?.characters ?? []);
  function open(character: DiscoverCharacter) {
    if (selecting.current || loading || unavailable) return;
    selecting.current = true;
    position.select(character.id);
    const conversation = activeChats.get(character.id);
    if (conversation && !discoverPreview)
      router.push({
        pathname: '/character/[id]',
        params: { id: conversation },
      });
    else
      router.push({
        pathname: '/companion/[id]',
        params: { id: character.id },
      });
  }
  async function retry() {
    try {
      if (guest.status !== 'ready') await guest.retry();
      else {
        await viewer.refetch();
        if (userId) await catalog.refetch();
      }
    } catch {
      /* Keep sanitized error and explicit retry. */
    }
  }
  return (
    <CharacterBrowser
      items={items}
      selectedId={position.id}
      onSelect={position.select}
      onOpen={open}
      chattingIds={new Set(activeChats.keys())}
      loading={loading}
      unavailable={unavailable}
      failureMessage={failure.message}
      supportText={
        Constants.expoConfig?.extra?.appVariant === 'preview'
          ? `${failure.supportCode} · ${Updates.updateId?.slice(0, 8) ?? 'installed'}`
          : undefined
      }
      onRetry={() => void retry()}
      balance={discoverPreview ? undefined : wallet.data?.availableDiamonds}
      onDiamonds={() =>
        router.push({ pathname: '/premium', params: { section: 'diamonds' } })
      }
      onPremium={() => router.push('/premium')}
    />
  );
}
