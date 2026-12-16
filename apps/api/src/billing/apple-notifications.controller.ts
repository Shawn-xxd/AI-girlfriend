import {
  Environment,
  InAppOwnershipType,
  NotificationTypeV2,
  SignedDataVerifier,
  VerificationException,
  VerificationStatus,
  type JWSTransactionDecodedPayload,
  type ResponseBodyV2DecodedPayload,
} from '@apple/app-store-server-library';
import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Inject,
  Post,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database.service';
import { appleRootCa } from './apple-root-ca';
import {
  applePaymentEnvironment,
  isAppleSubscriptionProduct,
} from './payment-environment';

const bodySchema = z.object({ signedPayload: z.string().min(1).max(80_000) });

export function appleWalletAction(
  notice: ResponseBodyV2DecodedPayload,
  transaction: JWSTransactionDecodedPayload,
  environment: ReturnType<typeof applePaymentEnvironment>,
) {
  const action =
    notice.notificationType === NotificationTypeV2.REFUND
      ? 'refund'
      : notice.notificationType === NotificationTypeV2.REFUND_REVERSED
        ? 'reinstate'
        : null;
  if (
    !action ||
    !isAppleSubscriptionProduct(transaction.productId) ||
    transaction.inAppOwnershipType === InAppOwnershipType.FAMILY_SHARED
  )
    return null;
  const transactionId = transaction.transactionId;
  const signedDate = notice.signedDate;
  if (
    !transactionId ||
    !/^[0-9]{1,64}$/.test(transactionId) ||
    signedDate === undefined ||
    !Number.isSafeInteger(signedDate) ||
    signedDate < 1
  )
    throw new BadRequestException('Invalid signed Apple transaction.');
  return {
    p_environment: environment,
    p_transaction: transactionId,
    p_product: transaction.productId,
    p_actor: null,
    p_action: action,
    p_signed_at: signedDate,
  };
}

@Controller('billing/apple/notifications')
export class AppleNotificationsController {
  private readonly environment = applePaymentEnvironment();
  private readonly verifier = new SignedDataVerifier(
    [appleRootCa],
    true,
    this.environment === 'SANDBOX'
      ? Environment.SANDBOX
      : Environment.PRODUCTION,
    'com.tempta.ai',
    6847125895,
  );

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  @Post()
  @HttpCode(200)
  async handle(@Body() body: unknown) {
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Invalid Apple notification.');

    let action;
    try {
      const notice = await this.verifier.verifyAndDecodeNotification(
        parsed.data.signedPayload,
      );
      if (
        notice.notificationType === NotificationTypeV2.REFUND ||
        notice.notificationType === NotificationTypeV2.REFUND_REVERSED
      ) {
        if (!notice.data?.signedTransactionInfo)
          throw new BadRequestException('Apple transaction is missing.');
        const transaction = await this.verifier.verifyAndDecodeTransaction(
          notice.data.signedTransactionInfo,
        );
        action = appleWalletAction(notice, transaction, this.environment);
      }
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      if (
        error instanceof VerificationException &&
        error.status !== VerificationStatus.RETRYABLE_VERIFICATION_FAILURE
      )
        throw new UnauthorizedException(
          'Apple signature could not be verified.',
        );
      throw new ServiceUnavailableException(
        'Apple verification temporarily unavailable.',
      );
    }

    if (action) {
      const { error } = await this.database.client.rpc(
        'companion_reconcile_apple_wallet_v2',
        action,
      );
      if (error)
        throw new ServiceUnavailableException(
          'Apple notification could not be processed.',
        );
    }
    return { received: true };
  }
}
