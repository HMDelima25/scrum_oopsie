-- migrate:up
CREATE FUNCTION hope_update_customer_address(
  p_actor uuid,
  p_address text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
  actor users;
  customer_row customer;
BEGIN
  SELECT * INTO actor
  FROM users
  WHERE id=p_actor
    AND account_type='customer'
    AND status='approved'
    AND NOT is_deleted
    AND customer_custno IS NOT NULL
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Approved customer account with a linked record required.'
      USING ERRCODE='42501';
  END IF;
  IF p_address IS NULL OR length(btrim(p_address))=0 OR length(btrim(p_address))>50 THEN
    RAISE EXCEPTION 'Address is required (maximum 50 characters).'
      USING ERRCODE='22023';
  END IF;

  PERFORM set_config(
    'app.username',
    coalesce(actor.email,actor.username,actor.id::text),
    true
  );
  SELECT * INTO customer_row
  FROM customer
  WHERE custno=actor.customer_custno AND NOT is_deleted
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'An active linked customer record is required.'
      USING ERRCODE='42501';
  END IF;

  UPDATE customer
  SET address=btrim(p_address)
  WHERE custno=customer_row.custno
  RETURNING * INTO customer_row;

  RETURN jsonb_build_object(
    'custno',customer_row.custno,
    'custname',customer_row.custname,
    'address',customer_row.address,
    'payterm',customer_row.payterm
  );
END
$$;

REVOKE ALL ON FUNCTION hope_update_customer_address(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION hope_update_customer_address(uuid,text) TO service_role;

INSERT INTO app_migration(version)
VALUES('202612010024_customer_portal_profile');
NOTIFY pgrst, 'reload schema';

-- migrate:down
DO $$ BEGIN RAISE EXCEPTION 'Forward-only migration'; END $$;
