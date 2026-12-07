import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createBuilding, createCustomer } from "@/modules/customers";
import { addDocument, listDocuments, removeDocument } from "@/modules/documents";
import { assignToProject, createProject } from "@/modules/projects";
import { prisma } from "@/server/db";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { resetDb, seedAccessControl } from "../helpers/db";
import { actor } from "../helpers/factories";

// Documents filed under a project or an elevator (P3-008, Module I). Access
// follows the linked record; filing needs document.upload.

beforeAll(seedAccessControl);
beforeEach(resetDb);

async function world() {
  const admin = await actor("admin");
  const customer = await createCustomer(admin.ctx, { name: "Document Hotel" });
  const building = await createBuilding(admin.ctx, { customerId: customer.id, name: "Main tower" });
  const project = await createProject(admin.ctx, {
    name: "Document lifts",
    customerId: customer.id,
    buildingId: building.id,
    elevatorCount: 1,
  });
  const [elevator] = await prisma.elevator.findMany({ where: { projectId: project.id }, orderBy: { reference: "asc" } });
  return { admin, project, elevator };
}

const file = { name: "plan.pdf", bytes: Buffer.from("%PDF-1.4 stub") };

describe("addDocument", () => {
  it("files under a project and under an elevator", async () => {
    const { admin, project, elevator } = await world();
    const underProject = await addDocument(admin.ctx, {
      projectId: project.id,
      title: "Contract",
      category: "contract",
      file,
    });
    const underElevator = await addDocument(admin.ctx, {
      elevatorId: elevator.id,
      title: "Certificate",
      category: "certificate",
      file,
    });
    expect(underProject.title).toBe("Contract");
    expect(underElevator.title).toBe("Certificate");

    const audit = await prisma.auditLog.findFirst({
      where: { entityType: "document", entityId: underProject.id, action: "document.added" },
      orderBy: { createdAt: "desc" },
    });
    expect(audit).not.toBeNull();
  });

  it("refuses a project or an elevator the viewer cannot see", async () => {
    const { project, elevator } = await world();
    // A technician has no document.upload permission at all.
    const technician = await actor("technician");
    await expect(
      addDocument(technician.ctx, { projectId: project.id, title: "x", category: "other", file }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    // A project chief may file documents but cannot see another project's.
    const chief = await actor("project_chief");
    await expect(
      addDocument(chief.ctx, { projectId: project.id, title: "x", category: "other", file }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      addDocument(chief.ctx, { elevatorId: elevator.id, title: "x", category: "other", file }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("refuses filing under both or neither", async () => {
    const { admin } = await world();
    await expect(
      addDocument(admin.ctx, { projectId: "00000000-0000-0000-0000-000000000000", elevatorId: "00000000-0000-0000-0000-000000000001", title: "x", category: "other", file }),
    ).rejects.toBeInstanceOf(Error);
    await expect(
      addDocument(admin.ctx, { title: "x", category: "other", file }),
    ).rejects.toBeInstanceOf(Error);
  });
});

describe("listDocuments", () => {
  it("lists documents of a project, and of an elevator separately", async () => {
    const { admin, project, elevator } = await world();
    await addDocument(admin.ctx, { projectId: project.id, title: "Project doc", category: "contract", file });
    await addDocument(admin.ctx, { elevatorId: elevator.id, title: "Elevator doc", category: "certificate", file });

    const projectDocs = await listDocuments(admin.ctx, { projectId: project.id });
    expect(projectDocs.map((d) => d.title)).toEqual(["Project doc"]);

    const elevatorDocs = await listDocuments(admin.ctx, { elevatorId: elevator.id });
    expect(elevatorDocs.map((d) => d.title)).toEqual(["Elevator doc"]);
  });
});

describe("removeDocument", () => {
  it("hides the document and records the removal", async () => {
    const { admin, project } = await world();
    const doc = await addDocument(admin.ctx, { projectId: project.id, title: "To remove", category: "report", file });
    await removeDocument(admin.ctx, doc.id);
    const remaining = await listDocuments(admin.ctx, { projectId: project.id });
    expect(remaining.map((d) => d.id)).not.toContain(doc.id);

    const audit = await prisma.auditLog.findFirst({
      where: { entityType: "document", entityId: doc.id, action: "document.removed" },
      orderBy: { createdAt: "desc" },
    });
    expect(audit).not.toBeNull();
  });

  it("refuses removal by someone who did not file it and may not create projects", async () => {
    const { admin, project } = await world();
    const doc = await addDocument(admin.ctx, { projectId: project.id, title: "x", category: "other", file });
    // A project chief of this project can see the document but did not file it
    // and may not create projects: removal is refused.
    const chief = await actor("project_chief");
    await assignToProject(admin.ctx, { projectId: project.id, userId: chief.user.id, role: "chief" });
    await expect(removeDocument(chief.ctx, doc.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
