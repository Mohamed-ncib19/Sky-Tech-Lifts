// Public interface of the projects module.
export {
  ASSIGNMENT_ROLES,
  assignToProject,
  handOverProjectIn,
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
  getFleetFigures,
  getProject,
  getProjectFigures,
  listElevatorFilterOptions,
  listElevators,
  listProjectBilling,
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
  advanceProjectStageIn,
  findProjectStepIn,
  listProjectStageHistory,
  listProjectsInMaintenance,
  listProjectStages,
  moveProjectToStage,
  renameProjectStage,
  reorderProjectStage,
  setProjectStageActive,
} from "./stages";
export { findProjectElevator, findVisibleProject, listProjectManagerIds, managesProject, projectScope } from "./scope";
export { summarizeProjectsOf } from "./work-history";
export { addMilestone, listMilestones, removeMilestone, setMilestoneDone } from "./milestones";
export { addAfterSalesNote, getHandover, recordHandover } from "./handover";
export { listProjectOptions, searchElevators, updateElevatorProfile, type ElevatorProfileInput } from "./elevator-profile";
export { getProjectYear } from "./year";
