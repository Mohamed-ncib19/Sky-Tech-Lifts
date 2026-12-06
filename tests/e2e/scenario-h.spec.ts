import { expect, test } from "@playwright/test";
import { addChief, addPortalUser, asAdmin, choose, createProject, day, firstPortalSignIn, openDialog, setDate, shownDay, signIn } from "./support";

// Maintenance contracts (Module H): the administrator records a contract for a
// customer's elevator and plans an inspection under it. The client is told and
// sees the visit without having asked for it; the chief finds it in their
// work; the request names the contract; the contract can be ended early.
// Self-contained: it needs only the seeded owner.

const HOTEL = { customer: "Scenario H Hotel", project: "Scenario H hotel lift" };
const NORA = { name: "Nora Client", email: "nora.client@e2e.test", initial: "Client-initial-9", password: "Nora-own-password-9" };
const SAMI = { name: "Sami Chief", email: "sami.chief@e2e.test", initial: "Chief-initial-9", password: "Sami-own-password-9" };
const TERMS = "Two inspections a year. Breakdowns answered within 24 hours.";
const INSTRUCTIONS = "Half-yearly inspection of the cabin and the doors.";
const END_REASON = "The building was sold.";

let contractUrl = "";
let contractReference = "";
let requestReference = "";

test.describe.configure({ mode: "serial" });

test("setup: a customer with one elevator, a portal user and a chief", async ({ browser }) => {
  test.setTimeout(300_000);
  const admin = await asAdmin(browser);
  await createProject(admin, HOTEL.project, HOTEL.customer, 1);
  await addPortalUser(admin, HOTEL.customer, NORA);
  await (await addChief(admin, browser, SAMI)).close();
  const client = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await firstPortalSignIn(client, NORA);
  await client.close();
});

test("the administrator records a contract for the customer's elevator", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto("/admin");
  await admin.getByRole("link", { name: "Contracts" }).first().click();
  await expect(admin.getByRole("heading", { level: 1, name: "Contracts" })).toBeVisible();
  await admin.getByRole("link", { name: "New contract" }).click();

  // Step one: whose contract it is.
  await choose(admin, "Customer", HOTEL.customer);
  await admin.getByRole("button", { name: "Continue" }).click();
  await expect(admin).toHaveURL(/customer=[0-9a-f-]{36}/);

  // Step two: the only elevator is already ticked; the first day is today.
  const form = admin.getByRole("region", { name: "Contract" });
  await expect(form.getByRole("group", { name: "Elevators covered" }).getByRole("checkbox")).toBeChecked();
  await setDate(admin, "Last day", "endDate", day(365));
  await form.getByRole("textbox", { name: /^Terms/ }).fill(TERMS);
  await form.getByRole("button", { name: "Create contract" }).click();

  await expect(admin).toHaveURL(/\/admin\/contracts\/[0-9a-f-]{36}$/);
  contractUrl = admin.url();
  contractReference = (await admin.getByRole("heading", { level: 1 }).innerText()).trim();
  expect(contractReference).toMatch(/^MC-\d{4}-\d{4}$/);
  await expect(admin.getByRole("group", { name: "Contract state" })).toContainText("Active");
  await expect(admin.getByRole("region", { name: "Contract", exact: true })).toContainText(TERMS);
  await expect(admin.getByRole("region", { name: "Contract", exact: true })).toContainText(HOTEL.customer);
  await expect(admin.getByRole("region", { name: "Elevators covered" }).getByRole("listitem")).toHaveCount(1);

  // It is in the list.
  await admin.goto("/admin/contracts");
  const table = admin.getByRole("table", { name: "Maintenance contracts" });
  await expect(table).toContainText(contractReference);
  await expect(table).toContainText(HOTEL.customer);
});

test("an inspection planned under the contract reaches the client and the chief", async ({ browser }) => {
  test.setTimeout(240_000);
  const admin = await asAdmin(browser);
  await admin.goto(contractUrl);
  const dialog = await openDialog(admin, "Plan a visit");
  await setDate(admin, "Date", "date", day(0));
  await dialog.getByRole("textbox", { name: /^Time/ }).fill("10:30");
  await dialog.getByRole("combobox", { name: /^Carried out by/ }).click();
  await admin.getByRole("option", { name: new RegExp(SAMI.name) }).click();
  await dialog.getByRole("textbox", { name: /^Instructions for the visit/ }).fill(INSTRUCTIONS);
  await dialog.getByRole("button", { name: "Plan the visit" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);

  const planned = admin.getByRole("region", { name: "Visits planned under this contract" });
  await expect(planned).toContainText("Elevator inspection");
  await expect(planned).toContainText("Assigned");
  await expect(planned).toContainText(`${shownDay(day(0))} at 10:30`);

  // The request it created: approved from the start, with its appointment, naming the contract.
  await planned.getByRole("link").first().click();
  await expect(admin).toHaveURL(/\/admin\/maintenance\/[0-9a-f-]{36}$/);
  requestReference = (await admin.getByRole("heading", { level: 1 }).innerText()).trim();
  expect(requestReference).toMatch(/^MR-\d{4}-\d{4}$/);
  await expect(admin.getByRole("group", { name: "Request status" })).toContainText("Assigned");
  await expect(admin.getByRole("region", { name: "What was asked" })).toContainText(INSTRUCTIONS);
  await expect(admin.getByRole("region", { name: "What happened" })).toContainText("Visit planned by the company");
  await expect(admin.getByRole("button", { name: "Approve request" })).toHaveCount(0);
  await expect(admin.getByRole("region", { name: "Maintenance contracts" })).toContainText(contractReference);

  // The client did not ask for it and is told.
  const client = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await signIn(client, NORA.email, NORA.password);
  await expect(client).toHaveURL(/\/portal$/);
  await client.goto("/portal/notifications");
  await client.getByRole("button", { name: `Open: Inspection planned: ${requestReference}` }).click();
  await expect(client.getByRole("heading", { level: 1, name: requestReference })).toBeVisible();
  await expect(client.getByText(`Appointment confirmed: ${shownDay(day(0))} at 10:30`)).toBeVisible();
  await expect(client.getByText("We planned this visit under your maintenance contract.")).toBeVisible();
  await expect(client.getByRole("region", { name: "What was asked" })).toContainText("Planned");
  await expect(client.getByRole("region", { name: "What was asked" })).not.toContainText("Preferred date");
  await expect(client.getByText(SAMI.name)).toHaveCount(0);
  await client.close();

  // The chief finds it in their work.
  const chief = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await signIn(chief, SAMI.email, SAMI.password);
  await expect(chief).toHaveURL(/\/field$/);
  const mine = chief.getByRole("list", { name: "My interventions" });
  await expect(mine).toContainText(HOTEL.customer);
  await mine.getByRole("listitem").first().getByRole("link").first().click();
  await expect(chief.getByRole("region", { name: "What to do" })).toContainText(INSTRUCTIONS);
  await expect(chief.getByRole("button", { name: "Start the visit" })).toBeVisible();
  await chief.close();
});

test("the contract is ended early with a reason and nothing more can be planned", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto(contractUrl);
  const dialog = await openDialog(admin, "End contract");
  await dialog.getByRole("button", { name: "End contract" }).click();
  await expect(dialog.getByRole("alert").filter({ hasText: "Say why the contract ends." })).toBeVisible();
  await dialog.getByRole("textbox", { name: /^Reason/ }).fill(END_REASON);
  await dialog.getByRole("button", { name: "End contract" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);

  await expect(admin.getByRole("group", { name: "Contract state" })).toContainText("Ended early");
  await expect(admin.getByText(END_REASON)).toBeVisible();
  await expect(admin.getByRole("button", { name: "Plan a visit" })).toHaveCount(0);
  await expect(admin.getByRole("button", { name: "End contract" })).toHaveCount(0);
  // What was planned stays.
  await expect(admin.getByRole("region", { name: "Visits planned under this contract" })).toContainText(requestReference);
});
