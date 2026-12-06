BEGIN;
SET LOCAL ROLE service_role;
DO $$
DECLARE actor uuid:=gen_random_uuid(); other_actor uuid:=gen_random_uuid(); c1 uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid(); a uuid; b uuid; claim jsonb; second jsonb; key uuid:=gen_random_uuid(); saved uuid;
BEGIN
 INSERT INTO public.companion_users(id) VALUES(actor),(other_actor);
 INSERT INTO public.companion_characters(id,name,archetype,bio,published) VALUES(c1,'Economy one','Test','Fixture',true),(c2,'Economy two','Test','Fixture',true);
 a:=public.companion_open_conversation_v1(actor,c1);b:=public.companion_open_conversation_v1(actor,c2);
 IF public.companion_paid_wallet_snapshot_v1(actor)->>'availableDiamonds'<>'50' THEN RAISE EXCEPTION 'Starter grant missing'; END IF;
 PERFORM public.companion_paid_wallet_snapshot_v1(actor);
 IF (SELECT count(*) FROM public.companion_wallet_transactions WHERE user_id=actor AND kind='credit')<>1 THEN RAISE EXCEPTION 'Starter repeated'; END IF;
 claim:=public.companion_begin_paid_turn_v1(actor,a,key,'hello');
 IF public.companion_paid_wallet_snapshot_v1(actor)->>'availableDiamonds'<>'48' THEN RAISE EXCEPTION 'Reservation missing'; END IF;
 IF (SELECT balance FROM public.companion_wallets WHERE user_id=actor)<>50 THEN RAISE EXCEPTION 'Reserved funds prematurely debited'; END IF;
 BEGIN
  PERFORM public.companion_begin_paid_turn_v1(other_actor,a,gen_random_uuid(),'spoof');
  RAISE EXCEPTION 'Owner spoof accepted';
 EXCEPTION WHEN SQLSTATE 'P0002' THEN NULL; END;
 BEGIN
  PERFORM public.companion_complete_paid_turn_v1(actor,(claim->>'turnId')::uuid,(claim->>'generationId')::uuid,'','fixture',NULL,NULL,NULL);
  RAISE EXCEPTION 'Invalid completion accepted';
 EXCEPTION WHEN SQLSTATE 'PT400' THEN NULL; END;
 IF (SELECT balance FROM public.companion_wallets WHERE user_id=actor)<>50 OR NOT EXISTS(SELECT 1 FROM public.companion_chat_reservations WHERE turn_id=(claim->>'turnId')::uuid) THEN RAISE EXCEPTION 'Failed save did not roll back debit/reservation'; END IF;
 saved:=public.companion_complete_paid_turn_v1(actor,(claim->>'turnId')::uuid,(claim->>'generationId')::uuid,'reply','fixture',NULL,NULL,NULL);
 PERFORM public.companion_complete_paid_turn_v1(actor,saved,(claim->>'generationId')::uuid,'reply','fixture',NULL,NULL,NULL);
 IF public.companion_paid_wallet_snapshot_v1(actor)->>'availableDiamonds'<>'48' THEN RAISE EXCEPTION 'Successful reply not charged exactly twice'; END IF;
 IF (SELECT count(*) FROM public.companion_wallet_transactions WHERE user_id=actor AND kind='chat_spend')<>1 THEN RAISE EXCEPTION 'Duplicate completion charged'; END IF;
 IF (public.companion_begin_paid_turn_v1(actor,a,key,'hello')->>'state')<>'completed' THEN RAISE EXCEPTION 'Completed retry not reused'; END IF;
 second:=public.companion_begin_paid_turn_v1(actor,b,gen_random_uuid(),'rejected');
 PERFORM public.companion_fail_paid_turn_v1(actor,(second->>'turnId')::uuid,(second->>'generationId')::uuid,'content_rejected');
 IF public.companion_paid_wallet_snapshot_v1(actor)->>'availableDiamonds'<>'48' THEN RAISE EXCEPTION 'Rejected reply charged'; END IF;
 second:=public.companion_begin_paid_turn_v1(actor,b,gen_random_uuid(),'failed');
 PERFORM public.companion_fail_paid_turn_v1(actor,(second->>'turnId')::uuid,(second->>'generationId')::uuid,'provider_unavailable');
 IF public.companion_paid_wallet_snapshot_v1(actor)->>'availableDiamonds'<>'48' THEN RAISE EXCEPTION 'Failed provider charged'; END IF;
 second:=public.companion_begin_paid_turn_v1(actor,b,gen_random_uuid(),'expired');
 UPDATE public.companion_chat_turns SET lease_expires_at=clock_timestamp()-interval '1 second' WHERE id=(second->>'turnId')::uuid;
 UPDATE public.companion_chat_reservations SET expires_at=clock_timestamp()-interval '1 second' WHERE turn_id=(second->>'turnId')::uuid;
 claim:=public.companion_begin_paid_turn_v1(actor,b,gen_random_uuid(),'new lease');
 BEGIN
  PERFORM public.companion_complete_paid_turn_v1(actor,(second->>'turnId')::uuid,(second->>'generationId')::uuid,'late','fixture',NULL,NULL,NULL);
  RAISE EXCEPTION 'Late completion accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 IF public.companion_paid_wallet_snapshot_v1(actor)->>'availableDiamonds'<>'46' THEN RAISE EXCEPTION 'Late completion damaged current reservation'; END IF;
 PERFORM public.companion_complete_paid_turn_v1(actor,(claim->>'turnId')::uuid,(claim->>'generationId')::uuid,'next','fixture',NULL,NULL,NULL);
 PERFORM public.companion_change_history_v1(actor,a,gen_random_uuid(),'clear');
 IF public.companion_paid_wallet_snapshot_v1(actor)->>'availableDiamonds'<>'46' OR (SELECT count(*) FROM public.companion_wallet_transactions WHERE user_id=actor AND kind='chat_spend')<>2 THEN RAISE EXCEPTION 'History removal erased financial history'; END IF;
 IF has_function_privilege('anon','public.companion_paid_wallet_snapshot_v1(uuid)','EXECUTE') OR has_function_privilege('authenticated','public.companion_begin_paid_turn_v1(uuid,uuid,uuid,text)','EXECUTE') OR has_table_privilege('authenticated','public.companion_chat_reservations','SELECT') THEN RAISE EXCEPTION 'Public economy access'; END IF;
END $$;
ROLLBACK;
