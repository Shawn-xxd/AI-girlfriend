import 'reflect-metadata';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { jest } from '@jest/globals';
import request from 'supertest';
import { createApp } from '../src/app';
import { DatabaseService } from '../src/database.service';
import { guestDevelopmentUrl, guestFixture } from './guest-session-fixture';
config({ quiet: true });
jest.setTimeout(90000);
describe('real guest account deletion, atomic database cleanup and stale token rejection', () => {
  let app: Awaited<ReturnType<typeof createApp>>;
  let admin: DatabaseService['client'];
  const fixtures: ReturnType<typeof guestFixture>[] = [];
  const identities: string[] = [];
  const deleted = new Set<string>();
  const character = randomUUID();
  const sessions: { id: string; token: string }[] = [];
  beforeAll(async () => {
    if (
      process.env.SUPABASE_URL !== guestDevelopmentUrl ||
      !process.env.SUPABASE_SECRET_KEY ||
      !process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    )
      throw new Error('Designated development project required');
    app = await createApp();
    app.useLogger(['error', 'warn']);
    await app.init();
    const db = app.get(DatabaseService);
    await db.checkReadiness();
    admin = db.client;
    for (let i = 0; i < 2; i++) {
      const fixture = guestFixture(
        guestDevelopmentUrl,
        process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        (id) => identities.push(id),
      );
      fixtures.push(fixture);
      const session = await fixture.restart().ensureSession();
      sessions.push({ id: session.user.id, token: session.access_token });
      await request(app.getHttpServer())
        .get('/v1/me')
        .auth(session.access_token, { type: 'bearer' })
        .expect(200);
    }
    const result = await admin.from('companion_characters').insert({
      id: character,
      name: 'Deletion integration fixture',
      archetype: 'Test',
      bio: 'Temporary adult fixture',
      published: true,
    });
    if (result.error) throw new Error('Character fixture failed');
  });
  afterAll(async () => {
    fixtures.forEach((f) => f.dispose());
    if (admin) {
      for (const id of identities)
        if (!deleted.has(id)) {
          const result = await admin.auth.admin.deleteUser(id);
          if (result.error) throw new Error('Fixture account cleanup failed');
        }
      const removed = await admin
        .from('companion_characters')
        .delete()
        .eq('id', character);
      if (removed.error) throw new Error('Fixture catalog cleanup failed');
    }
    await app?.close();
  });
  it('requires auth and explicit confirmation; removes only the caller and accepts a lost-response retry', async () => {
    const owner = sessions[0]!,
      other = sessions[1]!;
    const call = (token: string) =>
      request(app.getHttpServer())
        .delete('/v1/me')
        .auth(token, { type: 'bearer' });
    await request(app.getHttpServer())
      .delete('/v1/me')
      .send({ confirmation: 'DELETE' })
      .expect(401);
    await call(owner.token).send({ confirmation: 'delete' }).expect(400);
    await call(owner.token)
      .send({ confirmation: 'DELETE', userId: other.id })
      .expect(400);
    const conversations: string[] = [];
    for (const session of sessions) {
      const result = await request(app.getHttpServer())
        .post('/v1/conversations')
        .auth(session.token, { type: 'bearer' })
        .send({ characterId: character })
        .expect(201);
      conversations.push(result.body.id);
      await request(app.getHttpServer())
        .get('/v1/wallet')
        .auth(session.token, { type: 'bearer' })
        .expect(200);
    }
    const turn = await admin.rpc('companion_begin_paid_turn_v1', {
      p_actor: owner.id,
      p_conversation: conversations[0]!,
      p_key: randomUUID(),
      p_content: 'Temporary deletion chat',
    });
    if (turn.error) throw new Error('Turn fixture failed');
    const claim = turn.data as { turnId: string; generationId: string };
    const saved = await admin.rpc('companion_complete_paid_turn_v1', {
      p_actor: owner.id,
      p_turn: claim.turnId,
      p_generation: claim.generationId,
      p_text: 'Temporary reply',
      p_model: 'fixture',
      p_response_id: 'fixture',
      p_input_tokens: null,
      p_output_tokens: null,
    });
    if (saved.error) throw new Error('Saved fixture failed');
    expect(
      (await call(owner.token).send({ confirmation: 'DELETE' }).expect(200))
        .body,
    ).toEqual({ deleted: true });
    deleted.add(owner.id);
    await request(app.getHttpServer())
      .get('/v1/me')
      .auth(owner.token, { type: 'bearer' })
      .expect(401);
    await request(app.getHttpServer())
      .get('/v1/conversations')
      .auth(owner.token, { type: 'bearer' })
      .expect(401);
    expect(
      (await call(owner.token).send({ confirmation: 'DELETE' }).expect(200))
        .body,
    ).toEqual({ deleted: true });
    const lookup = await admin.auth.admin.getUserById(owner.id);
    expect(lookup.data.user).toBeNull();
    const removedRows = await Promise.all([
      admin.from('companion_users').select('id').eq('id', owner.id),
      admin.from('companion_wallets').select('user_id').eq('user_id', owner.id),
      admin
        .from('companion_wallet_transactions')
        .select('user_id')
        .eq('user_id', owner.id),
      admin
        .from('companion_conversations')
        .select('user_id')
        .eq('user_id', owner.id),
      admin
        .from('companion_user_character_progress')
        .select('user_id')
        .eq('user_id', owner.id),
    ]);
    for (const result of removedRows) {
      expect(result.error).toBeNull();
      expect(result.data).toHaveLength(0);
    }
    const late = await admin.from('companion_users').insert({ id: owner.id });
    expect(late.error?.code).toBe('PT410');
    await request(app.getHttpServer())
      .get('/v1/me')
      .auth(other.token, { type: 'bearer' })
      .expect(200);
    const survivor = await request(app.getHttpServer())
      .get('/v1/conversations')
      .auth(other.token, { type: 'bearer' })
      .expect(200);
    expect(survivor.body.conversations).toHaveLength(1);
  });
});
