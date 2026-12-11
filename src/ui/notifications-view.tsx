import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Area } from "@/domain/areas";
import { getTranslator } from "@/i18n/server";
import { getEmailPreference, getWhatsappPreference, setEmailNotifications, setWhatsappNotifications } from "@/modules/identity";
import { requireArea } from "@/modules/identity/session";
import { emailDeliveryOn, listNotifications, markAllNotificationsRead, markNotificationRead, whatsappDeliveryOn } from "@/modules/notifications";
import { EmailPreferenceForm, WhatsappPreferenceForm } from "./email-preference-form";
import type { FormState } from "./form-state";
import { DataTable, TableRegion } from "./data-table";
import { Button, Text, VStack } from "./ds";
import { formatDateTime } from "./format";
import { EmptyState, Panel } from "./kpi";
import { Page } from "./shell";
import { StatusBadge } from "./status-badge";

// The notification list of the signed-in user, shared by the three areas.
export async function NotificationsView({ area }: { area: Area }) {
  const [session, { locale, t }] = await Promise.all([requireArea(area), getTranslator()]);
  const notifications = await listNotifications(session.ctx);
  const unread = notifications.filter((n) => !n.readAt).length;
  // Offered only when the server can send email.
  const emailPreference = emailDeliveryOn() ? await getEmailPreference(session.ctx) : null;
  // Offered only when the server can send WhatsApp messages.
  const whatsappPreference = whatsappDeliveryOn() ? await getWhatsappPreference(session.ctx) : null;

  async function open(id: string) {
    "use server";
    const current = await requireArea(area);
    const { linkPath } = await markNotificationRead(current.ctx, id);
    redirect(linkPath);
  }

  async function saveEmail(_previous: FormState, formData: FormData): Promise<FormState> {
    "use server";
    const current = await requireArea(area);
    await setEmailNotifications(current.ctx, formData.get("email") === "on");
    revalidatePath(`/${area}/notifications`);
    return { ok: (await getTranslator()).t("ui.saved") };
  }

  async function saveWhatsapp(_previous: FormState, formData: FormData): Promise<FormState> {
    "use server";
    const current = await requireArea(area);
    await setWhatsappNotifications(current.ctx, formData.get("whatsapp") === "on");
    revalidatePath(`/${area}/notifications`);
    return { ok: (await getTranslator()).t("ui.saved") };
  }

  async function markAll() {
    "use server";
    const current = await requireArea(area);
    await markAllNotificationsRead(current.ctx);
    redirect(`/${area}/notifications`);
  }

  return (
    <Page
      title={t("pages.notifications.title")}
      actions={
        unread > 0 ? (
          <form action={markAll}>
            <Button type="submit" label={t("pages.notifications.markAll")} />
          </form>
        ) : null
      }>
      {notifications.length === 0 ? (
        <EmptyState title={t("pages.notifications.emptyTitle")} description={t("pages.notifications.emptyDesc")} />
      ) : (
        <TableRegion label={t("pages.notifications.title")}>
          <DataTable
            label={t("pages.notifications.title")}
            columns={[
              { key: "what", header: t("col.notification") },
              { key: "when", header: t("col.receivedAt") },
              { key: "state", header: t("col.state") },
              { key: "open", header: t("col.open"), align: "end" },
            ]}
            rows={notifications.map((n) => ({
              id: n.id,
              cells: {
                what: (
                  <VStack gap={0}>
                    <Text weight={n.readAt ? "normal" : "semibold"}>{n.title}</Text>
                    {n.body ? (
                      <Text type="supporting" color="secondary" className="whitespace-pre-line">
                        {n.body}
                      </Text>
                    ) : null}
                  </VStack>
                ),
                when: formatDateTime(n.createdAt, locale),
                state: n.readAt ? t("pages.notifications.read") : <StatusBadge status="unread" />,
                open: (
                  <form action={open.bind(null, n.id)}>
                    <Button type="submit" size="sm" label={`${t("common.open")}: ${n.title}`}>
                      {t("common.open")}
                    </Button>
                  </form>
                ),
              },
            }))}
          />
        </TableRegion>
      )}
      {emailPreference ? (
        <Panel title={t("pages.notifications.email")} isRegion>
          <EmailPreferenceForm action={saveEmail} on={emailPreference.on} address={emailPreference.email} />
        </Panel>
      ) : null}
      {whatsappPreference ? (
        <Panel title={t("notif.whatsappTitle")} isRegion>
          <WhatsappPreferenceForm action={saveWhatsapp} on={whatsappPreference.on} phone={whatsappPreference.phone} />
        </Panel>
      ) : null}
    </Page>
  );
}
