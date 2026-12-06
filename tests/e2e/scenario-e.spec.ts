import { expect, test, type Page } from "@playwright/test";
import {
  addChief,
  addPortalUser,
  asAdmin,
  createProject,
  day,
  firstPortalSignIn,
  openDialog,
  sendRequest,
  setDate,
  shownDay,
  signIn,
} from "./support";

// Scenario E (docs/TESTING_STRATEGY.md): the administration decides on a
// request, confirms an appointment that differs from the date the client asked
// for, assigns a chief, and later moves the appointment.
// Self-contained: it needs only the seeded owner.

const OMAR = { name: "Omar Chief", email: "omar.chief@e2e.test", initial: "Chief-initial-9", password: "Omar-own-password-9" };
const INSTRUCTIONS = "Bring the door operator kit.";
const MOVE_REASON = "The spare part arrives later.";
let visitReference = "";

const HOTEL = { customer: "Scenario E Hotel", project: "Scenario E hotel lifts" };
const NORA = { name: "Nora Haddad", email: "nora.haddad@e2e.test", initial: "Client-initial-9", password: "Nora-own-password-9" };
const QUESTION = "On which floor does it happen?";
const ANSWER = "On the ground floor, every morning.";
const NOTE = "Check the service contract before scheduling.";
const REASON = "This elevator is still under the installer's warranty.";

let first = { url: "", id: "", reference: "" };
let second = { url: "", id: "", reference: "" };

const reasonBox = (scope: ReturnType<Page["getByRole"]>, label: string) => scope.getByRole("textbox", { name: new RegExp(`^${label}`) });

test.describe.configure({ mode: "serial" });

test("a client sends two requests", async ({ browser }) => {
  test.setTimeout(240_000);
  const admin = await asAdmin(browser);
  await createProject(admin, HOTEL.project, HOTEL.customer, 1);
  await addPortalUser(admin, HOTEL.customer, NORA);
  await (await addChief(admin, browser, OMAR)).close();

  const client = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await firstPortalSignIn(client, NORA);
  first = await sendRequest(client, "The doors close too fast.", "High");
  second = await sendRequest(client, "Please repaint the cabin.");
  expect(first.reference).not.toBe(second.reference);
});

test("the administrator asks a question, the client answers, the administrator approves", async ({ browser }) => {
  const admin = await asAdmin(browser);
  const client = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await signIn(client, NORA.email, NORA.password);
  await expect(client).toHaveURL(/\/portal$/);
  // Both keep the request open; neither reloads from here on.
  await client.goto(first.url);
  await expect(client.getByLabel("Live")).toBeVisible();
  await admin.goto(`/admin/maintenance/${first.id}`);
  await expect(admin.getByLabel("Live")).toBeVisible();
  await expect(admin.getByRole("region", { name: "What was asked" })).toContainText("The doors close too fast.");
  await expect(admin.getByRole("region", { name: "What was asked" })).toContainText(HOTEL.customer);

  // An internal note: the administrator sees it, the client never does.
  const note = await openDialog(admin, "Add a note");
  await reasonBox(note, "Note").fill(NOTE);
  await note.getByRole("button", { name: "Save note" }).click();
  await expect(admin.getByRole("region", { name: "Internal notes" })).toContainText(NOTE);

  // The question reaches the client's open page.
  const ask = await openDialog(admin, "Ask the client a question");
  await reasonBox(ask, "Question for the client").fill(QUESTION);
  await ask.getByRole("button", { name: "Send question" }).click();
  await expect(admin.getByRole("group", { name: "Request status" })).toContainText("Information requested");

  const next = client.getByRole("region", { name: "Next step" });
  await expect(next).toContainText(QUESTION, { timeout: 15_000 });
  await expect(client.getByRole("group", { name: "Request status" })).toContainText("More information needed");
  await expect(client.getByText(NOTE)).toHaveCount(0);

  // The answer reaches the administrator's open page and the request is back in review.
  await reasonBox(next, "Your answer").fill(ANSWER);
  await next.getByRole("button", { name: "Send answer" }).click();
  await expect(client.getByRole("group", { name: "Request status" })).toContainText("Pending review");
  await expect(admin.getByRole("region", { name: "Questions and answers" })).toContainText(ANSWER, { timeout: 15_000 });
  await expect(admin.getByRole("group", { name: "Request status" })).toContainText("Pending admin review");

  // Approval reaches the client's open page; still no appointment.
  await admin.getByRole("button", { name: "Approve request" }).click();
  await expect(admin.getByRole("group", { name: "Request status" })).toContainText("Approved");
  // The next step is now the appointment, no longer the decision.
  await expect(admin.getByRole("region", { name: "Next step" }).getByRole("button", { name: "Set the appointment" })).toBeVisible();
  await expect(admin.getByRole("button", { name: "Approve request" })).toHaveCount(0);
  await expect(client.getByRole("region", { name: "What happened" })).toContainText("Request approved", { timeout: 15_000 });
  await expect(client.getByRole("group", { name: "Request status" })).toContainText("Approved, awaiting appointment");
  await expect(client.getByText("Appointment confirmed")).toHaveCount(0);
  await expect(client.getByText(NOTE)).toHaveCount(0);
  await expect(client.getByRole("link", { name: /Notifications, [1-9]\d* unread/ })).toBeVisible();
});

test("the administrator confirms another date and assigns a chief, who finds the visit in their work", async ({ browser }) => {
  test.setTimeout(240_000);
  const admin = await asAdmin(browser);
  const chief = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await signIn(chief, OMAR.email, OMAR.password);
  await expect(chief).toHaveURL(/[/]field$/);
  const client = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await signIn(client, NORA.email, NORA.password);
  await expect(client).toHaveURL(/\/portal$/);
  await client.goto(first.url);
  await expect(client.getByLabel("Live")).toBeVisible();

  // The dashboard asks for the appointment; the client asked for day 7, the company confirms day 9.
  await admin.goto("/admin");
  await admin.getByRole("link", { name: new RegExp(`Set the appointment: ${first.reference}`) }).click();
  const asked = shownDay(day(7));
  const confirmed = shownDay(day(9));
  const dialog = await openDialog(admin, "Set the appointment");
  await setDate(admin, "Appointment date", "date", day(9));
  await dialog.getByRole("textbox", { name: /^Appointment time/ }).fill("10:00");
  await dialog.getByRole("combobox", { name: /^Carried out by/ }).click();
  await admin.getByRole("option", { name: new RegExp(OMAR.name) }).click();
  await dialog.getByRole("textbox", { name: /^Instructions for the visit/ }).fill(INSTRUCTIONS);
  await dialog.getByRole("button", { name: "Confirm appointment" }).click();

  // Both dates are shown, apart.
  const visit = admin.getByRole("region", { name: "Visit" });
  await expect(visit).toContainText(`${confirmed} at 10:00`);
  await expect(visit).toContainText(asked);
  await expect(visit).toContainText(OMAR.name);
  await expect(admin.getByRole("group", { name: "Request status" })).toContainText("Assigned");
  visitReference = ((await visit.getByRole("heading").first().innerText()).match(/INT-\d{4}-\d{4}/) ?? [""])[0];
  expect(visitReference).not.toBe("");

  // The client's open page shows the appointment and still the date they asked for; not who comes.
  await expect(client.getByText(`Appointment confirmed: ${confirmed} at 10:00`)).toBeVisible({ timeout: 15_000 });
  await expect(client.getByRole("group", { name: "Request status" })).toContainText("Appointment confirmed");
  await expect(client.getByRole("region", { name: "What was asked" })).toContainText(asked);
  await expect(client.getByText(OMAR.name)).toHaveCount(0);

  // The chief has a notification and the visit under "My interventions", with the confirmed date.
  await chief.goto("/field");
  await expect(chief.getByRole("link", { name: /Notifications, [1-9]\d* unread/ })).toBeVisible();
  const mine = chief.getByRole("list", { name: "My interventions" }).getByRole("listitem").filter({ hasText: visitReference });
  await expect(mine).toContainText(`${confirmed} at 10:00`);
  await mine.getByRole("link").first().click();
  await expect(chief.getByRole("heading", { level: 1, name: visitReference })).toBeVisible();
  await expect(chief.getByRole("region", { name: "What to do" })).toContainText(INSTRUCTIONS);
  await expect(chief.getByRole("region", { name: "What the client reported" })).toContainText("The doors close too fast.");
});

test("moving the appointment keeps the old date on record and tells the client", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto(`/admin/maintenance/${first.id}`);
  const dialog = await openDialog(admin, "Move the appointment");
  await setDate(admin, "New date", "date", day(11));
  await dialog.getByRole("textbox", { name: /^New time/ }).fill("14:30");
  await dialog.getByRole("button", { name: "Move appointment" }).click();
  await expect(dialog.getByRole("alert").filter({ hasText: "Say why the appointment changes" })).toBeVisible();
  await dialog.getByRole("textbox", { name: /^Reason, shown to the client/ }).fill(MOVE_REASON);
  await dialog.getByRole("button", { name: "Move appointment" }).click();

  const visit = admin.getByRole("region", { name: "Visit" });
  const history = visit.getByRole("list", { name: "Schedule history" });
  await expect(history).toContainText(`Moved from ${shownDay(day(9))} at 10:00 to ${shownDay(day(11))} at 14:30`);
  await expect(history).toContainText(MOVE_REASON);
  await expect(visit).toContainText(shownDay(day(7)));

  const client = await (await browser.newContext()).newPage();
  await signIn(client, NORA.email, NORA.password);
  await expect(client).toHaveURL(/\/portal$/);
  await client.goto(first.url);
  await expect(client.getByText(`Appointment confirmed: ${shownDay(day(11))} at 14:30`)).toBeVisible();
  await expect(client.getByRole("region", { name: "What happened" })).toContainText(MOVE_REASON);
  await expect(client.getByRole("region", { name: "What was asked" })).toContainText(shownDay(day(7)));
});

test("a rejection needs a reason, and the client reads it", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto(`/admin/maintenance/${second.id}`);

  const reject = await openDialog(admin, "Reject");
  await reject.getByRole("button", { name: "Reject request" }).click();
  await expect(reject.getByRole("alert").filter({ hasText: "Say why the request is rejected" })).toBeVisible();
  await reasonBox(reject, "Reason, shown to the client").fill(REASON);
  await reject.getByRole("button", { name: "Reject request" }).click();
  await expect(admin.getByRole("group", { name: "Request status" })).toContainText("Rejected");
  await expect(admin.getByText(REASON)).toBeVisible();

  const client = await (await browser.newContext()).newPage();
  await signIn(client, NORA.email, NORA.password);
  await expect(client).toHaveURL(/\/portal$/);
  await client.goto(second.url);
  await expect(client.getByRole("group", { name: "Request status" })).toContainText("Rejected");
  await expect(client.getByText(REASON)).toBeVisible();

  // The dashboard no longer asks for a decision on either request.
  await admin.goto("/admin");
  await expect(admin.getByRole("link", { name: new RegExp(`Review maintenance request: ${first.reference}`) })).toHaveCount(0);
  await expect(admin.getByRole("link", { name: new RegExp(`Review maintenance request: ${second.reference}`) })).toHaveCount(0);
});
