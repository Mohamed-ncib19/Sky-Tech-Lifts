// What a person in the field looks at first (personal dashboard, CHF-11..13),
// as pure functions: the order of their tasks and the due date in words.

export type MyTask = { id: string; status: string; dueDate: Date | null; overdue: boolean };

// Lower comes first: a correction asked by a reviewer, then anything late, then
// the work already started, then the work to start.
function rank(task: MyTask): number {
  if (task.status === "rejected") return 0;
  if (task.overdue) return 1;
  if (task.status === "in_progress") return 2;
  return 3;
}

const byDueDate = (a: MyTask, b: MyTask) =>
  (a.dueDate?.getTime() ?? Number.POSITIVE_INFINITY) - (b.dueDate?.getTime() ?? Number.POSITIVE_INFINITY);

// `now`: tasks the person can act on, most pressing first. `blocked` and
// `waiting` are theirs too, but the next move belongs to someone else.
// Completed tasks are left out. `next` is the single task to open first.
export function groupMyTasks<T extends MyTask>(tasks: T[]): { now: T[]; blocked: T[]; waiting: T[]; next: T | null } {
  const now = tasks
    .filter((task) => ["assigned", "in_progress", "rejected"].includes(task.status))
    .sort((a, b) => rank(a) - rank(b) || byDueDate(a, b));
  return {
    now,
    blocked: tasks.filter((task) => task.status === "blocked").sort(byDueDate),
    waiting: tasks.filter((task) => task.status === "pending_approval").sort(byDueDate),
    next: now[0] ?? null,
  };
}

const DAY_MS = 86_400_000;
const dayFormatEn = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const dayFormatFr = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" });
const dayNumber = (date: Date) => Math.floor(date.getTime() / DAY_MS);

// "Due in 3 days", "2 days late": how far a deadline is from `today` (both
// calendar days at UTC midnight). Beyond two weeks the date itself is clearer.
export function dueLabel(date: Date | null, today: Date, locale: "en" | "fr" = "en"): string {
  if (locale === "fr") {
    if (!date) return "Sans échéance";
    const days = dayNumber(date) - dayNumber(today);
    if (days === 0) return "Pour aujourd'hui";
    if (days === 1) return "Pour demain";
    if (days < 0) return `${-days} ${days === -1 ? "jour" : "jours"} de retard`;
    if (days <= 14) return `Dans ${days} jours`;
    return `Échéance ${dayFormatFr.format(date)}`;
  }
  if (!date) return "No due date";
  const days = dayNumber(date) - dayNumber(today);
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days < 0) return `${-days} ${days === -1 ? "day" : "days"} late`;
  if (days <= 14) return `Due in ${days} days`;
  return `Due ${dayFormatEn.format(date)}`;
}
