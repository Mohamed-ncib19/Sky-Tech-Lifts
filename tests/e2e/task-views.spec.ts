import { expect, test, type Page } from "@playwright/test";
import { asAdmin, choose, createProject, day, field, openDialog, setDate } from "./support";

// The administrator's views of every task and the figures per project
// (P2-015, TSK-11 to TSK-13). Self-contained: it needs only the seeded owner.

const PROJECT = { name: "Task views lift", customer: "Task Views Hotel" };
const LATE = "Task views late rails";
const SOON = "Task views soon doors";
const FAR = "Task views far cabin";
// A second project with a task: the project filter shows only when there is a choice.
const OTHER = { name: "Task views other lift", customer: "Task Views Residence", task: "Task views other work" };

async function newTask(admin: Page, projectUrl: string, title: string, dueIn?: number) {
  await admin.goto(`${projectUrl}?tab=tasks`);
  const dialog = await openDialog(admin, "New task");
  await field(admin, "Task title").fill(title);
  if (dueIn !== undefined) await setDate(admin, "Due date", "dueDate", day(dueIn));
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);
}

test("tasks are listed by view and counted per project", async ({ browser }) => {
  test.setTimeout(420_000);
  const admin = await asAdmin(browser);
  const projectUrl = await createProject(admin, PROJECT.name, PROJECT.customer, 1);
  for (const [title, offset] of [[LATE, -3], [SOON, 2], [FAR, 40]] as const) await newTask(admin, projectUrl, title, offset);
  await newTask(admin, await createProject(admin, OTHER.name, OTHER.customer, 1), OTHER.task);

  // The list, narrowed to this project so that other scenarios' tasks stay out.
  await admin.getByRole("navigation", { name: "Side navigation" }).getByRole("link", { name: "Tasks" }).click();
  // The first visit of the page in the test server can take a while to compile.
  await expect(admin.getByRole("heading", { level: 1, name: "Tasks" })).toBeVisible({ timeout: 120_000 });
  await expect(admin.getByRole("table", { name: "Tasks" })).toContainText(OTHER.task);
  const filters = admin.getByRole("region", { name: "Filters" });
  const table = admin.getByRole("table", { name: "Tasks" });
  await choose(admin, "Project", PROJECT.name);
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(admin).toHaveURL(/project=[0-9a-f-]{36}/);
  await expect(admin.getByRole("region", { name: "Tasks found (3)" })).toBeVisible();

  // Overdue: only the late one.
  await choose(admin, "Show", "Overdue");
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(admin).toHaveURL(/view=overdue/);
  await expect(admin.getByRole("region", { name: "Tasks found (1)" })).toBeVisible();
  await expect(table).toContainText(LATE);
  await expect(table).not.toContainText(SOON);

  // Due in the next seven days: only the one due the day after tomorrow.
  await choose(admin, "Show", "Due in the next 7 days");
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(admin.getByRole("region", { name: "Tasks found (1)" })).toBeVisible();
  await expect(table).toContainText(SOON);
  await expect(table).not.toContainText(FAR);

  // Nothing is blocked here.
  await choose(admin, "Show", "Blocked");
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(admin.getByText("No task matches").first()).toBeVisible();

  // The figures: three tasks, none completed, one overdue; the count leads to the tasks.
  await admin.getByRole("navigation", { name: "Parts of tasks" }).getByRole("link", { name: "Figures" }).click();
  await expect(admin).toHaveURL(/tab=figures/);
  const row = admin.getByRole("table", { name: "Task figures by project" }).getByRole("row").filter({ hasText: PROJECT.name });
  await expect(row.getByRole("cell").nth(1)).toHaveText("3");
  await expect(row.getByRole("cell").nth(2)).toHaveText("0");
  await expect(row.getByRole("cell").nth(3)).toHaveText("3");
  await expect(row.getByRole("cell").nth(4)).toHaveText("1");
  await row.getByRole("cell").nth(4).getByRole("link").click();
  await expect(admin).toHaveURL(/view=overdue&project=[0-9a-f-]{36}/);
  await expect(admin.getByRole("table", { name: "Tasks" })).toContainText(LATE);
});
