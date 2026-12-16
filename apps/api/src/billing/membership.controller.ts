import {
  Controller,
  Get,
  Header,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import {
  SupabaseAuthGuard,
  type AuthenticatedRequest,
} from '../auth/auth.guard';

import { applePaymentEnvironment } from './payment-environment';

const date = z.string().datetime({ offset: true }).nullable();
const accessPeriod = z.object({
  expires_date: date,
  grace_period_expires_date: date.optional(),
});
const responseSchema = z.object({
  subscriber: z.object({
    entitlements: z.object({
      premium: accessPeriod
        .extend({ product_identifier: z.string() })
        .optional(),
    }),
    subscriptions: z.record(
      z.string(),
      accessPeriod.extend({
        store: z.string(),
        is_sandbox: z.boolean(),
        refunded_at: date.optional(),
      }),
    ),
  }),
});
const appleProducts = new Set([
  'com.tempta.ai.premium.monthly',
  'com.tempta.ai.premium.yearly',
]);

function accessEnd(period: z.infer<typeof accessPeriod>) {
  return Math.max(
    Date.parse(period.expires_date ?? '') || 0,
    Date.parse(period.grace_period_expires_date ?? '') || 0,
  );
}

export function verifiedMembership(
  payload: unknown,
  now: number,
  environment: 'production' | 'sandbox' = 'production',
) {
  const { subscriber } = responseSchema.parse(payload);
  const entitlement = subscriber.entitlements.premium;
  if (!entitlement || !appleProducts.has(entitlement.product_identifier))
    return { active: false };

  const subscription = subscriber.subscriptions[entitlement.product_identifier];
  return {
    active: Boolean(
      subscription &&
        subscription.store === 'app_store' &&
        subscription.is_sandbox === (environment === 'sandbox') &&
        !subscription.refunded_at &&
        Math.min(accessEnd(entitlement), accessEnd(subscription)) > now,
    ),
  };
}

@Controller('billing/membership')
@UseGuards(SupabaseAuthGuard)
export class MembershipController {
  @Get()
  @Header('Cache-Control', 'no-store')
  async status(@Req() request: AuthenticatedRequest) {
    const key = process.env.REVENUECAT_SERVER_API_KEY;
    if (!key?.startsWith('sk_'))
      throw new ServiceUnavailableException(
        'Membership verification unavailable.',
      );

    try {
      const response = await fetch(
        'https://api.revenuecat.com/v1/subscribers/' +
          encodeURIComponent(request.authUserId),
        {
          headers: { Authorization: 'Bearer ' + key },
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
        },
      );
      if (!response.ok) throw new Error('RevenueCat lookup failed');
      const sandbox = applePaymentEnvironment() === 'SANDBOX';
      const status = verifiedMembership(
        await response.json(),
        Date.now(),
        sandbox ? 'sandbox' : 'production',
      );
      return {
        ...status,
        sandboxPurchasesReady:
          sandbox && (process.env.REVENUECAT_WEBHOOK_SECRET?.length ?? 0) >= 32,
      };
    } catch {
      throw new ServiceUnavailableException(
        'Membership verification unavailable.',
      );
    }
  }
}
