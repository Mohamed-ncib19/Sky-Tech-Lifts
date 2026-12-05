import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { saveCategoryAction } from "@/app/completion-actions";
import { listEvidenceCategories } from "@/modules/completions";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { CategoryForm } from "@/ui/completion-forms";
import { HStack, Text } from "@/ui/ds";
import { Panel } from "@/ui/kpi";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";

export const metadata: Metadata = { title: "Completion evidence" };

// CMP-05: which photos a chief must provide to submit a final completion.
export default async function CompletionEvidencePage() {
  const session = await requireArea("admin");
  if (!can(session.ctx, "completion.configure_categories")) notFound();
  const categories = await listEvidenceCategories(session.ctx);

  return (
    <Page title="Completion evidence">
      <Text color="secondary" textWrap="pretty">
        The photos a project chief provides when submitting the final completion of a project. A submission is refused
        until every required category has a photo. Changes apply to the next submissions; earlier ones keep what was
        required when they were sent.
      </Text>
      {categories.map((category) => (
        <Panel
          key={category.id}
          title={category.label}
          actions={
            <HStack gap={1}>
              {category.isRequired ? <StatusBadge status="evidence.required" /> : <StatusBadge status="evidence.optional" />}
              {category.isActive ? null : <StatusBadge status="evidence.off" />}
            </HStack>
          }>
          <CategoryForm action={saveCategoryAction.bind(null, category.id)} category={category} />
        </Panel>
      ))}
      <Panel title="Add a category">
        <CategoryForm action={saveCategoryAction.bind(null, null)} />
      </Panel>
    </Page>
  );
}
