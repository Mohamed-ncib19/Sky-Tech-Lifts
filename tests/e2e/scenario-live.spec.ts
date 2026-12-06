import { expect, test, type Browser, type Page } from "@playwright/test";
import { addChief, asAdmin, choose, createProject, field, openDialog, signIn } from "./support";

// Live updates (docs/DECISIONS.md D-017 and D-020): what one person saves shows
// on the other person's open screen by itself, and only on the screens it
// concerns. No screen is reloaded in this file after it is opened: a marker set
// in the page would be lost by a reload.
// Self-contained: it needs only the seeded owner.

test.describe.configure({ mode: "serial" });

const LINA = { name: "Lina Live", email: "lina.live@e2e.test", initial: "Chief-initial-9", password: "Lina-own-password-9" };
const TASK = "Check the live connection";
const OTHER_TASK = "A task nobody is looking at";

let projectUrl = "";

const markPage = (page: Page) => page.evaluate(() => ((window as unknown as { stayed?: boolean }).stayed = true));
const stayed = (page: Page) => page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed === true);
const live = (page: Page) => page.getByLabel("Live", { exact: true });

async function asLina(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, LINA.email, LINA.password);
  await expect(page).toHaveURL(/\/field$/);
  return page;
}

async function createTask(admin: Page, title: string) {
  await admin.goto(`${projectUrl}?tab=tasks`);
  const dialog = await openDialog(admin, "New task");
  await field(admin, "Task title").fill(title);
  await choose(admin, "Assigned to", new RegExp(LINA.name));
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expect(dialog).toBeHidden();
}

// Counts the times a page asks the server for its data again (a re-read sends
// a request for the page's data, marked with the "rsc" header).
function countRereads(page: Page) {
  const counter = { count: 0 };
  page.on("request", (request) => {
    if (request.headers()["rsc"]) counter.count += 1;
  });
  return counter;
}

test("a task created by the administrator appears on the chief's open screen", async ({ browser }) => {
  test.setTimeout(240_000);
  const admin = await asAdmin(browser);
  await (await addChief(admin, browser, LINA)).close();
  projectUrl = await createProject(admin, "Live site lifts", "Live Site Hotel");

  const chief = await asLina(browser);
  await expect(live(chief)).toBeVisible();
  await expect(chief.getByRole("region", { name: "Next up" })).toHaveCount(0);
  await markPage(chief);

  await createTask(admin, TASK);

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
  const rereads = countRereads(admin);

  const chief = await asLina(browser);
  await chief.getByRole("region", { name: "Next up" }).getByRole("link", { name: "Open and start" }).click();
  await chief.getByRole("button", { name: "Start task" }).click();
  await expect(chief.getByRole("group", { name: "Task status" })).toContainText("In progress");

  await expect(admin.getByRole("group", { name: "Task status" })).toContainText("In progress");
  expect(await stayed(admin)).toBe(true);
  expect(rereads.count).toBeGreaterThan(0);
});

test("a change to a task leaves a maintenance screen alone", async ({ browser }) => {
  const watcher = await asAdmin(browser);
  await watcher.goto("/admin/maintenance");
  await expect(live(watcher)).toBeVisible();
  await markPage(watcher);
  const rereads = countRereads(watcher);

  // Someone else creates a task: a change of a kind this screen does not show.
  const admin = await asAdmin(browser);
  await createTask(admin, OTHER_TASK);
  await admin.goto("/admin/tasks");
  await expect(admin.getByRole("link", { name: OTHER_TASK })).toBeVisible();

  // Longer than the wait before a re-read (under one second).
  await watcher.waitForTimeout(3000);
  expect(rereads.count).toBe(0);
  expect(await stayed(watcher)).toBe(true);
  await expect(live(watcher)).toBeVisible();
});

test("the live connection is refused without a session", async ({ browser }) => {
  const anonymous = await browser.newContext();
  const response = await anonymous.request.get("/api/live");
  expect(response.status()).toBe(401);
});

test("the health check answers without a session and says nothing else", async ({ browser }) => {
  const anonymous = await browser.newContext();
  const response = await anonymous.request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});
