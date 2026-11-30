import { expect, it } from '@jest/globals';
import type { AdminPhoto } from '@companion/shared';
import { collectionInput, priceInputs, sortPhotos } from './photo-collections';
const character = '11111111-1111-4111-8111-111111111111';
const photo = (n: number, price: number | null): AdminPhoto => ({
  id: `22222222-2222-4222-8222-${String(n).padStart(12, '0')}`,
  character_id: character,
  revision: n,
  sort_order: n,
  kind: 'diamond',
  title: 'PHOTO',
  required_level: null,
  diamond_price: price,
  object_key: `admin/${character}/${character}.jpg`,
  review_status: 'approved',
  published: price !== null,
  created_at: '2026-11-29T00:00:00Z',
});
it('keeps explicit drag order and revisions, without applying unsaved prices during reordering', () => {
  const rows = [photo(2, 7), photo(1, null)];
  expect(
    collectionInput(character, 'diamond', rows).photos.map((p) => p.id),
  ).toEqual(rows.map((p) => p.id));
  expect(
    collectionInput(character, 'diamond', rows).photos.map((p) => p.revision),
  ).toEqual([2, 1]);
  expect(sortPhotos(rows).map((p) => p.sort_order)).toEqual([1, 2]);
  expect(priceInputs(rows)[rows[1]!.id]).toBe('');
});
it('requires positive integer prices, leaves new photos unpriced and cannot clear a priced photo', () => {
  const row = photo(1, null);
  expect(
    collectionInput(character, 'diamond', [row], { [row.id]: '' }).photos[0]
      ?.diamond_price,
  ).toBeNull();
  for (const value of ['0', '-2', '1.5', 'NaN', '1e3', '1000000001'])
    expect(() =>
      collectionInput(character, 'diamond', [row], { [row.id]: value }),
    ).toThrow();
  expect(
    collectionInput(character, 'diamond', [row], { [row.id]: '15' }).photos[0]
      ?.diamond_price,
  ).toBe(15);
  expect(() =>
    collectionInput(character, 'diamond', [photo(1, 7)], { [row.id]: '' }),
  ).toThrow('保留');
});
