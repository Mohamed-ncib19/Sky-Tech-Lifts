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
  listProjectFilterOptions,
  listProjects,
  listProjectsNeedingAttention,
  setElevatorStatus,
  type ElevatorInput,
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
