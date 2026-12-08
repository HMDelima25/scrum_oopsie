-- Keep customer accounts outside the employee permission-role system while
-- preserving re-registration for disapproved employee and customer accounts.
CREATE OR REPLACE FUNCTION hope_role_user_rights() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE profile permission_role;
BEGIN
 IF NEW.account_type='customer' THEN
  IF TG_OP='INSERT' OR OLD.account_type IS DISTINCT FROM 'customer' THEN
   NEW.role:='user'; NEW.permission_role_id:=NULL; NEW.rights:='{}'::jsonb;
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

UPDATE users SET role='user',permission_role_id=NULL,rights='{}'::jsonb
WHERE account_type='customer';

CREATE OR REPLACE FUNCTION hope_stage_registration(
 p_id uuid,p_email text,p_name text,p_username text,p_password text,p_code text,p_account_type text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF p_account_type IS NULL OR p_account_type NOT IN ('employee','customer') THEN
  RAISE EXCEPTION 'Invalid account type.' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_email,0));
 IF EXISTS(SELECT 1 FROM users
   WHERE (lower(email)=p_email OR (p_username IS NOT NULL AND lower(username)=p_username))
   AND NOT (lower(email)=p_email AND status='disapproved' AND NOT is_deleted))
 THEN RAISE EXCEPTION 'Email or username already exists.' USING ERRCODE='23505'; END IF;
 IF EXISTS(SELECT 1 FROM registration_challenge WHERE email=p_email AND created_at>now()-interval '60 seconds') THEN RETURN false; END IF;
 DELETE FROM registration_challenge WHERE email=p_email OR expires_at<now()-interval '1 day';
 INSERT INTO registration_challenge(id,email,name,username,password_hash,code_hash,account_type)
 VALUES(p_id,p_email,p_name,p_username,p_password,p_code,p_account_type);
 RETURN true;
END $$;

CREATE OR REPLACE FUNCTION hope_confirm_registration(p_id uuid,p_code text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c registration_challenge; u users;
BEGIN
 SELECT * INTO c FROM registration_challenge WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR c.used_at IS NOT NULL OR c.expires_at<=now() OR c.attempts>=5 THEN RETURN NULL; END IF;
 UPDATE registration_challenge SET attempts=attempts+1 WHERE id=p_id;
 IF c.code_hash<>p_code THEN RETURN NULL; END IF;
 SELECT * INTO u FROM users WHERE lower(email)=c.email FOR UPDATE;
 IF FOUND THEN
  IF u.status<>'disapproved' OR u.is_deleted THEN RAISE EXCEPTION 'Email or username already exists.' USING ERRCODE='23505'; END IF;
  UPDATE users SET name=c.name,username=c.username,password_hash=c.password_hash,role='user',status='pending',
   account_type=c.account_type,customer_custno=NULL,permission_role_id=NULL,rights='{}',reset_token=NULL,reset_token_expires=NULL
  WHERE id=u.id RETURNING * INTO u;
  UPDATE user_token SET used_at=now() WHERE user_id=u.id AND used_at IS NULL;
 ELSE
  INSERT INTO users(email,name,username,password_hash,role,status,account_type)
  VALUES(c.email,c.name,c.username,c.password_hash,'user','pending',c.account_type) RETURNING * INTO u;
 END IF;
 UPDATE registration_challenge SET used_at=now(),password_hash=NULL,code_hash=NULL WHERE id=p_id;
 RETURN jsonb_build_object('id',u.id,'email',u.email,'name',u.name,'username',u.username,'role',u.role,'status',u.status,'account_type',u.account_type);
END $$;

REVOKE ALL ON FUNCTION hope_stage_registration(uuid,text,text,text,text,text,text),hope_confirm_registration(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION hope_stage_registration(uuid,text,text,text,text,text,text),hope_confirm_registration(uuid,text) TO service_role;
INSERT INTO app_migration(version) VALUES('202612070025_customer_role_compatibility');
NOTIFY pgrst,'reload schema';

-- migrate:down
DO $$ BEGIN RAISE EXCEPTION 'Forward-only migration'; END $$;
