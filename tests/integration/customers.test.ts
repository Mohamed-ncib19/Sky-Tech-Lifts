import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  addCustomerContact,
  archiveCustomer,
  createBuilding,
  createCustomer,
  getCustomer,
  listCustomers,
  listPortalBuildings,
  removeCustomerContact,
  updateCustomer,
  updateCustomerContact,
} from "@/modules/customers";
import { createClientUser, loadAccessContext, login } from "@/modules/identity";
import { createContract, endContract, submitMaintenanceRequest } from "@/modules/maintenance";
import { createProject } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// Customers after their creation (Module D, CUS-01): editing the details,
// the contact persons, and archiving a customer the company no longer works for.

beforeAll(seedAccessControl);
beforeEach(resetDb);

const day = (offset: number) => new Date(new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10));
const NOBODY = "00000000-0000-0000-0000-000000000000";

type Actor = Awaited<ReturnType<typeof actor>>;

const hotel = (admin: Actor) =>
  createCustomer(admin.ctx, { name: "Royal Palace Hotel", customerType: "hotel", city: "Tunis", phone: "+216 71 000 000", notes: "Pays on time." });

const auditOf = async (customerId: string) =>
  (await prisma.auditLog.findMany({ where: { entityType: "customer", entityId: customerId }, orderBy: { createdAt: "asc" } })).map((entry) => ({
    action: entry.action,
    actorId: entry.actorId,
    changes: entry.changes,
  }));

describe("editing a customer", () => {
  it("changes the details, empties a field that was cleared, and records what changed", async () => {
    const admin = await actor("admin");
    const customer = await hotel(admin);

    await updateCustomer(admin.ctx, customer.id, { name: "Royal Palace Hotel & Spa", customerType: "hotel", city: "Sousse", phone: "+216 71 000 000", notes: "" });

    const after = await getCustomer(admin.ctx, customer.id);
    expect(after).toMatchObject({ name: "Royal Palace Hotel & Spa", city: "Sousse", phone: "+216 71 000 000", notes: null, customerType: "hotel" });
    expect((await auditOf(customer.id)).at(-1)).toEqual({
      action: "customer.updated",
      actorId: admin.user.id,
      changes: {
        name: { from: "Royal Palace Hotel", to: "Royal Palace Hotel & Spa" },
        city: { from: "Tunis", to: "Sousse" },
        notes: { from: "Pays on time.", to: null },
      },
    });
  });

  it("records nothing when nothing changed", async () => {
    const admin = await actor("admin");
    const customer = await hotel(admin);
    await updateCustomer(admin.ctx, customer.id, { name: "Royal Palace Hotel", customerType: "hotel", city: "Tunis", phone: "+216 71 000 000", notes: "Pays on time." });
    expect((await auditOf(customer.id)).map((entry) => entry.action)).toEqual(["customer.created"]);
  });

  it("refuses an empty name, an unknown customer and a person who does not manage customers", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const customer = await hotel(admin);
    await expect(updateCustomer(admin.ctx, customer.id, { name: " " })).rejects.toMatchObject({ code: "invalid_input" });
    await expect(updateCustomer(admin.ctx, NOBODY, { name: "X" })).rejects.toBeInstanceOf(NotFoundError);
    await expect(updateCustomer(chief.ctx, customer.id, { name: "X" })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await getCustomer(admin.ctx, customer.id)).name).toBe("Royal Palace Hotel");
  });
});

describe("contact persons of a customer", () => {
  it("are added and listed with the main contact first", async () => {
    const admin = await actor("admin");
    const customer = await hotel(admin);
    await addCustomerContact(admin.ctx, { customerId: customer.id, fullName: "Zied Accountant", position: "Accounting", email: "zied@royal.example" });
    await addCustomerContact(admin.ctx, { customerId: customer.id, fullName: "Amel Manager", position: "General manager", phone: "+216 20 000 000", isPrimary: true });

    expect((await getCustomer(admin.ctx, customer.id)).contacts).toMatchObject([
      { fullName: "Amel Manager", position: "General manager", phone: "+216 20 000 000", email: null, isPrimary: true },
      { fullName: "Zied Accountant", position: "Accounting", phone: null, email: "zied@royal.example", isPrimary: false },
    ]);
    expect((await auditOf(customer.id)).map((entry) => entry.action)).toEqual(["customer.created", "customer.contact_added", "customer.contact_added"]);
  });

  it("have one main contact at a time: naming another replaces the first", async () => {
    const admin = await actor("admin");
    const customer = await hotel(admin);
    const amel = await addCustomerContact(admin.ctx, { customerId: customer.id, fullName: "Amel Manager", isPrimary: true });
    const zied = await addCustomerContact(admin.ctx, { customerId: customer.id, fullName: "Zied Accountant", isPrimary: true });
    expect((await getCustomer(admin.ctx, customer.id)).contacts.map((c) => [c.fullName, c.isPrimary])).toEqual([
      ["Zied Accountant", true],
      ["Amel Manager", false],
    ]);

    await updateCustomerContact(admin.ctx, amel.id, { fullName: "Amel Manager", isPrimary: true });
    expect((await getCustomer(admin.ctx, customer.id)).contacts.map((c) => [c.id, c.isPrimary])).toEqual([
      [amel.id, true],
      [zied.id, false],
    ]);
  });

  it("are corrected, and the change is recorded", async () => {
    const admin = await actor("admin");
    const customer = await hotel(admin);
    const contact = await addCustomerContact(admin.ctx, { customerId: customer.id, fullName: "Amel Manger", phone: "+216 20 000 000" });
    await updateCustomerContact(admin.ctx, contact.id, { fullName: "Amel Manager", position: "General manager" });

    expect((await getCustomer(admin.ctx, customer.id)).contacts).toMatchObject([{ id: contact.id, fullName: "Amel Manager", position: "General manager", phone: null }]);
    expect((await auditOf(customer.id)).at(-1)).toMatchObject({ action: "customer.contact_updated", actorId: admin.user.id });
  });

  it("are removed from the list and kept on record", async () => {
    const admin = await actor("admin");
    const customer = await hotel(admin);
    const contact = await addCustomerContact(admin.ctx, { customerId: customer.id, fullName: "Amel Manager", isPrimary: true });
    await removeCustomerContact(admin.ctx, contact.id);

    expect((await getCustomer(admin.ctx, customer.id)).contacts).toEqual([]);
    expect(await prisma.customerContact.findUniqueOrThrow({ where: { id: contact.id } })).toMatchObject({ fullName: "Amel Manager", isPrimary: false });
    expect((await auditOf(customer.id)).at(-1)).toMatchObject({ action: "customer.contact_removed" });
    await expect(removeCustomerContact(admin.ctx, contact.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(updateCustomerContact(admin.ctx, contact.id, { fullName: "Again" })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("need a name and a person who manages customers", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const customer = await hotel(admin);
    await expect(addCustomerContact(admin.ctx, { customerId: customer.id, fullName: "  " })).rejects.toMatchObject({ code: "invalid_input" });
    await expect(addCustomerContact(admin.ctx, { customerId: NOBODY, fullName: "Amel" })).rejects.toBeInstanceOf(NotFoundError);
    await expect(addCustomerContact(chief.ctx, { customerId: customer.id, fullName: "Amel" })).rejects.toBeInstanceOf(ForbiddenError);
    expect(await prisma.customerContact.count()).toBe(0);
  });

  it("cannot have two main contacts in the database", async () => {
    const admin = await actor("admin");
    const customer = await hotel(admin);
    await prisma.customerContact.create({ data: { customerId: customer.id, fullName: "One", isPrimary: true } });
    await expect(prisma.customerContact.create({ data: { customerId: customer.id, fullName: "Two", isPrimary: true } })).rejects.toThrow();
  });
});

describe("archiving a customer", () => {
  async function withPortalUser(admin: Actor) {
    const customer = await hotel(admin);
    const building = await createBuilding(admin.ctx, { customerId: customer.id, name: "Main tower" });
    const { user } = await createClientUser(admin.ctx, {
      customerId: customer.id,
      fullName: "Nora Client",
      email: "nora@royal.example",
      access: { kind: "password", password: "Client-initial-7" },
    });
    return { customer, building, clientId: user.id };
  }

  it("takes the customer out of the lists, keeps the record and closes its portal accounts", async () => {
    const admin = await actor("admin");
    const { customer, clientId } = await withPortalUser(admin);
    const other = await createCustomer(admin.ctx, { name: "Lac Residence" });
    expect(await loadAccessContext(prisma, clientId)).not.toBeNull();
    expect(await login({ identifier: "nora@royal.example", password: "Client-initial-7" })).toMatchObject({ ok: true });

    await archiveCustomer(admin.ctx, customer.id);

    expect((await listCustomers(admin.ctx)).map((c) => c.id)).toEqual([other.id]);
    await expect(getCustomer(admin.ctx, customer.id)).rejects.toBeInstanceOf(NotFoundError);
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } })).archivedAt).toBeInstanceOf(Date);
    expect((await auditOf(customer.id)).at(-1)).toMatchObject({ action: "customer.archived", actorId: admin.user.id });
    // The person of the customer can no longer use the portal.
    expect(await loadAccessContext(prisma, clientId)).toBeNull();
    expect(await login({ identifier: "nora@royal.example", password: "Client-initial-7" })).toEqual({ ok: false, reason: "invalid_credentials" });
    // Archived once.
    await expect(archiveCustomer(admin.ctx, customer.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("is refused while a project, a maintenance request or a contract is still open", async () => {
    const admin = await actor("admin");
    const { customer, building, clientId } = await withPortalUser(admin);
    await createProject(admin.ctx, { name: "Royal lifts", customerId: customer.id, buildingId: building.id, elevatorCount: 1 });
    await expect(archiveCustomer(admin.ctx, customer.id)).rejects.toMatchObject({
      code: "customer_in_use",
      message: "This customer still has 1 project that is not finished. Finish it first, then archive the customer.",
    });

    const client = (await loadAccessContext(prisma, clientId))!;
    const elevatorId = (await listPortalBuildings(client))[0].elevators[0].id;
    await submitMaintenanceRequest(client, { elevatorId, preferredDate: day(7), category: "door_problem", description: "The doors close too fast." });
    const contract = await createContract(admin.ctx, { customerId: customer.id, elevatorIds: [elevatorId], startDate: day(-1) });
    await expect(archiveCustomer(admin.ctx, customer.id)).rejects.toMatchObject({
      code: "customer_in_use",
      message:
        "This customer still has 1 project that is not finished, 1 open maintenance request and 1 running maintenance contract. Finish them first, then archive the customer.",
    });

    // A contract that was ended no longer counts.
    await endContract(admin.ctx, { contractId: contract.id, reason: "Sold." });
    await expect(archiveCustomer(admin.ctx, customer.id)).rejects.toMatchObject({
      message: "This customer still has 1 project that is not finished and 1 open maintenance request. Finish them first, then archive the customer.",
    });
    expect((await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } })).archivedAt).toBeNull();
    expect(await loadAccessContext(prisma, clientId)).not.toBeNull();
  });

  it("is refused to a person who does not manage customers", async () => {
    const admin = await actor("admin");
    const chief = await actor("project_chief");
    const customer = await hotel(admin);
    await expect(archiveCustomer(chief.ctx, customer.id)).rejects.toBeInstanceOf(ForbiddenError);
    expect((await listCustomers(admin.ctx)).length).toBe(1);
  });
});
