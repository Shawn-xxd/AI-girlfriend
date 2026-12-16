import type { PurchasesOffering } from 'react-native-purchases';

export const membershipProducts = {
  monthly: 'com.tempta.ai.premium.monthly',
  yearly: 'com.tempta.ai.premium.yearly',
} as const;

export function membershipCatalog(offering: PurchasesOffering | null) {
  const packageFor = (period: keyof typeof membershipProducts) => {
    const packageId = period === 'monthly' ? '$rc_monthly' : '$rc_annual';
    const matches = offering?.availablePackages.filter(
      (item) => item.identifier === packageId,
    );
    if (matches?.length !== 1)
      throw new Error('The App Store membership offering is incomplete.');
    const item = matches[0]!;
    if (item.product.identifier !== membershipProducts[period])
      throw new Error('The App Store membership offering is incomplete.');
    if (
      item.product.subscriptionPeriod !==
        (period === 'monthly' ? 'P1M' : 'P1Y') ||
      item.product.price <= 0 ||
      !Number.isFinite(item.product.price) ||
      !item.product.priceString ||
      !item.product.currencyCode
    )
      throw new Error('The App Store membership product is invalid.');
    return item;
  };
  const monthly = packageFor('monthly');
  const yearly = packageFor('yearly');
  const saving =
    monthly.product.currencyCode === yearly.product.currencyCode
      ? Math.round(
          (1 - yearly.product.price / (monthly.product.price * 12)) * 100,
        )
      : 0;
  return {
    monthly,
    yearly,
    saving: saving > 0 ? `SAVE ${saving}%` : null,
  };
}
