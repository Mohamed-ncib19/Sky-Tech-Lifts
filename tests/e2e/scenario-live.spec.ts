import { expect, test, type Page } from "@playwright/test";
import { CHIEF, asAdmin, asChief, choose, createProject, field, openDialog } from "./support";

// Live updates (docs/DECISIONS.md D-017): what one person saves shows on the
// other person's open screen by itself. No screen is reloaded in this file
// after it is opened: a marker set in the page would be lost by a reload.
// Runs after scenarios A to C, which leave the chief without any open task.

test.describe.configure({ mode: "serial" });

const TASK = "Check the live connection";

const markPage = (page: Page) => page.evaluate(() => ((window as unknown as { stayed?: boolean }).stayed = true));
const stayed = (page: Page) => page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed === true);
const live = (page: Page) => page.getByLabel("Live", { exact: true });

test("a task created by the administrator appears on the chief's open screen", async ({ browser }) => {
  const chief = await asChief(browser);
  await expect(live(chief)).toBeVisible();
  await expect(chief.getByRole("region", { name: "Next up" })).toHaveCount(0);
  await markPage(chief);

  const admin = await asAdmin(browser);
  const projectUrl = await createProject(admin, "Live site lifts", "Live Site Hotel");
  await admin.goto(`${projectUrl}?tab=tasks`);
  const dialog = await openDialog(admin, "New task");
  await field(admin, "Task title").fill(TASK);
  await choose(admin, "Assigned to", new RegExp(CHIEF.name));
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expect(dialog).toBeHidden();

  // The chief did nothing: the task and its notification arrive by themselves.
  await expect(chief.getByRole("region", { name: "Next up" })).toContainText(TASK);
  await expect(chief.getByText(`New task: ${TASK}`).first()).toBeVisible();
  await expect(chief.getByRole("link", { name: /Notifications, \d+ unread/ })).toBeVisible();
  expect(await stayed(chief)).toBe(true);
});

test("the chief's progress shows on the administrator's open task page", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto("/admin/tasks");
  await admin.getByRole("link", { name: TASK }).click();
  await expect(admin.getByRole("group", { name: "Task status" })).toContainText("Assigned");
  await expect(live(admin)).toBeVisible();
  await markPage(admin);

  const chief = await asChief(browser);
  await chief.getByRole("region", { name: "Next up" }).getByRole("link", { name: "Open and start" }).click();
  await chief.getByRole("button", { name: "Start task" }).click();
  await expect(chief.getByRole("group", { name: "Task status" })).toContainText("In progress");

  await expect(admin.getByRole("group", { name: "Task status" })).toContainText("In progress");
  expect(await stayed(admin)).toBe(true);
});

test("the live connection is refused without a session", async ({ browser }) => {
  const anonymous = await browser.newContext();
  const response = await anonymous.request.get("/api/live");
  expect(response.status()).toBe(401);
});
