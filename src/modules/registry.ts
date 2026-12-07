// The map of the application's modules. Each one is a self-contained folder:
// it owns its tables, exposes a small public interface (its index.ts) and
// declares which other modules it may call. tests/unit/module-boundaries.test.ts
// enforces this map on every run, and ESLint flags a deep import while typing.
//
// To add a feature area: add a folder with an index.ts, declare it here, and
// give it the tables it owns. To move a module to its own service later, its
// index.ts is the contract to keep; `dependsOn` lists the calls to replace.

// Tables every module may use through the shared kernel (src/server).
export const KERNEL_TABLES = ["auditLog", "referenceCounter", "systemSetting"] as const;

export const MODULES = {
  identity: {
    purpose: "Accounts, roles and permissions, sign-in, sessions, employee profiles, client users",
    tables: [
      "user",
      "session",
      "accountToken",
      "role",
      "permission",
      "rolePermission",
      "userRoleAssignment",
      "employeeProfile",
      "clientUser",
      "clientUserBuilding",
    ],
    dependsOn: ["customers"],
    // Extra public entry: the web session (cookies, redirects) is kept apart
    // from the index so that non-web code can use the module.
    entries: ["session"],
  },
  notifications: {
    purpose: "Notifications of a user, in the application and by email",
    tables: ["notification", "emailOutbox"],
    dependsOn: ["identity"],
    entries: [],
  },
  files: {
    purpose: "Private file storage and guarded downloads",
    tables: ["file"],
    dependsOn: [],
    entries: [],
  },
  customers: {
    purpose: "Customers and their buildings",
    tables: ["customer", "building", "customerContact"],
    dependsOn: [],
    entries: [],
  },
  projects: {
    purpose: "Projects, their lifecycle stages, their elevators and their team",
    tables: ["project", "projectStage", "projectStageHistory", "elevator", "projectAssignment", "projectMilestone", "projectHandover", "afterSalesNote"],
    dependsOn: ["customers", "identity", "notifications"],
    entries: [],
  },
  tasks: {
    purpose: "Project tasks: assignment, execution, review and their history",
    tables: ["task", "taskComment", "taskAttachment", "taskStatusHistory"],
    dependsOn: ["projects", "identity", "notifications", "files"],
    entries: [],
  },
  maintenance: {
    purpose: "Maintenance requests of clients and the visits that answer them: decision, appointment, assignment, report, validation; contracts and the inspections planned under them",
    tables: [
      "maintenanceRequest",
      "maintenanceRequestAttachment",
      "maintenanceRequestMessage",
      "maintenanceEvent",
      "maintenanceIntervention",
      "maintenanceAssignment",
      "maintenanceScheduleChange",
      "maintenanceInterventionReport",
      "maintenanceReportReview",
      "maintenanceInterventionPhoto",
      "maintenancePartUsed",
      "maintenanceContract",
      "maintenanceContractElevator",
    ],
    dependsOn: ["customers", "identity", "notifications", "files"],
    entries: [],
  },
  completions: {
    purpose: "Final project completion: evidence categories, submissions with photos, review",
    tables: [
      "completionEvidenceCategory",
      "projectCompletionSubmission",
      "projectCompletionPhoto",
      "projectCompletionDocument",
      "projectCompletionReview",
    ],
    dependsOn: ["projects", "tasks", "identity", "notifications", "files"],
    entries: [],
  },
  documents: {
    purpose: "Documents filed under a project or an elevator; access follows the record they are filed under",
    tables: ["document"],
    dependsOn: ["projects", "files"],
    entries: [],
  },
  inventory: {
    purpose: "Suppliers, stock items and places, stock movements and purchases",
    tables: ["supplier", "stockLocation", "inventoryItem", "stockMovement", "stockLevel", "purchase"],
    dependsOn: [],
    entries: [],
  },
  finance: {
    purpose: "Customer invoices and payments, supplier invoices and expenses, and the figures drawn from them",
    tables: ["invoice", "invoiceLine", "payment", "expense"],
    dependsOn: ["inventory", "projects"],
    entries: [],
  },
  search: {
    purpose: "The header search, composed from the modules that own what is searched",
    tables: [],
    dependsOn: ["projects", "tasks", "customers"],
    entries: [],
  },
  activity: {
    purpose: "Who did what, newest first: the activity feed, read from the audit log",
    tables: [],
    dependsOn: ["projects"],
    entries: [],
  },
  dashboard: {
    purpose: "Figures and the 'needs you' list of the administration dashboard, composed from other modules",
    tables: [],
    dependsOn: ["projects", "identity", "tasks", "completions", "maintenance"],
    entries: [],
  },
} as const;

export type ModuleName = keyof typeof MODULES;
