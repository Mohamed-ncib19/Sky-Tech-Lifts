// Public interface of the completions module.
export { listEvidenceCategories, saveEvidenceCategory, type EvidenceCategoryInput } from "./categories";
export {
  MAX_COMPLETION_DOCUMENTS,
  MAX_COMPLETION_PHOTOS,
  getProjectCompletion,
  listCompletionsToReview,
  reviewCompletion,
  submitCompletion,
  type CompletionInput,
} from "./completions";
export { summarizeCompletionsOf } from "./work-history";
