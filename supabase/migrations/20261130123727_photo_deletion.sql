BEGIN;
SELECT pg_advisory_xact_lock(740831501);
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.companion_schema_migrations WHERE version='20261129142810') THEN RAISE EXCEPTION 'Photo collection migration missing'; END IF;
 IF EXISTS(SELECT 1 FROM public.companion_schema_migrations WHERE version='20261130123727' AND checksum<>'28e00f960a5f32df38d00956650d677979297f8ce2adae1df191220e572dc3e4') THEN RAISE EXCEPTION 'Migration checksum mismatch'; END IF;
END $$;
-- BEGIN MIGRATION BODY
ALTER TABLE public.companion_photos ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.companion_photos DROP CONSTRAINT IF EXISTS companion_deleted_photo_unpublished;
ALTER TABLE public.companion_photos ADD CONSTRAINT companion_deleted_photo_unpublished CHECK(deleted_at IS NULL OR NOT published);
ALTER TABLE public.companion_admin_audit DROP CONSTRAINT IF EXISTS companion_admin_audit_action_check;
ALTER TABLE public.companion_admin_audit ADD CONSTRAINT companion_admin_audit_action_check CHECK(action IN ('character.save','photo.save','photo.delete','levels.save'));

CREATE OR REPLACE FUNCTION public.companion_protect_earned_photo_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF OLD.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'PHOTO_DELETED' USING ERRCODE='PT409'; END IF;
 IF EXISTS(SELECT 1 FROM public.companion_photo_unlocks WHERE photo_id=OLD.id) AND (
  (NEW.id,NEW.character_id,NEW.kind) IS DISTINCT FROM (OLD.id,OLD.character_id,OLD.kind)
  OR (NEW.required_level IS DISTINCT FROM OLD.required_level AND NOT (
   NEW.kind='level' AND NEW.required_level=NEW.sort_order AND
   (NEW.sort_order<>OLD.sort_order OR OLD.required_level<>OLD.sort_order)
  ))) THEN RAISE EXCEPTION 'EARNED_PHOTO_IDENTITY_IMMUTABLE' USING ERRCODE='PT409'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.companion_assign_photo_order_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.companion_characters WHERE id=NEW.character_id FOR UPDATE;
 IF NEW.sort_order=0 THEN SELECT coalesce(max(sort_order),0)+1 INTO NEW.sort_order FROM public.companion_photos WHERE character_id=NEW.character_id AND kind=NEW.kind AND deleted_at IS NULL; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.companion_admin_append_photo_v1(p_actor uuid,p_role text,p_id uuid,p_character uuid,p_kind text,p_object text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE prior public.companion_photos; n integer; row public.companion_photos; before_row jsonb; result jsonb;
BEGIN
 IF p_actor IS NULL OR p_id IS NULL OR p_role IS NULL OR p_role NOT IN('editor','admin') THEN RAISE EXCEPTION 'ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_kind IS NULL OR p_kind NOT IN('level','diamond') THEN RAISE EXCEPTION 'INVALID_KIND' USING ERRCODE='PT400'; END IF;
 PERFORM 1 FROM public.companion_characters WHERE id=p_character FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CHARACTER_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 SELECT * INTO prior FROM public.companion_photos WHERE id=p_id FOR UPDATE;
 IF FOUND THEN
  IF prior.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'PHOTO_DELETED' USING ERRCODE='PT409'; END IF;
  IF (prior.character_id,prior.kind,prior.object_key) IS DISTINCT FROM (p_character,p_kind,p_object) THEN RAISE EXCEPTION 'APPEND_CONFLICT' USING ERRCODE='PT409'; END IF;
 ELSE
  SELECT count(*)+1 INTO n FROM public.companion_photos WHERE character_id=p_character AND kind=p_kind AND deleted_at IS NULL;
  IF p_kind='level' AND n>10 THEN RAISE EXCEPTION 'LEVEL_PHOTOS_LIMIT_10' USING ERRCODE='PT400'; END IF;
  PERFORM public.companion_admin_write_v1(p_actor,p_role,'photo.save',p_id,jsonb_build_object(
   'character_id',p_character,'title','PHOTO','kind',p_kind,'required_level',CASE WHEN p_kind='level' THEN n ELSE NULL END,
   'diamond_price',NULL,'object_key',p_object,'review_status',CASE WHEN p_role='admin' THEN 'approved' ELSE 'draft' END,
   'published',p_role='admin' AND p_kind='level'),NULL);
  IF p_kind='level' AND p_role='admin' THEN
   n:=0;
   FOR row IN SELECT * FROM public.companion_photos WHERE character_id=p_character AND kind='level' AND deleted_at IS NULL ORDER BY sort_order,id FOR UPDATE LOOP
    n:=n+1;
    IF (row.sort_order,row.required_level) IS DISTINCT FROM (n,n) THEN
     before_row:=to_jsonb(row);
     UPDATE public.companion_photos SET sort_order=n,required_level=n WHERE id=row.id;
     INSERT INTO public.companion_admin_audit(actor_id,actor_role,action,target_id,before_data,after_data)
      SELECT p_actor,p_role,'photo.save',id,before_row,to_jsonb(p) FROM public.companion_photos p WHERE id=row.id;
    END IF;
   END LOOP;
  END IF;
 END IF;
 SELECT coalesce(jsonb_agg((to_jsonb(p)-'deleted_at') ORDER BY CASE WHEN kind='level' THEN 0 ELSE 1 END,sort_order,id),'[]'::jsonb) INTO result FROM public.companion_photos p WHERE character_id=p_character AND deleted_at IS NULL;
 RETURN jsonb_build_object('items',result);
END $$;
CREATE OR REPLACE FUNCTION public.companion_admin_save_photo_collection_v1(p_actor uuid,p_role text,p_character uuid,p_kind text,p_photos jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE row public.companion_photos; item jsonb; n integer:=0; total integer; price integer; next_review text; next_published boolean; before_row jsonb; result jsonb;
BEGIN
 IF p_actor IS NULL OR p_role IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'PUBLISHER_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_kind IS NULL OR p_kind NOT IN('level','diamond') OR jsonb_typeof(p_photos) IS DISTINCT FROM 'array' OR jsonb_array_length(p_photos)>1000 THEN RAISE EXCEPTION 'INVALID_COLLECTION' USING ERRCODE='PT400'; END IF;
 PERFORM 1 FROM public.companion_characters WHERE id=p_character FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CHARACTER_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 PERFORM 1 FROM public.companion_photos WHERE character_id=p_character AND kind=p_kind AND deleted_at IS NULL ORDER BY id FOR UPDATE;
 SELECT count(*) INTO total FROM public.companion_photos WHERE character_id=p_character AND kind=p_kind AND deleted_at IS NULL;
 IF total<>jsonb_array_length(p_photos) OR total<>(SELECT count(DISTINCT x->>'id') FROM jsonb_array_elements(p_photos) x) THEN RAISE EXCEPTION 'COLLECTION_CHANGED' USING ERRCODE='PT409'; END IF;
 IF p_kind='level' AND total>10 THEN RAISE EXCEPTION 'LEVEL_PHOTOS_LIMIT_10' USING ERRCODE='PT400'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_photos) LOOP
  SELECT * INTO row FROM public.companion_photos WHERE id=(item->>'id')::uuid AND character_id=p_character AND kind=p_kind AND deleted_at IS NULL;
  IF NOT FOUND OR (item->>'revision')::integer IS DISTINCT FROM row.revision THEN RAISE EXCEPTION 'CONTENT_CHANGED' USING ERRCODE='PT409'; END IF;
  n:=n+1; price:=(item->>'diamond_price')::integer;
  IF p_kind='level' AND price IS NOT NULL THEN RAISE EXCEPTION 'INVALID_PRICE' USING ERRCODE='PT400'; END IF;
  IF p_kind='diamond' AND (price IS NOT NULL AND price NOT BETWEEN 1 AND 1000000000 OR price IS NULL AND row.diamond_price IS NOT NULL) THEN RAISE EXCEPTION 'INVALID_PRICE' USING ERRCODE='PT400'; END IF;
  next_review:=CASE WHEN p_kind='diamond' AND price IS NULL THEN row.review_status ELSE 'approved' END;
  next_published:=CASE WHEN p_kind='diamond' THEN price IS NOT NULL ELSE true END;
  IF (row.sort_order,row.required_level,row.diamond_price,row.review_status,row.published) IS DISTINCT FROM
   (n,CASE WHEN p_kind='level' THEN n ELSE NULL END,price,next_review,next_published) THEN
   before_row:=to_jsonb(row);
   UPDATE public.companion_photos SET sort_order=n,required_level=CASE WHEN p_kind='level' THEN n ELSE NULL END,
    diamond_price=price,review_status=next_review,published=next_published WHERE id=row.id;
   INSERT INTO public.companion_admin_audit(actor_id,actor_role,action,target_id,before_data,after_data)
    SELECT p_actor,p_role,'photo.save',id,before_row,to_jsonb(p) FROM public.companion_photos p WHERE id=row.id;
  END IF;
 END LOOP;
 SELECT coalesce(jsonb_agg((to_jsonb(p)-'deleted_at') ORDER BY CASE WHEN kind='level' THEN 0 ELSE 1 END,sort_order,id),'[]'::jsonb) INTO result FROM public.companion_photos p WHERE character_id=p_character AND deleted_at IS NULL;
 RETURN jsonb_build_object('items',result);
END $$;
CREATE OR REPLACE FUNCTION public.companion_level_photos_v1(p_actor uuid,p_conversation uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE character uuid; result jsonb;
BEGIN
  SELECT character_id INTO character FROM public.companion_conversations WHERE id=p_conversation AND user_id=p_actor;
  IF NOT FOUND THEN RAISE EXCEPTION 'CONVERSATION_NOT_FOUND' USING ERRCODE='P0002'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'kind',p.kind,'title',p.title,'requiredLevel',p.required_level,
    'unlocked',u.id IS NOT NULL,'available',true) ORDER BY p.sort_order,p.id),'[]'::jsonb) INTO result
    FROM public.companion_photos p LEFT JOIN public.companion_photo_unlocks u ON u.photo_id=p.id AND u.user_id=p_actor
    WHERE p.deleted_at IS NULL AND p.character_id=character AND p.kind='level' AND (p.published OR u.id IS NOT NULL) AND p.review_status='approved';
  RETURN jsonb_build_object('photos',result,'progress',public.companion_progress_snapshot_v1(p_actor,p_conversation));
END $$;
CREATE OR REPLACE FUNCTION public.companion_gallery_v1(p_actor uuid,p_conversation uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE character uuid; levels jsonb; diamonds jsonb;
BEGIN
  levels:=public.companion_level_photos_v1(p_actor,p_conversation);
  SELECT character_id INTO character FROM public.companion_conversations WHERE id=p_conversation AND user_id=p_actor;
  IF NOT FOUND THEN RAISE EXCEPTION 'CONVERSATION_NOT_FOUND' USING ERRCODE='P0002'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'kind','diamond','title',p.title,'requiredLevel',NULL,
    'diamonds',p.diamond_price,'unlocked',u.id IS NOT NULL,'available',true) ORDER BY p.sort_order,p.id),'[]'::jsonb)
    INTO diamonds FROM public.companion_photos p LEFT JOIN public.companion_photo_unlocks u ON u.photo_id=p.id AND u.user_id=p_actor
    WHERE p.deleted_at IS NULL AND p.character_id=character AND p.kind='diamond' AND p.review_status='approved' AND (p.published OR u.id IS NOT NULL);
  RETURN jsonb_build_object('photos',(levels->'photos')||diamonds,'progress',levels->'progress');
END $$;
CREATE OR REPLACE FUNCTION public.companion_sync_progress_v1(p_actor uuid,p_conversation uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE conv public.companion_conversations; progress public.companion_user_character_progress;
  config jsonb; achieved integer; item public.companion_photos; unlock uuid; seq integer;
BEGIN
  SELECT * INTO conv FROM public.companion_conversations WHERE id=p_conversation AND user_id=p_actor AND NOT archived FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CONVERSATION_NOT_FOUND' USING ERRCODE='P0002'; END IF;
  -- Keep character and shared global-config locks before the progress row.
  PERFORM 1 FROM public.companion_characters WHERE id=conv.character_id FOR SHARE;
  SELECT rules INTO config FROM public.companion_global_level_config WHERE singleton FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'GLOBAL_LEVEL_RULES_MISSING' USING ERRCODE='P0002'; END IF;
  INSERT INTO public.companion_user_character_progress(user_id,character_id) VALUES(p_actor,conv.character_id)
    ON CONFLICT(user_id,character_id) DO NOTHING;
  SELECT * INTO progress FROM public.companion_user_character_progress WHERE user_id=p_actor AND character_id=conv.character_id FOR UPDATE;
  SELECT max((r->>'level')::integer) INTO achieved FROM jsonb_array_elements(config) r
    WHERE (r->>'requiredCount')::integer<=progress.effective_chat_count;
  UPDATE public.companion_user_character_progress SET level=greatest(level,achieved),updated_at=clock_timestamp()
    WHERE user_id=p_actor AND character_id=conv.character_id RETURNING * INTO progress;
  FOR item IN SELECT * FROM public.companion_photos WHERE character_id=conv.character_id AND kind='level'
    AND deleted_at IS NULL AND published AND review_status='approved' AND required_level<=progress.level ORDER BY sort_order,id FOR SHARE LOOP
    unlock:=NULL;
    INSERT INTO public.companion_photo_unlocks(user_id,character_id,photo_id,earned_level)
      VALUES(p_actor,conv.character_id,item.id,progress.level)
      ON CONFLICT(user_id,photo_id) DO NOTHING RETURNING id INTO unlock;
    IF unlock IS NOT NULL THEN
      UPDATE public.companion_conversations SET next_sequence=next_sequence+1 WHERE id=p_conversation RETURNING next_sequence INTO seq;
      INSERT INTO public.companion_photo_messages(conversation_id,unlock_id,sequence) VALUES(p_conversation,unlock,seq);
    END IF;
  END LOOP;
END $$;

-- Retain Storage objects, rights and old photo messages; only remove active collection membership.
CREATE OR REPLACE FUNCTION public.companion_admin_delete_photo_v1(p_actor uuid,p_role text,p_id uuid,p_character uuid,p_kind text,p_photos jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE target public.companion_photos; item jsonb; current_revision integer; total integer; payload jsonb; result jsonb; before_row jsonb;
BEGIN
 IF p_actor IS NULL OR p_role IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'PUBLISHER_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_kind IS NULL OR p_kind NOT IN('level','diamond') OR p_id IS NULL OR jsonb_typeof(p_photos) IS DISTINCT FROM 'array' OR jsonb_array_length(p_photos)>1000 THEN RAISE EXCEPTION 'INVALID_COLLECTION' USING ERRCODE='PT400'; END IF;
 PERFORM 1 FROM public.companion_characters WHERE id=p_character FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CHARACTER_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 SELECT * INTO target FROM public.companion_photos WHERE id=p_id AND character_id=p_character AND kind=p_kind FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PHOTO_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF target.deleted_at IS NOT NULL THEN
  SELECT coalesce(jsonb_agg((to_jsonb(p)-'deleted_at') ORDER BY CASE WHEN kind='level' THEN 0 ELSE 1 END,sort_order,id),'[]'::jsonb) INTO result FROM public.companion_photos p WHERE character_id=p_character AND deleted_at IS NULL;
  RETURN jsonb_build_object('items',result);
 END IF;
 PERFORM 1 FROM public.companion_photos WHERE character_id=p_character AND kind=p_kind AND deleted_at IS NULL ORDER BY id FOR UPDATE;
 SELECT count(*) INTO total FROM public.companion_photos WHERE character_id=p_character AND kind=p_kind AND deleted_at IS NULL;
 IF total<>jsonb_array_length(p_photos) OR total<>(SELECT count(DISTINCT x->>'id') FROM jsonb_array_elements(p_photos) x) OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_photos) x WHERE (x->>'id')::uuid=p_id) THEN RAISE EXCEPTION 'COLLECTION_CHANGED' USING ERRCODE='PT409'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_photos) LOOP
  SELECT revision INTO current_revision FROM public.companion_photos WHERE id=(item->>'id')::uuid AND character_id=p_character AND kind=p_kind AND deleted_at IS NULL;
  IF NOT FOUND OR (item->>'revision')::integer IS DISTINCT FROM current_revision THEN RAISE EXCEPTION 'CONTENT_CHANGED' USING ERRCODE='PT409'; END IF;
 END LOOP;
 before_row:=to_jsonb(target);
 UPDATE public.companion_photos SET deleted_at=clock_timestamp(),published=false WHERE id=p_id;
 INSERT INTO public.companion_admin_audit(actor_id,actor_role,action,target_id,before_data,after_data)
  SELECT p_actor,p_role,'photo.delete',id,before_row,to_jsonb(p) FROM public.companion_photos p WHERE id=p_id;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'revision',revision,'diamond_price',diamond_price) ORDER BY sort_order,id),'[]'::jsonb) INTO payload FROM public.companion_photos WHERE character_id=p_character AND kind=p_kind AND deleted_at IS NULL;
 RETURN public.companion_admin_save_photo_collection_v1(p_actor,p_role,p_character,p_kind,payload);
END $$;
REVOKE ALL ON FUNCTION public.companion_admin_delete_photo_v1(uuid,text,uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.companion_admin_delete_photo_v1(uuid,text,uuid,uuid,text,jsonb) TO service_role;
-- END MIGRATION BODY
INSERT INTO public.companion_schema_migrations(version,checksum) VALUES ('20261130123727', '28e00f960a5f32df38d00956650d677979297f8ce2adae1df191220e572dc3e4') ON CONFLICT(version) DO NOTHING;
NOTIFY pgrst,'reload schema';
COMMIT;
