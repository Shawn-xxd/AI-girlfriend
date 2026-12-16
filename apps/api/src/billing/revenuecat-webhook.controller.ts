import { createHash, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  Inject,
  Post,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database.service';

const eventEnvelope = z.object({
  event: z
    .object({
      type: z.string(),
      app_id: z.string().nullish(),
      store: z.string().nullish(),
      environment: z.string().nullish(),
    })
    .passthrough(),
});
const transaction = z.object({
  transaction_id: z.string().regex(/^[0-9]{1,64}$/),
  product_id: z.enum([
    'com.tempta.ai.premium.monthly',
    'com.tempta.ai.premium.yearly',
  ]),
  price: z.number().nullish(),
  price_in_purchased_currency: z.number().nullish(),
  period_type: z.string().nullish(),
  is_family_share: z.boolean().nullish(),
  cancel_reason: z.string().nullish(),
  app_user_id: z.string().nullish(),
});
const guestId = z.string().uuid();

export function walletAction(
  body: unknown,
  environment: 'SANDBOX' | 'PRODUCTION',
) {
  const result = eventEnvelope.safeParse(body);
  if (!result.success)
    throw new BadRequestException('Invalid RevenueCat event.');
  const { event } = result.data;
  if (
    !['INITIAL_PURCHASE', 'RENEWAL', 'CANCELLATION'].includes(event.type) ||
    event.app_id !== 'app18344e3a35' ||
    event.store !== 'APP_STORE' ||
    event.environment !== environment
  )
    return null;

  // Tempta also has separate products for sale. Only these subscriptions grant diamonds.
  if (!transaction.shape.product_id.safeParse(event.product_id).success)
    return null;

  const parsed = transaction.safeParse(event);
  if (!parsed.success)
    throw new BadRequestException('Invalid Apple transaction.');
  const payment = parsed.data;
  if (payment.is_family_share) return null;
  const refund = event.type === 'CANCELLATION';
  const amount = payment.price_in_purchased_currency ?? payment.price;
  if (refund) {
    if (
      payment.cancel_reason !== 'CUSTOMER_SUPPORT' &&
      !(amount != null && amount < 0)
    )
      return null;
  } else if (
    payment.period_type === 'TRIAL' ||
    payment.period_type === 'PROMOTIONAL' ||
    amount == null ||
    amount <= 0
  )
    return null;

  const owner = guestId.safeParse(payment.app_user_id);
  if (!refund && !owner.success) return null;
  return {
    p_environment: environment,
    p_transaction: payment.transaction_id,
    p_product: payment.product_id,
    p_actor: owner.success ? owner.data : null,
    p_refund: refund,
  };
}

function headerDigest(value: string) {
  return createHash('sha256').update(value).digest();
}

@Controller('billing/revenuecat/webhook')
export class RevenueCatWebhookController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  @Post()
  @HttpCode(200)
  async handle(
    @Headers('authorization') header: string | undefined,
    @Body() body: unknown,
  ) {
    const secret = process.env.REVENUECAT_WEBHOOK_SECRET;
    if (!secret || secret.length < 32)
      throw new ServiceUnavailableException(
        'Payment notification handling unavailable.',
      );
    if (
      !header ||
      !timingSafeEqual(headerDigest(header), headerDigest('Bearer ' + secret))
    )
      throw new UnauthorizedException();

    const environment =
      process.env.NODE_ENV === 'staging' &&
      process.env.REVENUECAT_STORE_ENVIRONMENT === 'sandbox'
        ? 'SANDBOX'
        : 'PRODUCTION';
    const action = walletAction(body, environment);
    if (action) {
      const { error } = await this.database.client.rpc(
        'companion_apply_apple_subscription_wallet_v1',
        action,
      );
      if (error)
        throw new ServiceUnavailableException(
          'Payment notification could not be processed.',
        );
    }
    return { received: true };
  }
}
