import type { ReactNode } from "react";
import { APP_NAME } from "./app-name";
import { Card, Heading, HStack, Text, VStack } from "./ds";
import { PreferenceControls } from "./preference-controls";

// Frame of the sign-in and password screens: one centred card with language and theme toggles.
export function AuthFrame({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <VStack as="main" hAlign="center" vAlign="center" minHeight="100dvh" padding={4} gap={4}>
      <Card width="100%" maxWidth={440} padding={6} elevation="low">
        <VStack gap={5}>
          <HStack hAlign="between" vAlign="center" gap={2}>
            <Text type="label" color="accent" weight="semibold">
              {APP_NAME}
            </Text>
            <PreferenceControls compact />
          </HStack>
          <VStack gap={1}>
            <Heading level={1}>{title}</Heading>
            {intro ? <Text color="secondary">{intro}</Text> : null}
          </VStack>
          {children}
        </VStack>
      </Card>
    </VStack>
  );
}
