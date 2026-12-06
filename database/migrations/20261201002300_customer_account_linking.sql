-- migrate:up
CREATE UNIQUE INDEX users_customer_custno_unique
  ON users(customer_custno)
  WHERE customer_custno IS NOT NULL;

CREATE FUNCTION hope_link_customer_account(
  p_actor uuid,
  p_user uuid,
  p_custno varchar(5)
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
  actor users;
  account users;
  customer_row customer;
BEGIN
  SELECT * INTO actor
  FROM users
  WHERE id=p_actor AND status='approved' AND NOT is_deleted
  FOR SHARE;
  IF NOT FOUND OR actor.role NOT IN ('admin','superadmin') THEN
    RAISE EXCEPTION 'Administrator access required.' USING ERRCODE='42501';
  END IF;
  PERFORM set_config('app.username',coalesce(actor.username,actor.email,actor.id::text),true);

  SELECT * INTO account FROM users WHERE id=p_user FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer account not found.' USING ERRCODE='P0002';
  END IF;
  IF account.account_type <> 'customer' THEN
    RAISE EXCEPTION 'Only customer accounts can be linked.' USING ERRCODE='22023';
  END IF;
  IF account.status <> 'approved' OR account.is_deleted THEN
    RAISE EXCEPTION 'Only approved, active customer accounts can be linked.' USING ERRCODE='22023';
  END IF;
  IF account.customer_custno IS NOT NULL THEN
    RAISE EXCEPTION 'This account is already linked to a customer record.' USING ERRCODE='23505';
  END IF;

  SELECT * INTO customer_row
  FROM customer
  WHERE custno=p_custno
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer record not found.' USING ERRCODE='P0002';
  END IF;
  IF customer_row.is_deleted THEN
    RAISE EXCEPTION 'Only active customer records can be linked.' USING ERRCODE='22023';
  END IF;
  IF EXISTS(SELECT 1 FROM users WHERE customer_custno=p_custno) THEN
    RAISE EXCEPTION 'This customer record is already linked to an account.' USING ERRCODE='23505';
  END IF;

  UPDATE users SET customer_custno=p_custno WHERE id=p_user
  RETURNING * INTO account;
  RETURN jsonb_build_object(
    'id',account.id,
    'account_type',account.account_type,
    'customer_custno',account.customer_custno,
    'status',account.status
  );
END
$$;

REVOKE ALL ON FUNCTION hope_link_customer_account(uuid,uuid,varchar) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION hope_link_customer_account(uuid,uuid,varchar) TO service_role;

INSERT INTO app_migration(version)
VALUES('202612010023_customer_account_linking');
NOTIFY pgrst, 'reload schema';

-- migrate:down
DO $$ BEGIN RAISE EXCEPTION 'Forward-only migration'; END $$;
