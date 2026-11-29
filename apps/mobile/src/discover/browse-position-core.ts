import { z } from 'zod';
interface PositionStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
}
const position = z
  .object({ version: z.literal(1), characterId: z.uuid() })
  .strict();
export function createBrowsePositionStore(
  storage: PositionStorage,
  namespace: string,
) {
  const writes = new Map<string, Promise<unknown>>();
  const key = (owner: string) =>
    `discover.position.v1.${encodeURIComponent(namespace)}.${z.union([z.uuid(), z.literal('preview')]).parse(owner)}`;
  return {
    async load(owner: string): Promise<string | null> {
      const scoped = key(owner);
      await writes.get(scoped)?.catch(() => undefined);
      const raw = await storage.getItem(scoped);
      if (raw === null) return null;
      try {
        const parsed = position.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data.characterId : null;
      } catch {
        return null;
      }
    },
    save(owner: string, characterId: string) {
      const scoped = key(owner);
      const value = JSON.stringify(position.parse({ version: 1, characterId }));
      const next = (writes.get(scoped) ?? Promise.resolve())
        .catch(() => undefined)
        .then(() => storage.setItem(scoped, value));
      writes.set(scoped, next);
      void next
        .finally(() => {
          if (writes.get(scoped) === next) writes.delete(scoped);
        })
        .catch(() => undefined);
      return next;
    },
  };
}
