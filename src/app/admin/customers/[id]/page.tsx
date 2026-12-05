import type { Metadata } from "next";
import { requireArea } from "@/server/auth/session";
import { can } from "@/server/policy/can";
import { getCustomer } from "@/server/services/customers";
import { DataTable } from "@/ui/data-table";
import { Button, Divider, Grid, Heading, Link, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { Panel } from "@/ui/kpi";
import { BuildingForm, CUSTOMER_TYPES } from "@/ui/record-forms";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../../form-helpers";
import { addBuildingAction } from "../actions";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  const session = await requireArea("admin");
  const { id } = await params;
  const customer = await orNotFound(getCustomer(session.ctx, id));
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
      </Grid>
    </Page>
  );
}
