import { notFound } from "next/navigation";
import { requireArea } from "@/modules/identity/session";
import { listProjectStages } from "@/modules/projects";
import { can } from "@/server/policy/can";
import { ActionDialog } from "@/ui/action-dialog";
import { DataTable } from "@/ui/data-table";
import { HStack, Text } from "@/ui/ds";
import { ButtonForm } from "@/ui/fields";
import { Panel } from "@/ui/kpi";
import { SettingsTabs } from "@/ui/settings-tabs";
import { Page } from "@/ui/shell";
import { StageForm } from "@/ui/stage-forms";
import { StatusBadge } from "@/ui/status-badge";
import { reorderStageAction, saveStageAction } from "./actions";
import { getTranslator, pageTitle } from "@/i18n/server";

export const generateMetadata = pageTitle("settings.tab.stages");

// PRJ-02: the stages a project goes through, in order. The list is the
// company's own: stages are added, renamed, reordered and taken out of use.
export default async function ProjectStagesPage() {
  const [session, { t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  if (!can(session.ctx, "system.settings.manage")) notFound();
  const stages = await listProjectStages(session.ctx);

  return (
    <Page
      title={t("settings.tab.stages")}
      actions={
        <ActionDialog label={t("stage.add")} icon="add" variant="primary" description={t("stage.addDesc")}>
          <StageForm action={saveStageAction.bind(null, null)} />
        </ActionDialog>
      }>
      <SettingsTabs ctx={session.ctx} value="project-stages" />
      <Text color="secondary" textWrap="pretty">
        {t("stage.intro")}
      </Text>
      <Panel title={t("stage.count", { count: stages.length })} isRegion regionLabel={t("stage.stages")} flush>
        <DataTable
          label={t("settings.tab.stages")}
          columns={[
            { key: "stage", header: t("stage.stage"), minWidth: 220, grow: 3 },
            { key: "projects", header: t("stage.projectsNow"), align: "end", minWidth: 120 },
            { key: "state", header: t("stage.state"), minWidth: 120 },
            { key: "order", header: t("stage.order"), minWidth: 170 },
            { key: "edit", header: t("stage.change"), minWidth: 100 },
          ]}
          rows={stages.map((stage, index) => ({
            id: stage.id,
            cells: {
              stage: <Text weight="semibold">{stage.label}</Text>,
              projects: <Text>{stage.projectCount}</Text>,
              state: <StatusBadge status={stage.isActive ? "stage.in_use" : "stage.off"} />,
              order: (
                <HStack gap={1}>
                  {index > 0 ? (
                    <ButtonForm action={reorderStageAction.bind(null, stage.id, "up")} label={t("stage.moveUp", { name: stage.label })} shown={t("stage.up")} variant="ghost" size="sm" />
                  ) : null}
                  {index < stages.length - 1 ? (
                    <ButtonForm action={reorderStageAction.bind(null, stage.id, "down")} label={t("stage.moveDown", { name: stage.label })} shown={t("stage.down")} variant="ghost" size="sm" />
                  ) : null}
                </HStack>
              ),
              edit: (
                <ActionDialog label={t("cust.editNamed", { name: stage.label })} shown={t("ui.edit")} title={t("cust.editNamed", { name: stage.label })} size="sm">
                  <StageForm action={saveStageAction.bind(null, stage.id)} stage={stage} />
                </ActionDialog>
              ),
            },
          }))}
        />
      </Panel>
    </Page>
  );
}
