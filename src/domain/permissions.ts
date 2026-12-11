// Permission catalogue and default role matrix (docs/ARCHITECTURE.md §4.4, §4.5).
// The database is seeded from this file; role_permissions is then the source of truth at runtime.

export const PERMISSIONS = {
  "system.settings.manage": "Change global system settings",
  "role.manage": "Configure roles and their permissions",
  "account.manage_admins": "Create and manage administrator accounts",
  "account.manage_employees": "Create and manage employee accounts (chiefs, technicians, managers, finance)",
  "account.manage_clients": "Create and manage client accounts",
  "customer.manage": "Create and edit customers and their buildings",
  "project.view_all": "View every project",
  "project.create": "Create and edit projects",
  "project.archive": "Archive (delete) projects",
  "project.assign": "Assign and reassign people on any project",
  "project.assign_own": "Manage assignments on projects one manages",
  "task.manage": "Create and assign tasks on any project",
  "task.manage_own_projects": "Create and assign tasks on projects one manages",
  "task.execute": "Work on tasks assigned to oneself",
  "task.review": "Approve or reject tasks on any project",
  "task.review_own_projects": "Approve or reject tasks on projects one manages",
  "completion.submit": "Submit final project completion with evidence",
  "completion.review": "Review final project completion submissions",
  "completion.configure_categories": "Configure required evidence categories",
  "maintenance.request.submit": "Submit maintenance requests for one's own company",
  "maintenance.request.submit_on_behalf": "Submit maintenance requests on behalf of a client",
  "maintenance.request.review": "Approve, reject or query maintenance requests",
  "maintenance.schedule": "Confirm and change maintenance appointments",
  "maintenance.assign": "Assign interventions to chiefs or technicians",
  "maintenance.execute": "Carry out assigned interventions and submit reports",
  "maintenance.report.review": "Validate intervention reports",
  "maintenance.view_all": "View all maintenance requests, interventions and history",
  "maintenance.contract.manage": "Create and end maintenance contracts",
  "maintenance.lead": "Lead the maintenance or repair work given to oneself: set the date, assign the technician, approve the report",
  "portal.access": "Use the client portal",
  "document.upload": "File documents under projects and elevators",
  "inventory.manage": "Manage suppliers, stock and purchases",
  "finance.view": "View financial records",
  "finance.manage": "Manage financial records",
  "audit.view": "View the audit log",
} as const;

export type PermissionKey = keyof typeof PERMISSIONS;
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

export const ROLES = {
  super_admin: "Super Admin",
  admin: "Admin",
  project_manager: "Project Manager",
  project_chief: "Project Chief",
  maintenance_chief: "Maintenance Chief",
  repair_chief: "Repair Chief",
  technician: "Technician",
  client: "Client",
  finance: "Finance",
} as const;

export type RoleKey = keyof typeof ROLES;
export const ROLE_KEYS = Object.keys(ROLES) as RoleKey[];

const ADMIN_PERMISSIONS: PermissionKey[] = [
  "account.manage_employees",
  "account.manage_clients",
  "customer.manage",
  "project.view_all",
  "project.create",
  "project.archive",
  "project.assign",
  "task.manage",
  "task.execute",
  "task.review",
  "completion.review",
  "completion.configure_categories",
  "maintenance.request.submit_on_behalf",
  "maintenance.request.review",
  "maintenance.schedule",
  "maintenance.assign",
  "maintenance.report.review",
  "maintenance.view_all",
  "maintenance.contract.manage",
  "document.upload",
  "inventory.manage",
  "audit.view",
];

export const DEFAULT_ROLE_PERMISSIONS: Record<RoleKey, PermissionKey[]> = {
  super_admin: [
    ...ADMIN_PERMISSIONS,
    "system.settings.manage",
    "role.manage",
    "account.manage_admins",
    "finance.view",
    "finance.manage",
  ],
  admin: ADMIN_PERMISSIONS,
  project_manager: ["project.assign_own", "task.manage_own_projects", "task.execute", "task.review_own_projects", "document.upload"],
  project_chief: ["task.execute", "completion.submit", "maintenance.execute", "document.upload"],
  // They lead the visits given to them (monthly maintenance, repairs) from
  // the field: the date, the technician, the approval of the report. The
  // maintenance chief also takes over a project at its last step and carries
  // out that step's task.
  maintenance_chief: ["maintenance.lead", "maintenance.execute", "task.execute", "document.upload"],
  repair_chief: ["maintenance.lead", "maintenance.execute", "document.upload"],
  technician: ["task.execute", "maintenance.execute"],
  client: ["portal.access", "maintenance.request.submit"],
  finance: ["finance.view", "finance.manage"],
};
