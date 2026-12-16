import { expect, it } from '@jest/globals';
import { verifiedMembership } from './membership.controller';

const product = 'com.tempta.ai.premium.monthly';
const now = Date.parse('2026-12-16T00:00:00Z');
const expiry = '2027-01-16T00:00:00Z';

function state(subscription = {}) {
  return {
    subscriber: {
      entitlements: {
        premium: { product_identifier: product, expires_date: expiry },
      },
      subscriptions: {
        [product]: {
          store: 'app_store',
          is_sandbox: false,
          expires_date: expiry,
          ...subscription,
        },
      },
    },
  };
}

it('recognizes current Apple access and rejects refunded or sandbox purchases', () => {
  expect(verifiedMembership(state(), now)).toEqual({ active: true });
  expect(verifiedMembership(state({ is_sandbox: true }), now)).toEqual({
    active: false,
  });
  expect(verifiedMembership(state({ refunded_at: expiry }), now)).toEqual({
    active: false,
  });
  expect(verifiedMembership(state(), Date.parse(expiry))).toEqual({
    active: false,
  });
});

it('keeps sandbox membership verification separate from production', () => {
  expect(
    verifiedMembership(state({ is_sandbox: true }), now, 'sandbox'),
  ).toEqual({
    active: true,
  });
  expect(verifiedMembership(state(), now, 'sandbox')).toEqual({
    active: false,
  });
});
