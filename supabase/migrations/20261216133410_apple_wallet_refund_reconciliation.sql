BEGIN;
SELECT pg_advisory_xact_lock(740831501);
DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.companion_schema_migrations WHERE version='20261216132710' AND checksum='4463025d204d54e32a120fa7f145f1cd79f2adfe720da6483e220c55a9bb324f') THEN RAISE EXCEPTION 'Apple subscription wallet migration missing'; END IF;
  IF EXISTS(SELECT 1 FROM public.companion_schema_migrations WHERE version='20261216133410' AND checksum<>'7d29435e91d1e7c94b9df512649025c1312b0f0a5f5254873191350b212cbbf8') THEN RAISE EXCEPTION 'Migration checksum mismatch'; END IF;
END $$;
-- BEGIN MIGRATION BODY
-- Previously observed purchases remain consumed across the upgrade, even if
-- their wallet credit was removed by account deletion.
ALTER TABLE companion_private.apple_subscription_wallet
  ADD COLUMN IF NOT EXISTS purchase_seen boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS purchase_owner uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS refund_signed_at bigint;

CREATE OR REPLACE FUNCTION public.companion_reconcile_apple_wallet_v2(
  p_environment text, p_transaction text, p_product text, p_actor uuid,
  p_action text, p_signed_at bigint
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  diamonds integer;
  payment_key text;
  reference text;
  prior companion_private.apple_subscription_wallet;
  owner_id uuid;
  active_credit uuid;
BEGIN
  diamonds := CASE p_product
    WHEN 'com.tempta.ai.premium.monthly' THEN 4000
    WHEN 'com.tempta.ai.premium.yearly' THEN 48000
  END;
  IF diamonds IS NULL OR p_environment IS NULL OR p_environment NOT IN ('SANDBOX','PRODUCTION')
    OR p_transaction IS NULL OR p_transaction !~ '^[0-9]{1,64}$'
    OR p_action IS NULL OR p_action NOT IN ('purchase','refund','reinstate')
    OR (p_action = 'purchase' AND (p_actor IS NULL OR p_signed_at IS NOT NULL))
    OR (p_action <> 'purchase' AND (p_actor IS NOT NULL OR p_signed_at IS NULL OR p_signed_at < 1))
  THEN RAISE EXCEPTION 'INVALID_APPLE_WALLET_EVENT' USING ERRCODE='PT400'; END IF;

  payment_key := encode(sha256(convert_to(p_environment || '/' || p_transaction,'UTF8')),'hex');
  reference := 'apple-subscription-v2/' || payment_key;
  PERFORM pg_advisory_xact_lock(hashtextextended(payment_key,740831510));
  INSERT INTO companion_private.apple_subscription_wallet(transaction_hash,product_id,purchase_seen)
    VALUES(payment_key,p_product,false) ON CONFLICT DO NOTHING;
  SELECT * INTO STRICT prior FROM companion_private.apple_subscription_wallet
    WHERE transaction_hash=payment_key;
  IF prior.product_id <> p_product THEN
    RAISE EXCEPTION 'APPLE_WALLET_PRODUCT_CONFLICT' USING ERRCODE='PT409';
  END IF;

  IF p_action = 'purchase' THEN
    IF prior.purchase_seen THEN RETURN; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(p_actor::text,740831509));
    IF EXISTS(SELECT 1 FROM auth.users WHERE id=p_actor) THEN
      owner_id := p_actor;
      IF NOT prior.refunded THEN
        INSERT INTO public.companion_users(id) VALUES(owner_id) ON CONFLICT DO NOTHING;
        active_credit := public.companion_credit_wallet_v1(owner_id,diamonds,reference);
      END IF;
    END IF;
    UPDATE companion_private.apple_subscription_wallet
      SET purchase_seen=true,purchase_owner=owner_id,credit_id=active_credit
      WHERE transaction_hash=payment_key;
    RETURN;
  END IF;

  IF prior.refund_signed_at > p_signed_at OR (
    prior.refund_signed_at = p_signed_at AND (prior.refunded OR p_action = 'reinstate')
  ) THEN RETURN; END IF;

  owner_id := prior.purchase_owner;
  IF owner_id IS NULL THEN
    -- Older rows did not store the guest separately from the credit.
    SELECT user_id INTO owner_id FROM public.companion_wallet_transactions WHERE id=prior.credit_id;
  END IF;
  IF owner_id IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(owner_id::text,740831509));
  END IF;
  SELECT credit_id INTO active_credit FROM companion_private.apple_subscription_wallet
    WHERE transaction_hash=payment_key;

  IF p_action = 'refund' AND NOT prior.refunded AND active_credit IS NOT NULL THEN
    PERFORM public.companion_reverse_credit_v1(active_credit,reference || '/refund/' || p_signed_at);
  ELSIF p_action = 'reinstate' AND prior.refunded AND owner_id IS NOT NULL
    AND EXISTS(SELECT 1 FROM auth.users WHERE id=owner_id) THEN
    INSERT INTO public.companion_users(id) VALUES(owner_id) ON CONFLICT DO NOTHING;
    active_credit := public.companion_credit_wallet_v1(owner_id,diamonds,reference || '/reinstate/' || p_signed_at);
  END IF;

  UPDATE companion_private.apple_subscription_wallet
    SET refunded=(p_action = 'refund'),refund_signed_at=p_signed_at,credit_id=active_credit
    WHERE transaction_hash=payment_key;
END $$;
REVOKE ALL ON FUNCTION public.companion_reconcile_apple_wallet_v2(text,text,text,uuid,text,bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.companion_reconcile_apple_wallet_v2(text,text,text,uuid,text,bigint)
  TO service_role;
-- END MIGRATION BODY
INSERT INTO public.companion_schema_migrations(version, checksum)
VALUES ('20261216133410', '7d29435e91d1e7c94b9df512649025c1312b0f0a5f5254873191350b212cbbf8') ON CONFLICT (version) DO NOTHING;
NOTIFY pgrst, 'reload schema';
COMMIT;
