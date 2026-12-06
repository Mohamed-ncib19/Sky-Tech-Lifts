import { expect, test } from "@playwright/test";
import { asAdmin, createProject, openDialog } from "./support";

// A customer after its creation (Module D): the administrator corrects the
// details, keeps the contact persons, and archives a customer the company no
// longer works for. Self-contained: it needs only the seeded owner.

const QUIET = "Customer Spec Residence";
const BUSY = { customer: "Customer Spec Busy Hotel", project: "Customer spec busy lift" };

let quietUrl = "";

test.describe.configure({ mode: "serial" });

test("the administrator corrects the details of a customer", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto("/admin/customers/new");
  await admin.getByRole("textbox", { name: /^Customer name/ }).fill(QUIET);
  await admin.getByRole("textbox", { name: /^City/ }).fill("Tunis");
  await admin.getByRole("button", { name: "Create customer" }).click();
  await expect(admin).toHaveURL(/\/admin\/customers\/[0-9a-f-]{36}$/);
  quietUrl = admin.url();

  const dialog = await openDialog(admin, "Edit details");
  await expect(dialog.getByRole("textbox", { name: /^Customer name/ })).toHaveValue(QUIET);
  await dialog.getByRole("textbox", { name: /^City/ }).fill("Sousse");
  await dialog.getByRole("textbox", { name: /^Phone/ }).fill("+216 73 000 000");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);

  const details = admin.getByRole("region", { name: "Details" });
  await expect(details).toContainText("Sousse");
  await expect(details).toContainText("+216 73 000 000");
  await expect(details).not.toContainText("Tunis");
});

test("contact persons are added, corrected and removed; one is the main contact", async ({ browser }) => {
  const admin = await asAdmin(browser);
  await admin.goto(quietUrl);
  const contacts = admin.getByRole("region", { name: "Contact persons" });
  await expect(contacts).toContainText("Nobody yet");

  let dialog = await openDialog(admin, "Add a contact");
  await dialog.getByRole("button", { name: "Add contact" }).click();
  await expect(dialog.getByRole("alert").first()).toBeVisible();
  await dialog.getByRole("textbox", { name: /^Full name/ }).fill("Amel Manager");
  await dialog.getByRole("textbox", { name: /^Role/ }).fill("General manager");
  await dialog.getByRole("checkbox", { name: /^Main contact/ }).check();
  await dialog.getByRole("button", { name: "Add contact" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);

  dialog = await openDialog(admin, "Add a contact");
  await dialog.getByRole("textbox", { name: /^Full name/ }).fill("Zied Acountant");
  await dialog.getByRole("textbox", { name: /^Email/ }).fill("zied@spec.example");
  await dialog.getByRole("button", { name: "Add contact" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);

  const rows = contacts.getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("Amel Manager");
  await expect(rows.nth(0)).toContainText("Main contact");
  await expect(rows.nth(0)).toContainText("General manager");
  await expect(rows.nth(1)).toContainText("zied@spec.example");

  // Correct the name and make this person the main contact: the mark moves.
  dialog = await openDialog(admin, "Edit Zied Acountant");
  await dialog.getByRole("textbox", { name: /^Full name/ }).fill("Zied Accountant");
  await dialog.getByRole("checkbox", { name: /^Main contact/ }).check();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);
  await expect(rows.nth(0)).toContainText("Zied Accountant");
  await expect(rows.nth(0)).toContainText("Main contact");
  await expect(rows.nth(1)).toContainText("Amel Manager");
  await expect(rows.nth(1)).not.toContainText("Main contact");

  dialog = await openDialog(admin, "Remove Amel Manager");
  await dialog.getByRole("button", { name: "Remove from the list" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);
  await expect(rows).toHaveCount(1);
  await expect(contacts).not.toContainText("Amel Manager");
});

test("a customer with an open project cannot be archived; one with nothing open leaves the list", async ({ browser }) => {
  test.setTimeout(240_000);
  const admin = await asAdmin(browser);
  await createProject(admin, BUSY.project, BUSY.customer, 1);
  await admin.goto("/admin/customers");
  await admin.getByRole("link", { name: BUSY.customer }).click();
  let dialog = await openDialog(admin, "Archive customer");
  await dialog.getByRole("button", { name: "Archive this customer" }).click();
  await expect(dialog.getByRole("alert").filter({ hasText: "still has 1 project that is not finished" })).toBeVisible();

  await admin.goto(quietUrl);
  dialog = await openDialog(admin, "Archive customer");
  await dialog.getByRole("button", { name: "Archive this customer" }).click();
  await expect(admin).toHaveURL(/\/admin\/customers$/);
  await expect(admin.getByRole("link", { name: BUSY.customer })).toBeVisible();
  await expect(admin.getByRole("link", { name: QUIET })).toHaveCount(0);

  // The archived customer's page is gone; the record itself is kept in the database (service test).
  const response = await admin.goto(quietUrl);
  expect(response?.status()).toBe(404);
});
