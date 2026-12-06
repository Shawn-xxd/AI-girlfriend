BEGIN;
SELECT pg_advisory_xact_lock(740831501);
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.companion_schema_migrations WHERE version='20261130123727') THEN RAISE EXCEPTION 'Photo deletion migration missing'; END IF;
 IF EXISTS(SELECT 1 FROM public.companion_schema_migrations WHERE version='20261206081708' AND checksum<>'58b1060284e2bbd21aa534a494dfa90e17bde95d6ed0c64df21576e9f071733e') THEN RAISE EXCEPTION 'Migration checksum mismatch'; END IF;
END $$;
-- BEGIN MIGRATION BODY
CREATE TABLE IF NOT EXISTS public.companion_chat_reservations (
 turn_id uuid PRIMARY KEY REFERENCES public.companion_chat_turns(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.companion_wallets(user_id) ON DELETE CASCADE,
 generation_id uuid NOT NULL,
 amount integer NOT NULL CHECK(amount=2),
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS companion_chat_reservations_owner_idx ON public.companion_chat_reservations(user_id,expires_at);
ALTER TABLE public.companion_chat_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.companion_chat_reservations FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.companion_chat_reservations TO service_role;
DO $$ DECLARE c record; BEGIN
 FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='public.companion_wallet_transactions'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%kind%' LOOP
  EXECUTE format('ALTER TABLE public.companion_wallet_transactions DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
ALTER TABLE public.companion_wallet_transactions ADD CONSTRAINT companion_wallet_kind_valid CHECK(kind IN ('credit','spend','reversal','chat_spend'));
ALTER TABLE public.companion_wallet_transactions ADD CONSTRAINT companion_wallet_shape_valid CHECK(
 (kind='credit' AND amount>0 AND photo_id IS NULL AND reversal_of IS NULL) OR
 (kind='spend' AND amount<0 AND photo_id IS NOT NULL AND reversal_of IS NULL) OR
 (kind='reversal' AND amount<0 AND photo_id IS NULL AND reversal_of IS NOT NULL) OR
 (kind='chat_spend' AND amount=-2 AND photo_id IS NULL AND reversal_of IS NULL AND source_key LIKE 'chat/%')
);
CREATE OR REPLACE FUNCTION public.companion_wallet_post_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE net bigint; held bigint; original public.companion_wallet_transactions;
BEGIN
 IF TG_OP='DELETE' THEN
  IF pg_trigger_depth()>1 AND NOT EXISTS(SELECT 1 FROM public.companion_wallets WHERE user_id=OLD.user_id) THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'IMMUTABLE_LEDGER' USING ERRCODE='PT409';
 ELSIF TG_OP='UPDATE' THEN RAISE EXCEPTION 'IMMUTABLE_LEDGER' USING ERRCODE='PT409'; END IF;
 SELECT balance INTO net FROM public.companion_wallets WHERE user_id=NEW.user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'WALLET_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF NEW.kind='reversal' THEN
  SELECT * INTO original FROM public.companion_wallet_transactions WHERE id=NEW.reversal_of;
  IF NOT FOUND OR original.user_id<>NEW.user_id OR original.kind<>'credit' OR NEW.amount<>-original.amount THEN
   RAISE EXCEPTION 'INVALID_REVERSAL' USING ERRCODE='PT409';
  END IF;
 END IF;
 net:=net+NEW.amount;
 IF NEW.kind IN ('spend','chat_spend') THEN
  SELECT coalesce(sum(amount),0) INTO held FROM public.companion_chat_reservations WHERE user_id=NEW.user_id AND expires_at>clock_timestamp();
  IF net<held THEN RAISE EXCEPTION 'INSUFFICIENT_DIAMONDS' USING ERRCODE='PT402'; END IF;
 END IF;
 NEW.balance_after:=net;
 UPDATE public.companion_wallets SET balance=net,updated_at=clock_timestamp() WHERE user_id=NEW.user_id;
 RETURN NEW;
END $$;
-- A single source key makes first-use credits idempotent, including concurrent requests.
CREATE OR REPLACE FUNCTION public.companion_paid_wallet_snapshot_v1(p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE net bigint; held bigint;
BEGIN
 PERFORM public.companion_credit_wallet_v1(p_actor,50,'starter-v1/'||p_actor::text);
 SELECT balance INTO net FROM public.companion_wallets WHERE user_id=p_actor FOR UPDATE;
 SELECT coalesce(sum(amount),0) INTO held FROM public.companion_chat_reservations WHERE user_id=p_actor AND expires_at>clock_timestamp();
 RETURN jsonb_build_object('availableDiamonds',greatest(0,net-held),'pendingRecovery',greatest(0,-net));
END $$;
CREATE OR REPLACE FUNCTION public.companion_begin_paid_turn_v1(p_actor uuid,p_conversation uuid,p_key uuid,p_content text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb; turn public.companion_chat_turns; net bigint; held bigint;
BEGIN
 PERFORM 1 FROM public.companion_conversations WHERE id=p_conversation AND user_id=p_actor AND NOT archived FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CONVERSATION_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 PERFORM public.companion_paid_wallet_snapshot_v1(p_actor);
 result:=public.companion_begin_turn_v1(p_actor,p_conversation,p_key,p_content);
 IF result->>'state'<>'pending' THEN RETURN result; END IF;
 SELECT * INTO turn FROM public.companion_chat_turns WHERE id=(result->>'turnId')::uuid;
 DELETE FROM public.companion_chat_reservations WHERE user_id=p_actor AND (expires_at<=clock_timestamp() OR turn_id=turn.id);
 SELECT balance INTO net FROM public.companion_wallets WHERE user_id=p_actor;
 SELECT coalesce(sum(amount),0) INTO held FROM public.companion_chat_reservations WHERE user_id=p_actor AND expires_at>clock_timestamp();
 IF net-held<2 THEN RAISE EXCEPTION 'INSUFFICIENT_DIAMONDS' USING ERRCODE='PT402'; END IF;
 INSERT INTO public.companion_chat_reservations(turn_id,user_id,generation_id,amount,expires_at)
 VALUES(turn.id,p_actor,turn.generation_id,2,turn.lease_expires_at);
 RETURN result;
END $$;
CREATE OR REPLACE FUNCTION public.companion_complete_paid_turn_v1(
 p_actor uuid,p_turn uuid,p_generation uuid,p_text text,p_model text,p_response_id text,p_input_tokens integer,p_output_tokens integer
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE conv uuid; turn public.companion_chat_turns;
BEGIN
 SELECT conversation_id INTO conv FROM public.companion_chat_turns WHERE id=p_turn;
 PERFORM 1 FROM public.companion_conversations WHERE id=conv AND user_id=p_actor AND NOT archived FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CONVERSATION_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 SELECT * INTO turn FROM public.companion_chat_turns WHERE id=p_turn FOR UPDATE;
 PERFORM 1 FROM public.companion_wallets WHERE user_id=p_actor FOR UPDATE;
 IF turn.state='completed' AND turn.generation_id=p_generation AND EXISTS(SELECT 1 FROM public.companion_wallet_transactions WHERE source_key='chat/'||p_turn::text AND user_id=p_actor) THEN RETURN p_turn; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.companion_chat_reservations WHERE turn_id=p_turn AND user_id=p_actor AND generation_id=p_generation) THEN
  RAISE EXCEPTION 'CHAT_RESERVATION_LOST' USING ERRCODE='PT409';
 END IF;
 DELETE FROM public.companion_chat_reservations WHERE turn_id=p_turn;
 INSERT INTO public.companion_wallet_transactions(user_id,kind,amount,balance_after,source_key)
 VALUES(p_actor,'chat_spend',-2,0,'chat/'||p_turn::text);
 -- Message persistence, level rewards and debit either all commit or all roll back.
 RETURN public.companion_complete_turn_v1(p_actor,p_turn,p_generation,p_text,p_model,p_response_id,p_input_tokens,p_output_tokens);
END $$;
CREATE OR REPLACE FUNCTION public.companion_fail_paid_turn_v1(
 p_actor uuid,p_turn uuid,p_generation uuid,p_reason text,p_model text DEFAULT NULL,p_response_id text DEFAULT NULL,p_input_tokens integer DEFAULT NULL,p_output_tokens integer DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE conv uuid; changed boolean;
BEGIN
 SELECT conversation_id INTO conv FROM public.companion_chat_turns WHERE id=p_turn;
 PERFORM 1 FROM public.companion_conversations WHERE id=conv AND user_id=p_actor AND NOT archived FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CONVERSATION_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 PERFORM 1 FROM public.companion_wallets WHERE user_id=p_actor FOR UPDATE;
 changed:=public.companion_fail_turn_v1(p_actor,p_turn,p_generation,p_reason,p_model,p_response_id,p_input_tokens,p_output_tokens);
 IF changed THEN DELETE FROM public.companion_chat_reservations WHERE turn_id=p_turn AND generation_id=p_generation; END IF;
 RETURN changed;
END $$;
CREATE OR REPLACE FUNCTION public.companion_unlock_paid_photo_v1(p_actor uuid,p_conversation uuid,p_photo uuid,p_key uuid,p_expected_price integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 PERFORM 1 FROM public.companion_conversations WHERE id=p_conversation AND user_id=p_actor AND NOT archived FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CONVERSATION_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 PERFORM public.companion_paid_wallet_snapshot_v1(p_actor);
 result:=public.companion_unlock_diamond_photo_v1(p_actor,p_conversation,p_photo,p_key,p_expected_price);
 RETURN jsonb_set(result,'{wallet}',public.companion_paid_wallet_snapshot_v1(p_actor));
END $$;
REVOKE ALL ON FUNCTION public.companion_paid_wallet_snapshot_v1(uuid),public.companion_begin_paid_turn_v1(uuid,uuid,uuid,text),public.companion_complete_paid_turn_v1(uuid,uuid,uuid,text,text,text,integer,integer),public.companion_fail_paid_turn_v1(uuid,uuid,uuid,text,text,text,integer,integer),public.companion_unlock_paid_photo_v1(uuid,uuid,uuid,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.companion_paid_wallet_snapshot_v1(uuid),public.companion_begin_paid_turn_v1(uuid,uuid,uuid,text),public.companion_complete_paid_turn_v1(uuid,uuid,uuid,text,text,text,integer,integer),public.companion_fail_paid_turn_v1(uuid,uuid,uuid,text,text,text,integer,integer),public.companion_unlock_paid_photo_v1(uuid,uuid,uuid,uuid,integer) TO service_role;
-- END MIGRATION BODY
INSERT INTO public.companion_schema_migrations(version,checksum)
VALUES ('20261206081708', '58b1060284e2bbd21aa534a494dfa90e17bde95d6ed0c64df21576e9f071733e') ON CONFLICT(version) DO NOTHING;
NOTIFY pgrst,'reload schema';
COMMIT;
