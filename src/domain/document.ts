// The kinds of document filed under a project or an elevator (Module I).
export const DOCUMENT_CATEGORIES = {
  contract: "Contract",
  drawing: "Drawing or plan",
  technical: "Technical document",
  certificate: "Certificate or inspection",
  report: "Report",
  other: "Other",
} as const;
export type DocumentCategory = keyof typeof DOCUMENT_CATEGORIES;
export const DOCUMENT_CATEGORY_KEYS = Object.keys(DOCUMENT_CATEGORIES) as [DocumentCategory, ...DocumentCategory[]];
