-- migrate:up
ALTER TABLE users
  ADD CONSTRAINT users_customer_permissions_check
    CHECK (
      account_type <> 'customer'
      OR (role = 'user' AND rights = '{}'::jsonb AND permission_role_id IS NULL)
    );

INSERT INTO app_migration(version)
VALUES('202612010022_customer_registration_permissions');
NOTIFY pgrst, 'reload schema';

-- migrate:down
DO $$ BEGIN RAISE EXCEPTION 'Forward-only migration'; END $$;
