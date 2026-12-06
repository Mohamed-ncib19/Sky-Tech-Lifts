import { expect, test } from "@playwright/test";
import {
  addChief,
  addPortalUser,
  approveAndSchedule,
  asAdmin,
  choose,
  createProject,
  day,
  fileInput,
  firstPortalSignIn,
  openDialog,
  png,
  sendRequest,
  signIn,
} from "./support";

// Scenario F (docs/TESTING_STRATEGY.md): the chief carries out the visit and
// sends the report; the administrator returns it once, the chief sends a
// second version, the administrator approves it; the client is told and reads
// what was done. Self-contained: it needs only the seeded owner.

const CLINIC = { customer: "Scenario F Clinic", project: "Scenario F clinic lift" };
const SAMI = { name: "Sami Client", email: "sami.client@e2e.test", initial: "Client-initial-9", password: "Sami-own-password-9" };
const HEDI = { name: "Hedi Chief", email: "hedi.chief@e2e.test", initial: "Chief-initial-9", password: "Hedi-own-password-9" };
const PROBLEM = "The cabin stops between two floors.";
const INSTRUCTIONS = "Check the levelling sensors first.";
const WORK = "Replaced the levelling sensor on floor 2.";
const WORK_V2 = "Replaced the levelling sensor on floor 2 and recalibrated all floors.";
const FINDINGS = "The sensor bracket was loose and corroded.";
const ADVICE = "Inspect the other brackets at the next visit.";
const RETURN_REASON = "Say whether the other floors were recalibrated.";

let request = { url: "", id: "", reference: "" };
let visitReference = "";
let visitUrl = "";

test.describe.configure({ mode: "serial" });

test("setup: a request is approved, scheduled for today and given to a chief", async ({ browser }) => {
  test.setTimeout(300_000);
  const admin = await asAdmin(browser);
  await createProject(admin, CLINIC.project, CLINIC.customer, 1);
  await addPortalUser(admin, CLINIC.customer, SAMI);
  await (await addChief(admin, browser, HEDI)).close();

  const client = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await firstPortalSignIn(client, SAMI);
  request = await sendRequest(client, PROBLEM, "High");

  visitReference = await approveAndSchedule(admin, request.id, { date: day(0), time: "08:00", person: HEDI.name, instructions: INSTRUCTIONS });
  expect(visitReference).not.toBe("");
});

test("the chief starts the visit, records the work, parts and photographs, and sends the report", async ({ browser }) => {
  test.setTimeout(300_000);
  const admin = await asAdmin(browser);
  await expect(admin.getByLabel("Live")).toBeVisible();
  const chief = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await signIn(chief, HEDI.email, HEDI.password);
  await expect(chief).toHaveURL(/[/]field$/);

  // The visit, with the client's original request.
  await chief.getByRole("list", { name: "My interventions" }).getByRole("listitem").filter({ hasText: visitReference }).getByRole("link").first().click();
  await expect(chief.getByRole("heading", { level: 1, name: visitReference })).toBeVisible();
  visitUrl = chief.url();
  await expect(chief.getByRole("region", { name: "What the client reported" })).toContainText(PROBLEM);
  await expect(chief.getByRole("region", { name: "What to do" })).toContainText(INSTRUCTIONS);

  // Start.
  await chief.getByRole("region", { name: "Next step" }).getByRole("button", { name: "Start the visit" }).click();
  await expect(chief.getByRole("group", { name: "Visit status" })).toContainText("In progress");

  // A part.
  const part = await openDialog(chief, "Add a part");
  await part.getByRole("textbox", { name: /^Part( Required)?$/ }).fill("Levelling sensor");
  await part.getByRole("textbox", { name: /^Unit/ }).fill("piece");
  await part.getByRole("button", { name: "Add part" }).click();
  await expect(chief.getByRole("region", { name: "Parts used" })).toContainText("1 piece of Levelling sensor");
  await expect(chief.getByRole("dialog")).toHaveCount(0);

  // Photographs before and after.
  const before = await openDialog(chief, "Add photographs");
  await fileInput(chief, "Photographs").setInputFiles(png("before.png"));
  await before.getByRole("button", { name: "Add photographs" }).click();
  await expect(chief.getByRole("region", { name: "Photographs" })).toContainText("before.png");
  await expect(chief.getByRole("dialog")).toHaveCount(0);
  const after = await openDialog(chief, "Add photographs");
  await choose(chief, "Taken", "After");
  await fileInput(chief, "Photographs").setInputFiles(png("after.png"));
  await after.getByRole("button", { name: "Add photographs" }).click();
  await expect(chief.getByRole("region", { name: "Photographs" })).toContainText("after.png");
  await expect(chief.getByRole("dialog")).toHaveCount(0);

  // The report: sending it without the result is refused, then it goes.
  const report = chief.getByRole("region", { name: "Report" });
  await report.getByRole("textbox", { name: /^Work performed/ }).fill(WORK);
  await report.getByRole("textbox", { name: /^Technical findings/ }).fill(FINDINGS);
  await report.getByRole("textbox", { name: /^Recommendations/ }).fill(ADVICE);
  await report.getByRole("button", { name: "Send report" }).click();
  await expect(report.getByRole("alert").filter({ hasText: "Choose the result of the visit" })).toBeVisible();
  await choose(chief, "Result of the visit", "Problem solved");
  await report.getByRole("button", { name: "Send report" }).click();
  await expect(chief.getByRole("group", { name: "Visit status" })).toContainText("Report to validate");
  await expect(chief.getByText("Report sent", { exact: true })).toBeVisible();
  await expect(chief.getByRole("button", { name: "Send report" })).toHaveCount(0);

  // The administrator's open dashboard asks for the validation, without a reload.
  await expect(admin.getByRole("link", { name: new RegExp(`Validate the report: ${visitReference}`) })).toBeVisible({ timeout: 15_000 });
});

test("the administrator returns the report once; the second version is approved and the first stays on record", async ({ browser }) => {
  test.setTimeout(300_000);
  const admin = await asAdmin(browser);
  await admin.getByRole("link", { name: new RegExp(`Validate the report: ${visitReference}`) }).click();

  // Everything the chief sent is there.
  const report = admin.getByRole("region", { name: `Report ${visitReference}` });
  await expect(report).toContainText(WORK);
  await expect(report).toContainText(FINDINGS);
  await expect(report).toContainText(ADVICE);
  await expect(report).toContainText("1 piece of Levelling sensor");
  await expect(report).toContainText("before.png");
  await expect(report).toContainText("after.png");
  await expect(report).toContainText(HEDI.name);

  // Returned: a reason is needed.
  const back = await openDialog(admin, "Return the report");
  await back.getByRole("button", { name: "Return report" }).click();
  await expect(back.getByRole("alert").filter({ hasText: "Say why the report is returned" })).toBeVisible();
  await back.getByRole("textbox", { name: /^Reason, shown to the person who did the work/ }).fill(RETURN_REASON);
  await back.getByRole("button", { name: "Return report" }).click();
  await expect(admin.getByRole("group", { name: "Request status" })).toContainText("Report returned");

  // The chief reads why, corrects and sends version 2.
  const chief = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await signIn(chief, HEDI.email, HEDI.password);
  await expect(chief).toHaveURL(/[/]field$/);
  await expect(chief.getByRole("link", { name: /Notifications, [1-9]\d* unread/ })).toBeVisible();
  await chief.goto(visitUrl);
  await expect(chief.getByText("The report was returned")).toBeVisible();
  await expect(chief.getByText(RETURN_REASON).first()).toBeVisible();
  const draft = chief.getByRole("region", { name: "Report" });
  await expect(draft.getByRole("textbox", { name: /^Work performed/ })).toHaveValue(WORK);
  await draft.getByRole("textbox", { name: /^Work performed/ }).fill(WORK_V2);
  await draft.getByRole("button", { name: "Send report" }).click();
  await expect(chief.getByRole("group", { name: "Visit status" })).toContainText("Report to validate");

  // Version 2 is the one to decide; version 1 is still there, as it was sent.
  await admin.goto(`/admin/maintenance/${request.id}`);
  await expect(report).toContainText("Version 2");
  await expect(report).toContainText(WORK_V2);
  const earlier = admin.getByRole("list", { name: `Earlier versions of ${visitReference}` });
  await expect(earlier).toContainText("Version 1");
  await expect(earlier).toContainText(WORK);
  await expect(earlier).toContainText(RETURN_REASON);

  await admin.getByRole("button", { name: "Approve report" }).click();
  await expect(admin.getByText("Completed and closed")).toBeVisible();
  await expect(admin.getByRole("group", { name: "Request status" })).toContainText("Completed");
  await expect(admin.getByRole("button", { name: "Approve report" })).toHaveCount(0);
});

test("the client is told and reads what was done, without the internal findings", async ({ browser }) => {
  const client = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await signIn(client, SAMI.email, SAMI.password);
  await expect(client).toHaveURL(/[/]portal$/);
  await expect(client.getByRole("link", { name: /Notifications, [1-9]\d* unread/ })).toBeVisible();

  await client.goto(request.url);
  await expect(client.getByRole("group", { name: "Request status" })).toContainText("Completed");
  const done = client.getByRole("region", { name: `Work done ${visitReference}` });
  await expect(done).toContainText(WORK_V2);
  await expect(done).toContainText(ADVICE);
  await expect(done).toContainText("1 piece of Levelling sensor");
  await expect(done).toContainText("after.png");
  await expect(client.getByText(FINDINGS)).toHaveCount(0);
  await expect(client.getByText(RETURN_REASON)).toHaveCount(0);
  await expect(client.getByText(HEDI.name)).toHaveCount(0);

  await client.goto("/portal/notifications");
  await expect(client.getByText(`Maintenance completed: ${request.reference}`)).toBeVisible();
});
