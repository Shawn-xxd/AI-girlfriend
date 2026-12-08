BEGIN;
SELECT pg_advisory_xact_lock(740831501);
DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.companion_schema_migrations WHERE version='20261206081708') THEN RAISE EXCEPTION 'Chat economy migration missing'; END IF;
  IF EXISTS(SELECT 1 FROM public.companion_schema_migrations WHERE version='20261208010718' AND checksum<>'b214353d8520edbe42e5726b8312efa797125724621b59b3efbe8bc0ca62880a') THEN RAISE EXCEPTION 'Migration checksum mismatch'; END IF;
END $$;
-- BEGIN MIGRATION BODY
-- A minimal irreversible marker prevents delayed requests recreating an erased guest.
CREATE SCHEMA IF NOT EXISTS companion_private;
REVOKE ALL ON SCHEMA companion_private FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE IF NOT EXISTS companion_private.deleted_accounts (
  identity_hash text PRIMARY KEY,
  deleted_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS companion_private.deleted_wallet_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  archive_id uuid NOT NULL,
  kind text NOT NULL,
  amount bigint NOT NULL,
  balance_after bigint NOT NULL,
  occurred_at timestamptz NOT NULL
);
ALTER TABLE companion_private.deleted_wallet_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON companion_private.deleted_wallet_events FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE companion_private.deleted_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON companion_private.deleted_accounts FROM PUBLIC, anon, authenticated, service_role;

-- SECURITY DEFINER is required only for Auth's deletion transaction to erase
-- app rows and for the trigger to check the private marker. Neither is an RPC.
CREATE OR REPLACE FUNCTION companion_private.erase_account_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE archive uuid:=gen_random_uuid();
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(OLD.id::text, 740831509));
  INSERT INTO companion_private.deleted_accounts(identity_hash)
    VALUES (encode(sha256(convert_to(OLD.id::text,'UTF8')),'hex')) ON CONFLICT DO NOTHING;
  -- Retain numeric ledger facts without the user ID, source keys, transaction
  -- identifiers, chat/photo references or any link to the deletion marker.
  INSERT INTO companion_private.deleted_wallet_events(archive_id,kind,amount,balance_after,occurred_at)
    SELECT archive,kind,amount,balance_after,created_at FROM public.companion_wallet_transactions WHERE user_id=OLD.id;
  -- Delete entitlements before the immutable wallet ledger they refer to.
  DELETE FROM public.companion_conversations WHERE user_id=OLD.id;
  DELETE FROM public.companion_user_character_progress WHERE user_id=OLD.id;
  DELETE FROM public.companion_wallets WHERE user_id=OLD.id;
  DELETE FROM public.companion_users WHERE id=OLD.id;
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION companion_private.erase_account_v1() FROM PUBLIC, anon, authenticated, service_role;
DROP TRIGGER IF EXISTS companion_erase_account ON auth.users;
CREATE TRIGGER companion_erase_account BEFORE DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION companion_private.erase_account_v1();

CREATE OR REPLACE FUNCTION companion_private.prevent_deleted_account_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.id::text, 740831509));
  IF EXISTS(SELECT 1 FROM companion_private.deleted_accounts
    WHERE identity_hash=encode(sha256(convert_to(NEW.id::text,'UTF8')),'hex')) THEN
    RAISE EXCEPTION 'ACCOUNT_DELETED' USING ERRCODE='PT410';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION companion_private.prevent_deleted_account_v1() FROM PUBLIC, anon, authenticated, service_role;
DROP TRIGGER IF EXISTS companion_prevent_deleted_account ON public.companion_users;
CREATE TRIGGER companion_prevent_deleted_account BEFORE INSERT ON public.companion_users
  FOR EACH ROW EXECUTE FUNCTION companion_private.prevent_deleted_account_v1();

-- Only the API can acknowledge an already-completed deletion after a lost response.
-- This function cannot delete, recreate or restore an account.
CREATE OR REPLACE FUNCTION public.companion_account_deleted_v1(p_actor uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS(SELECT 1 FROM companion_private.deleted_accounts
    WHERE identity_hash=encode(sha256(convert_to(p_actor::text,'UTF8')),'hex'));
$$;
REVOKE ALL ON FUNCTION public.companion_account_deleted_v1(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.companion_account_deleted_v1(uuid) TO service_role;
-- END MIGRATION BODY
INSERT INTO public.companion_schema_migrations(version, checksum)
VALUES ('20261208010718', 'b214353d8520edbe42e5726b8312efa797125724621b59b3efbe8bc0ca62880a') ON CONFLICT (version) DO NOTHING;
NOTIFY pgrst, 'reload schema';
COMMIT;
