import type { Metadata } from "next";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { getCustomer } from "@/modules/customers";
import { listClientUsers } from "@/modules/identity";
import { ClientUserForm } from "@/ui/account-forms";
import { ActionDialog } from "@/ui/action-dialog";
import { DataTable } from "@/ui/data-table";
import { Button, Divider, Grid, Heading, Link, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { Panel } from "@/ui/kpi";
import { BuildingForm, CUSTOMER_TYPES } from "@/ui/record-forms";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../../form-helpers";
import { addBuildingAction, addClientUserAction } from "../actions";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const customer = await orNotFound(getCustomer(session.ctx, id));
  const managesClients = can(session.ctx, "account.manage_clients");
  const clientUsers = managesClients ? await listClientUsers(session.ctx, customer.id) : [];
  const details: [string, string | null][] = [
    ["Type", customer.customerType ? (CUSTOMER_TYPES[customer.customerType] ?? customer.customerType) : null],
    ["Phone", customer.phone],
    ["Email", customer.email],
    ["Address", customer.address],
    ["City", customer.city],
    ["Notes", customer.notes],
  ];

  return (
    <Page
      title={customer.name}
      crumbs={[{ label: "Clients & Buildings", href: "/admin/customers" }]}
      actions={
        can(session.ctx, "project.create") ? (
          <Button label="New project for this customer" href={`/admin/projects/new?customer=${customer.id}`} variant="primary" />
        ) : null
      }>
      <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={4} align="start">
        <VStack gap={4}>
          <Panel title="Details">
            <MetadataList>
              {details.map(([label, value]) => (
                <MetadataListItem key={label} label={label}>
                  {value ?? "—"}
                </MetadataListItem>
              ))}
            </MetadataList>
          </Panel>

          <Panel title="Projects">
            {customer.projects.length === 0 ? (
              <Text color="secondary">No projects for this customer yet.</Text>
            ) : (
              <DataTable
                label="Projects of this customer"
                density="compact"
                columns={[
                  { key: "project", header: "Project" },
                  { key: "reference", header: "Reference" },
                  { key: "status", header: "Status" },
                ]}
                rows={customer.projects.map((project) => ({
                  id: project.id,
                  cells: {
                    project: <Link href={`/admin/projects/${project.id}`}>{project.name}</Link>,
                    reference: project.reference,
                    status: <StatusBadge status={project.status} />,
                  },
                }))}
              />
            )}
          </Panel>
        </VStack>

        <VStack gap={4}>
        <Panel title="Buildings">
          {customer.buildings.length === 0 ? (
            <Text color="secondary">No buildings yet. Add the first one below.</Text>
          ) : (
            <DataTable
              label="Buildings of this customer"
              density="compact"
              columns={[
                { key: "building", header: "Building" },
                { key: "address", header: "Address" },
                { key: "contact", header: "On-site contact" },
              ]}
              rows={customer.buildings.map((building) => ({
                id: building.id,
                cells: {
                  building: <Text weight="semibold">{building.name}</Text>,
                  address: [building.address, building.city].filter(Boolean).join(", ") || "—",
                  contact: [building.contactName, building.contactPhone].filter(Boolean).join(", ") || "—",
                },
              }))}
            />
          )}
          <Divider />
          <Heading level={4} accessibilityLevel={3}>
            Add a building
          </Heading>
          <BuildingForm action={addBuildingAction.bind(null, customer.id)} />
        </Panel>

        {managesClients ? (
          <Panel
            title="Portal users"
            isRegion
            actions={
              <ActionDialog
                label="Add a portal user"
                title="Add a portal user"
                description={`A person of ${customer.name} who signs in to the client portal.`}
                variant="secondary"
                icon="add">
                <ClientUserForm
                  action={addClientUserAction.bind(null, customer.id)}
                  buildings={customer.buildings.map((building) => ({ id: building.id, name: building.name }))}
                />
              </ActionDialog>
            }>
            {clientUsers.length === 0 ? (
              <Text color="secondary">Nobody of this customer can sign in to the portal yet.</Text>
            ) : (
              <DataTable
                label="Portal users of this customer"
                density="compact"
                columns={[
                  { key: "person", header: "Person", grow: 2, minWidth: 160 },
                  { key: "buildings", header: "Buildings", minWidth: 120 },
                  { key: "status", header: "Account", minWidth: 100 },
                ]}
                rows={clientUsers.map((client) => ({
                  id: client.id,
                  cells: {
                    person: (
                      <VStack gap={0}>
                        <Text weight="semibold">{client.fullName}</Text>
                        <Text type="supporting" color="secondary">
                          {client.email}
                        </Text>
                      </VStack>
                    ),
                    buildings: client.buildings === "all" ? "All buildings" : client.buildings.join(", "),
                    status: <StatusBadge status={client.status} />,
                  },
                }))}
              />
            )}
          </Panel>
        ) : null}
        </VStack>
      </Grid>
    </Page>
  );
}
