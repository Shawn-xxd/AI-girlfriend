import { expect, it, jest } from '@jest/globals';
import {
  finishAccountDeletion,
  type AccountDeletionIntent,
} from './account-deletion-core';
const intent: AccountDeletionIntent = {
  owner: 'owner',
  token: 'credential',
  conversations: ['thread'],
  serverDeleted: false,
};
function setup() {
  const operations = {
    eraseRemote: jest.fn<() => Promise<void>>().mockResolvedValue(),
    saveIntent: jest
      .fn<(intent: AccountDeletionIntent) => Promise<void>>()
      .mockResolvedValue(),
    clearLocal: jest.fn<() => Promise<void>>().mockResolvedValue(),
    discardSession: jest.fn<() => Promise<void>>().mockResolvedValue(),
    resetOnboarding: jest.fn<() => Promise<void>>().mockResolvedValue(),
    clearIntent: jest.fn<() => Promise<void>>().mockResolvedValue(),
    restart: jest.fn<() => Promise<void>>().mockResolvedValue(),
  };
  return operations;
}
it('does not sign out, reset or clear local history when server deletion fails', async () => {
  const ops = setup();
  ops.eraseRemote.mockRejectedValue(new Error('offline'));
  await expect(finishAccountDeletion(intent, ops)).rejects.toThrow('offline');
  expect(ops.clearLocal).not.toHaveBeenCalled();
  expect(ops.discardSession).not.toHaveBeenCalled();
  expect(ops.clearIntent).not.toHaveBeenCalled();
});
it('persists completion before cleaning local data and leaves a resumable intent if cleanup fails', async () => {
  const ops = setup();
  ops.clearLocal.mockRejectedValue(new Error('disk'));
  await expect(finishAccountDeletion(intent, ops)).rejects.toThrow('disk');
  expect(ops.saveIntent).toHaveBeenCalledWith({
    ...intent,
    serverDeleted: true,
  });
  expect(ops.discardSession).not.toHaveBeenCalled();
  expect(ops.clearIntent).not.toHaveBeenCalled();
});
it('resumes local cleanup after a restart without needing the erased credentials or another deletion', async () => {
  const ops = setup();
  await finishAccountDeletion({ ...intent, serverDeleted: true }, ops);
  expect(ops.eraseRemote).not.toHaveBeenCalled();
  expect(ops.clearLocal).toHaveBeenCalled();
  expect(ops.discardSession).toHaveBeenCalled();
  expect(ops.resetOnboarding).toHaveBeenCalled();
  expect(ops.clearIntent).toHaveBeenCalled();
  expect(ops.restart).toHaveBeenCalled();
});
