import type { DiscoverCharacter } from './model';

/** Preserve server ordering and identify the cursor by ID, so edits/reordering are safe. */
export function browseIndex(
  items: readonly DiscoverCharacter[],
  selectedId: string | null,
) {
  return Math.max(
    0,
    items.findIndex((item) => item.id === selectedId),
  );
}
export function adjacentCharacter(
  items: readonly DiscoverCharacter[],
  selectedId: string | null,
  direction: -1 | 1,
) {
  if (!items.length) return undefined;
  return items[
    (browseIndex(items, selectedId) + direction + items.length) % items.length
  ];
}
export function activeChatsByCharacter(
  conversations: readonly { id: string; characterId: string }[],
  pendingIds: readonly string[],
) {
  const pending = new Set(pendingIds);
  const chats = new Map<string, string>();
  for (const row of conversations)
    if (!pending.has(row.id) && !chats.has(row.characterId))
      chats.set(row.characterId, row.id);
  return chats;
}
