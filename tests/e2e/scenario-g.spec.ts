import { expect, test, type Page } from "@playwright/test";
import {
  addChief,
  addPortalUser,
  approveAndSchedule,
  asAdmin,
  choose,
  createProject,
  day,
  firstPortalSignIn,
  openDialog,
  sendRequest,
  setDate,
  shownDay,
  signIn,
} from "./support";

// Scenario G (docs/TESTING_STRATEGY.md) and the chain D to G: one request goes
// from the client to a validated visit, with a reassignment, a moved
// appointment and a returned report on the way. Then the history is read:
// by the administrator on the elevator's page and on the request, by the
// client on their own elevator, and not at all by another customer.
// Self-contained: it needs only the seeded owner.

const TOWER = { customer: "Scenario G Tower", project: "Scenario G tower lift" };
const OTHER = { customer: "Scenario G Other", project: "Scenario G other lift" };
const INES = { name: "Ines Client", email: "ines.client@e2e.test", initial: "Client-initial-9", password: "Ines-own-password-9" };
const YANN = { name: "Yann Other", email: "yann.other@e2e.test", initial: "Client-initial-9", password: "Yann-own-password-9" };
const ALI = { name: "Ali Chief", email: "ali.chief@e2e.test", initial: "Chief-initial-9", password: "Ali-own-password-99" };
const BILEL = { name: "Bilel Chief", email: "bilel.chief@e2e.test", initial: "Chief-initial-9", password: "Bilel-own-password-9" };
const PROBLEM = "The cabin light flickers.";
const MOVE_REASON = "The client asked for the afternoon.";
const WORK = "Replaced the cabin light driver.";
const WORK_V2 = "Replaced the cabin light driver and both lamps.";
const FINDINGS = "The driver overheated behind the ceiling panel.";
const RETURN_REASON = "Say which lamps were replaced.";

let request = { url: "", id: "", reference: "" };
let visitReference = "";
let elevatorId = "";

test.describe.configure({ mode: "serial" });

async function sendReport(chief: Page, work: string, first: boolean) {
  const report = chief.getByRole("region", { name: "Report" });
  await report.getByRole("textbox", { name: /^Work performed/ }).fill(work);
  if (first) {
    await report.getByRole("textbox", { name: /^Technical findings/ }).fill(FINDINGS);
    await choose(chief, "Result of the visit", "Problem solved");
  }
  await report.getByRole("button", { name: "Send report" }).click();
  await expect(chief.getByRole("group", { name: "Visit status" })).toContainText("Report to validate");
}

test("setup: two customers, two chiefs, one request scheduled", async ({ browser }) => {
  test.setTimeout(420_000);
  const admin = await asAdmin(browser);
  await createProject(admin, TOWER.project, TOWER.customer, 1);
  await addPortalUser(admin, TOWER.customer, INES);
  await createProject(admin, OTHER.project, OTHER.customer, 1);
  await addPortalUser(admin, OTHER.customer, YANN);
  await (await addChief(admin, browser, ALI)).close();
  await (await addChief(admin, browser, BILEL)).close();

  const client = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await firstPortalSignIn(client, INES);
  request = await sendRequest(client, PROBLEM);
  await client.close();
  const other = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await firstPortalSignIn(other, YANN);
  await other.close();

  visitReference = await approveAndSchedule(admin, request.id, { date: day(0), time: "09:00", person: ALI.name, instructions: "Check the lighting circuit." });
  expect(visitReference).not.toBe("");
});

test("the visit is given to someone else, moved, carried out, returned once and approved", async ({ browser }) => {
  test.setTimeout(420_000);
  const admin = await asAdmin(browser);
  await admin.goto(`/admin/maintenance/${request.id}`);

  // Reassignment.
  const give = await openDialog(admin, "Give to someone else");
  await give.getByRole("combobox", { name: /^Carried out by/ }).click();
  await admin.getByRole("option", { name: new RegExp(BILEL.name) }).click();
  await give.getByRole("button", { name: "Reassign" }).click();
  const visit = admin.getByRole("region", { name: "Visit" });
  await expect(visit.getByRole("list", { name: "Assignment history" })).toContainText(BILEL.name);
  await expect(admin.getByRole("dialog")).toHaveCount(0);

  // New appointment.
  const move = await openDialog(admin, "Move the appointment");
  await setDate(admin, "New date", "date", day(1));
  await move.getByRole("textbox", { name: /^New time/ }).fill("14:30");
  await move.getByRole("textbox", { name: /^Reason, shown to the client/ }).fill(MOVE_REASON);
  await move.getByRole("button", { name: "Move appointment" }).click();
  await expect(visit.getByRole("list", { name: "Schedule history" })).toContainText(MOVE_REASON);

  // The second chief carries out the visit; the first no longer has it.
  const first = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await signIn(first, ALI.email, ALI.password);
  await expect(first).toHaveURL(/[/]field$/);
  await expect(first.getByText(visitReference)).toHaveCount(0);
  await first.close();

  const chief = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await signIn(chief, BILEL.email, BILEL.password);
  await expect(chief).toHaveURL(/[/]field$/);
  await chief.getByRole("list", { name: "My interventions" }).getByRole("listitem").filter({ hasText: visitReference }).getByRole("link").first().click();
  await expect(chief.getByRole("heading", { level: 1, name: visitReference })).toBeVisible();
  const visitUrl = chief.url();
  await expect(chief.getByRole("region", { name: "Earlier maintenance of this elevator" })).toContainText("No earlier maintenance");
  await chief.getByRole("button", { name: "Start the visit" }).click();
  await expect(chief.getByRole("group", { name: "Visit status" })).toContainText("In progress");
  await sendReport(chief, WORK, true);

  await admin.goto(`/admin/maintenance/${request.id}`);
  const back = await openDialog(admin, "Return the report");
  await back.getByRole("textbox", { name: /^Reason, shown to the person who did the work/ }).fill(RETURN_REASON);
  await back.getByRole("button", { name: "Return report" }).click();
  await expect(admin.getByRole("group", { name: "Request status" })).toContainText("Report returned");

  await chief.goto(visitUrl);
  await expect(chief.getByText("The report was returned")).toBeVisible();
  await sendReport(chief, WORK_V2, false);

  await admin.goto(`/admin/maintenance/${request.id}`);
  await admin.getByRole("button", { name: "Approve report" }).click();
  await expect(admin.getByText("Completed and closed")).toBeVisible();
});

test("the administrator reads the whole history on the elevator and on the request", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto(`/admin/maintenance/${request.id}`);
  await admin.getByRole("link", { name: "Elevator history" }).click();
  await expect(admin).toHaveURL(/[/]admin[/]elevators[/][0-9a-f-]{36}$/);
  elevatorId = admin.url().split("/").pop()!;

  // The elevator's page: what it is and everything done on it.
  await expect(admin.getByRole("region", { name: "Elevator" })).toContainText(TOWER.customer);
  const history = admin.getByRole("region", { name: "Maintenance history" });
  await expect(history).toContainText(request.reference);
  await expect(history).toContainText("Closed");
  await expect(history).toContainText(visitReference);
  await expect(history).toContainText(BILEL.name);
  await expect(history).toContainText(WORK_V2);

  // From there to the request: every step with who did it.
  await history.getByRole("link", { name: new RegExp(request.reference) }).click();
  await expect(admin.getByRole("heading", { level: 1, name: request.reference })).toBeVisible();
  const happened = admin.getByRole("region", { name: "What happened" });
  for (const label of [
    "Request submitted",
    "Request approved",
    "Appointment confirmed",
    "Visit assigned",
    "Visit given to someone else",
    "Appointment moved",
    "Visit started",
    "Report sent",
    "Report returned",
    "Visit completed",
  ]) {
    await expect(happened).toContainText(label);
  }
  await expect(happened).toContainText(INES.name);
  await expect(happened).toContainText(BILEL.name);

  const visit = admin.getByRole("region", { name: "Visit" });
  const assigned = visit.getByRole("list", { name: "Assignment history" });
  await expect(assigned).toContainText(ALI.name);
  await expect(assigned).toContainText(BILEL.name);
  await expect(visit.getByRole("list", { name: "Schedule history" })).toContainText(
    `Moved from ${shownDay(day(0))} at 09:00 to ${shownDay(day(1))} at 14:30`,
  );
  const report = admin.getByRole("region", { name: `Report ${visitReference}` });
  await expect(report).toContainText("Version 2");
  await expect(report).toContainText(FINDINGS);
  const earlier = admin.getByRole("list", { name: `Earlier versions of ${visitReference}` });
  await expect(earlier).toContainText(WORK);
  await expect(earlier).toContainText(RETURN_REASON);
});

test("the client reads the history of their own elevator; another customer finds nothing", async ({ browser }) => {
  const client = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await signIn(client, INES.email, INES.password);
  await expect(client).toHaveURL(/[/]portal$/);
  await client.goto("/portal/buildings");
  await client.getByRole("list", { name: /^Elevators of/ }).getByRole("link").first().click();
  await expect(client).toHaveURL(new RegExp(`/portal/elevators/${elevatorId}$`));

  const history = client.getByRole("region", { name: "Maintenance history" });
  await expect(history).toContainText(request.reference);
  await expect(history).toContainText("Completed");
  await expect(history).toContainText(WORK_V2);
  for (const internal of [FINDINGS, RETURN_REASON, ALI.name, BILEL.name]) {
    await expect(client.getByText(internal)).toHaveCount(0);
  }

  // The other customer: the same address answers "not found", and nothing is listed.
  const other = await (await browser.newContext()).newPage();
  await signIn(other, YANN.email, YANN.password);
  await expect(other).toHaveURL(/[/]portal$/);
  const direct = await other.goto(`/portal/elevators/${elevatorId}`);
  expect(direct?.status()).toBe(404);
  const asked = await other.goto(request.url);
  expect(asked?.status()).toBe(404);
  await other.goto("/portal/buildings");
  await other.getByRole("list", { name: /^Elevators of/ }).getByRole("link").first().click();
  await expect(other.getByRole("region", { name: "Maintenance history" })).toContainText("No maintenance yet");
});

test("the request list is narrowed by client and by where a request stands", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto("/admin/maintenance");
  const table = admin.getByRole("table", { name: "Maintenance requests" });
  await expect(table).toContainText(request.reference);

  await choose(admin, "Client", TOWER.customer);
  await choose(admin, "Where it stands", "Rejected");
  await admin.getByRole("button", { name: "Apply filters" }).click();
  await expect(admin).toHaveURL(/state=rejected/);
  await expect(admin.getByText("No request matches these filters").first()).toBeVisible();
  await expect(table).toHaveCount(0);

  await choose(admin, "Where it stands", "Completed");
  await admin.getByRole("button", { name: "Apply filters" }).click();
  await expect(admin).toHaveURL(/state=completed/);
  await expect(table).toContainText(request.reference);
  await expect(table).toContainText(TOWER.customer);

  await admin.getByRole("link", { name: "Clear filters" }).click();
  await expect(admin).toHaveURL(/[/]admin[/]maintenance$/);
});
