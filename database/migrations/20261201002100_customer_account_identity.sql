-- migrate:up
ALTER TABLE users
  ADD COLUMN account_type text NOT NULL DEFAULT 'employee',
  ADD COLUMN customer_custno varchar(5);

ALTER TABLE users
  ADD CONSTRAINT users_account_type_check
    CHECK (account_type IN ('employee', 'customer')),
  ADD CONSTRAINT users_customer_account_role_check
    CHECK (account_type <> 'customer' OR role = 'user'),
  ADD CONSTRAINT users_customer_link_type_check
    CHECK (customer_custno IS NULL OR account_type = 'customer'),
  ADD CONSTRAINT users_customer_custno_fkey
    FOREIGN KEY (customer_custno) REFERENCES customer(custno);

ALTER TABLE registration_challenge
  ADD COLUMN account_type text NOT NULL DEFAULT 'employee'
    CHECK (account_type IN ('employee', 'customer'));

DROP FUNCTION hope_stage_registration(uuid, text, text, text, text, text);

CREATE FUNCTION hope_stage_registration(
  p_id uuid,
  p_email text,
  p_name text,
  p_username text,
  p_password text,
  p_code text,
  p_account_type text
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF p_account_type IS NULL OR p_account_type NOT IN ('employee', 'customer') THEN
    RAISE EXCEPTION 'Invalid account type.' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_email, 0));
  IF EXISTS(
    SELECT 1 FROM users
    WHERE lower(email) = p_email
       OR (p_username IS NOT NULL AND lower(username) = p_username)
  ) THEN
    RAISE EXCEPTION 'Email or username already exists.' USING ERRCODE='23505';
  END IF;
  IF EXISTS(
    SELECT 1 FROM registration_challenge
    WHERE email = p_email AND created_at > now() - interval '60 seconds'
  ) THEN
    RETURN false;
  END IF;
  DELETE FROM registration_challenge
  WHERE email = p_email OR expires_at < now() - interval '1 day';
  INSERT INTO registration_challenge(
    id, email, name, username, password_hash, code_hash, account_type
  ) VALUES (
    p_id, p_email, p_name, p_username, p_password, p_code, p_account_type
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION hope_confirm_registration(p_id uuid, p_code text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  c registration_challenge;
  u users;
BEGIN
  SELECT * INTO c FROM registration_challenge WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR c.used_at IS NOT NULL OR c.expires_at <= now() OR c.attempts >= 5 THEN
    RETURN NULL;
  END IF;
  UPDATE registration_challenge SET attempts = attempts + 1 WHERE id = p_id;
  IF c.code_hash <> p_code THEN
    RETURN NULL;
  END IF;
  INSERT INTO users(email, name, username, password_hash, role, status, account_type)
  VALUES(c.email, c.name, c.username, c.password_hash, 'user', 'pending', c.account_type)
  RETURNING * INTO u;
  UPDATE registration_challenge
  SET used_at = now(), password_hash = NULL, code_hash = NULL
  WHERE id = p_id;
  RETURN jsonb_build_object(
    'id', u.id,
    'email', u.email,
    'name', u.name,
    'username', u.username,
    'role', u.role,
    'status', u.status,
    'account_type', u.account_type
  );
END
$$;

REVOKE ALL ON FUNCTION hope_stage_registration(uuid, text, text, text, text, text, text),
  hope_confirm_registration(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION hope_stage_registration(uuid, text, text, text, text, text, text),
  hope_confirm_registration(uuid, text) TO service_role;

INSERT INTO app_migration(version)
VALUES('202612010021_customer_account_identity');
NOTIFY pgrst, 'reload schema';

-- migrate:down
DO $$ BEGIN RAISE EXCEPTION 'Forward-only migration'; END $$;
