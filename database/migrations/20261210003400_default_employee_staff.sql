-- Keep Staff as the default for employee registrations while leaving its rights editable.
CREATE FUNCTION hope_default_employee_staff() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.account_type='employee' AND NEW.role='user' AND NEW.status='pending'
    AND (TG_OP='INSERT' OR OLD.status='disapproved')
    AND (
      EXISTS (SELECT 1 FROM permission_role WHERE id=NEW.permission_role_id AND built_in='user')
      OR (NEW.permission_role_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM jsonb_each_text(NEW.rights) WHERE value='true'))
    ) THEN
  SELECT id, rights INTO STRICT NEW.permission_role_id, NEW.rights
  FROM permission_role WHERE name='Staff' AND status='active' FOR SHARE;
 END IF;
 RETURN NEW;
END $$;

-- Replace the legacy default after users_ab_permission_role resolves permissions.
CREATE TRIGGER users_ac_default_employee_staff BEFORE INSERT OR UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION hope_default_employee_staff();

CREATE FUNCTION hope_keep_staff_default() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.name IS DISTINCT FROM 'Staff' OR NEW.status IS DISTINCT FROM 'active' THEN
  RAISE EXCEPTION 'The default Staff profile must keep its name and stay active.' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;

CREATE TRIGGER permission_role_keep_staff_default BEFORE UPDATE OF name,status ON permission_role
FOR EACH ROW WHEN (OLD.name='Staff') EXECUTE FUNCTION hope_keep_staff_default();

UPDATE permission_role SET status='active' WHERE name='Staff' AND status<>'active';

INSERT INTO app_migration(version) VALUES('202612100034_default_employee_staff');

-- migrate:down
DO $$ BEGIN RAISE EXCEPTION 'Forward-only migration'; END $$;
