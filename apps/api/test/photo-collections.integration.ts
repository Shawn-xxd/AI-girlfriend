import 'reflect-metadata';
import { jest } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { DatabaseService } from '../src/database.service';
import { createAuthFixture } from './auth-fixture';
jest.setTimeout(90000);
describe('photo collection HTTP boundary against development Supabase', () => {
  let app: Awaited<ReturnType<typeof createApp>> | undefined;
  let database: DatabaseService;
  const identities: string[] = [];
  const sessions: Record<string, { id: string; token: string }> = {};
  const character = randomUUID(),
    photoA = randomUUID(),
    photoB = randomUUID();
  const url = 'https://dxpiqttvtxjhmlvxstbb.supabase.co';
  beforeAll(async () => {
    if (
      process.env.SUPABASE_URL !== url ||
      !process.env.SUPABASE_SECRET_KEY ||
      !process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    )
      throw new Error('Explicit development configuration required');
    app = await createApp();
    app.useLogger(['error', 'warn']);
    await app.init();
    database = app.get(DatabaseService);
    await database.checkReadiness();
    for (const role of ['admin', 'viewer', 'editor']) {
      const session = await createAuthFixture(
        database.client,
        url,
        process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        (id) => identities.push(id),
      );
      sessions[role] = session;
      const r = await database.client.auth.admin.updateUserById(session.id, {
        app_metadata: { companion_admin_role: role },
      });
      if (r.error) throw new Error('Fixture authorization failed');
    }
    const r = await database.client.from('companion_characters').insert({
      id: character,
      name: 'Photo collection fixture',
      archetype: 'Test',
      bio: 'Temporary',
      published: false,
    });
    if (r.error) throw new Error('Fixture character failed');
    const photos = await database.client.from('companion_photos').insert(
      [photoA, photoB].map((id) => ({
        id,
        character_id: character,
        kind: 'diamond' as const,
        required_level: null,
        diamond_price: 7,
        object_key: `test/${character}/${id}.png`,
        review_status: 'approved' as const,
        published: true,
      })),
    );
    if (photos.error) throw new Error('Fixture photos failed');
  });
  afterAll(async () => {
    let failed = false;
    if (database) {
      const photos = await database.client
        .from('companion_characters')
        .delete()
        .eq('id', character);
      failed ||= !!photos.error;
      for (const id of identities) {
        const p = await database.client
          .from('companion_users')
          .delete()
          .eq('id', id);
        failed ||= !!p.error;
        const a = await database.client.auth.admin.deleteUser(id);
        failed ||= !!a.error;
      }
    }
    await app?.close();
    if (failed) throw new Error('Photo fixture cleanup failed');
  });
  const auth = (role = 'admin') => ({
    Authorization: `Bearer ${sessions[role]!.token}`,
  });
  const snapshot = async () => {
    const r = await request(app!.getHttpServer())
      .get(`/v1/admin/photos?characterId=${character}&ordered=1`)
      .set(auth())
      .expect(200);
    return r.body.items as {
      id: string;
      revision: number;
      diamond_price: number;
      sort_order: number;
    }[];
  };
  it('returns the persisted collection order and accepts a revision-checked no-op snapshot without audit mutations', async () => {
    const legacy = await request(app!.getHttpServer())
      .get(`/v1/admin/photos?characterId=${character}`)
      .set(auth())
      .expect(200);
    expect(legacy.body.items.every((p: object) => !('sort_order' in p))).toBe(
      true,
    );
    const rows = await snapshot();
    expect(rows.map((p) => p.id)).toEqual([photoA, photoB]);
    expect(rows.map((p) => p.sort_order)).toEqual([1, 2]);
    const result = await request(app!.getHttpServer())
      .post('/v1/admin/photos/collection')
      .set(auth())
      .send({
        character_id: character,
        kind: 'diamond',
        photos: rows.map(({ id, revision, diamond_price }) => ({
          id,
          revision,
          diamond_price,
        })),
      })
      .expect(201);
    expect(result.body.items.map((p: { id: string }) => p.id)).toEqual([
      photoA,
      photoB,
    ]);
    const audit = await database.client
      .from('companion_admin_audit')
      .select('id')
      .in('actor_id', identities);
    expect(audit.error).toBeNull();
    expect(audit.data).toEqual([]);
  });
  it('rejects unauthorized, stale, incomplete and duplicate collection snapshots', async () => {
    const rows = (await snapshot()).map(({ id, revision, diamond_price }) => ({
      id,
      revision,
      diamond_price,
    }));
    const input = { character_id: character, kind: 'diamond', photos: rows };
    await request(app!.getHttpServer())
      .post('/v1/admin/photos/collection')
      .send(input)
      .expect(401);
    for (const role of ['viewer', 'editor'])
      await request(app!.getHttpServer())
        .post('/v1/admin/photos/collection')
        .set(auth(role))
        .send(input)
        .expect(403);
    await request(app!.getHttpServer())
      .post('/v1/admin/photos/collection')
      .set(auth())
      .send({ ...input, photos: rows.slice(0, 1) })
      .expect(409);
    await request(app!.getHttpServer())
      .post('/v1/admin/photos/collection')
      .set(auth())
      .send({ ...input, photos: [rows[0], rows[0]] })
      .expect(400);
    await request(app!.getHttpServer())
      .post('/v1/admin/photos/collection')
      .set(auth())
      .send({
        ...input,
        photos: rows.map((r) => ({ ...r, revision: r.revision + 1 })),
      })
      .expect(409);
  });
  it('validates assets and write permissions before appending, without orphan photo records', async () => {
    const input = {
      id: randomUUID(),
      character_id: character,
      kind: 'diamond',
      object_key: `admin/${sessions.admin!.id}/${randomUUID()}.jpg`,
    };
    await request(app!.getHttpServer())
      .post('/v1/admin/photos/append')
      .set(auth('viewer'))
      .send(input)
      .expect(403);
    await request(app!.getHttpServer())
      .post('/v1/admin/photos/append')
      .set(auth())
      .send(input)
      .expect(400);
    expect((await snapshot()).map((p) => p.id)).toEqual([photoA, photoB]);
  });
  it('rejects unauthorized, stale and incomplete deletions', async () => {
    const rows = (await snapshot()).map(({ id, revision, diamond_price }) => ({
      id,
      revision,
      diamond_price,
    }));
    const input = {
      id: photoA,
      character_id: character,
      kind: 'diamond',
      photos: rows,
    };
    await request(app!.getHttpServer())
      .post('/v1/admin/photos/delete')
      .send(input)
      .expect(401);
    for (const role of ['viewer', 'editor'])
      await request(app!.getHttpServer())
        .post('/v1/admin/photos/delete')
        .set(auth(role))
        .send(input)
        .expect(403);
    await request(app!.getHttpServer())
      .post('/v1/admin/photos/delete')
      .set(auth())
      .send({ ...input, photos: rows.slice(0, 1) })
      .expect(409);
    await request(app!.getHttpServer())
      .post('/v1/admin/photos/delete')
      .set(auth())
      .send({
        ...input,
        photos: rows.map((p) => ({ ...p, revision: p.revision + 1 })),
      })
      .expect(409);
    await request(app!.getHttpServer())
      .post('/v1/admin/photos/delete')
      .set(auth())
      .send({ ...input, id: randomUUID() })
      .expect(400);
    expect((await snapshot()).map((p) => p.id)).toEqual([photoA, photoB]);
  });
  it('omits retired photos and metadata, and safely retries a completed deletion without another audit', async () => {
    const rows = (await snapshot()).map(({ id, revision, diamond_price }) => ({
      id,
      revision,
      diamond_price,
    }));
    // This is a temporary fixture retirement. The mutation/audit transaction itself
    // is covered by rollback-only real SQL assertions, keeping append-only audits clean.
    const retired = await database.client
      .from('companion_photos')
      .update({ deleted_at: new Date().toISOString(), published: false })
      .eq('id', photoB);
    expect(retired.error).toBeNull();
    const result = await request(app!.getHttpServer())
      .post('/v1/admin/photos/delete')
      .set(auth())
      .send({
        id: photoB,
        character_id: character,
        kind: 'diamond',
        photos: rows,
      })
      .expect(201);
    expect(result.body.items.map((p: { id: string }) => p.id)).toEqual([
      photoA,
    ]);
    const current = await request(app!.getHttpServer())
      .get(`/v1/admin/photos?characterId=${character}&ordered=1`)
      .set(auth())
      .expect(200);
    expect(current.body.items.map((p: { id: string }) => p.id)).toEqual([
      photoA,
    ]);
    expect(current.body.items.every((p: object) => !('deleted_at' in p))).toBe(
      true,
    );
    const audit = await database.client
      .from('companion_admin_audit')
      .select('id')
      .in('actor_id', identities);
    expect(audit.error).toBeNull();
    expect(audit.data).toEqual([]);
  });
});
