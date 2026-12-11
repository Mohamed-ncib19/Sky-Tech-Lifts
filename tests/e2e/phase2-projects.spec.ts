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

// A choice from a dropdown list: open it, then pick the option.
async function choose(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: new RegExp(`^${label}( Required)?$`) }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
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
  await page.getByRole("link", { name: "Clients & buildings" }).first().click();
  await expect(page.getByRole("heading", { name: "No customers yet" })).toBeVisible();

  await page.getByRole("link", { name: "Add a client" }).click();
  await page.getByLabel("Customer name").fill("Royal Palace Hotel");
  await choose(page, "Type", "Hotel or resort");
  await page.getByLabel("City").fill("Tunis");
  await page.getByRole("button", { name: "Create customer" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Royal Palace Hotel" })).toBeVisible();
  await page.getByLabel("Building name").fill("Main tower");
  await page.getByRole("button", { name: "Add building" }).click();
  await expect(page.getByRole("cell", { name: "Main tower" })).toBeVisible();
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
  await choose(page, "Customer", "Royal Palace Hotel");
  await choose(page, "Building", "Main tower");
  await page.getByLabel("Project name").fill("Royal Palace Hotel lifts");
  await page.getByRole("combobox", { name: "Start date" }).fill("2026-11-01");
  await page.getByRole("combobox", { name: "Start date" }).press("Tab");
  await page.getByRole("combobox", { name: "Expected completion" }).fill("2027-03-31");
  await page.getByRole("combobox", { name: "Expected completion" }).press("Tab");
  await page.getByLabel("Contract value").fill("485000.500");
  // The first elevator is named with the project: its type, its serial number.
  await choose(page, "Type", "Electric traction, with machine room");
  await page.getByLabel("Serial number").fill("SN-RPH-001");
  await page.getByRole("button", { name: "Create project" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Royal Palace Hotel lifts" })).toBeVisible();
  await expect(page.getByText(/PRJ-\d{4}-0001/).first()).toBeVisible();
  await expect(page.getByText(/485\s000\.500\sTND/)).toBeVisible();
  await expect(page.getByText("1 Nov 2026", { exact: true })).toBeVisible();
  await expect(page.getByText("31 Mar 2027", { exact: true })).toBeVisible();

  // Elevators are one part of the project page; the form opens from a button.
  await page.getByRole("link", { name: /^Elevators/ }).click();
  await expect(page.getByRole("cell", { name: "Electric traction, with machine room", exact: true })).toBeVisible();
  for (const type of ["Goods lift"]) {
    await page.getByRole("button", { name: "Add an elevator" }).click();
    const dialog = page.getByRole("dialog");
    await choose(page, "Type", type);
    await dialog.getByLabel("Capacity (kg)").fill("1000");
    await dialog.getByRole("button", { name: "Add elevator" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("cell", { name: type, exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "1000 kg" })).not.toHaveCount(0);
  }
  await expect(page.getByRole("cell", { name: /ELV-\d{4}-0002/ })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Planned" })).toHaveCount(2);

  await page.getByRole("link", { name: "Projects" }).first().click();
  const row = page.getByRole("row", { name: /Royal Palace Hotel lifts/ });
  await expect(row).toContainText("Royal Palace Hotel");
  await expect(row).toContainText("Active");
  await row.getByRole("link", { name: "Royal Palace Hotel lifts" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Royal Palace Hotel lifts" })).toBeVisible();
});

test("a project brings its new customer, building and elevators in one step", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/projects/new");
  await page.getByRole("radio", { name: "New customer" }).check();
  await page.getByLabel("Customer name").fill("Marina Bay Residence");
  await page.getByLabel("Building name").fill("Block A");
  await page.getByLabel("Project name").fill("Marina Bay lifts");
  await page.getByLabel("Elevators to install").fill("3");
  await page.getByRole("button", { name: "Create project" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Marina Bay lifts" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Marina Bay Residence" })).toBeVisible();
  await expect(page.getByText("Block A")).toBeVisible();
  await page.getByRole("link", { name: /^Elevators/ }).click();
  await expect(page.getByRole("cell", { name: "Planned" })).toHaveCount(3);

  // The customer now exists on its own page too.
  await page.getByRole("link", { name: "Overview" }).click();
  await page.getByRole("main").getByRole("link", { name: "Marina Bay Residence" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Marina Bay Residence" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Block A" })).toBeVisible();
});

test("a new project without a customer is refused and nothing is saved", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/projects/new");
  await page.getByLabel("Project name").fill("Orphan project");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Choose a customer or add a new one." })).toBeVisible();
  await page.goto("/admin/projects");
  await expect(page.getByText("Orphan project")).toHaveCount(0);
});

test("the dashboard shows figures counted from the database", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("group", { name: "Active projects" })).toContainText("2");
  await expect(page.getByRole("group", { name: "Elevators" })).toContainText("5");
  await expect(page.getByRole("group", { name: "Completed projects" })).toContainText("0");
  await expect(page.getByRole("link", { name: "Royal Palace Hotel lifts" })).toBeVisible();
});

test("an unknown project answers not found", async ({ page }) => {
  await signIn(page);
  const response = await page.goto("/admin/projects/00000000-0000-0000-0000-000000000000");
  expect(response?.status()).toBe(404);
});
