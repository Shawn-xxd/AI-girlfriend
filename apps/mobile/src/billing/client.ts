import { NativeModules, Platform } from 'react-native';
import Constants from 'expo-constants';
import { ensureGuestSession } from '../auth/client';
import { membershipCatalog } from './catalog';

const apiKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
export const membershipSdkAvailable =
  Platform.OS === 'ios' &&
  Constants.expoConfig?.ios?.bundleIdentifier === 'com.tempta.ai' &&
  !!NativeModules.RNPurchases &&
  !!apiKey?.startsWith('appl_');

// Serialize identity changes with reads, including explicit preview account resets.
let pending: Promise<unknown> = Promise.resolve();
export function loadMembershipCatalog(owner: string) {
  const request = pending.then(async () => {
    if (!membershipSdkAvailable || !apiKey)
      throw new Error('Membership is unavailable in this build.');
    const session = await ensureGuestSession();
    if (session.user.id !== owner) throw new Error('Account changed.');
    const { default: Purchases } = await import('react-native-purchases');
    if (!(await Purchases.isConfigured())) {
      Purchases.configure({ apiKey, appUserID: owner });
    } else if ((await Purchases.getAppUserID()) !== owner) {
      await Purchases.logIn(owner);
    }
    const offering = await Purchases.getOfferings();
    if ((await ensureGuestSession()).user.id !== owner)
      throw new Error('Account changed.');
    return membershipCatalog(offering.current);
  });
  pending = request.catch(() => undefined);
  return request;
}
