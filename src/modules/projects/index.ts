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
  ELEVATOR_STATUSES,
  addElevator,
  createProject,
  getElevator,
  getProject,
  getProjectFigures,
  listElevatorFilterOptions,
  listElevators,
  listProjectFilterOptions,
  listProjects,
  listProjectsNeedingAttention,
  setElevatorStatus,
  type ElevatorInput,
  type ElevatorListFilter,
  type ProjectInput,
  type ProjectListFilter,
} from "./projects";
export {
  addProjectStage,
  listProjectStageHistory,
  listProjectStages,
  moveProjectToStage,
  renameProjectStage,
  reorderProjectStage,
  setProjectStageActive,
} from "./stages";
export { findProjectElevator, findVisibleProject, listProjectManagerIds, managesProject, projectScope } from "./scope";
