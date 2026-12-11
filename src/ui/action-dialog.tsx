"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Drawer, DrawerHeader } from "@astryxdesign/core/Drawer";
import { Icon } from "@astryxdesign/core/Icon";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { VStack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { useToast } from "@astryxdesign/core/Toast";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { ICONS, type IconKey } from "./icons";

// A form inside an ActionDialog reports its success here: the dialog closes
// and the confirmation shows as a short message over the page.
const FormDoneContext = createContext<((message: string) => void) | null>(null);
export const useFormDone = () => useContext(FormDoneContext);
// Closes the dialog without saving: the Cancel button of the form's footer.
const FormCloseContext = createContext<(() => void) | null>(null);
export const useFormClose = () => useContext(FormCloseContext);

const PHONE = "(max-width: 767px)";

// A button that opens one form. Pages stay short: the form appears only when
// the person wants it, in a dialog on wide screens and in a sheet rising from
// the bottom on a phone. It closes by itself once the form is saved.
// A long form (six fields or more, or lines to add) opens in a drawer from the
// side instead, so the page it belongs to stays in view (docs/DESIGN_SYSTEM.md §6 D).
export function ActionDialog({
  label,
  shown,
  title,
  description,
  variant = "secondary",
  size = "md",
  icon,
  width = 520,
  container = "dialog",
  children,
}: {
  // The button's text.
  label: string;
  // A shorter text to show when the label names the record ("Edit Amel" shown as "Edit").
  shown?: string;
  // The dialog's title; the button's text when omitted.
  title?: string;
  description?: string;
  variant?: "primary" | "secondary" | "ghost" | "destructive";
  size?: "sm" | "md" | "lg";
  icon?: IconKey;
  width?: number;
  container?: "dialog" | "drawer";
  children: ReactNode;
}) {
  const [isOpen, setOpen] = useState(false);
  // A new form each time it opens: nothing left over from the last entry.
  const [round, setRound] = useState(0);
  const toast = useToast();
  const isPhone = useMediaQuery(PHONE, false);
  const heading = title ?? label;

  const open = () => {
    setRound((value) => value + 1);
    setOpen(true);
  };
  const done = useCallback(
    (message: string) => {
      setOpen(false);
      toast({ body: message });
    },
    [toast],
  );
  const close = useCallback(() => setOpen(false), []);
  const body = useMemo(
    () => (
      <FormDoneContext.Provider value={done}>
        <FormCloseContext.Provider value={close}>
          <VStack key={round} gap={4}>
            {children}
          </VStack>
        </FormCloseContext.Provider>
      </FormDoneContext.Provider>
    ),
    [children, done, close, round],
  );

  return (
    <>
      <Button
        label={label}
        variant={variant}
        size={size}
        icon={icon ? <Icon icon={ICONS[icon]} /> : undefined}
        onClick={open}>
        {shown}
      </Button>
      {isPhone ? (
        <BottomSheet isOpen={isOpen} onOpenChange={setOpen} label={heading} purpose="form" height="hug" padding={4}>
          <VStack gap={4}>
            <VStack gap={1}>
              <Heading level={3} accessibilityLevel={2}>
                {heading}
              </Heading>
              {description ? <Text color="secondary">{description}</Text> : null}
            </VStack>
            {isOpen ? body : null}
          </VStack>
        </BottomSheet>
      ) : container === "drawer" ? (
        <Drawer isOpen={isOpen} onOpenChange={setOpen} label={heading} purpose="form" width={600} padding={5}>
          <Layout
            header={<DrawerHeader title={heading} subtitle={description} onOpenChange={setOpen} />}
            content={<LayoutContent>{isOpen ? body : null}</LayoutContent>}
          />
        </Drawer>
      ) : (
        <Dialog isOpen={isOpen} onOpenChange={setOpen} purpose="form" width={width}>
          <Layout
            height="auto"
            header={<DialogHeader title={heading} subtitle={description} onOpenChange={setOpen} />}
            content={<LayoutContent>{isOpen ? body : null}</LayoutContent>}
          />
        </Dialog>
      )}
    </>
  );
}
