"use server";

import { say } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { setRolePermissions } from "@/modules/identity";
import { requireArea } from "@/modules/identity/session";
import type { FormState } from "@/ui/form-state";
import { failure } from "../../form-helpers";

const FIELD = "perm.";

// One tick box per permission, named "perm.<key>".
export async function setRolePermissionsAction(roleKey: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const session = await requireArea("admin");
  const keys = [...formData.keys()].filter((key) => key.startsWith(FIELD)).map((key) => key.slice(FIELD.length));
  try {
    await setRolePermissions(session.ctx, roleKey, keys);
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/settings/roles");
  return { ok: await say("roles.saved") };
}
