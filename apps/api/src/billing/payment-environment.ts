export function applePaymentEnvironment() {
  return process.env.NODE_ENV === 'staging' &&
    process.env.REVENUECAT_STORE_ENVIRONMENT === 'sandbox'
    ? 'SANDBOX'
    : 'PRODUCTION';
}

export function isAppleSubscriptionProduct(value: unknown): value is string {
  return (
    value === 'com.tempta.ai.premium.monthly' ||
    value === 'com.tempta.ai.premium.yearly'
  );
}
