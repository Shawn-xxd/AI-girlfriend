export interface AccountDeletionIntent {
  owner: string;
  token: string;
  conversations: string[];
  serverDeleted: boolean;
}

/** Keep credentials and the confirmed intent until server deletion is verified.
 * A durable completion flag allows local cleanup to resume after a restart. */
export async function finishAccountDeletion(
  intent: AccountDeletionIntent,
  operations: {
    eraseRemote(intent: AccountDeletionIntent): Promise<void>;
    saveIntent(intent: AccountDeletionIntent): Promise<void>;
    clearLocal(intent: AccountDeletionIntent): Promise<void>;
    discardSession(): Promise<void>;
    resetOnboarding(): Promise<void>;
    clearIntent(): Promise<void>;
    restart(): Promise<void>;
  },
) {
  if (!intent.serverDeleted) {
    await operations.eraseRemote(intent);
    intent = { ...intent, serverDeleted: true };
    await operations.saveIntent(intent);
  }
  await operations.clearLocal(intent);
  await operations.discardSession();
  await operations.resetOnboarding();
  await operations.clearIntent();
  await operations.restart();
}
