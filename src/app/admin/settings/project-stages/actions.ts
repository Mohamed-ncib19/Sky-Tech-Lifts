"use server";

import { revalidatePath } from "next/cache";
import { getTranslator } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { addProjectStage, renameProjectStage, reorderProjectStage, setProjectStageActive } from "@/modules/projects";
import type { FormState } from "@/ui/form-state";
import { failure, text } from "../../form-helpers";

// Changes to the list of project stages. The services check the permission.

const PATH = "/admin/settings/project-stages";

// A new stage (stageId null), or the name and use of an existing one.
export async function saveStageAction(stageId: string | null, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const label = text(formData, "label");
  try {
    if (stageId === null) {
      await addProjectStage(session.ctx, { label });
    } else {
      await renameProjectStage(session.ctx, stageId, { label });
      await setProjectStageActive(session.ctx, stageId, formData.get("isActive") === "on");
    }
  } catch (error) {
    revalidatePath(PATH);
    return failure(error);
  }
  revalidatePath(PATH);
  const { t } = await getTranslator();
  return { ok: stageId === null ? t("stage.added", { name: label }) : t("stage.saved") };
}

export async function reorderStageAction(stageId: string, direction: "up" | "down"): Promise<FormState> {
  const session = await requireArea("admin");
  try {
    await reorderProjectStage(session.ctx, stageId, direction);
  } catch (error) {
    return failure(error);
  }
  revalidatePath(PATH);
  return undefined;
}
