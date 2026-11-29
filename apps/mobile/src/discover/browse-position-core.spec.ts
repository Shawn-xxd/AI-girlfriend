import { expect, it } from '@jest/globals';
import { createBrowsePositionStore } from './browse-position-core';
const owner = '11111111-1111-4111-8111-111111111111',
  other = '11111111-1111-4111-8111-111111111112';
const first = '22222222-2222-4222-8222-222222222221',
  second = '22222222-2222-4222-8222-222222222222';
function fixture() {
  const values = new Map<string, string>();
  const storage = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      values.set(key, value);
    },
  };
  return { storage, values };
}
it('restores the last browsed role across restarts, scoped to identity and environment', async () => {
  const { storage } = fixture(),
    store = createBrowsePositionStore(storage, 'live');
  await store.save(owner, first);
  expect(await createBrowsePositionStore(storage, 'live').load(owner)).toBe(
    first,
  );
  expect(await store.load(other)).toBeNull();
  expect(
    await createBrowsePositionStore(storage, 'another-api').load(owner),
  ).toBeNull();
  await Promise.all([store.save(owner, first), store.save(owner, second)]);
  expect(await store.load(owner)).toBe(second);
});
it('queues rapid choices so a slower disk write cannot restore an earlier role', async () => {
  const { storage } = fixture();
  let finish!: () => void,
    started!: () => void,
    calls = 0;
  const entered = new Promise<void>((resolve) => {
    started = resolve;
  });
  const store = createBrowsePositionStore(
    {
      ...storage,
      setItem: async (key, value) => {
        if (calls++ === 0) {
          await new Promise<void>((resolve) => {
            finish = resolve;
            started();
          });
        }
        await storage.setItem(key, value);
      },
    },
    'live',
  );
  const a = store.save(owner, first);
  await entered;
  const b = store.save(owner, second);
  finish();
  await Promise.all([a, b]);
  expect(await store.load(owner)).toBe(second);
});
it('ignores corrupt/unknown position formats and recovers after a failed write', async () => {
  const { storage, values } = fixture();
  const store = createBrowsePositionStore(storage, 'live');
  await store.save(owner, first);
  const key = [...values.keys()][0]!;
  for (const bad of [
    'broken',
    JSON.stringify({ version: 2, characterId: second }),
    JSON.stringify({ version: 1, characterId: 'invalid' }),
  ]) {
    values.set(key, bad);
    expect(await store.load(owner)).toBeNull();
  }
  let fail = true;
  const flaky = createBrowsePositionStore(
    {
      ...storage,
      setItem: async (k, v) => {
        if (fail) throw new Error('disk');
        await storage.setItem(k, v);
      },
    },
    'live',
  );
  await expect(flaky.save(owner, first)).rejects.toThrow('disk');
  fail = false;
  await flaky.save(owner, second);
  expect(await flaky.load(owner)).toBe(second);
});
