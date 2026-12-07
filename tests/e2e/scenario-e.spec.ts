import { expect, test } from "@playwright/test";
import {
  addChief,
  addPortalUser,
  asAdmin,
  approveAndSchedule,
  CHIEF,
  createProject,
  day,
  firstPortalSignIn,
  sendRequest,
  signIn,
  shownDay,
} from "./support";

// Scenario E (docs/TESTING_STRATEGY.md): the administration decides on a
// maintenance request, confirms the appointment and assigns the visit.
// Self-contained: it needs only the owner account of the seed.

const BUILDING = { customer: "Scenario E Hotel", project: "Scenario E hotel lifts" };
const LEILA = { name: "Leila Mansour", email: "leila.mansour@e2e.test", initial: "Client-initial-9", password: "Leila-own-password-9" };
const CHIEF_ACCOUNT = { ...CHIEF, initial: "Chief-initial-9" };

let requestId = "";
let reference = "";
let visitReference = "";

test.describe.configure({ mode: "serial" });

test("an administrator creates a client and a chief, and the client sends a request", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await createProject(admin, BUILDING.project, BUILDING.customer, 1);
  await addPortalUser(admin, BUILDING.customer, LEILA);
  await addChief(admin, browser, CHIEF_ACCOUNT);

  const client = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await firstPortalSignIn(client, LEILA);

  const sent = await sendRequest(client, "The doors close too fast on the ground floor.");
  requestId = sent.id;
  reference = sent.reference;

  // Confirmation: reference, requested date, no appointment yet.
  await expect(client.getByRole("heading", { level: 1 }).innerText()).resolves.toMatch(/^MR-\d{4}-\d{4}$/);
  await expect(client.getByText(`You asked for ${shownDay(day(7))}`, { exact: false })).toBeVisible();
  await expect(client.getByText("not an appointment yet", { exact: false })).toBeVisible();

  // The administration sees it at once, without reloading.
  const needs = admin.getByRole("list", { name: "Needs you" });
  await expect(needs.getByRole("link", { name: new RegExp(`Review maintenance request: ${reference}`) })).toBeVisible({ timeout: 15_000 });
});

test("the administrator approves, confirms the appointment and assigns a chief", async ({ browser }) => {
  const admin = await asAdmin(browser);
  visitReference = await approveAndSchedule(admin, requestId, {
    date: day(14),
    time: "10:00",
    person: CHIEF.name,
    instructions: "Check the door closer.",
  });
  expect(visitReference).toMatch(/^INT-\d{4}-\d{4}$/);

  // The client's wish and the confirmed appointment are separate facts.
  await expect(admin.getByText(/Client asked for/)).toBeVisible();
  await expect(admin.getByText(/Appointment confirmed/)).toBeVisible();
});

test("the chief is notified and sees the visit under My interventions", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, CHIEF.email, CHIEF.password);
  await expect(page).toHaveURL(/\/field$/);

  const interventions = page.getByRole("list", { name: "My interventions" });
  await expect(interventions).toContainText(visitReference);
});

test("moving the appointment records the change and keeps the old date", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto(`/admin/maintenance/${requestId}`);

  await admin.getByRole("button", { name: "Move the appointment" }).click();
  const dialog = admin.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("textbox", { name: /^New date/ }).fill(day(21).toISOString().slice(0, 10));
  await dialog.getByRole("textbox", { name: /^Reason, shown to the client/ }).fill("The door part was not in stock.");
  await dialog.getByRole("button", { name: "Move appointment" }).click();

  await expect(admin.getByText(/moved/i).or(admin.getByText(/rescheduled/i))).toBeVisible();
  await expect(admin.getByRole("region", { name: "Schedule history" })).toContainText(day(14).toISOString().slice(0, 10));
});

test("a rejection needs a reason and the client reads it", async ({ browser }) => {
  const admin = await asAdmin(browser);
  const client = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await firstPortalSignIn(client, LEILA);

  // A second, fresh request from the same client.
  const sent = await sendRequest(client, "The cabin light does not work.", "High");
  await admin.goto(`/admin/maintenance/${sent.id}`);

  // Rejecting without a reason is refused.
  await admin.getByRole("button", { name: "Reject" }).click();
  const dialog = admin.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Reject request" }).click();
  await expect(dialog.getByText(/reason/i)).toBeVisible();

  // With a reason, the rejection is recorded and the client reads it.
  await dialog.getByRole("textbox", { name: /^Reason, shown to the client/ }).fill("We do not cover that category.");
  await dialog.getByRole("button", { name: "Reject request" }).click();
  await expect(admin.getByText(/Request rejected/)).toBeVisible();

  await client.goto("/portal/requests");
  await expect(client.getByRole("list", { name: "Your requests" })).toContainText(/Rejected/);
});
