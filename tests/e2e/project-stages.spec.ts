import { expect, test } from "@playwright/test";
import { asAdmin, choose, createProject, openDialog } from "./support";

// The lifecycle of a project (PRJ-02): the administrator moves a project to
// another stage and finds the move in its history; the owner changes the list
// of stages. Self-contained: it needs only the seeded owner.

const PROJECT = { name: "Stage spec lift", customer: "Stage Spec Hotel" };
const NOTE = "The contract was signed on site.";

let projectUrl = "";

test.describe.configure({ mode: "serial" });

test("a project is moved to another stage and the move is kept", async ({ browser }) => {
  test.setTimeout(180_000);
  const admin = await asAdmin(browser);
  projectUrl = await createProject(admin, PROJECT.name, PROJECT.customer);
  const stage = admin.getByRole("region", { name: "Stage" });
  await expect(stage).toContainText("Now in: Initial request");

  const dialog = await openDialog(admin, "Move to another stage");
  await choose(admin, "New stage", "Contract signed");
  await dialog.getByRole("textbox", { name: /^Note/ }).fill(NOTE);
  await dialog.getByRole("button", { name: "Move the project" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);
  await expect(stage).toContainText("Now in: Contract signed");

  const history = await openDialog(admin, "Stage history");
  const lines = history.getByRole("listitem");
  await expect(lines).toHaveCount(2);
  await expect(lines.nth(0)).toContainText("Initial request to Contract signed");
  await expect(lines.nth(0)).toContainText(NOTE);
  await expect(lines.nth(1)).toContainText("Started in Initial request");
});

test("the owner adds, reorders, renames and retires stages", async ({ browser }) => {
  test.setTimeout(180_000);
  const admin = await asAdmin(browser);
  await admin.goto("/admin");
  await admin.getByRole("link", { name: "Settings" }).first().click();
  await expect(admin.getByRole("heading", { level: 1, name: "Project stages" })).toBeVisible();
  const table = admin.getByRole("table", { name: "Project stages" });
  const rows = table.getByRole("row");
  // Header and the eleven seeded stages.
  await expect(rows).toHaveCount(12);
  await expect(rows.filter({ hasText: "Contract signed" })).toContainText("1");

  let dialog = await openDialog(admin, "Add a stage");
  await dialog.getByRole("textbox", { name: /^Stage name/ }).fill("Warranty period");
  await dialog.getByRole("button", { name: "Add stage" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);
  await expect(rows).toHaveCount(13);
  await expect(rows.nth(12)).toContainText("Warranty period");

  await admin.getByRole("button", { name: "Move Warranty period up" }).click();
  await expect(rows.nth(11)).toContainText("Warranty period");
  await expect(rows.nth(12)).toContainText("Maintenance");

  // Rename a stage and take it out of use.
  dialog = await openDialog(admin, "Edit Manufacturing");
  await dialog.getByRole("textbox", { name: /^Stage name/ }).fill("Factory build");
  await dialog.getByRole("checkbox", { name: /^In use/ }).uncheck();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);
  await expect(rows.filter({ hasText: "Factory build" })).toContainText("Not in use");

  // A stage a project is in stays in use.
  dialog = await openDialog(admin, "Edit Contract signed");
  await dialog.getByRole("checkbox", { name: /^In use/ }).uncheck();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog.getByRole("alert").filter({ hasText: "1 project is in this stage" })).toBeVisible();
  await admin.keyboard.press("Escape");
  await expect(admin.getByRole("dialog")).toHaveCount(0);
  await expect(rows.filter({ hasText: "Contract signed" })).toContainText("In use");

  // The other settings screen is one tab away.
  await admin.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Completion evidence" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "Completion evidence" })).toBeVisible();
});

test("the project offers the changed list", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto(projectUrl);
  const steps = admin.getByRole("region", { name: "Stage" });
  await expect(steps).toContainText("Warranty period");
  await expect(steps).not.toContainText("Factory build");
  await expect(steps).not.toContainText("Manufacturing");

  const dialog = await openDialog(admin, "Move to another stage");
  await choose(admin, "New stage", "Warranty period");
  await dialog.getByRole("button", { name: "Move the project" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);
  await expect(steps).toContainText("Now in: Warranty period");
});
