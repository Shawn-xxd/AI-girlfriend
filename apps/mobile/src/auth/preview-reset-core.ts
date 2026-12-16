import type { AuthStorage } from './storage-core';

export function canResetTestGuest(variant: unknown) {
  return variant === 'preview' || variant === 'billing-sandbox';
}

export function assertPreviewResetAllowed(variant: unknown) {
  if (!canResetTestGuest(variant))
    throw new Error(
      'Starting as a new user is available only in the test app.',
    );
}

/** Explicit user reset only; ordinary lost sessions still fail closed. */
export async function discardPreviewGuestCredentials(input: {
  variant: unknown;
  auth: {
    signOut(options: { scope: 'local' }): Promise<{ error: unknown }>;
  };
  storage: AuthStorage;
  sessionKey: string;
}) {
  assertPreviewResetAllowed(input.variant);
  const result = await input.auth.signOut({ scope: 'local' });
  if (result.error) throw new Error('Unable to reset the guest session.');
  await input.storage.removeItem(`${input.sessionKey}-identity`);
  if (
    (await input.storage.getItem(input.sessionKey)) !== null ||
    (await input.storage.getItem(`${input.sessionKey}-identity`)) !== null
  )
    throw new Error('Unable to clear the guest session.');
}

export async function runPreviewUserReset(
  variant: unknown,
  operations: {
    prepare(): Promise<void>;
    discardSession(): Promise<void>;
    resetOnboarding(): Promise<void>;
    clearCache(): void;
    restart(): Promise<void>;
  },
) {
  assertPreviewResetAllowed(variant);
  await operations.prepare();
  await operations.discardSession();
  await operations.resetOnboarding();
  operations.clearCache();
  await operations.restart();
}
