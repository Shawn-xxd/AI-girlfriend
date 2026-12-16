import { expect, it } from '@jest/globals';
import type { PurchasesOffering } from 'react-native-purchases';
import { membershipCatalog, membershipProducts } from './catalog';

function offering(currency = 'CAD') {
  return {
    availablePackages: [
      {
        identifier: '$rc_monthly',
        product: {
          identifier: membershipProducts.monthly,
          price: 17.99,
          priceString: 'CA$17.99',
          currencyCode: currency,
          subscriptionPeriod: 'P1M',
        },
      },
      {
        identifier: '$rc_annual',
        product: {
          identifier: membershipProducts.yearly,
          price: 69.99,
          priceString: 'CA$69.99',
          currencyCode: currency,
          subscriptionPeriod: 'P1Y',
          pricePerMonthString: 'CA$5.83',
        },
      },
    ],
  } as PurchasesOffering;
}
it('uses localized Canadian product prices from the current offering', () => {
  const catalog = membershipCatalog(offering());
  expect(catalog.yearly.product.priceString).toBe('CA$69.99');
  expect(catalog.yearly.product.pricePerMonthString).toBe('CA$5.83');
  expect(catalog.saving).toBe('SAVE 68%');
});
it('rejects the onboarding Test Store identifiers and incomplete Apple offerings', () => {
  const data = offering();
  Object.assign(data.availablePackages[0]!.product, { identifier: 'monthly' });
  expect(() => membershipCatalog(data)).toThrow('incomplete');
  expect(() => membershipCatalog(null)).toThrow('incomplete');
});
it('rejects an incorrect billing period and suppresses cross-currency savings', () => {
  const data = offering();
  Object.assign(data.availablePackages[0]!.product, { currencyCode: 'USD' });
  expect(membershipCatalog(data).saving).toBeNull();
  Object.assign(data.availablePackages[1]!.product, {
    subscriptionPeriod: 'P1M',
  });
  expect(() => membershipCatalog(data)).toThrow('invalid');
});

it('rejects an annual package linked to the monthly Apple product', () => {
  const data = offering();
  Object.assign(data.availablePackages[1]!.product, {
    identifier: membershipProducts.monthly,
  });
  expect(() => membershipCatalog(data)).toThrow('incomplete');
});
