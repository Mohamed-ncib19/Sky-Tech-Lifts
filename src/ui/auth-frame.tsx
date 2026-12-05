import type { ReactNode } from "react";
import { APP_NAME } from "./app-name";
import { Card, Heading, Text, VStack } from "./ds";

// Frame of the sign-in and password screens: one centred card, nothing else.
export function AuthFrame({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <VStack as="main" hAlign="center" vAlign="center" minHeight="100dvh" padding={4}>
      <Card width="100%" maxWidth={420} padding={6}>
        <VStack gap={5}>
          <VStack gap={1}>
            <Text type="label" color="accent">
              {APP_NAME}
            </Text>
            <Heading level={1}>{title}</Heading>
            {intro ? <Text color="secondary">{intro}</Text> : null}
          </VStack>
          {children}
        </VStack>
      </Card>
    </VStack>
  );
}
