import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { saveCategoryAction } from "@/app/completion-actions";
import { listEvidenceCategories } from "@/modules/completions";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { ActionDialog } from "@/ui/action-dialog";
import { CategoryForm } from "@/ui/completion-forms";
import { DataTable } from "@/ui/data-table";
import { Text, VStack } from "@/ui/ds";
import { Panel } from "@/ui/kpi";
import { SettingsTabs } from "@/ui/settings-tabs";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";

export const metadata: Metadata = { title: "Completion evidence" };

// CMP-05: which photos a chief must provide to submit a final completion.
export default async function CompletionEvidencePage() {
  const session = await requireArea("admin");
  if (!can(session.ctx, "completion.configure_categories")) notFound();
  const categories = await listEvidenceCategories(session.ctx);

  return (
    <Page
      title="Completion evidence"
      actions={
        <ActionDialog label="Add a category" icon="add" variant="primary" description="A kind of photo the chief can attach to a final completion.">
          <CategoryForm action={saveCategoryAction.bind(null, null)} />
        </ActionDialog>
      }>
      <SettingsTabs ctx={session.ctx} value="completion-evidence" />
      <Text color="secondary" textWrap="pretty">
        The photos a project chief provides when submitting the final completion of a project. A submission is refused
        until every required category has a photo. Changes apply to the next submissions; earlier ones keep what was
        required when they were sent.
      </Text>
      <Panel title="Photo categories">
        <DataTable
          label="Photo categories"
          columns={[
            { key: "category", header: "Category", minWidth: 240, grow: 3 },
            { key: "required", header: "Photo", minWidth: 110 },
            { key: "scope", header: "How many", minWidth: 150, grow: 1.4 },
            { key: "edit", header: "Change", minWidth: 110 },
          ]}
          rows={categories.map((category) => ({
            id: category.id,
            cells: {
              category: (
                <VStack gap={0}>
                  <Text weight="semibold">{category.label}</Text>
                  {category.description ? (
                    <Text type="supporting" color="secondary">
                      {category.description}
                    </Text>
                  ) : null}
                </VStack>
              ),
              required: category.isActive ? (
                <StatusBadge status={category.isRequired ? "evidence.required" : "evidence.optional"} />
              ) : (
                <StatusBadge status="evidence.off" />
              ),
              scope: category.perElevator ? "One per elevator" : "One for the project",
              edit: (
                <ActionDialog label="Edit" title={`Edit: ${category.label}`} size="sm">
                  <CategoryForm action={saveCategoryAction.bind(null, category.id)} category={category} />
                </ActionDialog>
              ),
            },
          }))}
        />
      </Panel>
    </Page>
  );
}
