-- migrate:up
-- Each sale records how it is paid: cash on delivery (paid in full right away)
-- or an installment plan of monthly payments across 30, 45, 60 or 90 days.
ALTER TABLE sales
  ADD COLUMN payment_mode text CHECK (payment_mode IN ('cod','installment')),
  ADD COLUMN installment_days smallint CHECK (installment_days IN (30,45,60,90)),
  ADD CONSTRAINT sales_installment_days_required
    CHECK ((payment_mode IS DISTINCT FROM 'installment') = (installment_days IS NULL));

-- Earlier sales follow the customer's standing payment term.
UPDATE sales s SET
  payment_mode = CASE WHEN c.payterm = 'COD' THEN 'cod' ELSE 'installment' END,
  installment_days = CASE c.payterm WHEN '30D' THEN 30 WHEN '45D' THEN 45 END
FROM customer c
WHERE c.custno = s.custno AND s.payment_mode IS NULL AND c.payterm IN ('COD','30D','45D');

-- Cash on delivery is settled in full on the sale date.
CREATE FUNCTION hope_settle_cod_sale(p_transno text) RETURNS void
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE due numeric; paid_on date;
BEGIN
  SELECT balance, salesdate INTO due, paid_on FROM sales_balance
  WHERE transno = p_transno AND payment_mode = 'cod';
  IF due IS NULL OR due <= 0 THEN RETURN; END IF;
  INSERT INTO payment(orno, paydate, amount, transno)
  VALUES (hope_next_code('payment', NULL, true), paid_on, due, p_transno);
END $$;

-- sales_balance expands s.* at creation time, so rebuild it to expose the new columns.
CREATE OR REPLACE VIEW sales_balance WITH (security_invoker=true) AS
 SELECT s.transno, s.salesdate, s.custno, s.empno, s.is_deleted, s.stamp,
 coalesce(v.total,0) total, coalesce(p.paid,0) paid,
 coalesce(v.total,0)-coalesce(p.paid,0) balance,
 coalesce(v.missing_prices,0) missing_prices,
 s.payment_mode, s.installment_days
 FROM sales s LEFT JOIN (SELECT transno,sum(line_total) total,
 count(*) FILTER(WHERE unitprice IS NULL) missing_prices FROM sales_line_value GROUP BY transno) v USING(transno)
 LEFT JOIN (SELECT transno,sum(amount) paid FROM payment WHERE NOT is_deleted GROUP BY transno) p USING(transno)
 WHERE NOT s.is_deleted;

CREATE OR REPLACE FUNCTION hope_create_sale(p_actor uuid,p_header jsonb,p_lines jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE sale jsonb; item jsonb;
BEGIN
 IF jsonb_typeof(p_lines)<>'array' OR jsonb_array_length(p_lines)=0 THEN RAISE EXCEPTION 'At least one sale line required'; END IF;
 sale=hope_mutate(p_actor,'sales','insert','{}',p_header);
 FOR item IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
  IF NOT EXISTS(SELECT 1 FROM pricehist WHERE prodcode=item->>'prodcode' AND NOT is_deleted
    AND effdate<=(p_header->>'salesdate')::date) THEN RAISE EXCEPTION 'No effective price for %',item->>'prodcode'; END IF;
  PERFORM hope_mutate(p_actor,'salesdetail','insert','{}',item||jsonb_build_object('transno',sale->>'transno'));
 END LOOP;
 PERFORM hope_settle_cod_sale(sale->>'transno');
 RETURN sale;
END $$;

-- Monthly installments: one payment every 30 days, the last one on the final day of the term.
CREATE VIEW sales_installment_schedule WITH (security_invoker=true) AS
SELECT b.transno, b.custno, b.salesdate, b.installment_days, b.total, b.paid,
  i.n AS installment_no, k.cnt AS installments,
  (b.salesdate + least(30*i.n, b.installment_days))::date AS due_date,
  CASE WHEN i.n = k.cnt THEN b.total - round(b.total/k.cnt,2)*(k.cnt-1) ELSE round(b.total/k.cnt,2) END AS amount,
  CASE WHEN i.n = k.cnt THEN b.total ELSE round(b.total/k.cnt,2)*i.n END AS due_to_date
FROM sales_balance b
CROSS JOIN LATERAL (SELECT ceil(b.installment_days/30.0)::int AS cnt) k
CROSS JOIN LATERAL generate_series(1, k.cnt) i(n)
WHERE b.payment_mode = 'installment' AND b.total > 0;

-- The earliest installment not yet covered by recorded payments, with the products bought.
CREATE VIEW sales_next_payment WITH (security_invoker=true) AS
SELECT DISTINCT ON (x.transno)
  x.transno, x.custno, x.salesdate, x.installment_days, x.installment_no, x.installments,
  x.due_date AS next_due_date,
  least(x.amount, x.due_to_date - x.paid) AS next_amount,
  x.total - x.paid AS balance,
  (SELECT string_agg(p.description, ', ' ORDER BY p.description)
     FROM salesdetail d JOIN product p USING(prodcode)
    WHERE d.transno = x.transno AND NOT d.is_deleted) AS products
FROM sales_installment_schedule x
WHERE x.paid < x.due_to_date
ORDER BY x.transno, x.installment_no;

DROP FUNCTION hope_place_customer_order(uuid,uuid,text,integer,numeric);
CREATE FUNCTION hope_place_customer_order(
  p_actor uuid, p_id uuid, p_product text, p_quantity integer, p_expected_price numeric,
  p_payment_mode text DEFAULT 'cod', p_installment_days integer DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
  customer_code varchar(5);
  actual_price numeric;
  charged_price numeric;
  transaction_number varchar(8);
  sale_date date;
  placed customer_shop_order;
  sale sales;
BEGIN
  SELECT u.customer_custno INTO customer_code FROM users u
  JOIN customer c ON c.custno=u.customer_custno
  WHERE u.id=p_actor AND u.status='approved' AND u.account_type='customer'
    AND NOT u.is_deleted AND NOT c.is_deleted FOR SHARE OF u,c;
  IF NOT FOUND THEN RAISE EXCEPTION 'An active linked customer account is required.' USING ERRCODE='42501'; END IF;
  IF p_id IS NULL OR p_quantity IS NULL OR p_quantity NOT BETWEEN 1 AND 9999 THEN
    RAISE EXCEPTION 'Enter a quantity from 1 to 9999.' USING ERRCODE='22023';
  END IF;
  IF p_payment_mode IS NULL OR p_payment_mode NOT IN ('cod','installment')
    OR (p_payment_mode='installment' AND (p_installment_days IS NULL OR p_installment_days NOT IN (30,45,60,90)))
    OR (p_payment_mode='cod' AND p_installment_days IS NOT NULL) THEN
    RAISE EXCEPTION 'Choose cash on delivery or an installment of 30, 45, 60 or 90 days.' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,0));
  SELECT * INTO placed FROM customer_shop_order WHERE id=p_id;
  IF FOUND THEN
    SELECT * INTO sale FROM sales WHERE transno=placed.transno;
    IF placed.customer_account_id IS DISTINCT FROM p_actor OR placed.custno IS DISTINCT FROM customer_code
      OR placed.prodcode IS DISTINCT FROM p_product OR placed.quantity IS DISTINCT FROM p_quantity
      OR placed.unit_price IS DISTINCT FROM p_expected_price
      OR sale.payment_mode IS DISTINCT FROM p_payment_mode
      OR sale.installment_days IS DISTINCT FROM p_installment_days::smallint THEN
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
    INSERT INTO sales(salesdate,custno,payment_mode,installment_days)
      VALUES(sale_date,customer_code,p_payment_mode,p_installment_days)
      RETURNING transno INTO transaction_number;
    INSERT INTO salesdetail(transno,prodcode,quantity)
      VALUES(transaction_number,p_product,p_quantity)
      RETURNING captured_unitprice INTO charged_price;
    IF charged_price IS DISTINCT FROM actual_price THEN
      RAISE EXCEPTION 'Price changed. Review the current price before placing your order.' USING ERRCODE='40001';
    END IF;
    PERFORM hope_settle_cod_sale(transaction_number);
    INSERT INTO customer_shop_order(id,customer_account_id,custno,prodcode,quantity,unit_price,transno)
      VALUES(p_id,p_actor,customer_code,p_product,p_quantity,charged_price,transaction_number) RETURNING * INTO placed;
    SELECT * INTO sale FROM sales WHERE transno=transaction_number;
  END IF;
  RETURN jsonb_build_object('id',placed.id,'quantity',placed.quantity,'unit_price',placed.unit_price,
    'total',placed.total,'transno',placed.transno,
    'payment_mode',sale.payment_mode,'installment_days',sale.installment_days);
END $$;

REVOKE ALL ON sales_balance, sales_installment_schedule, sales_next_payment FROM PUBLIC, anon, authenticated;
GRANT SELECT ON sales_balance, sales_installment_schedule, sales_next_payment TO service_role;
REVOKE ALL ON FUNCTION hope_settle_cod_sale(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION hope_settle_cod_sale(text) TO service_role;
REVOKE ALL ON FUNCTION hope_place_customer_order(uuid,uuid,text,integer,numeric,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION hope_place_customer_order(uuid,uuid,text,integer,numeric,text,integer) TO service_role;
INSERT INTO app_migration(version) VALUES ('202612100031_sale_payment_terms');
NOTIFY pgrst,'reload schema';

-- migrate:down
DO $$ BEGIN RAISE EXCEPTION 'Forward-only migration'; END $$;
