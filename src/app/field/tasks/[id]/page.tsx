import { notFound } from "next/navigation";
import { requireArea } from "@/modules/identity/session";
import { getTask } from "@/modules/tasks";
import { AppError } from "@/server/errors";
import { TaskView } from "@/ui/task-view";
import { pageTitle } from "@/i18n/server";

export const generateMetadata = pageTitle("meta.task");

export default async function FieldTaskPage({ params }: PageProps<"/field/tasks/[id]">) {
  const session = await requireArea("field");
  const { id } = await params;
  const task = await getTask(session.ctx, id).catch((error: unknown) => {
    if (error instanceof AppError) notFound();
    throw error;
  });
  return <TaskView task={task} area="field" />;
}
