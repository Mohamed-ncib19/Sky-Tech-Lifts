// Public interface of the projects module.
export {
  ASSIGNMENT_ROLES,
  assignToProject,
  endProjectAssignment,
  replaceProjectAssignment,
  type AssignmentRole,
} from "./assignments";
export {
  completeProjectIn,
  enterFinalApprovalIn,
  findProjectForCompletion,
  listProjectChiefIds,
  returnFromFinalApprovalIn,
} from "./completion";
export {
  addElevator,
  createProject,
  getProject,
  getProjectFigures,
  listProjects,
  type ElevatorInput,
  type ProjectInput,
} from "./projects";
export { findProjectElevator, findVisibleProject, listProjectManagerIds, managesProject, projectScope } from "./scope";
