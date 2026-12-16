BEGIN;
DO $$
DECLARE
  buyer uuid := gen_random_uuid();
  other_guest uuid := gen_random_uuid();
  monthly text := 'com.tempta.ai.premium.monthly';
  period_a text := '170000000000001';
  period_b text := '170000000000002';
  period_c text := '170000000000003';
  period_d text := '170000000000004';
BEGIN
  INSERT INTO auth.users(id) VALUES(buyer),(other_guest);
  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_a,monthly,buyer,'purchase',NULL);
  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_b,monthly,buyer,'purchase',NULL);
  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_a,monthly,NULL,'refund',150);
  IF (public.companion_wallet_snapshot_v1(buyer)->>'availableDiamonds')::int <> 4000
  THEN RAISE EXCEPTION 'Refund did not target the earlier subscription period'; END IF;

  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_a,monthly,NULL,'reinstate',160);
  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_a,monthly,NULL,'reinstate',160);
  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_a,monthly,NULL,'refund',150);
  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_a,monthly,other_guest,'purchase',NULL);
  IF (public.companion_wallet_snapshot_v1(buyer)->>'availableDiamonds')::int <> 8000
    OR EXISTS(SELECT 1 FROM public.companion_wallet_transactions WHERE user_id=other_guest)
  THEN RAISE EXCEPTION 'Duplicate or stale notifications changed the refund reversal'; END IF;
  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_a,monthly,NULL,'refund',170);
  IF (public.companion_wallet_snapshot_v1(buyer)->>'availableDiamonds')::int <> 4000
  THEN RAISE EXCEPTION 'Second refund did not reverse the replacement credit'; END IF;

  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_c,monthly,NULL,'refund',180);
  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_c,monthly,buyer,'purchase',NULL);
  IF (public.companion_wallet_snapshot_v1(buyer)->>'availableDiamonds')::int <> 4000
  THEN RAISE EXCEPTION 'Delayed purchase recredited an already refunded transaction'; END IF;
  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_c,monthly,NULL,'reinstate',190);
  IF (public.companion_wallet_snapshot_v1(buyer)->>'availableDiamonds')::int <> 8000
  THEN RAISE EXCEPTION 'Refund reversal did not credit the recorded buyer'; END IF;

  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_d,monthly,NULL,'reinstate',210);
  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_d,monthly,NULL,'refund',200);
  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_d,monthly,buyer,'purchase',NULL);
  IF (public.companion_wallet_snapshot_v1(buyer)->>'availableDiamonds')::int <> 12000
  THEN RAISE EXCEPTION 'An older refund erased a refund reversal received first'; END IF;

  DELETE FROM auth.users WHERE id=buyer;
  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_a,monthly,NULL,'reinstate',220);
  PERFORM public.companion_reconcile_apple_wallet_v2('SANDBOX',period_a,monthly,other_guest,'purchase',NULL);
  IF EXISTS(SELECT 1 FROM public.companion_users WHERE id=buyer)
    OR EXISTS(SELECT 1 FROM public.companion_wallet_transactions WHERE user_id=other_guest)
  THEN RAISE EXCEPTION 'Refund reversal after deletion reassigned a purchase'; END IF;
END $$;
ROLLBACK;
