// Public interface of the identity module. Web pages also use ./session.
export {
  activateUser,
  createEmployee,
  deactivateUser,
  getEmployee,
  grantableRoles,
  listEmployees,
  resetCredentials,
  setUserRoles,
  updateEmployeeProfile,
  type ServicePlacementInput,
} from "./accounts";
export {
  SESSION_VALID_MS,
  acceptInvitation,
  changePassword,
  login,
  logout,
  resetPasswordWithToken,
  resolveSession,
  type ResolvedSession,
} from "./auth";
export { createClientUser, listClientUserIdsForBuilding, listClientUsers, type ClientUserInput } from "./clients";
export { syncAccessControl } from "./access-control";
export { ensureFirstSuperAdmin } from "./bootstrap";
export { loadAccessContext } from "./context";
export {
  findAssignableUser,
  getEmployeeFigures,
  listActiveUserIdsWithPermission,
  listActiveUserIdsWithRole,
  listAssignableUsers,
  listProjectChiefs,
} from "./directory";
export { hashPassword, verifyPassword } from "./password";
export { generateToken, hashToken } from "./tokens";
export { getRoleMatrix, setRolePermissions } from "./roles";
export { getEmailPreference, getWhatsappPreference, setEmailNotifications, setWhatsappNotifications } from "./preferences";
