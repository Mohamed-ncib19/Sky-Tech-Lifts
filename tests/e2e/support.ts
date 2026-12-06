import { expect, type Browser, type Locator, type Page } from "@playwright/test";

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
  // A short list is a combobox; a long one (more than eight choices) is a
  // button that opens a searchable list.
  const short = page.getByRole("combobox", { name: named(label) });
  const long = page.getByRole("button", { name: new RegExp("^" + label + "( Required)? ") });
  await short.or(long).first().click();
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

// ── Client portal ──

export type PortalPerson = { name: string; email: string; initial: string; password: string };

export const day = (offset: number) => new Date(Date.now() + offset * 86_400_000);
export const isoDay = (date: Date) => date.toISOString().slice(0, 10);
export const shownDay = (date: Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(date);
const box = (scope: Locator, label: string) => scope.getByRole("textbox", { name: new RegExp(`^${label}( Required)?$`) });

// The date field is a combobox that takes typed text. The hidden field it
// feeds holds the day as YYYY-MM-DD; that is what the form posts.
export async function setDate(page: Page, label: string, name: string, date: Date) {
  const input = page.getByRole("combobox", { name: new RegExp(`^${label}`) });
  const numeric = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC" }).format(date);
  for (const typed of [isoDay(date), numeric, shownDay(date)]) {
    await input.fill(typed);
    await input.press("Tab");
    if ((await page.locator(`input[name="${name}"]`).inputValue()) === isoDay(date)) return typed;
  }
  throw new Error(`The date field "${label}" accepted none of the typed forms`);
}

// An administrator gives a person of the customer a portal account with an initial password.
export async function addPortalUser(admin: Page, customer: string, person: PortalPerson) {
  await admin.goto("/admin/customers");
  await admin.getByRole("link", { name: customer }).click();
  const dialog = await openDialog(admin, "Add a portal user");
  await box(dialog, "Full name").fill(person.name);
  await box(dialog, "Email").fill(person.email);
  await dialog.getByRole("radio", { name: /Initial password/ }).check();
  await box(dialog, "Initial password").fill(person.initial);
  await dialog.getByRole("button", { name: "Create portal account" }).click();
  await expect(admin.getByRole("table", { name: "Portal users of this customer" })).toContainText(person.email);
}

// First sign-in of a portal account: the initial password must be replaced.
export async function firstPortalSignIn(page: Page, person: PortalPerson) {
  await signIn(page, person.email, person.initial);
  await expect(page).toHaveURL(/\/change-password$/);
  await page.getByLabel("Current password").fill(person.initial);
  await page.getByLabel("New password", { exact: true }).fill(person.password);
  await page.getByLabel("New password again").fill(person.password);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL(/\/portal$/);
}

// An administrator creates an employee with an initial password (role: project
// chief, the form's default), who then signs in and replaces it.
export async function addChief(admin: Page, browser: Browser, person: PortalPerson) {
  await admin.goto("/admin/employees/new");
  await field(admin, "Full name").fill(person.name);
  await field(admin, "Email").fill(person.email);
  await admin.getByLabel(/Initial password: you set it/).check();
  await field(admin, "Initial password").fill(person.initial);
  await admin.getByRole("button", { name: "Create account" }).click();
  await expect(admin.getByRole("heading", { name: person.name })).toBeVisible();

  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await signIn(page, person.email, person.initial);
  await expect(page).toHaveURL(/\/change-password$/);
  await page.getByLabel("Current password").fill(person.initial);
  await page.getByLabel("New password", { exact: true }).fill(person.password);
  await page.getByLabel("New password again").fill(person.password);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL(/\/field$/);
  return page;
}

// The administrator approves a request, confirms the appointment and gives the
// visit to a person in the same step. Returns the visit's reference.
export async function approveAndSchedule(admin: Page, requestId: string, options: { date: Date; time: string; person: string; instructions: string }) {
  await admin.goto(`/admin/maintenance/${requestId}`);
  await admin.getByRole("button", { name: "Approve request" }).click();
  const dialog = await openDialog(admin, "Set the appointment");
  await setDate(admin, "Appointment date", "date", options.date);
  await dialog.getByRole("textbox", { name: /^Appointment time/ }).fill(options.time);
  await dialog.getByRole("combobox", { name: /^Carried out by/ }).click();
  await admin.getByRole("option", { name: new RegExp(options.person) }).click();
  await dialog.getByRole("textbox", { name: /^Instructions for the visit/ }).fill(options.instructions);
  await dialog.getByRole("button", { name: "Confirm appointment" }).click();
  const visit = admin.getByRole("region", { name: "Visit" });
  await expect(visit).toContainText(options.person);
  return ((await visit.getByRole("heading").first().innerText()).match(/INT-\d{4}-\d{4}/) ?? [""])[0];
}

// The client sends a request for the first elevator offered. Returns its reference and address.
export async function sendRequest(client: Page, description: string, urgency = "Normal") {
  await client.goto("/portal/requests/new");
  const elevator = client.getByRole("combobox", { name: /^Elevator/ });
  if ((await elevator.innerText()).includes("Choose")) {
    await elevator.click();
    await client.getByRole("option").first().click();
  }
  await choose(client, "What do you need?", "Door problem");
  if (urgency !== "Normal") await choose(client, "How urgent is it?", urgency);
  await field(client, "Describe the problem or the service").fill(description);
  await setDate(client, "Preferred date", "preferredDate", day(7));
  await client.getByRole("button", { name: "Send request" }).click();
  await expect(client).toHaveURL(/\/portal\/requests\/[0-9a-f-]{36}\?submitted=1$/);
  const url = client.url().split("?")[0];
  return { url, id: url.split("/").pop()!, reference: (await client.getByRole("heading", { level: 1 }).innerText()).trim() };
}
