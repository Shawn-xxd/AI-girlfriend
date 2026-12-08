import { jest } from '@jest/globals';
import {
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import type { DatabaseService } from '../database.service';
import { UsersService } from './users.service';
import { AccountDeletionGuard } from './account-deletion.guard';
const id = '00000000-0000-4000-8000-000000000001';
function setup() {
  const getUser = jest
    .fn<() => Promise<unknown>>()
    .mockResolvedValue({ data: { user: { id } }, error: null });
  const getClaims = jest
    .fn<() => Promise<unknown>>()
    .mockResolvedValue({ data: { claims: { sub: id } }, error: null });
  const rpc = jest
    .fn<() => Promise<unknown>>()
    .mockResolvedValue({ data: true, error: null });
  const getUserById = jest.fn<() => Promise<unknown>>().mockResolvedValue({
    data: { user: { id, app_metadata: {} } },
    error: null,
  });
  const deleteUser = jest
    .fn<() => Promise<unknown>>()
    .mockResolvedValue({ error: null });
  const readiness = jest.fn<() => Promise<void>>().mockResolvedValue();
  const db = {
    checkReadiness: readiness,
    client: {
      auth: { getUser, getClaims, admin: { getUserById, deleteUser } },
      rpc,
    },
  } as unknown as DatabaseService;
  const req: {
    headers: Record<string, string>;
    authUserId?: string;
    accountAlreadyDeleted?: boolean;
  } = { headers: { authorization: 'Bearer fixture-token' } };
  const ctx = {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return {
    readiness,
    getUser,
    getClaims,
    rpc,
    getUserById,
    deleteUser,
    req,
    ctx,
    guard: new AccountDeletionGuard(db),
    service: new UsersService(db),
  };
}
it('permanently deletes only the verified product identity through the official Auth API', async () => {
  const t = setup();
  expect(await t.guard.canActivate(t.ctx)).toBe(true);
  expect(t.req.authUserId).toBe(id);
  expect(await t.service.deleteAccount(id)).toEqual({ deleted: true });
  expect(t.deleteUser).toHaveBeenCalledWith(id, false);
});
it('hides upstream details and does not report success if atomic deletion fails', async () => {
  const t = setup();
  t.deleteUser.mockResolvedValue({
    error: new Error('private backend detail'),
  });
  await expect(t.service.deleteAccount(id)).rejects.toBeInstanceOf(
    ServiceUnavailableException,
  );
});
it('protects administrator identities and their shared uploads', async () => {
  const t = setup();
  t.getUserById.mockResolvedValue({
    data: { user: { id, app_metadata: { companion_admin_role: 'admin' } } },
    error: null,
  });
  await expect(t.service.deleteAccount(id)).rejects.toBeInstanceOf(
    ForbiddenException,
  );
  expect(t.deleteUser).not.toHaveBeenCalled();
});
it('acknowledges a previously completed deletion only after cryptographic verification and a matching marker', async () => {
  const t = setup();
  t.getUser.mockResolvedValue({ data: { user: null }, error: { status: 401 } });
  expect(await t.guard.canActivate(t.ctx)).toBe(true);
  expect(t.getClaims).toHaveBeenCalledWith('fixture-token', {
    allowExpired: true,
  });
  expect(t.req.accountAlreadyDeleted).toBe(true);
  expect(t.req.authUserId).toBe(id);
  expect(t.rpc).toHaveBeenCalledWith('companion_account_deleted_v1', {
    p_actor: id,
  });
});
it('never treats a forged token, an expired live account or a missing header as completed deletion', async () => {
  for (const mode of ['forged', 'live', 'missing']) {
    const t = setup();
    t.getUser.mockResolvedValue({
      data: { user: null },
      error: { status: 401 },
    });
    if (mode === 'forged')
      t.getClaims.mockResolvedValue({ data: null, error: { status: 401 } });
    if (mode === 'live') t.rpc.mockResolvedValue({ data: false, error: null });
    if (mode === 'missing') t.req.headers = {};
    await expect(t.guard.canActivate(t.ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(t.deleteUser).not.toHaveBeenCalled();
  }
});
it('does not fall back to stale JWTs during an Auth outage', async () => {
  const t = setup();
  t.getUser.mockResolvedValue({ data: { user: null }, error: { status: 503 } });
  await expect(t.guard.canActivate(t.ctx)).rejects.toBeInstanceOf(
    ServiceUnavailableException,
  );
  expect(t.getClaims).not.toHaveBeenCalled();
});

it('never deletes Auth when the corresponding database migration is not ready', async () => {
  const t = setup();
  t.readiness.mockRejectedValue(new Error('Migration absent'));
  await expect(t.service.deleteAccount(id)).rejects.toBeInstanceOf(
    ServiceUnavailableException,
  );
  expect(t.deleteUser).not.toHaveBeenCalled();
});
