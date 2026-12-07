import { expect, test } from "@playwright/test";
import { addChief, asAdmin, choose, createProject, day, field, openDialog, setDate } from "./support";

// The work history of a person on their employee page (CHF-09, P2-017) and
// the tasks due this week on the dashboard (P2-018).
// Self-contained: it needs only the seeded owner.

const PROJECT = { name: "Work history lift", customer: "Work History Hotel" };
const HEDI = { name: "Hedi History", email: "hedi.history@e2e.test", initial: "Chief-initial-5", password: "Hedi-own-password-5" };
const TASK = "Work history fit the doors";

test("a person's work shows on their page and a near deadline on the dashboard", async ({ browser }) => {
  test.setTimeout(420_000);
  const admin = await asAdmin(browser);
  await (await addChief(admin, browser, HEDI)).close();
  const projectUrl = await createProject(admin, PROJECT.name, PROJECT.customer, 1);

  await admin.goto(`${projectUrl}?tab=tasks`);
  const dialog = await openDialog(admin, "New task");
  await field(admin, "Task title").fill(TASK);
  await choose(admin, "Assigned to", new RegExp(HEDI.name));
  await setDate(admin, "Due date", "dueDate", day(2));
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);

  // The dashboard names what is due in the next seven days.
  await admin.goto("/admin");
  const due = admin.getByRole("region", { name: "Due this week" });
  await expect(due).toContainText(TASK, { timeout: 120_000 });
  await expect(due).toContainText(HEDI.name);

  // The person's page: account first, the work history one tab away.
  await admin.goto("/admin/employees");
  await admin.getByRole("link", { name: HEDI.name }).first().click();
  await admin.getByRole("navigation", { name: "Parts of the employee" }).getByRole("link", { name: "Work history" }).click();
  await expect(admin).toHaveURL(/tab=history/);
  const tasks = admin.getByRole("region", { name: "Tasks" });
  await expect(tasks.getByRole("group", { name: "Tasks held" }).getByRole("heading")).toHaveText("1", { timeout: 120_000 });
  await expect(tasks.getByRole("group", { name: "Open tasks" })).toContainText("None overdue");
  await expect(tasks.getByRole("group", { name: "Work sent back" }).getByRole("heading")).toHaveText("0");
  await expect(admin.getByRole("region", { name: "Projects" })).toContainText("Not assigned to a project yet.");

  // The figure leads to the tasks it counts.
  await tasks.getByRole("link", { name: "Open tasks held" }).click();
  await expect(admin).toHaveURL(/\/admin\/tasks\?person=[0-9a-f-]{36}/);
  await expect(admin.getByRole("table", { name: "Tasks" })).toContainText(TASK);
});
