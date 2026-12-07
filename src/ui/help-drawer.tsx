"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Card } from "@astryxdesign/core/Card";
import { DialogHeader } from "@astryxdesign/core/Dialog";
import { Divider } from "@astryxdesign/core/Divider";
import { Drawer } from "@astryxdesign/core/Drawer";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { VStack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import type { Area } from "@/domain/areas";
import { usePreferences } from "@/i18n/client";
import { ICONS } from "./icons";

export function WorkflowGuideButton({ area }: { area: Area }) {
  const [isOpen, setOpen] = useState(false);
  const { t } = usePreferences();

  const areaTitle = t(`guide.${area}.title` as const);
  const steps =
    area === "admin"
      ? [t("guide.admin.step1"), t("guide.admin.step2"), t("guide.admin.step3"), t("guide.admin.step4")]
      : area === "field"
        ? [t("guide.field.step1"), t("guide.field.step2"), t("guide.field.step3")]
        : [t("guide.portal.step1"), t("guide.portal.step2"), t("guide.portal.step3")];

  return (
    <>
      <IconButton
        label={t("topbar.help")}
        tooltip={t("topbar.helpTooltip")}
        variant="ghost"
        size="sm"
        icon={<Icon icon={ICONS.help} />}
        onClick={() => setOpen(true)}
      />
      <Drawer isOpen={isOpen} onOpenChange={setOpen} label={t("guide.title")} width={480} padding={0}>
        <Layout
          height="auto"
          header={<DialogHeader title={t("guide.title")} subtitle={t("guide.subtitle")} onOpenChange={setOpen} />}
          content={
            <LayoutContent>
              <VStack gap={5}>
                <Card variant="muted" padding={4}>
                  <VStack gap={3}>
                    <Heading level={4} accessibilityLevel={2}>
                      {areaTitle}
                    </Heading>
                    {steps.map((step) => (
                      <Text key={step}>{step}</Text>
                    ))}
                  </VStack>
                </Card>

                <Divider />

                <VStack gap={3}>
                  <Heading level={4} accessibilityLevel={2}>
                    {t("guide.shortcutsTitle")}
                  </Heading>
                  {area === "admin" ? <Banner status="info" title={t("guide.shortcutSearch")} /> : null}
                  <Banner status="warning" title={t("guide.shortcutAmber")} />
                </VStack>
              </VStack>
            </LayoutContent>
          }
        />
      </Drawer>
    </>
  );
}
