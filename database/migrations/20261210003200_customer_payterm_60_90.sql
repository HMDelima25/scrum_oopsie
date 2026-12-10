-- migrate:up
-- Customer payment terms match the installment plans sales can use:
-- cash on delivery, or 30, 45, 60 or 90 days.
ALTER TABLE customer DROP CONSTRAINT IF EXISTS pay_ck;
ALTER TABLE customer ADD CONSTRAINT pay_ck CHECK (payterm IN ('COD','30D','45D','60D','90D'));

INSERT INTO app_migration(version) VALUES ('202612100032_customer_payterm_60_90');

-- migrate:down
DO $$ BEGIN RAISE EXCEPTION 'Forward-only migration'; END $$;
