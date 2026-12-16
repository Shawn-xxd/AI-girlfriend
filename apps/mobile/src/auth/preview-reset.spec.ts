import { describe, expect, it, jest } from '@jest/globals';
import {
  createChunkedAuthStorage,
  createGuestIdentityStorage,
} from './storage-core';
import {
  discardPreviewGuestCredentials,
  runPreviewUserReset,
} from './preview-reset-core';

const sessionKey = 'preview-reset-test';
const owner = '11111111-1111-4111-8111-111111111111';
async function credentials() {
  const values = new Map<string, string>();
  const storage = createChunkedAuthStorage({
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  });
  await storage.setItem(
    sessionKey,
    JSON.stringify({ access_token: 'fixture', user: { id: owner } }),
  );
  const identities = createGuestIdentityStorage(storage, sessionKey);
  await identities.rememberIdentity(owner);
  return { storage, identities, values };
}
describe('explicit Preview guest reset', () => {
  it('uses SDK local sign-out and clears the separate chunked identity marker', async () => {
    const { storage, identities, values } = await credentials();
    const signOut = jest.fn(async (options: { scope: 'local' }) => {
      expect(options.scope).toBe('local');
      await storage.removeItem(sessionKey);
      return { error: null };
    });
    await discardPreviewGuestCredentials({
      variant: 'preview',
      auth: { signOut },
      storage,
      sessionKey,
    });
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(await identities.getIdentity()).toBeNull();
    expect(values.size).toBe(0);
  });
  it.each(['production', 'development', undefined])(
    'blocks %s before accessing Auth or storage',
    async (variant) => {
      const { storage, identities } = await credentials();
      const signOut = jest.fn(async () => ({ error: null }));
      await expect(
        discardPreviewGuestCredentials({
          variant,
          auth: { signOut },
          storage,
          sessionKey,
        }),
      ).rejects.toThrow('only in the test app');
      expect(signOut).not.toHaveBeenCalled();
      expect(await identities.getIdentity()).toBe(owner);
      const effect = jest.fn(async () => undefined);
      await expect(
        runPreviewUserReset(variant, {
          prepare: effect,
          discardSession: effect,
          resetOnboarding: effect,
          clearCache: effect,
          restart: effect,
        }),
      ).rejects.toThrow('only in the test app');
      expect(effect).not.toHaveBeenCalled();
    },
  );
  it('does not clear the identity marker or create a replacement if SDK sign-out fails', async () => {
    const { storage, identities } = await credentials();
    await expect(
      discardPreviewGuestCredentials({
        variant: 'preview',
        auth: { signOut: async () => ({ error: new Error('offline') }) },
        storage,
        sessionKey,
      }),
    ).rejects.toThrow('Unable to reset');
    expect(await identities.getIdentity()).toBe(owner);
  });
  it('waits for profile persistence before cache clearing/restart and stops on failure', async () => {
    const events: string[] = [];
    const operation = (name: string) => async () => {
      events.push(name);
    };
    const steps = {
      prepare: operation('prepare'),
      discardSession: operation('signout'),
      resetOnboarding: operation('persist'),
      clearCache: () => {
        events.push('clear');
      },
      restart: operation('reload'),
    };
    await runPreviewUserReset('billing-sandbox', steps);
    expect(events).toEqual([
      'prepare',
      'signout',
      'persist',
      'clear',
      'reload',
    ]);
    events.length = 0;
    await expect(
      runPreviewUserReset('preview', {
        ...steps,
        resetOnboarding: async () => {
          throw new Error('disk');
        },
      }),
    ).rejects.toThrow('disk');
    expect(events).toEqual(['prepare', 'signout']);
  });
});
