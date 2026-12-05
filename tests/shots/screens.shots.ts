import { test, type Browser, type Page } from "@playwright/test";

const OUT = (process.env.SHOTS_DIR ?? ".shots").replace(/\\/g, "/").replace(/\/$/, "");
const PASSWORD = "Test-password-123";
const ONLY = process.env.SHOTS_ONLY?.split(",");

async function session(browser: Browser, email: string, viewport: { width: number; height: number }) {
  const page = await (await browser.newContext({ viewport })).newPage();
  await page.goto("/login");
  await page.getByLabel("Email or username").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/(admin|field|portal)$/);
  return page;
}

// The live connection stays open, so the network is never idle: wait for the
// page itself, then for the live indicator. `tall` also saves the whole
// length of a phone screen, to judge how much scrolling it takes.
async function shot(page: Page, name: string, path?: string, tall = false) {
  if (ONLY && !ONLY.some((part) => name.includes(part))) return;
  if (path) await page.goto(path);
  await page.waitForLoadState("load");
  await page.getByLabel("Live").first().waitFor({ timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  if (tall) {
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: size.width, height: 1900 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/${name}-long.png` });
    await page.setViewportSize(size);
  }
}

const idOf = async (page: Page, listPath: string, linkName: string | RegExp) => {
  await page.goto(listPath);
  const href = await page.getByRole("link", { name: linkName }).first().getAttribute("href");
  return href!.split("/").pop()!;
};

test("desktop: administration", async ({ browser }) => {
  const admin = await session(browser, "owner@e2e.test", { width: 1360, height: 900 });
  await shot(admin, "d-01-dashboard", "/admin");
  await shot(admin, "d-02-projects", "/admin/projects");
  const hotel = await idOf(admin, "/admin/projects", "Royal Palace Hotel lifts");
  await shot(admin, "d-03-project", `/admin/projects/${hotel}`);
  await shot(admin, "d-03b-project-tasks", `/admin/projects/${hotel}?tab=tasks`);
  if (!ONLY || ONLY.some((part) => "d-03c-new-task".includes(part))) {
    await admin.getByRole("button", { name: "New task" }).click();
    await admin.getByRole("dialog").waitFor();
    await shot(admin, "d-03c-new-task");
    await admin.keyboard.press("Escape");
  }
  await shot(admin, "d-03d-project-team", `/admin/projects/${hotel}?tab=team`);
  await shot(admin, "d-04-tasks", "/admin/tasks");
  const task = await idOf(admin, "/admin/tasks", /Wire the cabin/);
  await shot(admin, "d-05-task", `/admin/tasks/${task}`);
  const offices = await idOf(admin, "/admin/projects", "Harbour Offices lifts");
  await shot(admin, "d-06-completion-review", `/admin/projects/${offices}/completion`);
  await shot(admin, "d-07-settings", "/admin/settings/completion-evidence");
  await shot(admin, "d-08-employees", "/admin/employees");
  await shot(admin, "d-09-notifications", "/admin/notifications");
  await shot(admin, "d-10-maintenance", "/admin/maintenance");
  const request = await idOf(admin, "/admin/maintenance", /^MR-/);
  await shot(admin, "d-11-maintenance-request", `/admin/maintenance/${request}`);
  const customer = await idOf(admin, "/admin/customers", "Lac Residence");
  await shot(admin, "d-12-customer", `/admin/customers/${customer}`);
  if (!ONLY || ONLY.some((part) => "d-12b-portal-user".includes(part))) {
    await admin.getByRole("button", { name: "Add a portal user" }).click();
    await admin.getByRole("dialog").waitFor();
    await shot(admin, "d-12b-portal-user");
    await admin.keyboard.press("Escape");
  }
});

test("phone: client portal", async ({ browser }) => {
  const client = await session(browser, "client@e2e.test", { width: 390, height: 844 });
  await shot(client, "c-01-home", "/portal", true);
  await shot(client, "c-02-buildings", "/portal/buildings");
  await shot(client, "c-03-request-form", "/portal/requests/new", true);
  await shot(client, "c-04-requests", "/portal/requests");
  const request = await idOf(client, "/portal/requests", /^MR-/);
  await shot(client, "c-05-request", `/portal/requests/${request}`, true);
  await shot(client, "c-06-request-sent", `/portal/requests/${request}?submitted=1`);
  await client.setViewportSize({ width: 1360, height: 900 });
  await shot(client, "c-07-home-desktop", "/portal");
});

test("phone: field", async ({ browser }) => {
  const chief = await session(browser, "chief@e2e.test", { width: 390, height: 844 });
  await shot(chief, "p-01-today", "/field", true);
  await shot(chief, "p-06-projects", "/field/projects");
  const hotel = await idOf(chief, "/field/projects", /Royal Palace Hotel lifts/);
  await shot(chief, "p-02-project", `/field/projects/${hotel}`, true);
  const task = await idOf(chief, "/field", /Continue|Open and/);
  await shot(chief, "p-03-task", `/field/tasks/${task}`, true);
  if (!ONLY || ONLY.some((part) => "p-03b-progress".includes(part))) {
    await chief.getByRole("button", { name: "Update progress" }).click();
    await chief.waitForTimeout(700);
    await shot(chief, "p-03b-progress");
    await chief.keyboard.press("Escape");
  }
  await shot(chief, "p-04-completion", `/field/projects/${hotel}/completion`, true);
  await shot(chief, "p-05-notifications", "/field/notifications");
});
