import { labelFor } from "@/i18n/dictionaries";
import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { can } from "@/server/policy/can";
import { getCustomer } from "@/modules/customers";
import { listClientUsers } from "@/modules/identity";
import { ClientUserForm } from "@/ui/account-forms";
import { ActionDialog } from "@/ui/action-dialog";
import { DataTable } from "@/ui/data-table";
import { Button, Grid, HStack, Link, MetadataList, MetadataListItem, Text, VStack } from "@/ui/ds";
import { ConfirmAction } from "@/ui/fields";
import { Panel } from "@/ui/kpi";
import { BuildingForm, ContactForm, CustomerForm } from "@/ui/record-forms";
import { RecordRows } from "@/ui/work-lists";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../../form-helpers";
import {
  addBuildingAction,
  addClientUserAction,
  addContactAction,
  archiveCustomerAction,
  removeContactAction,
  updateContactAction,
  updateCustomerAction,
} from "../actions";

export const generateMetadata = pageTitle("meta.customer");

// One customer: who they are and who to call on the left; where their
// elevators are and who may use the portal on the right. Changes open in
// dialogs beside the list they change, and only for those allowed to make them.
export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const { id } = await params;
  const customer = await orNotFound(getCustomer(session.ctx, id));
  const manages = can(session.ctx, "customer.manage");
  const managesClients = can(session.ctx, "account.manage_clients");
  const clientUsers = managesClients ? await listClientUsers(session.ctx, customer.id) : [];
  const type = customer.customerType ? labelFor("customerType", customer.customerType, locale) : null;
  const details: [string, string | null][] = [
    [t("rec.type"), type],
    [t("form.phone"), customer.phone],
    [t("form.email"), customer.email],
    [t("form.address"), customer.address],
    [t("col.city"), customer.city],
    [t("rec.taxId"), customer.taxId],
    [t("common.notes"), customer.notes],
  ];

  return (
    <Page
      title={customer.name}
      crumbs={[{ label: t("pages.customers.title"), href: "/admin/customers" }]}
      meta={type || customer.city ? <Text color="secondary">{[type, customer.city].filter(Boolean).join(" · ")}</Text> : undefined}
      actions={
        <HStack gap={2} wrap="wrap">
          {can(session.ctx, "finance.view") ? (
            <Button label={t("cust.statement")} href={`/admin/customers/${customer.id}/statement?download`} variant="secondary" />
          ) : null}
          {manages ? (
            <ConfirmAction
              action={archiveCustomerAction.bind(null, customer.id)}
              label={t("cust.archiveNamed", { name: customer.name })}
              shown={t("cust.archive")}
              description={t("cust.archiveDesc")}
              confirm={t("cust.archiveConfirm")}
              variant="ghost"
            />
          ) : null}
          {can(session.ctx, "project.create") ? (
            <Button label={t("cust.newProject")} href={`/admin/projects/new?customer=${customer.id}`} variant="primary" />
          ) : null}
        </HStack>
      }>
      <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={5} align="start">
        <VStack gap={5}>
          <Panel
            title={t("common.details")}
            isRegion
            actions={
              manages ? (
                <ActionDialog
                  container="drawer"
                  label={t("cust.editDetails")}
                  title={t("cust.editTitle", { name: customer.name })}
                  variant="secondary"
                  width={640}>
                  <CustomerForm action={updateCustomerAction.bind(null, customer.id)} customer={customer} />
                </ActionDialog>
              ) : null
            }>
            <MetadataList>
              {details.map(([label, value]) => (
                <MetadataListItem key={label} label={label}>
                  {value ?? "—"}
                </MetadataListItem>
              ))}
            </MetadataList>
          </Panel>

          <Panel
            title={t("cust.contacts")}
            isRegion
            actions={
              manages ? (
                <ActionDialog
                  label={t("cust.addContact")}
                  title={t("cust.addContactTitle")}
                  description={t("cust.addContactDesc", { name: customer.name })}
                  variant="secondary"
                  icon="add">
                  <ContactForm action={addContactAction.bind(null, customer.id)} />
                </ActionDialog>
              ) : null
            }>
            {customer.contacts.length === 0 ? (
              <Text color="secondary">{t("cust.contactsEmpty")}</Text>
            ) : (
              <RecordRows
                label={t("cust.contacts")}
                rows={customer.contacts.map((contact) => ({
                  id: contact.id,
                  title: (
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <Text weight="semibold">{contact.fullName}</Text>
                      {contact.isPrimary ? <StatusBadge status="contact.main" /> : null}
                    </HStack>
                  ),
                  detail: (
                    <Text type="supporting" color="secondary">
                      {[contact.position, contact.phone, contact.email].filter(Boolean).join(", ") || t("cust.contactNothing")}
                    </Text>
                  ),
                  end: manages ? (
                    <HStack gap={1}>
                      <ActionDialog label={t("cust.editNamed", { name: contact.fullName })} shown={t("ui.edit")} variant="ghost" size="sm">
                        <ContactForm action={updateContactAction.bind(null, customer.id, contact.id)} contact={contact} />
                      </ActionDialog>
                      <ConfirmAction
                        action={removeContactAction.bind(null, customer.id, contact.id)}
                        label={t("fv.remove", { name: contact.fullName })}
                        shown={t("ui.remove")}
                        description={t("cust.removeContactDesc")}
                        confirm={t("cust.removeContactConfirm")}
                        variant="ghost"
                        size="sm"
                      />
                    </HStack>
                  ) : undefined,
                }))}
              />
            )}
          </Panel>

          <Panel title={t("nav.projects")} isRegion flush={customer.projects.length > 0}>
            {customer.projects.length === 0 ? (
              <Text color="secondary">{t("cust.projectsEmpty")}</Text>
            ) : (
              <DataTable
                label={t("cust.projectsLabel")}
                density="compact"
                columns={[
                  { key: "project", header: t("col.project") },
                  { key: "reference", header: t("form.reference") },
                  { key: "status", header: t("col.status") },
                ]}
                rows={customer.projects.map((project) => ({
                  id: project.id,
                  cells: {
                    project: <Link href={`/admin/projects/${project.id}`}>{project.name}</Link>,
                    reference: <Text className="font-condensed tabular-nums">{project.reference}</Text>,
                    status: <StatusBadge status={project.status} />,
                  },
                }))}
              />
            )}
          </Panel>
        </VStack>

        <VStack gap={5}>
          <Panel
            title={t("col.buildings")}
            isRegion
            flush={customer.buildings.length > 0}
            actions={
              manages ? (
                <ActionDialog label={t("cust.addBuilding")} title={t("cust.addBuilding")} description={t("cust.addBuildingDesc")} variant="secondary" icon="add">
                  <BuildingForm action={addBuildingAction.bind(null, customer.id)} />
                </ActionDialog>
              ) : null
            }>
            {customer.buildings.length === 0 ? (
              <Text color="secondary">{manages ? t("cust.buildingsEmptyManage") : t("cust.buildingsEmpty")}</Text>
            ) : (
              <DataTable
                label={t("cust.buildingsLabel")}
                density="compact"
                columns={[
                  { key: "building", header: t("rec.building") },
                  { key: "address", header: t("form.address") },
                  { key: "contact", header: t("rec.siteContact") },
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
          </Panel>

          {managesClients ? (
            <Panel
              title={t("cust.portalUsers")}
              isRegion
              flush={clientUsers.length > 0}
              actions={
                <ActionDialog
                  label={t("cust.addPortalUser")}
                  title={t("cust.addPortalUser")}
                  description={t("cust.addPortalUserDesc", { name: customer.name })}
                  variant="secondary"
                  icon="add">
                  <ClientUserForm
                    action={addClientUserAction.bind(null, customer.id)}
                    buildings={customer.buildings.map((building) => ({ id: building.id, name: building.name }))}
                  />
                </ActionDialog>
              }>
              {clientUsers.length === 0 ? (
                <Text color="secondary">{t("cust.portalUsersEmpty")}</Text>
              ) : (
                <DataTable
                  label={t("cust.portalUsersLabel")}
                  density="compact"
                  columns={[
                    { key: "person", header: t("tf.person"), grow: 2, minWidth: 160 },
                    { key: "buildings", header: t("col.buildings"), minWidth: 120 },
                    { key: "status", header: t("cust.account"), minWidth: 100 },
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
                      buildings: client.buildings === "all" ? t("cust.allBuildings") : client.buildings.join(", "),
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
