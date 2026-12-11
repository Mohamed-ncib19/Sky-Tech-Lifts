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
import { getTranslator, pageTitle } from "@/i18n/server";

export const generateMetadata = pageTitle("settings.tab.evidence");

// CMP-05: which photos a chief must provide to submit a final completion.
export default async function CompletionEvidencePage() {
  const [session, { t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  if (!can(session.ctx, "completion.configure_categories")) notFound();
  const categories = await listEvidenceCategories(session.ctx);

  return (
    <Page
      title={t("settings.tab.evidence")}
      actions={
        <ActionDialog label={t("evid.add")} icon="add" variant="primary" description={t("evid.addDesc")}>
          <CategoryForm action={saveCategoryAction.bind(null, null)} />
        </ActionDialog>
      }>
      <SettingsTabs ctx={session.ctx} value="completion-evidence" />
      <Text color="secondary" textWrap="pretty">
        {t("evid.intro")}
      </Text>
      <Panel title={t("evid.categories")} isRegion flush>
        <DataTable
          label={t("evid.categories")}
          columns={[
            { key: "category", header: t("form.category"), minWidth: 240, grow: 3 },
            { key: "required", header: t("maint.photo"), minWidth: 110 },
            { key: "scope", header: t("evid.howMany"), minWidth: 150, grow: 1.4 },
            { key: "edit", header: t("stage.change"), minWidth: 110 },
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
              scope: category.perElevator ? t("evid.perElevator") : t("evid.perProject"),
              edit: (
                <ActionDialog label={t("cust.editNamed", { name: category.label })} shown={t("ui.edit")} title={t("cust.editNamed", { name: category.label })} size="sm">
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
