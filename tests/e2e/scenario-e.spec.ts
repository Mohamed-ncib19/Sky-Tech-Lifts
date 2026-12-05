import { expect, test, type Page } from "@playwright/test";
import { addPortalUser, asAdmin, createProject, firstPortalSignIn, openDialog, sendRequest, signIn } from "./support";

// Scenario E (docs/TESTING_STRATEGY.md), first part: the administration
// decides on a request. Appointment and assignment are added to this file
// when they are built. Self-contained: it needs only the seeded owner.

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
  const admin = await asAdmin(browser);
  await createProject(admin, HOTEL.project, HOTEL.customer, 1);
  await addPortalUser(admin, HOTEL.customer, NORA);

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
  await expect(admin.getByRole("region", { name: "Next step" })).toHaveCount(0);
  await expect(client.getByRole("region", { name: "What happened" })).toContainText("Request approved", { timeout: 15_000 });
  await expect(client.getByRole("group", { name: "Request status" })).toContainText("Approved, awaiting appointment");
  await expect(client.getByText("Appointment confirmed")).toHaveCount(0);
  await expect(client.getByText(NOTE)).toHaveCount(0);
  await expect(client.getByRole("link", { name: /Notifications, [1-9]\d* unread/ })).toBeVisible();
});

test("a rejection needs a reason, and the client reads it", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto(`/admin/maintenance/${second.id}`);

  const reject = await openDialog(admin, "Reject");
  await reject.getByRole("button", { name: "Reject request" }).click();
  await expect(reject.getByRole("alert")).toContainText("Say why the request is rejected");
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
