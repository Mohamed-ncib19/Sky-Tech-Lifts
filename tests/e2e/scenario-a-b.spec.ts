import { expect, test, type Browser, type Page } from "@playwright/test";

// Scenario A (project chief account) and Scenario B (project task execution)
// from docs/TESTING_STRATEGY.md §4, driven through the real screens.
// Runs after the phase files, which expect an empty database.

const OWNER = { identifier: "owner@e2e.test", password: "Test-password-123" };
const CHIEF = { name: "Karim Chief", email: "karim.chief@e2e.test", initial: "Initial-password-7", password: "Karim-own-password-7" };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("png-body")]);

async function signIn(page: Page, identifier: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email or username").fill(identifier);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function asAdmin(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, OWNER.identifier, OWNER.password);
  await expect(page).toHaveURL(/\/admin$/);
  return page;
}

async function asChief(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, CHIEF.email, CHIEF.password);
  await expect(page).toHaveURL(/\/field$/);
  return page;
}

// Field labels can hold characters that mean something in a pattern, such as "(%)".
const escaped = (label: string) => label.replace(/[()%.+*?]/g, (char) => `\\${char}`);
const field = (page: Page, label: string) =>
  page.getByRole("textbox", { name: new RegExp(`^${escaped(label)}( Required)?$`) });

async function choose(page: Page, label: string, option: string | RegExp) {
  await page.getByRole("combobox", { name: new RegExp(`^${label}( Required)?$`) }).click();
  await page.getByRole("option", { name: option }).click();
}

async function createProject(page: Page, name: string, customer: string) {
  await page.goto("/admin/projects/new");
  if (await page.getByRole("radio", { name: "New customer" }).isVisible()) {
    await page.getByRole("radio", { name: "New customer" }).check();
  }
  await page.getByLabel("Customer name").fill(customer);
  await page.getByLabel("Building name").fill("Main building");
  await page.getByLabel("Project name").fill(name);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return page.url().split("?")[0];
}

// The status shown at the top of a task page, and how far the task is.
const taskStatus = (page: Page) => page.getByRole("group", { name: "Task status" });
const taskProgress = (page: Page) => page.getByRole("progressbar", { name: "Progress of the task" });

// Forms open from a button, in a dialog.
async function openDialog(page: Page, button: string) {
  await page.getByRole("button", { name: button, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return dialog;
}

// The history of a task is folded away until asked for.
async function taskHistory(page: Page) {
  await page.getByRole("button", { name: /^History \(\d+\)/ }).click();
  return page.getByRole("list", { name: "History of this task" }).getByRole("listitem");
}

test.describe.configure({ mode: "serial" });

let projectUrl = "";
let otherProjectUrl = "";

test("A1–A2: an administrator creates a chief, who must choose their own password", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto("/admin/employees/new");
  await field(admin, "Full name").fill(CHIEF.name);
  await field(admin, "Email").fill(CHIEF.email);
  await admin.getByLabel(/Initial password: you set it/).check();
  await field(admin, "Initial password").fill(CHIEF.initial);
  await admin.getByRole("button", { name: "Create account" }).click();
  await expect(admin.getByRole("heading", { name: CHIEF.name })).toBeVisible();

  const chief = await (await browser.newContext()).newPage();
  await signIn(chief, CHIEF.email, CHIEF.initial);
  await expect(chief).toHaveURL(/\/change-password$/);
  await chief.getByLabel("Current password").fill(CHIEF.initial);
  await chief.getByLabel("New password", { exact: true }).fill(CHIEF.password);
  await chief.getByLabel("New password again").fill(CHIEF.password);
  await chief.getByRole("button", { name: "Save new password" }).click();
  await expect(chief).toHaveURL(/\/field$/);
});

test("A3: the administrator assigns a project; the assignment shows on the project", async ({ browser }) => {
  const admin = await asAdmin(browser);
  projectUrl = await createProject(admin, "Scenario A lifts", "Scenario A Hotel");
  otherProjectUrl = await createProject(admin, "Other site lifts", "Other Site Offices");

  await admin.goto(`${projectUrl}?tab=team`);
  const dialog = await openDialog(admin, "Add a person");
  await choose(admin, "Person", new RegExp(CHIEF.name));
  await choose(admin, "Role on the project", "Chief");
  await dialog.getByRole("button", { name: "Add to team" }).click();
  await expect(dialog).toBeHidden();

  const team = admin.getByRole("table", { name: "Team of this project" });
  await expect(team.getByRole("row", { name: new RegExp(CHIEF.name) })).toContainText("Chief");
});

test("A3–A5: the chief is notified, lands on the field dashboard and opens the project", async ({ browser }) => {
  const chief = await asChief(browser);
  await chief.goto("/field/projects");
  await expect(chief.getByRole("list", { name: "My projects" }).getByRole("link", { name: /Scenario A lifts/ })).toBeVisible();

  await chief.goto("/field/notifications");
  await chief.getByRole("button", { name: /Open: You are assigned to Scenario A lifts/ }).click();
  await expect(chief).toHaveURL(/\/field\/projects\/[0-9a-f-]+$/);
  await expect(chief.getByRole("heading", { level: 1, name: "Scenario A lifts" })).toBeVisible();
  // Money is never part of what a chief sees.
  await expect(chief.getByText("Contract value")).toHaveCount(0);
});

test("A6: the chief cannot reach a project they are not assigned to", async ({ browser }) => {
  const chief = await asChief(browser);
  await chief.goto("/field/projects");
  await expect(chief.getByRole("list", { name: "My projects" })).toBeVisible();
  await expect(chief.getByRole("link", { name: /Other site lifts/ })).toHaveCount(0);

  const otherId = otherProjectUrl.split("/").pop();
  const response = await chief.goto(`/field/projects/${otherId}`);
  expect(response?.status()).toBe(404);

  // The administration screens stay closed, even for the project they are on.
  await chief.goto(projectUrl);
  await expect(chief).toHaveURL(/\/field$/);
});

let taskUrl = "";

test("B1–B2: the administrator creates a task, then assigns it", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto(`${projectUrl}?tab=tasks`);
  const newTask = await openDialog(admin, "New task");
  await field(admin, "Task title").fill("Install guide rails");
  await newTask.getByRole("button", { name: "Create task" }).click();
  await expect(newTask).toBeHidden();

  const tasks = admin.getByRole("table", { name: "Tasks of this project" });
  const row = tasks.getByRole("row", { name: /Install guide rails/ });
  await expect(row).toContainText(/TSK-\d{4}-\d{4}/);
  await expect(row).toContainText("To do");

  await row.getByRole("link", { name: "Install guide rails" }).click();
  await expect(admin).toHaveURL(/\/admin\/tasks\/[0-9a-f-]+$/);
  taskUrl = admin.url();
  const assign = await openDialog(admin, "Assign");
  await choose(admin, "Assign to", new RegExp(CHIEF.name));
  await assign.getByRole("button", { name: "Assign", exact: true }).click();
  await expect(taskStatus(admin)).toContainText("Assigned");
});

test("B3–B5: the chief is notified, reports progress with a photo and submits", async ({ browser }) => {
  const chief = await asChief(browser);
  await chief.goto("/field/notifications");
  await chief.getByRole("button", { name: /Open: New task: Install guide rails/ }).click();
  await expect(chief).toHaveURL(/\/field\/tasks\/[0-9a-f-]+$/);

  await chief.getByRole("button", { name: "Start task" }).click();
  await expect(taskStatus(chief)).toContainText("In progress");

  const progress = await openDialog(chief, "Update progress");
  await field(chief, "Progress (%)").fill("40");
  await field(chief, "Note").fill("Rails fixed on floors 1 to 4");
  await progress.locator('input[type="file"]').setInputFiles({ name: "rails.png", mimeType: "image/png", buffer: PNG });
  await progress.getByRole("button", { name: "Save progress" }).click();
  await expect(progress).toBeHidden();

  await expect(taskProgress(chief)).toHaveAttribute("aria-valuenow", "40");
  await expect(chief.getByRole("main").getByText("Rails fixed on floors 1 to 4")).toBeVisible();
  const photo = chief.getByRole("link", { name: /rails\.png/ });
  await expect(photo).toBeVisible();
  const download = await chief.request.get((await photo.getAttribute("href"))!);
  expect(download.status()).toBe(200);
  expect(download.headers()["content-type"]).toBe("image/png");

  await chief.getByRole("button", { name: "Submit for approval" }).click();
  await expect(taskStatus(chief)).toContainText("Pending approval");
});

test("B6–B7: the administrator approves; the history lists every action", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto("/admin/notifications");
  await admin.getByRole("button", { name: /Open: Task awaiting approval: Install guide rails/ }).click();
  await expect(admin).toHaveURL(taskUrl);

  await admin.getByRole("button", { name: "Approve" }).click();
  await expect(taskStatus(admin)).toContainText("Completed");
  await expect(taskProgress(admin)).toHaveAttribute("aria-valuenow", "100");

  // The reviewer can open the photo the chief attached.
  const photo = await admin.request.get((await admin.getByRole("link", { name: /rails\.png/ }).getAttribute("href"))!);
  expect(photo.status()).toBe(200);

  const history = await taskHistory(admin);
  for (const [action, who] of [
    ["Created", "Test User"],
    ["Assigned", "Test User"],
    ["Started", CHIEF.name],
    ["Progress updated", CHIEF.name],
    ["Submitted", CHIEF.name],
    ["Approved", "Test User"],
  ]) {
    await expect(history.filter({ hasText: action }).filter({ hasText: who })).not.toHaveCount(0);
  }

  // The completed task stays on the project.
  await admin.goto(`${projectUrl}?tab=tasks`);
  await expect(
    admin.getByRole("table", { name: "Tasks of this project" }).getByRole("row", { name: /Install guide rails/ }),
  ).toContainText("Completed");
});

test("B variant: a task returned for correction is resumed, resubmitted and approved", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto(`${projectUrl}?tab=tasks`);
  const newTask = await openDialog(admin, "New task");
  await field(admin, "Task title").fill("Wire the cabin");
  await choose(admin, "Assigned to", new RegExp(CHIEF.name));
  await newTask.getByRole("button", { name: "Create task" }).click();
  await expect(newTask).toBeHidden();
  await admin.getByRole("link", { name: "Wire the cabin" }).click();
  await expect(admin).toHaveURL(/\/admin\/tasks\/[0-9a-f-]+$/);
  const url = admin.url();
  const chiefUrl = url.replace("/admin/", "/field/");

  const chief = await asChief(browser);
  await chief.goto(chiefUrl);
  await chief.getByRole("button", { name: "Start task" }).click();
  await chief.getByRole("button", { name: "Submit for approval" }).click();
  await expect(taskStatus(chief)).toContainText("Pending approval");

  await admin.goto(url);
  const correction = await openDialog(admin, "Return for correction");
  await correction.getByRole("button", { name: "Return for correction" }).click();
  await expect(correction.getByRole("alert").filter({ hasText: "Say what has to be corrected." })).toBeVisible();
  await field(admin, "What has to be corrected").fill("Cable labels missing");
  await correction.getByRole("button", { name: "Return for correction" }).click();
  await expect(taskStatus(admin)).toContainText("Returned for correction");

  await chief.goto(chiefUrl);
  await expect(chief.getByRole("main").getByText("Cable labels missing").first()).toBeVisible();
  await chief.getByRole("button", { name: "Resume work" }).click();
  await expect(taskStatus(chief)).toContainText("In progress");
  await chief.getByRole("button", { name: "Submit for approval" }).click();
  await expect(taskStatus(chief)).toContainText("Pending approval");

  await admin.goto(url);
  await admin.getByRole("button", { name: "Approve" }).click();
  await expect(taskStatus(admin)).toContainText("Completed");
  const history = await taskHistory(admin);
  await expect(history.filter({ hasText: "Submitted" })).toHaveCount(2);
  await expect(history.filter({ hasText: "Returned for correction" })).toHaveCount(1);
  await expect(history.filter({ hasText: "Resumed" })).toHaveCount(1);
});

test("a chief has no approve button and no task administration", async ({ browser }) => {
  const chief = await asChief(browser);
  await chief.goto(taskUrl.replace("/admin/", "/field/"));
  await expect(chief.getByRole("heading", { level: 1, name: "Install guide rails" })).toBeVisible();
  await expect(chief.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await expect(chief.getByRole("button", { name: /^(Assign|Reassign)$/ })).toHaveCount(0);
  await chief.goto("/admin/tasks");
  await expect(chief).toHaveURL(/\/field$/);
});
