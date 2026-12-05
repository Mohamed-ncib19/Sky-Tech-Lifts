import { expect, type Browser, type Page } from "@playwright/test";

// Shared by the scenario files. The accounts are created by the earlier files
// of the run: the owner by the seed, the chief by scenario A.

export const OWNER = { identifier: "owner@e2e.test", password: "Test-password-123" };
export const CHIEF = { name: "Karim Chief", email: "karim.chief@e2e.test", password: "Karim-own-password-7" };
export const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("png-body")]);
export const png = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });

export async function signIn(page: Page, identifier: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email or username").fill(identifier);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function asAdmin(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, OWNER.identifier, OWNER.password);
  await expect(page).toHaveURL(/\/admin$/);
  return page;
}

export async function asChief(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, CHIEF.email, CHIEF.password);
  await expect(page).toHaveURL(/\/field$/);
  return page;
}

// Field labels can hold characters that mean something in a pattern, such as "(%)".
const escaped = (label: string) => label.replace(/[()%.+*?]/g, (char) => `\\${char}`);
const named = (label: string) => new RegExp(`^${escaped(label)}( Required)?$`);

export const field = (page: Page, label: string) => page.getByRole("textbox", { name: named(label) });

export async function choose(page: Page, label: string, option: string | RegExp) {
  await page.getByRole("combobox", { name: named(label) }).click();
  await page.getByRole("option", { name: option }).click();
}

// Forms open from a button, in a dialog. Opens it and returns the dialog.
export async function openDialog(page: Page, button: string) {
  await page.getByRole("button", { name: button, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return dialog;
}

// One part of a project page (?tab=…).
export const projectTab = (page: Page, projectUrl: string, tab: "tasks" | "team" | "elevators" | "completion") =>
  page.goto(`${projectUrl}?tab=${tab}`);

// The hidden file input behind an upload field.
export const fileInput = (page: Page, label: string) =>
  page.getByLabel(new RegExp(`^${escaped(label)}`)).and(page.locator('input[type="file"]'));

export async function createProject(page: Page, name: string, customer: string, elevators?: number) {
  await page.goto("/admin/projects/new");
  if (await page.getByRole("radio", { name: "New customer" }).isVisible()) {
    await page.getByRole("radio", { name: "New customer" }).check();
  }
  await page.getByLabel("Customer name").fill(customer);
  await page.getByLabel("Building name").fill("Main building");
  await page.getByLabel("Project name").fill(name);
  if (elevators) await page.getByLabel("Elevators to install").fill(String(elevators));
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return page.url().split("?")[0];
}
