CREATE TABLE customer_shop_order (
  id uuid PRIMARY KEY,
  customer_account_id uuid NOT NULL REFERENCES users(id),
  custno varchar(5) NOT NULL REFERENCES customer(custno),
  prodcode varchar(6) NOT NULL REFERENCES product(prodcode),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 9999),
  unit_price numeric(10,2) NOT NULL CHECK (unit_price >= 0),
  total numeric(14,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  transno varchar(8) NOT NULL UNIQUE REFERENCES sales(transno),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE customer_shop_order ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON customer_shop_order FROM PUBLIC, anon, authenticated;

CREATE FUNCTION hope_place_customer_order(
  p_actor uuid, p_id uuid, p_product text, p_quantity integer, p_expected_price numeric
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
  customer_code varchar(5);
  actual_price numeric;
  charged_price numeric;
  transaction_number varchar(8);
  sale_date date;
  placed customer_shop_order;
BEGIN
  SELECT u.customer_custno INTO customer_code FROM users u
  JOIN customer c ON c.custno=u.customer_custno
  WHERE u.id=p_actor AND u.status='approved' AND u.account_type='customer'
    AND NOT u.is_deleted AND NOT c.is_deleted FOR SHARE OF u,c;
  IF NOT FOUND THEN RAISE EXCEPTION 'An active linked customer account is required.' USING ERRCODE='42501'; END IF;
  IF p_id IS NULL OR p_quantity IS NULL OR p_quantity NOT BETWEEN 1 AND 9999 THEN
    RAISE EXCEPTION 'Enter a quantity from 1 to 9999.' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,0));
  SELECT * INTO placed FROM customer_shop_order WHERE id=p_id;
  IF FOUND THEN
    IF placed.customer_account_id IS DISTINCT FROM p_actor OR placed.custno IS DISTINCT FROM customer_code
      OR placed.prodcode IS DISTINCT FROM p_product OR placed.quantity IS DISTINCT FROM p_quantity
      OR placed.unit_price IS DISTINCT FROM p_expected_price THEN
      RAISE EXCEPTION 'Order request conflicts with an existing order.' USING ERRCODE='23505';
    END IF;
  ELSE
    SELECT unitprice INTO actual_price FROM product_current_price WHERE prodcode=p_product;
    IF actual_price IS NULL THEN RAISE EXCEPTION 'Product is unavailable.' USING ERRCODE='P0002'; END IF;
    IF actual_price IS DISTINCT FROM p_expected_price THEN
      RAISE EXCEPTION 'Price changed. Review the current price before placing your order.' USING ERRCODE='40001';
    END IF;
    PERFORM set_config('app.username', coalesce(username,email,id::text), true)
      FROM users WHERE id=p_actor;
    sale_date := (clock_timestamp() AT TIME ZONE 'Asia/Manila')::date;
    INSERT INTO sales(salesdate,custno) VALUES(sale_date,customer_code)
      RETURNING transno INTO transaction_number;
    INSERT INTO salesdetail(transno,prodcode,quantity)
      VALUES(transaction_number,p_product,p_quantity)
      RETURNING captured_unitprice INTO charged_price;
    IF charged_price IS DISTINCT FROM actual_price THEN
      RAISE EXCEPTION 'Price changed. Review the current price before placing your order.' USING ERRCODE='40001';
    END IF;
    INSERT INTO customer_shop_order(id,customer_account_id,custno,prodcode,quantity,unit_price,transno)
      VALUES(p_id,p_actor,customer_code,p_product,p_quantity,charged_price,transaction_number) RETURNING * INTO placed;
  END IF;
  RETURN jsonb_build_object('id',placed.id,'quantity',placed.quantity,'unit_price',placed.unit_price,'total',placed.total,'transno',placed.transno);
END $$;

REVOKE ALL ON FUNCTION hope_place_customer_order(uuid,uuid,text,integer,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION hope_place_customer_order(uuid,uuid,text,integer,numeric) TO service_role;
INSERT INTO app_migration(version) VALUES ('202612100028_customer_shop_orders');
NOTIFY pgrst,'reload schema';
