import { expect, test } from "@playwright/test";
import { asAdmin, choose, createProject } from "./support";

// The project list narrowed down (P2-006): search by words, filter by customer
// and status, clear. Self-contained: it needs only the seeded owner.

const ONE = { name: "List spec panoramic lift", customer: "List Spec Royal Hotel" };
const TWO = { name: "List spec goods lift", customer: "List Spec Lac Residence" };

test("the project list is searched, filtered and cleared", async ({ browser }) => {
  test.setTimeout(240_000);
  const admin = await asAdmin(browser);
  await createProject(admin, ONE.name, ONE.customer);
  await createProject(admin, TWO.name, TWO.customer);

  await admin.goto("/admin/projects");
  const filters = admin.getByRole("region", { name: "Search and filters" });
  const table = admin.getByRole("table", { name: "Projects" });
  await expect(table).toContainText(ONE.name);
  await expect(table).toContainText(TWO.name);

  // Words, whatever the case.
  await filters.getByRole("textbox", { name: /^Search/ }).fill("PANORAMIC");
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(admin).toHaveURL(/q=PANORAMIC/);
  await expect(admin.getByRole("region", { name: "Projects found (1)" })).toBeVisible();
  await expect(table).toContainText(ONE.name);
  await expect(table).not.toContainText(TWO.name);
  await expect(filters.getByRole("textbox", { name: /^Search/ })).toHaveValue("PANORAMIC");

  // Clear, then by customer.
  await filters.getByRole("link", { name: "Clear" }).click();
  await expect(admin).toHaveURL(/\/admin\/projects$/);
  await expect(table).toContainText(TWO.name);
  await choose(admin, "Customer", TWO.customer);
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(admin).toHaveURL(/customer=[0-9a-f-]{36}/);
  await expect(table).toContainText(TWO.name);
  await expect(table).not.toContainText(ONE.name);

  // A status nothing is in: the page says so and offers the way back.
  await choose(admin, "Status", "On hold");
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(admin.getByText("No project matches").first()).toBeVisible();
  await expect(table).toHaveCount(0);
  await expect(filters).toBeVisible();
});
