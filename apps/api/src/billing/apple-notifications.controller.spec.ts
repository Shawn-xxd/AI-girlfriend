import { expect, it } from '@jest/globals';
import { NotificationTypeV2 } from '@apple/app-store-server-library';
import { appleWalletAction } from './apple-notifications.controller';

const transaction = {
  transactionId: '150000000000003',
  originalTransactionId: '150000000000001',
  productId: 'com.tempta.ai.premium.yearly',
  signedDate: 100,
};

it('targets the refunded period and orders changes using the notification signature date', () => {
  const notice = {
    notificationType: NotificationTypeV2.REFUND,
    signedDate: 200,
  };
  expect(appleWalletAction(notice, transaction, 'SANDBOX')).toEqual({
    p_environment: 'SANDBOX',
    p_transaction: transaction.transactionId,
    p_product: transaction.productId,
    p_actor: null,
    p_action: 'refund',
    p_signed_at: 200,
  });
  expect(
    appleWalletAction(
      {
        ...notice,
        notificationType: NotificationTypeV2.REFUND_REVERSED,
      },
      transaction,
      'PRODUCTION',
    ),
  ).toMatchObject({ p_action: 'reinstate' });
});
