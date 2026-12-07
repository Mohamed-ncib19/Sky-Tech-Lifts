import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireArea } from "@/modules/identity/session";
import { prisma } from "@/server/db";
import { Page } from "@/ui/shell";
import { Panel } from "@/ui/kpi";
import { Button, HStack, Text, VStack } from "@/ui/ds";
import { TextField } from "@/ui/fields";

export const metadata: Metadata = { title: "Email sender" };

async function saveConfig(formData: FormData) {
  "use server";
  await requireArea("admin");
  const data = {
    smtpHost: String(formData.get("smtpHost") ?? ""),
    smtpPort: Number(formData.get("smtpPort") ?? 587),
    smtpUser: String(formData.get("smtpUser") ?? "") || null,
    smtpPass: String(formData.get("smtpPass") ?? "") || null,
    mailFrom: String(formData.get("mailFrom") ?? ""),
  };
  const existing = await prisma.emailConfig.findFirst();
  if (existing) {
    await prisma.emailConfig.update({ where: { id: existing.id }, data });
  } else {
    await prisma.emailConfig.create({ data });
  }
  revalidatePath("/admin/settings/email-sender");
  redirect("/admin/settings/email-sender");
}

export default async function EmailSenderSettingsPage() {
  await requireArea("admin");
  const config = await prisma.emailConfig.findFirst();
  return (
    <Page title="Email sender" subtitle="SMTP configuration used for outgoing mail." crumbs={[{ label: "Settings", href: "/admin/settings" }]}>
      <HStack gap={2} vAlign="center">
        <Button label="Back" href="/admin/settings" variant="ghost" />
      </HStack>
      <Panel title="Configuration" isRegion>
        <form action={saveConfig}>
          <VStack gap={3}>
            <TextField name="smtpHost" label="SMTP host" defaultValue={config?.smtpHost ?? ""} />
            <TextField name="smtpPort" label="SMTP port" defaultValue={String(config?.smtpPort ?? 587)} />
            <TextField name="smtpUser" label="SMTP user (optional)" defaultValue={config?.smtpUser ?? ""} />
            <TextField name="smtpPass" label="SMTP password (optional)" type="password" defaultValue={config?.smtpPass ?? ""} />
            <TextField name="mailFrom" label="From address" defaultValue={config?.mailFrom ?? ""} />
            <Button type="submit" label="Save" variant="primary" />
          </VStack>
        </form>
      </Panel>
      <Panel title="How to set up" isRegion>
        <Text type="supporting" color="secondary">
          Enter your SMTP server details. For Gmail use smtp.gmail.com port 587 with an app password. For SendGrid use smtp.sendgrid.net port 587 with API key as password. Save and test by sending a notification.
        </Text>
      </Panel>
    </Page>
  );
}
