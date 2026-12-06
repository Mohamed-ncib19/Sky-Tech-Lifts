import { expect, test } from "@playwright/test";
import { asAdmin, choose, createProject } from "./support";

// Every elevator across projects (P2-020): the list, its filters by building
// and status, and the way to one elevator. Self-contained: it needs only the
// seeded owner.

const ONE = { name: "Elevator list royal lifts", customer: "Elevator List Royal Hotel" };
const TWO = { name: "Elevator list lac lift", customer: "Elevator List Lac Residence" };

test("the elevators of every project are listed and filtered", async ({ browser }) => {
  test.setTimeout(240_000);
  const admin = await asAdmin(browser);
  await createProject(admin, ONE.name, ONE.customer, 2);
  await createProject(admin, TWO.name, TWO.customer, 1);

  await admin.getByRole("navigation", { name: "Side navigation" }).getByRole("link", { name: "Elevators" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "Elevators" })).toBeVisible();
  const table = admin.getByRole("table", { name: "Elevators" });
  const mine = table.getByRole("row").filter({ hasText: "Elevator List" });
  await expect(mine).toHaveCount(3);
  await expect(mine.first()).toContainText("Planned");

  // By building.
  const filters = admin.getByRole("region", { name: "Filters" });
  await choose(admin, "Building", new RegExp(TWO.customer));
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(admin).toHaveURL(/building=[0-9a-f-]{36}/);
  await expect(admin.getByRole("region", { name: "Elevators found (1)" })).toBeVisible();
  await expect(table).toContainText(TWO.name);
  await expect(table).not.toContainText(ONE.name);

  // A status nothing of that building is in.
  await choose(admin, "Status", "Out of service");
  await filters.getByRole("button", { name: "Apply" }).click();
  await expect(admin.getByText("No elevator matches").first()).toBeVisible();
  await filters.getByRole("link", { name: "Clear" }).click();
  await expect(admin).toHaveURL(/\/admin\/elevators$/);

  // From the list to one elevator.
  await mine.first().getByRole("link").first().click();
  await expect(admin).toHaveURL(/\/admin\/elevators\/[0-9a-f-]{36}$/);
  await expect(admin.getByRole("heading", { level: 1 })).toContainText(/ELV-\d{4}-\d{4}/);
});
