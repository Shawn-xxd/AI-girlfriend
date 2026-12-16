import { expect, it } from '@jest/globals';
import { walletAction } from './revenuecat-webhook.controller';

const actor = '7102b46b-9ee5-4c42-a9f3-005ca51ee124';
const event = {
  app_id: 'app18344e3a35',
  store: 'APP_STORE',
  environment: 'PRODUCTION',
  type: 'INITIAL_PURCHASE',
  transaction_id: '150000000000001',
  product_id: 'com.tempta.ai.premium.monthly',
  app_user_id: actor,
  period_type: 'NORMAL',
  price: 12.99,
};

it('maps paid Apple purchases and renewals to stable wallet transaction IDs', () => {
  const purchase = walletAction({ event }, 'PRODUCTION');
  expect(purchase).toEqual({
    p_actor: actor,
    p_environment: 'PRODUCTION',
    p_product: event.product_id,
    p_refund: false,
    p_transaction: event.transaction_id,
  });
  expect(
    walletAction({ event: { ...event, type: 'RENEWAL' } }, 'PRODUCTION'),
  ).toEqual(purchase);
});

it('processes refunds even after a transfer and skips routine cancellations', () => {
  const cancellation = { ...event, type: 'CANCELLATION', app_user_id: null };
  expect(
    walletAction(
      {
        event: {
          ...cancellation,
          cancel_reason: 'CUSTOMER_SUPPORT',
          price: null,
        },
      },
      'PRODUCTION',
    ),
  ).toMatchObject({ p_actor: null, p_refund: true });
  expect(
    walletAction(
      {
        event: { ...cancellation, cancel_reason: 'UNSUBSCRIBE' },
      },
      'PRODUCTION',
    ),
  ).toBeNull();
});

it('does not credit transfers, free trials, family shares, or sandbox orders to production', () => {
  for (const changes of [
    { type: 'TRANSFER' },
    { period_type: 'TRIAL' },
    { is_family_share: true },
    { environment: 'SANDBOX' },
    { app_id: 'another-app' },
    { app_user_id: '$RCAnonymousID:another-user' },
  ]) {
    expect(
      walletAction({ event: { ...event, ...changes } }, 'PRODUCTION'),
    ).toBeNull();
  }
  expect(walletAction({ event }, 'SANDBOX')).toBeNull();
});
