import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { createBrowsePositionStore } from './browse-position-core';
const positions = createBrowsePositionStore(
  AsyncStorage,
  `${process.env.EXPO_PUBLIC_API_URL ?? 'unconfigured'}:${process.env.EXPO_PUBLIC_DISCOVER_PREVIEW === '1' ? 'fixtures' : 'live'}`,
);
export function useBrowsePosition(owner: string | undefined) {
  const [cursor, setCursor] = useState<{ owner: string; id: string | null }>();
  useEffect(() => {
    if (!owner) return;
    let current = true;
    void positions
      .load(owner)
      .catch(() => null)
      .then((id) => {
        if (current) setCursor({ owner, id });
      });
    return () => {
      current = false;
    };
  }, [owner]);
  const select = useCallback(
    (id: string) => {
      if (!owner) return;
      setCursor({ owner, id });
      void positions.save(owner, id).catch(() => undefined);
    },
    [owner],
  );
  return {
    ready: !!owner && cursor?.owner === owner,
    id: cursor?.owner === owner ? (cursor?.id ?? null) : null,
    select,
  };
}
