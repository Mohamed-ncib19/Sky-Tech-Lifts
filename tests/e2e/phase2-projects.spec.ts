import { expect, test, type Page } from "@playwright/test";

// First vertical slice (specification §9 step 4): customer → building → project →
// list → detail → elevators → dashboard figures.

const OWNER = { identifier: "owner@e2e.test", password: "Test-password-123" };

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email or username").fill(OWNER.identifier);
  await page.getByLabel("Password", { exact: true }).fill(OWNER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test.describe.configure({ mode: "serial" });

test("a visitor without a session cannot open projects or customers", async ({ page }) => {
  for (const path of ["/admin/projects", "/admin/projects/new", "/admin/customers"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("an administrator records a customer and its building", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Clients & Buildings" }).first().click();
  await expect(page.getByText("No customers yet")).toBeVisible();

  await page.getByRole("link", { name: "Add a customer" }).click();
  await page.getByLabel("Customer name").fill("Royal Palace Hotel");
  await page.getByLabel("Type").selectOption({ label: "Hotel or resort" });
  await page.getByLabel("City").fill("Tunis");
  await page.getByRole("button", { name: "Create customer" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Royal Palace Hotel" })).toBeVisible();
  await page.getByLabel("Building name").fill("Main tower");
  await page.getByRole("button", { name: "Add building" }).click();
  await expect(page.getByRole("rowheader", { name: "Main tower" })).toBeVisible();
});

test("a customer without a name is refused with a clear message", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/customers/new");
  await page.getByLabel("Customer name").fill("   ");
  await page.getByRole("button", { name: "Create customer" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("The customer name is required.");
});

test("an administrator creates a project, finds it in the list and adds its elevators", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Projects" }).first().click();
  await page.getByRole("link", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Royal Palace Hotel lifts");
  await page.getByLabel("Customer").selectOption({ label: "Royal Palace Hotel" });
  await page.getByLabel("Building").selectOption({ label: "Main tower" });
  await page.getByLabel("Start date").fill("2026-11-01");
  await page.getByLabel("Expected completion").fill("2027-03-31");
  await page.getByLabel("Contract value").fill("485000.500");
  await page.getByRole("button", { name: "Create project" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Royal Palace Hotel lifts" })).toBeVisible();
  await expect(page.getByText(/PRJ-\d{4}-0001/).first()).toBeVisible();
  await expect(page.getByText(/485\s000\.500\sTND/)).toBeVisible();
  await expect(page.getByText("No elevators yet")).toBeVisible();

  for (const type of ["Passenger", "Service"]) {
    await page.getByLabel("Type").fill(type);
    await page.getByLabel("Capacity (kg)").fill("1000");
    await page.getByRole("button", { name: "Add elevator" }).click();
    await expect(page.getByRole("cell", { name: type, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("rowheader", { name: /ELV-\d{4}-0002/ })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Planned" })).toHaveCount(2);

  await page.getByRole("link", { name: "Projects" }).first().click();
  const row = page.getByRole("row", { name: /Royal Palace Hotel lifts/ });
  await expect(row).toContainText("Royal Palace Hotel");
  await expect(row).toContainText("Active");
  await row.getByRole("link", { name: "Royal Palace Hotel lifts" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Royal Palace Hotel lifts" })).toBeVisible();
});

test("the dashboard shows figures counted from the database", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("group", { name: "Active projects" })).toContainText("1");
  await expect(page.getByRole("group", { name: "Elevators" })).toContainText("2");
  await expect(page.getByRole("group", { name: "Completed projects" })).toContainText("0");
  await expect(page.getByRole("link", { name: "Royal Palace Hotel lifts" })).toBeVisible();
});

test("an unknown project answers not found", async ({ page }) => {
  await signIn(page);
  const response = await page.goto("/admin/projects/00000000-0000-0000-0000-000000000000");
  expect(response?.status()).toBe(404);
});
