import { expect, it } from '@jest/globals';
import {
  activeChatsByCharacter,
  adjacentCharacter,
  browseIndex,
} from './browse-model';
const rows = ['a', 'b', 'c'].map((id) => ({
  id,
  name: id,
  archetype: '',
  bio: '',
  tags: [],
}));
it('cycles in both directions and tolerates an empty or changed catalog without dismissing roles', () => {
  expect(adjacentCharacter(rows, 'c', 1)?.id).toBe('a');
  expect(adjacentCharacter(rows, 'a', -1)?.id).toBe('c');
  expect(adjacentCharacter(rows, 'b', -1)?.id).toBe('a');
  expect(adjacentCharacter([], 'a', 1)).toBeUndefined();
  expect(adjacentCharacter(rows.slice(0, 1), 'a', 1)?.id).toBe('a');
  expect(browseIndex(rows, 'removed')).toBe(0);
  expect(browseIndex([...rows].reverse(), 'a')).toBe(2);
  expect(rows.map((row) => row.id)).toEqual(['a', 'b', 'c']);
});
it('does not offer a chat pending clear/delete, and prefers the latest active ID', () => {
  const chats = activeChatsByCharacter(
    [
      { id: 'old', characterId: 'a' },
      { id: 'replacement', characterId: 'a' },
      { id: 'duplicate', characterId: 'a' },
      { id: 'other', characterId: 'b' },
    ],
    ['old'],
  );
  expect([...chats]).toEqual([
    ['a', 'replacement'],
    ['b', 'other'],
  ]);
});
