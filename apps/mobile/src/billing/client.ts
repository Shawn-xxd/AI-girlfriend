import { NativeModules, Platform } from 'react-native';
import Constants from 'expo-constants';
import { ensureGuestSession } from '../auth/client';
import { membershipCatalog, type membershipProducts } from './catalog';

const apiKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
export const membershipSdkAvailable =
  Platform.OS === 'ios' &&
  Constants.expoConfig?.ios?.bundleIdentifier === 'com.tempta.ai' &&
  !!NativeModules.RNPurchases &&
  !!apiKey?.startsWith('appl_');

// Serialize identity changes with reads, including explicit preview account resets.
let pending: Promise<unknown> = Promise.resolve();
type PurchasesSdk = typeof import('react-native-purchases').default;

async function assertOwner(owner: string) {
  if ((await ensureGuestSession()).user.id !== owner)
    throw new Error('Account changed.');
}

function withMembershipSdk<T>(
  owner: string,
  operation: (sdk: PurchasesSdk) => Promise<T>,
) {
  const request = pending.then(async () => {
    if (!membershipSdkAvailable || !apiKey)
      throw new Error('Membership is unavailable in this build.');
    await assertOwner(owner);
    const { default: Purchases } = await import('react-native-purchases');
    if (!(await Purchases.isConfigured())) {
      Purchases.configure({ apiKey, appUserID: owner });
    } else if ((await Purchases.getAppUserID()) !== owner) {
      await Purchases.logIn(owner);
    }
    await assertOwner(owner);
    const result = await operation(Purchases);
    await assertOwner(owner);
    return result;
  });
  pending = request.catch(() => undefined);
  return request;
}

export function loadMembershipCatalog(owner: string) {
  return withMembershipSdk(owner, async (sdk) =>
    membershipCatalog((await sdk.getOfferings()).current),
  );
}

export function purchaseMembership(
  owner: string,
  period: keyof typeof membershipProducts,
) {
  return withMembershipSdk(owner, async (sdk) => {
    const catalog = membershipCatalog((await sdk.getOfferings()).current);
    await assertOwner(owner);
    try {
      await sdk.purchasePackage(catalog[period]);
      return 'completed' as const;
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (code === sdk.PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR)
        return 'cancelled' as const;
      if (code === sdk.PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR)
        return 'pending' as const;
      throw error;
    }
  });
}

// Invoke only from an explicit Restore Purchases action.
export function restoreMembership(owner: string) {
  return withMembershipSdk(owner, (sdk) => sdk.restorePurchases());
}
