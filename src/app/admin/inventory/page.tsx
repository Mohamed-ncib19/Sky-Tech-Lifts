import { getTranslator, pageTitle } from "@/i18n/server";
import { requireArea } from "@/modules/identity/session";
import { listLocations, listMovements, listPurchases, listStock, listSuppliers } from "@/modules/inventory";
import { listProjectOptions } from "@/modules/projects";
import { ActionDialog } from "@/ui/action-dialog";
import { AdjustForm, IssueForm, ItemForm, LocationForm, PurchaseForm, SupplierForm, TransferForm } from "@/ui/business-forms";
import { DataTable, TableRegion } from "@/ui/data-table";
import { IconDisc } from "@/ui/dashboard-widgets";
import { HStack, Link, Text, VStack } from "@/ui/ds";
import { ConfirmAction } from "@/ui/fields";
import { formatDate, formatDateTime, formatMoney, formatQuantity } from "@/ui/format";
import { EmptyState } from "@/ui/kpi";
import { PageTabs } from "@/ui/page-tabs";
import { Page } from "@/ui/shell";
import { StatusBadge } from "@/ui/status-badge";
import { orNotFound } from "../form-helpers";
import {
  addLocationAction,
  adjustStockAction,
  archiveSupplierAction,
  issueStockAction,
  recordPurchaseAction,
  saveItemAction,
  saveSupplierAction,
  transferStockAction,
} from "./actions";

export const generateMetadata = pageTitle("pages.inventory.title");

const TABS = ["stock", "movements", "purchases", "suppliers"] as const;
const KINDS_EN: Record<string, string> = {
  purchase: "Purchase",
  allocation: "Issued to a project",
  intervention_use: "Used on a maintenance visit",
  adjustment: "Inventory count adjusted",
  transfer: "Moved between locations",
};
const KINDS_FR: Record<string, string> = {
  purchase: "Achat",
  allocation: "Affecté à un projet",
  intervention_use: "Utilisé en intervention",
  adjustment: "Ajustement d'inventaire",
  transfer: "Transfert entre emplacements",
};
const amount = formatQuantity;

// Stock, its movements, purchases and suppliers (Module F).
export default async function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  const [session, { locale, t }] = await Promise.all([requireArea("admin"), getTranslator()]);
  const { tab: requested } = await searchParams;
  const tab = TABS.find((key) => key === requested) ?? "stock";
  const [stock, locations, suppliers, projects] = await orNotFound(
    Promise.all([listStock(session.ctx), listLocations(session.ctx), listSuppliers(session.ctx), listProjectOptions(session.ctx)]),
  );
  const [movements, purchases] = await Promise.all([
    tab === "movements" ? listMovements(session.ctx) : [],
    tab === "purchases" ? listPurchases(session.ctx) : [],
  ]);
  const itemOptions = stock.map((item) => ({ value: item.id, label: `${item.name} (${item.sku})` }));
  const placeOptions = locations.map((location) => ({ value: location.id, label: location.name }));
  const supplierOptions = suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }));
  const projectOptions = projects.map((project) => ({ value: project.id, label: project.name }));
  const ready = stock.length > 0;
  const kinds = locale === "fr" ? KINDS_FR : KINDS_EN;

  return (
    <Page
      title={t("pages.inventory.title")}
      subtitle={t("pages.inventory.subtitle")}
      actions={
        ready ? (
          <HStack gap={2} wrap="wrap">
            <ActionDialog label={t("pages.inventory.takeOut")} title={t("pages.inventory.takeOut")} description={t("pages.inventory.takeOutDesc")}>
              <IssueForm action={issueStockAction} items={itemOptions} locations={placeOptions} projects={projectOptions} />
            </ActionDialog>
            {suppliers.length > 0 ? (
              <ActionDialog
                container="drawer"
                label={t("pages.inventory.receivePurchase")}
                variant="primary"
                title={t("pages.inventory.receivePurchase")}
                description={t("pages.inventory.receivePurchaseDesc")}>
                <PurchaseForm action={recordPurchaseAction} suppliers={supplierOptions} items={itemOptions} locations={placeOptions} />
              </ActionDialog>
            ) : null}
          </HStack>
        ) : null
      }>
      <PageTabs
        label={t("pages.inventory.title")}
        value={tab}
        tabs={[
          { value: "stock", label: t("pages.inventory.tabStock"), href: "/admin/inventory", count: stock.filter((item) => item.low).length },
          { value: "movements", label: t("pages.inventory.tabMovements"), href: "/admin/inventory?tab=movements" },
          { value: "purchases", label: t("pages.inventory.tabPurchases"), href: "/admin/inventory?tab=purchases" },
          { value: "suppliers", label: t("pages.inventory.tabSuppliers"), href: "/admin/inventory?tab=suppliers", count: suppliers.length },
        ]}
      />

      {tab === "stock" ? (
        <>
          <HStack gap={2} wrap="wrap">
            <ActionDialog container="drawer" label={t("pages.inventory.newItem")} icon="add">
              <ItemForm action={saveItemAction.bind(null, null)} suppliers={supplierOptions} />
            </ActionDialog>
            {ready ? (
              <>
                <ActionDialog label={t("pages.inventory.adjustCount")} description={t("pages.inventory.adjustCountDesc")}>
                  <AdjustForm action={adjustStockAction} items={itemOptions} locations={placeOptions} />
                </ActionDialog>
                {locations.length > 1 ? (
                  <ActionDialog label={t("pages.inventory.transferStock")} description={t("pages.inventory.transferStockDesc")}>
                    <TransferForm action={transferStockAction} items={itemOptions} locations={placeOptions} />
                  </ActionDialog>
                ) : null}
              </>
            ) : null}
            <ActionDialog label={t("pages.inventory.newLocation")} variant="ghost">
              <LocationForm action={addLocationAction} />
            </ActionDialog>
          </HStack>
          {stock.length === 0 ? (
            <EmptyState
              title={locale === "fr" ? "Aucun article en stock" : "No item yet"}
              description={
                locale === "fr"
                  ? "Ajoutez vos références puis réceptionnez un achat pour alimenter le stock."
                  : "Add the items you keep, then receive a purchase to put stock in."
              }
            />
          ) : (
            <TableRegion label={t("pages.inventory.tabStock")} count={stock.length}>
              <DataTable
                label={t("pages.inventory.tabStock")}
                columns={[
                  { key: "item", header: t("col.item"), grow: 2.2, minWidth: 200 },
                  { key: "onHand", header: t("col.onHand"), align: "end", minWidth: 110 },
                  { key: "places", header: t("col.where"), grow: 1.8, minWidth: 180 },
                  { key: "state", header: t("col.state"), minWidth: 110 },
                  { key: "edit", header: "", align: "end", minWidth: 90 },
                ]}
                rows={stock.map((item) => ({
                  id: item.id,
                  cells: {
                    item: (
                      <HStack gap={3} vAlign="center">
                        <IconDisc icon="inventory" color={item.low ? "red" : "teal"} size={36} solid shape="tile" />
                        <VStack gap={0}>
                          <Text>{item.name}</Text>
                          <Text type="supporting" color="secondary">
                            {[item.sku, item.category, item.supplierName].filter(Boolean).join(", ")}
                          </Text>
                        </VStack>
                      </HStack>
                    ),
                    onHand: `${amount(item.onHand)} ${item.unit}`,
                    places: (
                      <Text type="supporting" color="secondary">
                        {item.places.map((place) => `${place.name}: ${amount(place.quantity)}`).join(", ") || t("common.notSet")}
                      </Text>
                    ),
                    state: <StatusBadge status={item.low ? "stock.low" : "stock.ok"} />,
                    edit: (
                      <ActionDialog
                        container="drawer"
                        label={`${t("common.edit")} ${item.name}`}
                        shown={t("common.edit")}
                        title={`${t("common.edit")} ${item.name}`}
                        variant="ghost"
                        size="sm">
                        <ItemForm
                          action={saveItemAction.bind(null, item.id)}
                          item={{
                            sku: item.sku,
                            name: item.name,
                            unit: item.unit,
                            category: item.category,
                            minQuantity: item.minQuantity,
                            supplierId: item.supplierId,
                          }}
                          suppliers={supplierOptions}
                        />
                      </ActionDialog>
                    ),
                  },
                }))}
              />
            </TableRegion>
          )}
        </>
      ) : null}

      {tab === "movements" ? (
        movements.length === 0 ? (
          <EmptyState
            title={locale === "fr" ? "Aucun mouvement" : "No movement yet"}
            description={
              locale === "fr"
                ? "Chaque achat, sortie de stock et ajustement apparaît ici."
                : "Every purchase, every item taken out and every count shows here."
            }
          />
        ) : (
          <TableRegion label={t("pages.inventory.tabMovements")}>
            <DataTable
              label={t("pages.inventory.tabMovements")}
              columns={[
                { key: "when", header: t("col.when"), minWidth: 150 },
                { key: "item", header: t("col.item"), grow: 1.8, minWidth: 170 },
                { key: "change", header: t("col.change"), align: "end", minWidth: 100 },
                { key: "what", header: t("col.what"), grow: 2, minWidth: 200 },
                { key: "by", header: t("col.by"), minWidth: 130 },
              ]}
              rows={movements.map((move) => ({
                id: move.id,
                cells: {
                  when: formatDateTime(move.at, locale),
                  item: move.itemName,
                  change: `${move.quantity.startsWith("-") ? "" : "+"}${amount(move.quantity)} ${move.unit}`,
                  what: (
                    <VStack gap={0}>
                      <Text>
                        {kinds[move.kind] ?? move.kind}, {move.locationName}
                      </Text>
                      <Text type="supporting" color="secondary">
                        {[move.project?.name, move.elevator?.reference, move.interventionReference, move.purchaseReference, move.note]
                          .filter(Boolean)
                          .join(", ")}
                      </Text>
                    </VStack>
                  ),
                  by: move.actorName,
                },
              }))}
            />
          </TableRegion>
        )
      ) : null}

      {tab === "purchases" ? (
        purchases.length === 0 ? (
          <EmptyState
            title={locale === "fr" ? "Aucun achat" : "No purchase yet"}
            description={locale === "fr" ? "Réceptionnez un achat pour alimenter le stock." : "Receive a purchase to put stock in."}
          />
        ) : (
          <TableRegion label={t("pages.inventory.tabPurchases")}>
            <DataTable
              label={t("pages.inventory.tabPurchases")}
              columns={[
                { key: "reference", header: t("col.purchase"), minWidth: 130 },
                { key: "supplier", header: t("col.supplier"), grow: 2, minWidth: 180 },
                { key: "date", header: t("col.date"), minWidth: 120 },
                { key: "total", header: t("col.total"), align: "end", minWidth: 130 },
              ]}
              rows={purchases.map((purchase) => ({
                id: purchase.id,
                cells: {
                  reference: purchase.reference,
                  supplier: purchase.supplierName,
                  date: formatDate(purchase.date, locale),
                  total: formatMoney(purchase.total, "TND"),
                },
              }))}
            />
          </TableRegion>
        )
      ) : null}

      {tab === "suppliers" ? (
        <>
          <HStack>
            <ActionDialog container="drawer" label={t("pages.inventory.newSupplier")} icon="add" variant="primary">
              <SupplierForm action={saveSupplierAction.bind(null, null)} />
            </ActionDialog>
          </HStack>
          {suppliers.length === 0 ? (
            <EmptyState
              title={locale === "fr" ? "Aucun fournisseur" : "No supplier yet"}
              description={locale === "fr" ? "Ajoutez vos fournisseurs pour enregistrer des achats." : "Add the companies you buy from. A purchase needs one."}
            />
          ) : (
            <TableRegion label={t("pages.inventory.tabSuppliers")} count={suppliers.length}>
              <DataTable
                label={t("pages.inventory.tabSuppliers")}
                columns={[
                  { key: "name", header: t("col.supplier"), grow: 2, minWidth: 180 },
                  { key: "contact", header: t("col.contact"), grow: 2, minWidth: 200 },
                  { key: "actions", header: "", align: "end", minWidth: 190 },
                ]}
                rows={suppliers.map((supplier) => ({
                  id: supplier.id,
                  cells: {
                    name: supplier.name,
                    contact: (
                      <Text type="supporting" color="secondary">
                        {[supplier.contactName, supplier.phone, supplier.email].filter(Boolean).join(", ") || t("common.notRecorded")}
                      </Text>
                    ),
                    actions: (
                      <HStack gap={2} hAlign="end">
                        <ActionDialog
                          container="drawer"
                          label={`${t("common.edit")} ${supplier.name}`}
                          shown={t("common.edit")}
                          title={`${t("common.edit")} ${supplier.name}`}
                          variant="ghost"
                          size="sm">
                          <SupplierForm
                            action={saveSupplierAction.bind(null, supplier.id)}
                            supplier={{
                              name: supplier.name,
                              contactName: supplier.contactName,
                              phone: supplier.phone,
                              email: supplier.email,
                              address: supplier.address,
                              taxId: supplier.taxId,
                              notes: supplier.notes,
                            }}
                          />
                        </ActionDialog>
                        <ConfirmAction
                          action={archiveSupplierAction.bind(null, supplier.id)}
                          label={t("cust.archiveNamed", { name: supplier.name })}
                          shown={t("cust.archive")}
                          description={t("stock.archiveSupplierDesc")}
                          confirm={t("stock.archiveSupplier")}
                          variant="ghost"
                          size="sm"
                        />
                      </HStack>
                    ),
                  },
                }))}
              />
            </TableRegion>
          )}
        </>
      ) : null}
      {tab === "stock" && ready && suppliers.length === 0 ? (
        <Text color="secondary">
          {locale === "fr" ? "Pour réceptionner un achat, ajoutez d'abord un fournisseur : " : "To receive a purchase, first add a supplier: "}
          <Link href="/admin/inventory?tab=suppliers">{t("pages.inventory.tabSuppliers")}</Link>.
        </Text>
      ) : null}
    </Page>
  );
}
