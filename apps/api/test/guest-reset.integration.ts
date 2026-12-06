import 'reflect-metadata';
import { config } from 'dotenv';
import { jest } from '@jest/globals';
import { createClient } from '@supabase/supabase-js';
import {
  assertAnonymousAccess,
  guestDevelopmentUrl,
  guestFixture,
} from './guest-session-fixture';
config({ quiet: true });
jest.setTimeout(90000);

describe('Preview new-user reset with real anonymous Auth and deployed API', () => {
  const identities: string[] = [];
  let fixture: ReturnType<typeof guestFixture> | undefined;
  const admin = createClient(
    guestDevelopmentUrl,
    process.env.SUPABASE_SECRET_KEY ?? 'missing',
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const api = 'https://ai-girlfriend-production-fa0cc107.up.railway.app';
  beforeAll(async () => {
    if (
      process.env.SUPABASE_URL !== guestDevelopmentUrl ||
      !process.env.SUPABASE_SECRET_KEY ||
      !process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    )
      throw new Error('Explicit development project credentials required');
    await assertAnonymousAccess(
      guestDevelopmentUrl,
      process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    );
    fixture = guestFixture(
      guestDevelopmentUrl,
      process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      (id) => identities.push(id),
    );
  });
  afterAll(async () => {
    fixture?.dispose();
    let failed = false;
    for (const id of identities) {
      for (const r of [
        await admin
          .from('companion_user_character_progress')
          .delete()
          .eq('user_id', id),
        await admin.from('companion_wallets').delete().eq('user_id', id),
        await admin.from('companion_users').delete().eq('id', id),
        await admin.auth.admin.deleteUser(id),
      ])
        failed = !!r.error || failed;
    }
    if (failed) throw new Error('Preview reset fixture cleanup failed');
  });
  async function call(token: string, path: string, body?: unknown) {
    const response = await fetch(api + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(20000),
    });
    expect(response.ok).toBe(true);
    return response.json();
  }
  it('discards the old credentials; a restarted client provisions one genuinely new guest with fresh wallet and conversations', async () => {
    const oldManager = fixture!.restart();
    const old = await oldManager.ensureSession();
    expect((await call(old.access_token, '/v1/me')).id).toBe(old.user.id);
    expect((await call(old.access_token, '/v1/wallet')).availableDiamonds).toBe(
      50,
    );
    const catalog = await call(old.access_token, '/v1/characters');
    expect(catalog.characters[0]?.id).toBeTruthy();
    await call(old.access_token, '/v1/conversations', {
      characterId: catalog.characters[0].id,
    });
    expect(
      (await call(old.access_token, '/v1/conversations')).conversations,
    ).toHaveLength(1);
    expect((await fixture!.restart().ensureSession()).user.id).toBe(
      old.user.id,
    );
    expect(fixture!.getSignups()).toBe(1);
    await fixture!.resetForPreview();
    await expect(oldManager.ensureSession()).rejects.toMatchObject({
      code: 'session_lost',
    });
    const fresh = await fixture!.restart().ensureSession();
    expect(fresh.user.id).not.toBe(old.user.id);
    expect((await call(fresh.access_token, '/v1/me')).id).toBe(fresh.user.id);
    expect(
      (await call(fresh.access_token, '/v1/conversations')).conversations,
    ).toHaveLength(0);
    for (let i = 0; i < 2; i++)
      expect(
        (await call(fresh.access_token, '/v1/wallet')).availableDiamonds,
      ).toBe(50);
    expect((await fixture!.restart().ensureSession()).user.id).toBe(
      fresh.user.id,
    );
    expect(fixture!.getSignups()).toBe(2);
    const oldWallet = await admin
      .from('companion_wallets')
      .select('balance')
      .eq('user_id', old.user.id)
      .single();
    expect(oldWallet.data?.balance).toBe(50);
  });
});
