import { expect, test, type Browser, type Page } from "@playwright/test";

// Phase 1 gate: sign-in, forced password change, area separation, account
// administration, immediate deactivation, invitations (CHF-01..10, CHF-17, CHF-18).

const OWNER = { identifier: "owner@e2e.test", password: "Test-password-123" };
const CHIEF = { email: "nadia.chief@e2e.test", initialPassword: "Initial-password-1", password: "Nadia-own-password-1" };
const INVITED = { email: "sami.tech@e2e.test", password: "Sami-own-password-1" };

async function signIn(page: Page, identifier: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email or username").fill(identifier);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

// Astryx adds "Required" to the accessible name of a required field.
function field(page: Page, label: string) {
  return page.getByRole("textbox", { name: new RegExp(`^${label}( Required)?$`) });
}

async function newPage(browser: Browser) {
  const context = await browser.newContext();
  return context.newPage();
}

async function choosePassword(page: Page, password: string) {
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("New password again").fill(password);
}

test.describe.configure({ mode: "serial" });

test("a visitor without a session is sent to sign-in from every area", async ({ page }) => {
  for (const path of ["/", "/admin", "/admin/employees", "/field", "/portal"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("a file request without a session answers 404", async ({ request }) => {
  const response = await request.get("/api/files/00000000-0000-0000-0000-000000000000");
  expect(response.status()).toBe(404);
});

test("a wrong password shows an error and does not sign in", async ({ page }) => {
  await signIn(page, OWNER.identifier, "wrong-password-1");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("The email, username or password is not correct.");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
});

test("an administrator creates a project chief with an initial password", async ({ page }) => {
  await signIn(page, OWNER.identifier, OWNER.password);
  await expect(page).toHaveURL(/\/admin$/);

  await page.getByRole("link", { name: "Employees" }).first().click();
  await page.getByRole("link", { name: "Add an employee" }).click();
  await page.getByLabel("Full name").fill("Nadia Chief");
  await field(page, "Email").fill(CHIEF.email);
  await page.getByLabel("Job title").fill("Project chief");
  await page.getByLabel(/Initial password: you set it/).check();
  await field(page, "Initial password").fill(CHIEF.initialPassword);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByRole("heading", { name: "Nadia Chief" })).toBeVisible();
  await expect(page.getByRole("main").getByText("Account created.")).toBeVisible();

  await page.goto("/admin/employees");
  const row = page.getByRole("row", { name: /Nadia Chief/ });
  await expect(row).toContainText("Project Chief");
  await expect(row).toContainText("Active");
});

test("the chief must replace the initial password, then lands in the field area", async ({ page }) => {
  await signIn(page, CHIEF.email, CHIEF.initialPassword);
  await expect(page).toHaveURL(/\/change-password$/);

  // Until the password is changed, no area opens.
  await page.goto("/field");
  await expect(page).toHaveURL(/\/change-password$/);

  await page.getByLabel("Current password").fill(CHIEF.initialPassword);
  await choosePassword(page, CHIEF.password);
  await page.getByRole("button", { name: "Save new password" }).click();

  await expect(page).toHaveURL(/\/field$/);
  await expect(page.getByRole("heading", { name: "Hello, Nadia Chief" })).toBeVisible();
});

test("a chief cannot open the administration area", async ({ page }) => {
  await signIn(page, CHIEF.email, CHIEF.password);
  await expect(page).toHaveURL(/\/field$/);

  for (const path of ["/admin", "/admin/employees", "/admin/employees/new", "/portal"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/field$/);
  }
  await expect(page.getByRole("link", { name: "Employees" })).toHaveCount(0);
});

test("deactivating an account ends its open session at once", async ({ browser }) => {
  const chiefPage = await newPage(browser);
  await signIn(chiefPage, CHIEF.email, CHIEF.password);
  await expect(chiefPage).toHaveURL(/\/field$/);

  const adminPage = await newPage(browser);
  await signIn(adminPage, OWNER.identifier, OWNER.password);
  await expect(adminPage).toHaveURL(/\/admin$/);
  await adminPage.goto("/admin/employees");
  await adminPage.getByRole("link", { name: "Nadia Chief" }).click();
  await adminPage.getByRole("button", { name: "Deactivate account" }).click();
  await expect(adminPage.getByRole("main").getByText("Account deactivated.")).toBeVisible();

  await chiefPage.reload();
  await expect(chiefPage).toHaveURL(/\/login$/);

  await signIn(chiefPage, CHIEF.email, CHIEF.password);
  await expect(chiefPage.getByRole("main").getByRole("alert")).toHaveText("The email, username or password is not correct.");

  // Reactivation restores access.
  await adminPage.getByRole("button", { name: "Activate account" }).click();
  await expect(adminPage.getByRole("main").getByText("Account activated.")).toBeVisible();
  await signIn(chiefPage, CHIEF.email, CHIEF.password);
  await expect(chiefPage).toHaveURL(/\/field$/);
});

test("an invited technician sets a password through the one-time link", async ({ browser }) => {
  const adminPage = await newPage(browser);
  await signIn(adminPage, OWNER.identifier, OWNER.password);
  await expect(adminPage).toHaveURL(/\/admin$/);
  await adminPage.goto("/admin/employees/new");
  await adminPage.getByLabel("Full name").fill("Sami Technician");
  await field(adminPage, "Email").fill(INVITED.email);
  await adminPage.getByLabel("Project Chief").uncheck();
  await adminPage.getByLabel("Technician").check();
  await adminPage.getByRole("button", { name: "Create account" }).click();

  const link = (await adminPage.getByLabel("One-time link").inputValue()).trim();
  expect(link).toMatch(/\/invite\/[\w-]+$/);

  const invitedPage = await newPage(browser);
  await invitedPage.goto(link);
  await choosePassword(invitedPage, INVITED.password);
  await invitedPage.getByRole("button", { name: "Create my password" }).click();
  await expect(invitedPage).toHaveURL(/\/login\?ready=1$/);

  await signIn(invitedPage, INVITED.email, INVITED.password);
  await expect(invitedPage).toHaveURL(/\/field$/);

  // The link cannot be used a second time.
  const secondUse = await newPage(browser);
  await secondUse.goto(link);
  await choosePassword(secondUse, "Another-password-99");
  await secondUse.getByRole("button", { name: "Create my password" }).click();
  await expect(secondUse.getByRole("main").getByRole("alert")).toHaveText("This link is not valid any more.");
});

test("signing out ends the session", async ({ page }) => {
  await signIn(page, OWNER.identifier, OWNER.password);
  await expect(page).toHaveURL(/\/admin$/);
  await page.getByRole("button", { name: "Test User 1" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
});
