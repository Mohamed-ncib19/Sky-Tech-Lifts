import { can, type AccessContext } from "./can";

// Whether the caller manages the accounts of employees: they may read what a
// person did (work history), which the other reads of each module do not show.
export const managesAccounts = (ctx: AccessContext) => can(ctx, "account.manage_employees") || can(ctx, "account.manage_admins");
