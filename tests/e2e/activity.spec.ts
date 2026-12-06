import { expect, test } from "@playwright/test";
import { asAdmin, choose, createProject, openDialog } from "./support";

// The activity feed (P2-019): what was done on a project shows on its
// "Activity" tab and, with a link to the project, on the dashboard.
// Self-contained: it needs only the seeded owner.

const PROJECT = { name: "Activity spec lift", customer: "Activity Spec Hotel" };

test("what is done on a project shows in its activity and on the dashboard", async ({ browser }) => {
  test.setTimeout(240_000);
  const admin = await asAdmin(browser);
  const projectUrl = await createProject(admin, PROJECT.name, PROJECT.customer, 1);

  const dialog = await openDialog(admin, "Move to another stage");
  await choose(admin, "New stage", "Technical study");
  await dialog.getByRole("button", { name: "Move the project" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);

  // The tab is one click away and can be bookmarked.
  await admin.getByRole("navigation", { name: "Parts of the project" }).getByRole("link", { name: "Activity" }).click();
  await expect(admin).toHaveURL(/tab=activity/);
  const lines = admin.getByRole("region", { name: "Activity" }).getByRole("listitem");
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(0)).toContainText("Moved the project from Initial request to Technical study");
  await expect(lines.nth(1)).toContainText(/Added elevator ELV-\d{4}-\d{4}/);
  await expect(lines.nth(2)).toContainText("Created the project");
  await expect(lines.nth(0)).toContainText("Test User");

  await admin.goto("/admin");
  const recent = admin.getByRole("region", { name: "Recent activity" });
  const first = recent.getByRole("listitem").first();
  await expect(first).toContainText("Moved the project from Initial request to Technical study");
  await first.getByRole("link", { name: PROJECT.name }).click();
  await expect(admin).toHaveURL(new RegExp(projectUrl.split("/").pop()!));
});
