-- The service a person works in (montage, maintenance or repair) and, for a
-- montage project chief, the trade they lead (electrical or mechanical).
ALTER TABLE "employee_profiles" ADD COLUMN "service" TEXT;
ALTER TABLE "employee_profiles" ADD COLUMN "specialty" TEXT;

ALTER TABLE "employee_profiles" ADD CONSTRAINT "employee_profiles_service_check"
  CHECK ("service" IS NULL OR "service" IN ('montage', 'maintenance', 'repair'));
ALTER TABLE "employee_profiles" ADD CONSTRAINT "employee_profiles_specialty_check"
  CHECK ("specialty" IS NULL OR ("specialty" IN ('electrical', 'mechanical') AND "service" = 'montage'));

-- Chiefs already in place take the service of their chief role.
UPDATE "employee_profiles" p SET "service" = s.service
FROM (
  SELECT a.user_id,
         CASE r.key WHEN 'project_chief' THEN 'montage' WHEN 'maintenance_chief' THEN 'maintenance' ELSE 'repair' END AS service,
         count(*) OVER (PARTITION BY a.user_id) AS chief_roles
  FROM "user_role_assignments" a
  JOIN "roles" r ON r.id = a.role_id
  WHERE a.revoked_at IS NULL AND r.key IN ('project_chief', 'maintenance_chief', 'repair_chief')
) s
WHERE s.user_id = p.user_id AND s.chief_roles = 1;

-- The maintenance chief takes over a project at its last step, whose step
-- task they carry out.
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, pm.id FROM "roles" r, "permissions" pm
WHERE r.key = 'maintenance_chief' AND pm.key = 'task.execute'
ON CONFLICT DO NOTHING;
