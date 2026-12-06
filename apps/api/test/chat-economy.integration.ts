import 'reflect-metadata';
import { config } from 'dotenv';
import { jest } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { DatabaseService } from '../src/database.service';
import { AiGateway } from '../src/ai/ai.gateway';
import { AiGenerationError } from '../src/ai/ai.types';
import {
  assertAnonymousAccess,
  guestDevelopmentUrl,
  guestFixture,
} from './guest-session-fixture';
config({ quiet: true });
jest.setTimeout(90000);

describe('paid chat with real anonymous Auth and database (AI substitute)', () => {
  let app: Awaited<ReturnType<typeof createApp>> | undefined;
  let admin: DatabaseService['client'] | undefined;
  let fixture: ReturnType<typeof guestFixture> | undefined;
  const identities: string[] = [];
  const character = randomUUID(),
    photo = randomUUID();
  let token: string, conversation: string;
  let mode: 'success' | 'failure' | 'reject' = 'success';
  const reply = jest.fn(async () => {
    if (mode === 'failure') throw new AiGenerationError('provider_unavailable');
    if (mode === 'reject') throw new AiGenerationError('content_rejected');
    return {
      text: 'A temporary fixture reply.',
      provider: 'deepseek' as const,
      model: 'fixture',
      responseId: randomUUID(),
      inputTokens: 1,
      outputTokens: 1,
    };
  });
  const post = (path: string) =>
    request(app!.getHttpServer())
      .post(path)
      .set('Authorization', `Bearer ${token}`);
  const wallet = async () =>
    (
      await request(app!.getHttpServer())
        .get('/v1/wallet')
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
    ).body;
  const send = (requestKey: string, text = 'Hello') =>
    post(`/v1/conversations/${conversation}/messages`).send({
      requestKey,
      text,
    });
  beforeAll(async () => {
    if (
      process.env.SUPABASE_URL !== guestDevelopmentUrl ||
      !process.env.SUPABASE_SECRET_KEY ||
      !process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    )
      throw new Error('Explicit anonymous development configuration required');
    await assertAnonymousAccess(
      guestDevelopmentUrl,
      process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    );
    app = await createApp();
    app.useLogger(['error', 'warn']);
    await app.init();
    admin = app.get(DatabaseService).client;
    fixture = guestFixture(
      guestDevelopmentUrl,
      process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      (id) => identities.push(id),
    );
    token = (await fixture.restart().ensureSession()).access_token;
    const c = await admin.from('companion_characters').insert({
      id: character,
      name: 'Chat economy fixture',
      archetype: 'Test',
      bio: 'A temporary fictional adult fixture.',
      published: true,
    });
    if (c.error) throw new Error('Character fixture failed');
    conversation = (
      await post('/v1/conversations')
        .send({ characterId: character })
        .expect(201)
    ).body.id;
    const ai = app.get(AiGateway);
    jest.spyOn(ai, 'assertConfigured').mockImplementation(() => undefined);
    jest.spyOn(ai, 'reply').mockImplementation(reply);
  });
  afterAll(async () => {
    fixture?.dispose();
    let failed = false;
    if (admin) {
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
      failed =
        !!(
          await admin.from('companion_characters').delete().eq('id', character)
        ).error || failed;
    }
    await app?.close();
    if (failed) throw new Error('Economy fixture cleanup failed');
  });
  const successfulKey = randomUUID();
  it('grants 50 once and debits 2 once for a saved reply, including repeated sends', async () => {
    expect((await wallet()).availableDiamonds).toBe(50);
    expect((await wallet()).availableDiamonds).toBe(50);
    const first = await send(successfulKey).expect(201);
    expect((await wallet()).availableDiamonds).toBe(48);
    expect((await send(successfulKey).expect(201)).body).toEqual(first.body);
    expect(reply).toHaveBeenCalledTimes(1);
    expect((await wallet()).availableDiamonds).toBe(48);
  });
  it('releases reservations after provider failure or rejection; a failed request retries with one debit', async () => {
    const key = randomUUID();
    mode = 'failure';
    await send(key).expect(503);
    expect((await wallet()).availableDiamonds).toBe(48);
    mode = 'reject';
    await send(randomUUID()).expect(422);
    expect((await wallet()).availableDiamonds).toBe(48);
    mode = 'success';
    await send(key).expect(201);
    expect((await wallet()).availableDiamonds).toBe(46);
  });
  it('shares the wallet with photos, rejects an unaffordable round before generation, and replays paid replies at zero balance', async () => {
    const inserted = await admin!.from('companion_photos').insert({
      id: photo,
      character_id: character,
      kind: 'diamond',
      required_level: null,
      diamond_price: 46,
      title: 'Temporary fixture',
      object_key: `test/${character}/${photo}.png`,
      review_status: 'approved',
      published: true,
    });
    if (inserted.error) throw new Error('Photo fixture failed');
    await post(`/v1/conversations/${conversation}/photos/${photo}/unlock`)
      .send({ requestKey: randomUUID(), expectedPrice: 46 })
      .expect(201);
    expect((await wallet()).availableDiamonds).toBe(0);
    const calls = reply.mock.calls.length;
    const before = await admin!
      .from('companion_messages')
      .select('id', { count: 'exact', head: true })
      .eq('conversation_id', conversation);
    await send(randomUUID(), 'Cannot afford this').expect(402);
    const stream = await post(
      `/v1/conversations/${conversation}/messages/stream`,
    )
      .send({
        requestKey: randomUUID(),
        text: 'Cannot afford a streamed reply',
      })
      .expect(200);
    expect(stream.text).toContain('"status":402');
    expect(reply).toHaveBeenCalledTimes(calls);
    const after = await admin!
      .from('companion_messages')
      .select('id', { count: 'exact', head: true })
      .eq('conversation_id', conversation);
    expect(after.count).toBe(before.count);
    await send(successfulKey).expect(201);
    expect(reply).toHaveBeenCalledTimes(calls);
    expect((await wallet()).availableDiamonds).toBe(0);
  });
});
