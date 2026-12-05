import { expect, test, type Page } from "@playwright/test";
import { CHIEF, asAdmin, asChief, choose, createProject, field, fileInput, openDialog, png, projectTab } from "./support";

// Scenario C (final elevator installation submission) from
// docs/TESTING_STRATEGY.md §4, driven through the real screens: the rejection
// path first, then the approval, on the same project.
// Runs after scenario A and B, which create the chief's account.

test.describe.configure({ mode: "serial" });

const PROJECT = "Scenario C lifts";
const projectStatus = (page: Page) => page.getByRole("group", { name: "Project status" });
const submission = (page: Page, no: number) => page.getByRole("region", { name: `Submission no. ${no}` });

let adminProjectUrl = "";
let fieldCompletionUrl = "";

test("setup: a project with its chief, an elevator being installed and a required task", async ({ browser }) => {
  const admin = await asAdmin(browser);
  adminProjectUrl = await createProject(admin, PROJECT, "Scenario C Tower", 1);
  fieldCompletionUrl = `/field/projects/${adminProjectUrl.split("/").pop()}/completion`;

  await projectTab(admin, adminProjectUrl, "team");
  let dialog = await openDialog(admin, "Add a person");
  await choose(admin, "Person", new RegExp(CHIEF.name));
  await choose(admin, "Role on the project", "Chief");
  await dialog.getByRole("button", { name: "Add to team" }).click();
  await expect(admin.getByRole("table", { name: "Team of this project" })).toContainText(CHIEF.name);

  await projectTab(admin, adminProjectUrl, "elevators");
  dialog = await openDialog(admin, "Change a status");
  await choose(admin, "New status", "Installation in progress");
  await dialog.getByRole("button", { name: "Save status" }).click();
  await expect(admin.getByRole("table", { name: "Elevators of this project" })).toContainText("Installation in progress");

  await projectTab(admin, adminProjectUrl, "tasks");
  dialog = await openDialog(admin, "New task");
  await field(admin, "Task title").fill("Final safety inspection");
  await choose(admin, "Assigned to", new RegExp(CHIEF.name));
  await dialog.getByRole("checkbox", { name: "Needs approval when done" }).uncheck();
  await dialog.getByRole("checkbox", { name: "Must be done before the project is finished" }).check();
  await dialog.getByRole("button", { name: "Create task" }).click();
  await expect(admin.getByRole("table", { name: "Tasks of this project" })).toContainText("Final safety inspection");
});

test("C1: submission is refused while a required task is open, and offered once it is done", async ({ browser }) => {
  const chief = await asChief(browser);
  await chief.goto("/field/projects");
  await chief.getByRole("list", { name: "My projects" }).getByRole("link", { name: new RegExp(PROJECT) }).click();
  // While a required task is open the project page says so and only offers to look.
  await expect(chief.getByRole("main")).toContainText("Finish the required tasks first: Final safety inspection.");
  await chief.getByRole("link", { name: "Open final completion" }).click();
  await expect(chief).toHaveURL(new RegExp(`${fieldCompletionUrl}$`));

  await expect(chief.getByRole("main")).toContainText("Finish the required tasks first: Final safety inspection.");
  await expect(chief.getByRole("button", { name: "Submit final completion" })).toHaveCount(0);

  await chief.getByRole("main").getByRole("link", { name: "Final safety inspection" }).click();
  await chief.getByRole("button", { name: "Start task" }).click();
  await chief.getByRole("button", { name: "Mark as done" }).click();
  await expect(chief.getByRole("group", { name: "Task status" })).toContainText("Completed");

  await chief.goto(fieldCompletionUrl);
  await expect(chief.getByRole("button", { name: "Submit final completion" })).toBeVisible();
});

test("C2–C4: a required photo is missing, then the report is submitted and the project waits for approval", async ({
  browser,
}) => {
  const chief = await asChief(browser);
  await chief.goto(fieldCompletionUrl);
  await field(chief, "Completion description").fill("Lift installed, adjusted and tested.");
  await field(chief, "Technical observations").fill("Load test passed at 110 %.");
  await chief.getByRole("checkbox", { name: /I confirm that the required installation work is complete/ }).check();

  // C2: a photo only in an optional category is not enough.
  await fileInput(chief, "Cabin").setInputFiles(png("cabin.png"));
  await chief.getByRole("button", { name: "Submit final completion" }).click();
  await expect(chief.getByRole("alert").filter({ hasText: "Photos are missing for: Finished installation." })).toBeVisible();
  await expect(projectStatus(chief)).toContainText("Active");

  // C3: with the required photo the submission is accepted.
  await fileInput(chief, "Finished installation").setInputFiles(png("lobby.png"));
  await chief.getByRole("button", { name: "Submit final completion" }).click();

  // C4: the project waits; the chief has nothing left to press.
  await expect(projectStatus(chief)).toContainText("Pending final approval");
  await expect(submission(chief, 1)).toContainText("Waiting for review");
  await expect(submission(chief, 1).getByRole("link", { name: "lobby.png" })).toBeVisible();
  await expect(submission(chief, 1).getByRole("link", { name: "cabin.png" })).toBeVisible();
  await expect(chief.getByRole("button", { name: "Submit final completion" })).toHaveCount(0);
  await expect(chief.getByRole("button", { name: "Approve completion" })).toHaveCount(0);

  // The administration screens stay closed to the chief.
  await chief.goto(`${adminProjectUrl}/completion`);
  await expect(chief).toHaveURL(/\/field$/);
});

test("C5–C6: the administrator sees the evidence; a rejection needs its reason", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto("/admin/notifications");
  await admin.getByRole("button", { name: `Open: Final completion to review: ${PROJECT}` }).click();
  await expect(admin).toHaveURL(new RegExp(`${adminProjectUrl}/completion$`));

  // C5: report, photos, task history and elevator records on one page.
  const first = submission(admin, 1);
  await expect(first).toContainText("Lift installed, adjusted and tested.");
  await expect(first).toContainText("Load test passed at 110 %.");
  await expect(first).toContainText(CHIEF.name);
  const photo = await admin.request.get((await first.getByRole("link", { name: "lobby.png" }).getAttribute("href"))!);
  expect(photo.status()).toBe(200);
  expect(photo.headers()["content-type"]).toBe("image/png");
  await expect(admin.getByRole("table", { name: "Tasks of this project" }).getByRole("row", { name: /Final safety inspection/ })).toContainText(
    "Completed",
  );
  await expect(admin.getByRole("table", { name: "Elevators of this project" })).toContainText("Installation in progress");

  // C6: no reason, no rejection.
  const dialog = await openDialog(admin, "Return to the chief");
  await choose(admin, "Decision", "Request more photos");
  await dialog.getByRole("button", { name: "Return to the chief" }).click();
  await expect(dialog.getByRole("alert").filter({ hasText: "a reason is required" })).toBeVisible();

  await field(admin, "Reason").fill("The machine room is not shown.");
  await dialog.getByRole("button", { name: "Return to the chief" }).click();
  await expect(dialog).toBeHidden();
  await expect(projectStatus(admin)).toContainText("Active");
  await expect(first).toContainText("More photos requested");
  await expect(first).toContainText("The machine room is not shown.");
});

test("C8: the chief is told why, and resubmits as submission no. 2 keeping the earlier photos", async ({ browser }) => {
  const chief = await asChief(browser);
  await chief.goto("/field/notifications");
  await chief.getByRole("button", { name: `Open: Final completion returned: ${PROJECT}` }).click();
  await expect(chief).toHaveURL(new RegExp(`${fieldCompletionUrl}$`));
  await expect(projectStatus(chief)).toContainText("Active");
  await expect(submission(chief, 1)).toContainText("The machine room is not shown.");

  // The form starts from the earlier report.
  await expect(field(chief, "Completion description")).toHaveValue("Lift installed, adjusted and tested.");
  await expect(chief.getByRole("checkbox", { name: "Keep the 2 photos of submission no. 1" })).toBeChecked();
  await fileInput(chief, "Machine room").setInputFiles(png("machine-room.png"));
  await chief.getByRole("checkbox", { name: /I confirm that the required installation work is complete/ }).check();
  await chief.getByRole("button", { name: "Submit final completion" }).click();

  await expect(projectStatus(chief)).toContainText("Pending final approval");
  const second = submission(chief, 2);
  await expect(second).toContainText("Waiting for review");
  for (const name of ["lobby.png", "cabin.png", "machine-room.png"]) {
    await expect(second.getByRole("link", { name })).toBeVisible();
  }
});

test("C7, C9: approval completes the project; both submissions stay readable", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto(`${adminProjectUrl}/completion`);
  await admin.getByRole("button", { name: "Approve completion" }).click();

  // C7: completed, with who approved and when; the elevator is in service.
  await expect(projectStatus(admin)).toContainText("Completed");
  const second = submission(admin, 2);
  await expect(second).toContainText("Approved");
  await expect(second).toContainText(/Approved by Test User \d+ on \d{1,2} \w{3} \d{4}/);
  await expect(admin.getByRole("table", { name: "Elevators of this project" })).toContainText("Operational");
  await expect(admin.getByRole("button", { name: "Approve completion" })).toHaveCount(0);

  await admin.goto(adminProjectUrl);
  await expect(admin.getByRole("main")).toContainText("Completed");

  // C9: the chief still reads the whole history.
  const chief = await asChief(browser);
  await chief.goto(fieldCompletionUrl);
  await expect(projectStatus(chief)).toContainText("Completed");
  await expect(submission(chief, 2)).toContainText("Approved");
  await expect(submission(chief, 1)).toContainText("More photos requested");
  await expect(submission(chief, 1)).toContainText("The machine room is not shown.");
  await expect(submission(chief, 1).getByRole("link", { name: "lobby.png" })).toBeVisible();
  await expect(chief.getByRole("button", { name: "Submit final completion" })).toHaveCount(0);
});
