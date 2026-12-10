-- Separate the customer role from the legacy employee role.
ALTER TABLE role DROP CONSTRAINT role_name_check;
ALTER TABLE role ADD CONSTRAINT role_name_check CHECK (name IN ('superadmin','admin','user','customer'));
INSERT INTO role(name) VALUES ('customer');

ALTER TABLE login_activity DROP CONSTRAINT login_activity_role_check;
ALTER TABLE login_activity ADD CONSTRAINT login_activity_role_check CHECK (role IN ('superadmin','admin','user','customer'));

ALTER TABLE users DROP CONSTRAINT users_customer_account_role_check,
 DROP CONSTRAINT users_customer_permissions_check;

CREATE OR REPLACE FUNCTION hope_role_user_rights() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE profile permission_role;
BEGIN
 IF NEW.account_type='customer' THEN
  -- Older registration callers still send the legacy role.
  IF NEW.role='user' THEN NEW.role:='customer'; END IF;
  IF TG_OP='INSERT' OR OLD.account_type IS DISTINCT FROM 'customer' THEN
   NEW.permission_role_id:=NULL;
   NEW.rights:='{}'::jsonb;
  END IF;
  RETURN NEW;
 END IF;
 IF NEW.role='superadmin' THEN NEW.permission_role_id:=NULL; RETURN NEW; END IF;
 IF (TG_OP='INSERT' AND NEW.permission_role_id IS NULL
     AND NOT EXISTS(SELECT 1 FROM jsonb_each_text(NEW.rights) WHERE value='true'))
    OR (TG_OP='UPDATE' AND NEW.role IS DISTINCT FROM OLD.role) THEN
  SELECT id INTO NEW.permission_role_id FROM permission_role WHERE built_in=NEW.role;
 END IF;
 IF NEW.permission_role_id IS NOT NULL THEN
  SELECT * INTO profile FROM permission_role WHERE id=NEW.permission_role_id;
  IF FOUND THEN
   IF profile.built_in IS NOT NULL AND profile.built_in<>NEW.role THEN
    RAISE EXCEPTION 'The built-in % role applies to % accounts only.',profile.name,profile.name USING ERRCODE='23514';
   END IF;
   IF profile.built_in IS NULL AND NEW.role<>'user' THEN
    RAISE EXCEPTION 'Custom roles apply to User accounts only.' USING ERRCODE='42501';
   END IF;
   NEW.rights:=CASE WHEN profile.status='active' THEN profile.rights ELSE '{}'::jsonb END;
  END IF;
 END IF;
 RETURN NEW;
END $$;

UPDATE users SET role='customer' WHERE account_type='customer' AND role='user';

ALTER TABLE users ADD CONSTRAINT users_customer_account_role_check
 CHECK ((account_type='customer') = (role='customer')),
 ADD CONSTRAINT users_customer_permissions_check
 CHECK (role<>'customer' OR (rights='{}'::jsonb AND permission_role_id IS NULL));

-- Preserve Admin access to manage the same customer records as before.
CREATE OR REPLACE FUNCTION hope_mutate(p_actor uuid,p_table text,p_operation text,p_key jsonb DEFAULT '{}',p_data jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE cols text; vals text; cond text; result jsonb; who users; field text; pk text[];
BEGIN
 SELECT * INTO who FROM users WHERE id=p_actor AND status='approved' AND NOT is_deleted FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active account required' USING ERRCODE='42501'; END IF;
 IF p_table NOT IN ('customer','product','pricehist','employee','department','job','jobhistory','sales','salesdetail','payment','users') THEN
 RAISE EXCEPTION 'Unsupported table'; END IF;
 PERFORM set_config('app.username',coalesce(who.username,who.email,who.id::text),true);
 IF p_table='users' THEN
   IF who.role NOT IN ('admin','superadmin') THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
   PERFORM pg_advisory_xact_lock(704211);
   IF p_operation='insert' AND who.role='admin' AND coalesce(p_data->>'role','user')<>'user'
   THEN RAISE EXCEPTION 'Admin manages Users only' USING ERRCODE='42501'; END IF;
   IF p_operation='update' THEN
    IF p_key->>'id'=p_actor::text THEN RAISE EXCEPTION 'Use account settings for your own account' USING ERRCODE='42501'; END IF;
    IF who.role='admin' AND ((SELECT role FROM users WHERE id=(p_key->>'id')::uuid) NOT IN ('user','customer')
      OR (p_data?'role' AND p_data->>'role'<>'user'))
    THEN RAISE EXCEPTION 'Admin manages Users only' USING ERRCODE='42501'; END IF;
   END IF;
 ELSE
   IF p_data ?| ARRAY['stamp','is_deleted'] AND p_operation='insert' THEN RAISE EXCEPTION 'System fields are read-only'; END IF;
 END IF;
 IF p_operation NOT IN ('insert','update') THEN RAISE EXCEPTION 'Unsupported operation'; END IF;
 pk=CASE p_table WHEN 'customer' THEN ARRAY['custno'] WHEN 'product' THEN ARRAY['prodcode']
 WHEN 'employee' THEN ARRAY['empno'] WHEN 'department' THEN ARRAY['deptcode'] WHEN 'job' THEN ARRAY['jobcode']
 WHEN 'sales' THEN ARRAY['transno'] WHEN 'payment' THEN ARRAY['orno'] WHEN 'pricehist' THEN ARRAY['effdate','prodcode']
 WHEN 'salesdetail' THEN ARRAY['transno','prodcode'] WHEN 'jobhistory' THEN ARRAY['empno','jobcode','effdate'] ELSE ARRAY['id'] END;
 IF jsonb_typeof(p_data)<>'object' OR p_data='{}' THEN RAISE EXCEPTION 'Nonempty object required'; END IF;
 FOR field IN SELECT jsonb_object_keys(p_data) LOOP
   IF field IN ('stamp','auth_version','created_at') OR (p_operation='update' AND field=ANY(pk))
   OR NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=p_table AND column_name=field)
   THEN RAISE EXCEPTION 'Invalid or immutable field: %',field; END IF;
 END LOOP;
 IF p_operation='insert' THEN
  SELECT string_agg(format('%I',k),','),string_agg(format('(jsonb_populate_record(NULL::%I,$1)).%I',p_table,k),',')
  INTO cols,vals FROM jsonb_object_keys(p_data) k;
  EXECUTE format('INSERT INTO %I(%s) SELECT %s RETURNING to_jsonb(%I.*)',p_table,cols,vals,p_table) INTO result USING p_data;
 ELSE
  IF (SELECT count(*) FROM jsonb_object_keys(p_key))<>cardinality(pk) OR NOT p_key ?& pk THEN RAISE EXCEPTION 'Complete primary key required'; END IF;
  SELECT string_agg(format('%I=(jsonb_populate_record(NULL::%I,$1)).%I',k,p_table,k),',') INTO vals FROM jsonb_object_keys(p_data) k;
  SELECT string_agg(format('%I=(jsonb_populate_record(NULL::%I,$2)).%I',k,p_table,k),' AND ') INTO cond FROM unnest(pk) k;
  EXECUTE format('UPDATE %I SET %s WHERE %s RETURNING to_jsonb(%I.*)',p_table,vals,cond,p_table) INTO result USING p_data,p_key;
  IF result IS NULL THEN RAISE EXCEPTION 'Record not found' USING ERRCODE='P0002'; END IF;
 END IF;
 RETURN result-ARRAY['password_hash','reset_token','reset_token_expires'];
END $$;

INSERT INTO app_migration(version) VALUES ('202612100033_distinct_customer_role');

-- migrate:down
DO $$ BEGIN RAISE EXCEPTION 'Forward-only migration'; END $$;
