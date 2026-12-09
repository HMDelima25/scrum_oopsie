-- migrate:up
CREATE VIEW customer_payment_history WITH (security_invoker=true) AS
SELECT p.orno,p.transno,p.paydate,p.amount,s.custno
FROM payment p
JOIN sales s USING(transno)
WHERE NOT p.is_deleted AND NOT s.is_deleted;

REVOKE ALL ON customer_payment_history FROM PUBLIC,anon,authenticated;
GRANT SELECT ON customer_payment_history TO service_role;
INSERT INTO app_migration(version)
VALUES('202612080026_customer_payment_history');
NOTIFY pgrst, 'reload schema';

-- migrate:down
DO $$ BEGIN RAISE EXCEPTION 'Forward-only migration'; END $$;
