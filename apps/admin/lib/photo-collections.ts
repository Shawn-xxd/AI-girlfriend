import {
  adminPhotoCollectionInput,
  type AdminPhoto,
  type AdminPhotoCollectionInput,
} from '@companion/shared';
export function sortPhotos(photos: readonly AdminPhoto[]) {
  return [...photos].sort(
    (a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id),
  );
}
export function priceInputs(photos: readonly AdminPhoto[]) {
  return Object.fromEntries(
    photos
      .filter((p) => p.kind === 'diamond')
      .map((p) => [p.id, String(p.diamond_price ?? '')]),
  );
}
export function collectionInput(
  character: string,
  kind: AdminPhoto['kind'],
  ordered: readonly AdminPhoto[],
  prices?: Record<string, string>,
): AdminPhotoCollectionInput {
  const input = {
    character_id: character,
    kind,
    photos: ordered.map((p) => {
      const raw = prices?.[p.id]?.trim();
      const price =
        prices === undefined
          ? p.diamond_price
          : raw
            ? /^[0-9]+$/.test(raw)
              ? Number(raw)
              : NaN
            : null;
      if (kind === 'diamond' && price === null && p.diamond_price !== null)
        throw new Error('已定价照片需要保留钻石价格');
      return {
        id: p.id,
        revision: p.revision,
        diamond_price: kind === 'level' ? null : price,
      };
    }),
  };
  const parsed = adminPhotoCollectionInput.safeParse(input);
  if (!parsed.success) throw new Error('钻石价格须为 1–1,000,000,000 的整数');
  return parsed.data;
}
