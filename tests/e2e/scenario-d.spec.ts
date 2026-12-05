import { expect, test, type Locator, type Page } from "@playwright/test";
import { asAdmin, choose, createProject, field, fileInput, openDialog, png, signIn } from "./support";

// Scenario D (docs/TESTING_STRATEGY.md): a client asks for maintenance.
// Self-contained: it needs only the owner account of the seed.

const HOTEL = { customer: "Scenario D Hotel", project: "Scenario D hotel lifts" };
const MALL = { customer: "Scenario D Mall", project: "Scenario D mall lift" };
const LEILA = { name: "Leila Mansour", email: "leila.mansour@e2e.test", initial: "Client-initial-7", password: "Leila-own-password-7" };
const SAMI = { name: "Sami Mall", email: "sami.mall@e2e.test", initial: "Client-initial-8", password: "Sami-own-password-8" };
const DESCRIPTION = "The doors close too fast on the ground floor.";

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000);
const iso = (date: Date) => date.toISOString().slice(0, 10);
const shown = (date: Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(date);
const box = (scope: Locator, label: string) => scope.getByRole("textbox", { name: new RegExp(`^${label}( Required)?$`) });

// The date field is a combobox that takes typed text. The hidden field it
// feeds holds the day as YYYY-MM-DD; that is what the form posts.
async function setDate(page: Page, label: string, name: string, date: Date) {
  const input = page.getByRole("combobox", { name: new RegExp(`^${label}`) });
  const numeric = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC" }).format(date);
  for (const typed of [iso(date), numeric, shown(date)]) {
    await input.fill(typed);
    await input.press("Tab");
    if ((await page.locator(`input[name="${name}"]`).inputValue()) === iso(date)) return typed;
  }
  throw new Error(`The date field "${label}" accepted none of the typed forms`);
}

let requestUrl = "";
let reference = "";

async function addPortalUser(admin: Page, customer: string, person: typeof LEILA) {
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

async function firstSignIn(page: Page, person: typeof LEILA) {
  await signIn(page, person.email, person.initial);
  await expect(page).toHaveURL(/\/change-password$/);
  await page.getByLabel("Current password").fill(person.initial);
  await page.getByLabel("New password", { exact: true }).fill(person.password);
  await page.getByLabel("New password again").fill(person.password);
  await page.getByRole("button", { name: /Change password|Save/ }).click();
  await expect(page).toHaveURL(/\/portal$/);
}

test.describe.configure({ mode: "serial" });

test("an administrator gives two customers a portal account", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await createProject(admin, HOTEL.project, HOTEL.customer, 2);
  await createProject(admin, MALL.project, MALL.customer, 1);
  await addPortalUser(admin, HOTEL.customer, LEILA);
  await addPortalUser(admin, MALL.customer, SAMI);
});

test("the client sends a request and gets a reference; the administration sees it at once", async ({ browser }) => {
  // The administrator's dashboard is open before the client does anything.
  const admin = await asAdmin(browser);
  await expect(admin.getByLabel("Live")).toBeVisible();

  const client = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  client.setDefaultTimeout(20_000);
  await firstSignIn(client, LEILA);
  await expect(client.getByRole("heading", { level: 1, name: "Hello, Leila" })).toBeVisible();
  await expect(client.getByRole("group", { name: "Buildings" })).toContainText("1");

  // Only her own building and its two elevators are offered.
  await client.goto("/portal/buildings");
  await expect(client.getByRole("region")).toHaveCount(1);
  await expect(client.getByRole("list", { name: "Elevators of Main building" }).getByRole("listitem")).toHaveCount(2);

  await client.goto("/portal/requests/new");
  await client.getByRole("combobox", { name: /^Elevator/ }).click();
  await expect(client.getByRole("option")).toHaveCount(2);
  await client.getByRole("option").first().click();
  await choose(client, "What do you need?", "Door problem");
  await choose(client, "How urgent is it?", "High");
  await field(client, "Describe the problem or the service").fill(DESCRIPTION);
  const wish = day(7);
  await setDate(client, "Preferred date", "preferredDate", wish);
  await field(client, "Preferred time").fill("09:30");
  await fileInput(client, "Photos or documents").setInputFiles(png("door.png"));
  await client.getByRole("button", { name: "Send request" }).click();

  // Confirmation: reference, requested date, and no appointment.
  await expect(client).toHaveURL(/\/portal\/requests\/[0-9a-f-]{36}\?submitted=1$/);
  requestUrl = client.url().split("?")[0];
  reference = (await client.getByRole("heading", { level: 1 }).innerText()).trim();
  expect(reference).toMatch(/^MR-\d{4}-\d{4}$/);
  await expect(client.getByText(`Request sent. Your reference is ${reference}.`)).toBeVisible();
  await expect(client.getByText(`You asked for ${shown(wish)}.`, { exact: false })).toBeVisible();
  await expect(client.getByText("not an appointment yet", { exact: false })).toBeVisible();
  await expect(client.getByRole("group", { name: "Request status" })).toContainText("Pending review");
  await expect(client.getByText("Appointment confirmed")).toHaveCount(0);
  await expect(client.getByRole("link", { name: "door.png" })).toBeVisible();

  // Her list shows it as pending review.
  await client.goto("/portal/requests");
  const row = client.getByRole("list", { name: "Your requests" }).getByRole("listitem").filter({ hasText: reference });
  await expect(row).toContainText("Pending review");

  // The administrator, who did not reload, has it under "Needs you" and a notification.
  const needs = admin.getByRole("list", { name: "Needs you" });
  await expect(needs.getByRole("link", { name: new RegExp(`Review maintenance request: ${reference}`) })).toBeVisible({ timeout: 15_000 });
  await expect(admin.getByRole("link", { name: /Notifications, [1-9]\d* unread/ })).toBeVisible();

  await admin.goto("/admin/maintenance");
  const line = admin.getByRole("table", { name: "Maintenance requests" }).getByRole("row").filter({ hasText: reference });
  await expect(line).toContainText("Pending admin review");
  await expect(line).toContainText(HOTEL.customer);
  await line.getByRole("link", { name: reference }).click();
  await expect(admin.getByRole("heading", { level: 1, name: reference })).toBeVisible();
  await expect(admin.getByRole("region", { name: "What was asked" })).toContainText(DESCRIPTION);
  await expect(admin.getByRole("region", { name: "What was asked" })).toContainText(LEILA.name);
});

test("another customer's client sees nothing of it, and a client stays out of the administration", async ({ browser }) => {
  const other = await (await browser.newContext()).newPage();
  await firstSignIn(other, SAMI);

  await other.goto("/portal/requests");
  await expect(other.getByText("You have not asked for maintenance yet")).toBeVisible();
  await expect(other.getByText(reference)).toHaveCount(0);

  const direct = await other.goto(requestUrl);
  expect(direct?.status()).toBe(404);

  await other.goto("/admin/maintenance");
  await expect(other).not.toHaveURL(/\/admin/);
});
