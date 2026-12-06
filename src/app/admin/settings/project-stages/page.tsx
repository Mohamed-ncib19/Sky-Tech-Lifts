import type { Metadata } from "next";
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

export const metadata: Metadata = { title: "Project stages" };

// PRJ-02: the stages a project goes through, in order. The list is the
// company's own: stages are added, renamed, reordered and taken out of use.
export default async function ProjectStagesPage() {
  const session = await requireArea("admin");
  if (!can(session.ctx, "system.settings.manage")) notFound();
  const stages = await listProjectStages(session.ctx);

  return (
    <Page
      title="Project stages"
      actions={
        <ActionDialog label="Add a stage" icon="add" variant="primary" description="It goes to the end of the list. Move it up afterwards if needed.">
          <StageForm action={saveStageAction.bind(null, null)} />
        </ActionDialog>
      }>
      <SettingsTabs ctx={session.ctx} value="project-stages" />
      <Text color="secondary" textWrap="pretty">
        The stages a project goes through, in this order. A new project starts at the first stage in use. A stage is never deleted: take it out of use
        instead, once no project is in it.
      </Text>
      <Panel title={`Stages (${stages.length})`} isRegion regionLabel="Stages">
        <DataTable
          label="Project stages"
          columns={[
            { key: "stage", header: "Stage", minWidth: 220, grow: 3 },
            { key: "projects", header: "Projects now", align: "end", minWidth: 120 },
            { key: "state", header: "State", minWidth: 120 },
            { key: "order", header: "Order", minWidth: 170 },
            { key: "edit", header: "Change", minWidth: 100 },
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
                    <ButtonForm action={reorderStageAction.bind(null, stage.id, "up")} label={`Move ${stage.label} up`} shown="Up" variant="ghost" size="sm" />
                  ) : null}
                  {index < stages.length - 1 ? (
                    <ButtonForm action={reorderStageAction.bind(null, stage.id, "down")} label={`Move ${stage.label} down`} shown="Down" variant="ghost" size="sm" />
                  ) : null}
                </HStack>
              ),
              edit: (
                <ActionDialog label={`Edit ${stage.label}`} shown="Edit" title={`Edit: ${stage.label}`} size="sm">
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
