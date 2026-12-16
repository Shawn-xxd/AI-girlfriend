BEGIN;
DO $$
DECLARE
  buyer uuid := gen_random_uuid();
  restored_guest uuid := gen_random_uuid();
  monthly text := 'com.tempta.ai.premium.monthly';
  yearly text := 'com.tempta.ai.premium.yearly';
  monthly_tx text := '150000000000001';
  yearly_tx text := '150000000000002';
  late_tx text := '150000000000003';
BEGIN
  INSERT INTO auth.users(id) VALUES (buyer), (restored_guest);
  INSERT INTO public.companion_users(id) VALUES (restored_guest);

  PERFORM public.companion_apply_apple_subscription_wallet_v1('PRODUCTION',monthly_tx,monthly,buyer,false);
  PERFORM public.companion_apply_apple_subscription_wallet_v1('PRODUCTION',monthly_tx,monthly,buyer,false);
  PERFORM public.companion_apply_apple_subscription_wallet_v1('PRODUCTION',monthly_tx,monthly,restored_guest,false);
  IF (public.companion_wallet_snapshot_v1(buyer)->>'availableDiamonds')::int <> 4000
    OR (public.companion_wallet_snapshot_v1(restored_guest)->>'availableDiamonds')::int <> 0
  THEN RAISE EXCEPTION 'Purchase replay or restore duplicated the grant'; END IF;

  PERFORM public.companion_apply_apple_subscription_wallet_v1('PRODUCTION',monthly_tx,monthly,restored_guest,true);
  PERFORM public.companion_apply_apple_subscription_wallet_v1('PRODUCTION',monthly_tx,monthly,NULL,true);
  IF (public.companion_wallet_snapshot_v1(buyer)->>'availableDiamonds')::int <> 0
    OR (SELECT count(*) FROM public.companion_wallet_transactions WHERE user_id=buyer AND kind='reversal' AND amount=-4000) <> 1
    OR EXISTS(SELECT 1 FROM public.companion_wallet_transactions WHERE user_id=restored_guest)
  THEN RAISE EXCEPTION 'Refund did not reverse the original grant exactly once'; END IF;

  PERFORM public.companion_apply_apple_subscription_wallet_v1('PRODUCTION',late_tx,monthly,NULL,true);
  PERFORM public.companion_apply_apple_subscription_wallet_v1('PRODUCTION',late_tx,monthly,buyer,false);
  IF (public.companion_wallet_snapshot_v1(buyer)->>'availableDiamonds')::int <> 0
  THEN RAISE EXCEPTION 'Late purchase credited an already refunded transaction'; END IF;

  PERFORM public.companion_apply_apple_subscription_wallet_v1('PRODUCTION',yearly_tx,yearly,buyer,false);
  IF (public.companion_wallet_snapshot_v1(buyer)->>'availableDiamonds')::int <> 48000
  THEN RAISE EXCEPTION 'Annual subscription grant is incorrect'; END IF;

  DELETE FROM auth.users WHERE id=buyer;
  PERFORM public.companion_apply_apple_subscription_wallet_v1('PRODUCTION',yearly_tx,yearly,restored_guest,false);
  PERFORM public.companion_apply_apple_subscription_wallet_v1('PRODUCTION',yearly_tx,yearly,buyer,true);
  IF (public.companion_wallet_snapshot_v1(restored_guest)->>'availableDiamonds')::int <> 0
    OR EXISTS(SELECT 1 FROM public.companion_users WHERE id=buyer)
  THEN RAISE EXCEPTION 'Account deletion lost payment deduplication or resurrected the buyer'; END IF;

  PERFORM public.companion_apply_apple_subscription_wallet_v1('SANDBOX',yearly_tx,yearly,restored_guest,false);
  IF (public.companion_wallet_snapshot_v1(restored_guest)->>'availableDiamonds')::int <> 48000
  THEN RAISE EXCEPTION 'Sandbox and production transaction IDs collided'; END IF;

  IF has_function_privilege('authenticated','public.companion_apply_apple_subscription_wallet_v1(text,text,text,uuid,boolean)','EXECUTE')
    OR has_function_privilege('anon','public.companion_apply_apple_subscription_wallet_v1(text,text,text,uuid,boolean)','EXECUTE')
    OR NOT has_function_privilege('service_role','public.companion_apply_apple_subscription_wallet_v1(text,text,text,uuid,boolean)','EXECUTE')
    OR has_table_privilege('service_role','companion_private.apple_subscription_wallet','SELECT')
  THEN RAISE EXCEPTION 'Wrong payment RPC or ledger permissions'; END IF;
END $$;
ROLLBACK;
