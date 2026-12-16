BEGIN;
SELECT pg_advisory_xact_lock(740831501);
DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.companion_schema_migrations WHERE version='20261208010718' AND checksum='b214353d8520edbe42e5726b8312efa797125724621b59b3efbe8bc0ca62880a') THEN RAISE EXCEPTION 'Account deletion migration missing'; END IF;
  IF EXISTS(SELECT 1 FROM public.companion_schema_migrations WHERE version='20261216132710' AND checksum<>'4463025d204d54e32a120fa7f145f1cd79f2adfe720da6483e220c55a9bb324f') THEN RAISE EXCEPTION 'Migration checksum mismatch'; END IF;
END $$;
-- BEGIN MIGRATION BODY
-- Keep a transaction fingerprint after account deletion so an old purchase
-- cannot be credited again when its subscription moves to a different guest.
CREATE TABLE IF NOT EXISTS companion_private.apple_subscription_wallet (
  transaction_hash text PRIMARY KEY,
  product_id text NOT NULL,
  credit_id uuid REFERENCES public.companion_wallet_transactions(id) ON DELETE SET NULL,
  refunded boolean NOT NULL DEFAULT false
);
ALTER TABLE companion_private.apple_subscription_wallet ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON companion_private.apple_subscription_wallet FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.companion_apply_apple_subscription_wallet_v1(
  p_environment text, p_transaction text, p_product text, p_actor uuid, p_refund boolean
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  diamonds integer;
  payment_key text;
  reference text;
  prior companion_private.apple_subscription_wallet;
  credit_owner uuid;
BEGIN
  diamonds := CASE p_product
    WHEN 'com.tempta.ai.premium.monthly' THEN 4000
    WHEN 'com.tempta.ai.premium.yearly' THEN 48000
  END;
  IF diamonds IS NULL OR p_environment IS NULL OR p_environment NOT IN ('SANDBOX', 'PRODUCTION')
    OR p_transaction IS NULL OR p_transaction !~ '^[0-9]{1,64}$'
    OR p_refund IS NULL OR (NOT p_refund AND p_actor IS NULL) THEN
    RAISE EXCEPTION 'INVALID_APPLE_WALLET_TRANSACTION' USING ERRCODE='PT400';
  END IF;
  payment_key := encode(sha256(convert_to(p_environment || '/' || p_transaction, 'UTF8')), 'hex');
  reference := 'apple-subscription-v1/' || payment_key;
  PERFORM pg_advisory_xact_lock(hashtextextended(payment_key, 740831510));

  SELECT * INTO prior FROM companion_private.apple_subscription_wallet AS payment
    WHERE payment.transaction_hash = payment_key;
  IF FOUND THEN
    IF prior.product_id <> p_product THEN
      RAISE EXCEPTION 'APPLE_WALLET_PRODUCT_CONFLICT' USING ERRCODE='PT409';
    END IF;
    IF NOT p_refund OR prior.refunded THEN RETURN; END IF;

    SELECT user_id INTO credit_owner FROM public.companion_wallet_transactions WHERE id = prior.credit_id;
    IF FOUND THEN
      -- Serialize with account deletion before updating any row that deletion can touch.
      PERFORM pg_advisory_xact_lock(hashtextextended(credit_owner::text, 740831509));
      IF EXISTS(SELECT 1 FROM public.companion_wallet_transactions WHERE id = prior.credit_id) THEN
        PERFORM public.companion_reverse_credit_v1(prior.credit_id, reference);
      END IF;
    END IF;
    UPDATE companion_private.apple_subscription_wallet AS payment SET refunded = true
      WHERE payment.transaction_hash = payment_key;
    RETURN;
  END IF;

  IF p_refund THEN
    -- A delayed purchase event must not grant credits after its refund arrived.
    INSERT INTO companion_private.apple_subscription_wallet(transaction_hash, product_id, refunded)
      VALUES (payment_key, p_product, true);
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_actor::text, 740831509));
  IF EXISTS(SELECT 1 FROM auth.users WHERE id = p_actor) THEN
    INSERT INTO public.companion_users(id) VALUES (p_actor) ON CONFLICT DO NOTHING;
    prior.credit_id := public.companion_credit_wallet_v1(p_actor, diamonds, reference);
  END IF;
  INSERT INTO companion_private.apple_subscription_wallet(transaction_hash, product_id, credit_id)
    VALUES (payment_key, p_product, prior.credit_id);
END $$;
REVOKE ALL ON FUNCTION public.companion_apply_apple_subscription_wallet_v1(text,text,text,uuid,boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.companion_apply_apple_subscription_wallet_v1(text,text,text,uuid,boolean)
  TO service_role;
-- END MIGRATION BODY
INSERT INTO public.companion_schema_migrations(version, checksum)
VALUES ('20261216132710', '4463025d204d54e32a120fa7f145f1cd79f2adfe720da6483e220c55a9bb324f') ON CONFLICT (version) DO NOTHING;
NOTIFY pgrst, 'reload schema';
COMMIT;
