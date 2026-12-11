import { listAssignableUsers } from "@/modules/identity";
import { requireArea } from "@/modules/identity/session";
import { getTask } from "@/modules/tasks";
import { TaskView } from "@/ui/task-view";
import { orNotFound } from "../../form-helpers";
import { pageTitle } from "@/i18n/server";

export const generateMetadata = pageTitle("meta.task");

export default async function AdminTaskPage({ params }: PageProps<"/admin/tasks/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const task = await orNotFound(getTask(session.ctx, id));
  // The list of people is loaded only for someone who may assign this task.
  const people = task.allowed.assign
    ? (await listAssignableUsers())
        .filter((person) => person.id !== task.assignee?.id)
        .map((person) => ({ value: person.id, label: `${person.fullName} (${person.roles.join(", ") || "no role"})` }))
    : undefined;
  return <TaskView task={task} area="admin" people={people} />;
}
