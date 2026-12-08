BEGIN;
DO $$
DECLARE actor uuid:=gen_random_uuid(); survivor uuid:=gen_random_uuid(); character uuid:=gen_random_uuid(); conv uuid; claim jsonb; credit uuid;
BEGIN
 INSERT INTO auth.users(id) VALUES(actor),(survivor);
 INSERT INTO public.companion_users(id) VALUES(actor),(survivor);
 INSERT INTO public.companion_characters(id,name,archetype,bio,published) VALUES(character,'Deletion fixture','Test','Temporary',true);
 conv:=public.companion_open_conversation_v1(actor,character);
 PERFORM public.companion_open_conversation_v1(survivor,character);
 claim:=public.companion_begin_paid_turn_v1(actor,conv,gen_random_uuid(),'delete my chat');
 PERFORM public.companion_complete_paid_turn_v1(actor,(claim->>'turnId')::uuid,(claim->>'generationId')::uuid,'fixture reply','test',NULL,NULL,NULL);
 credit:=public.companion_credit_wallet_v1(actor,5,'delete-test-credit-'||actor::text);
 PERFORM public.companion_reverse_credit_v1(credit,'delete-test-refund-'||actor::text);
 -- Test a pending chat reservation as well as completed messages and a reversed credit.
 PERFORM public.companion_begin_paid_turn_v1(actor,conv,gen_random_uuid(),'pending');
 DELETE FROM auth.users WHERE id=actor;
 IF EXISTS(SELECT 1 FROM public.companion_users WHERE id=actor)
 OR EXISTS(SELECT 1 FROM public.companion_wallets WHERE user_id=actor)
 OR EXISTS(SELECT 1 FROM public.companion_wallet_transactions WHERE user_id=actor)
 OR EXISTS(SELECT 1 FROM public.companion_chat_reservations WHERE user_id=actor)
 OR EXISTS(SELECT 1 FROM public.companion_user_character_progress WHERE user_id=actor)
 OR EXISTS(SELECT 1 FROM public.companion_conversations WHERE user_id=actor)
 OR EXISTS(SELECT 1 FROM public.companion_messages WHERE conversation_id=conv)
 THEN RAISE EXCEPTION 'Account data survived deletion'; END IF;
 IF NOT EXISTS(SELECT 1 FROM companion_private.deleted_wallet_events WHERE kind='chat_spend' AND amount=-2) THEN RAISE EXCEPTION 'Deidentified ledger archive missing'; END IF;
 IF NOT public.companion_account_deleted_v1(actor) OR public.companion_account_deleted_v1(survivor) THEN RAISE EXCEPTION 'Wrong deletion marker'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.companion_conversations WHERE user_id=survivor) OR NOT EXISTS(SELECT 1 FROM public.companion_characters WHERE id=character) THEN RAISE EXCEPTION 'Deletion affected another user/catalog'; END IF;
 BEGIN
  INSERT INTO public.companion_users(id) VALUES(actor);
  RAISE EXCEPTION 'Deleted identity recreated';
 EXCEPTION WHEN SQLSTATE 'PT410' THEN NULL; END;
 IF has_schema_privilege('authenticated','companion_private','USAGE') OR has_table_privilege('service_role','companion_private.deleted_accounts','SELECT') OR has_function_privilege('authenticated','public.companion_account_deleted_v1(uuid)','EXECUTE') OR has_function_privilege('anon','public.companion_account_deleted_v1(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Deletion internals exposed'; END IF;
END $$;
ROLLBACK;
