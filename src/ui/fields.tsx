"use client";

import { Children, Fragment, createContext, useActionState, useContext, useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Divider } from "@astryxdesign/core/Divider";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading, Text } from "@astryxdesign/core/Text";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { DateInput } from "@astryxdesign/core/DateInput";
import { useAnnounce } from "@astryxdesign/core/hooks";
import { Selector } from "@astryxdesign/core/Selector";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { usePreferences } from "@/i18n/client";
import { ActionDialog, useFormClose, useFormDone } from "./action-dialog";
import type { FormState } from "./form-state";

// Form fields for server-action forms. Each field keeps its own value and posts
// it under `name`, so a form is written as a list of fields and nothing else.

export function TextField(props: {
  name: string;
  label: string;
  type?: "text" | "password" | "email" | "tel";
  defaultValue?: string | null;
  required?: boolean;
  hint?: string;
  inputMode?: "numeric" | "decimal";
  autoComplete?: string;
  autoFocus?: boolean;
  // Controlled use, when the form computes something from the value (invoice totals).
  value?: string;
  onChange?: (value: string) => void;
  // The label is still read out; a column header shows it instead (invoice lines).
  labelHidden?: boolean;
  placeholder?: string;
}) {
  const [own, setOwn] = useState(props.defaultValue ?? "");
  const value = props.value ?? own;
  return (
    <TextInput
      label={props.label}
      isLabelHidden={props.labelHidden}
      placeholder={props.placeholder}
      htmlName={props.name}
      type={props.type ?? "text"}
      value={value}
      onChange={(next) => {
        setOwn(next);
        props.onChange?.(next);
      }}
      description={props.hint}
      isRequired={props.required}
      inputMode={props.inputMode}
      autoComplete={props.autoComplete}
      hasAutoFocus={props.autoFocus}
      width="100%"
    />
  );
}

export function AreaField(props: {
  name: string;
  label: string;
  defaultValue?: string | null;
  rows?: number;
  hint?: string;
  required?: boolean;
  // When the section title already names the field. Hides the hint too: use only without one.
  labelHidden?: boolean;
}) {
  const [value, setValue] = useState(props.defaultValue ?? "");
  return (
    <TextArea
      label={props.label}
      isLabelHidden={props.labelHidden}
      htmlName={props.name}
      value={value}
      onChange={setValue}
      rows={props.rows ?? 3}
      description={props.hint}
      isRequired={props.required}
      width="100%"
    />
  );
}

export type Option = { value: string; label: string };

// A choice from a list. Pass `value` and `onChange` when another field depends on it.
export function SelectField(props: {
  name: string;
  label: string;
  options: Option[];
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const { t } = usePreferences();
  const [own, setOwn] = useState(props.defaultValue ?? "");
  const value = props.value ?? own;
  return (
    <Selector
      label={props.label}
      htmlName={props.name}
      options={props.options}
      value={value || undefined}
      onChange={(next) => {
        setOwn(next ?? "");
        props.onChange?.(next ?? "");
      }}
      placeholder={props.placeholder ?? t("ui.choose")}
      description={props.hint}
      isRequired={props.required}
      isDisabled={props.disabled}
      hasSearch={props.options.length > 8}
      width="100%"
    />
  );
}

type DateValue = ComponentProps<typeof DateInput>["value"];

// A calendar day. Posts YYYY-MM-DD, or nothing when empty.
// `min` is the earliest day that can be chosen (YYYY-MM-DD).
export function DateField(props: { name: string; label: string; defaultValue?: string; hint?: string; min?: string; required?: boolean }) {
  const [value, setValue] = useState<DateValue>(props.defaultValue as DateValue);
  return (
    <>
      <DateInput
        label={props.label}
        value={value}
        onChange={setValue}
        description={props.hint}
        min={props.min as DateValue}
        isRequired={props.required}
        format="date"
        weekStartsOn="mon"
        hasClear
        width="100%"
      />
      <input type="hidden" name={props.name} value={value ?? ""} />
    </>
  );
}

// A yes/no choice. Posts "on" when ticked, nothing otherwise.
export function CheckField(props: { name: string; label: string; defaultChecked?: boolean; hint?: string }) {
  const [checked, setChecked] = useState(props.defaultChecked ?? false);
  return (
    <CheckboxInput label={props.label} description={props.hint} value={checked} onChange={setChecked} htmlName={props.name} />
  );
}

// `wide` fills the form's width (sign-in card); otherwise the button keeps its own.
export function SubmitButton({
  label,
  shown,
  variant = "primary",
  wide,
  size = "md",
}: {
  label: string;
  // A shorter text to show when the label names the record ("Move Delivery up" shown as "Up").
  shown?: string;
  variant?: "primary" | "secondary" | "ghost" | "destructive";
  wide?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const { pending } = useFormStatus();
  const inFooter = useContext(FooterContext);
  const inDialog = useFormClose() !== null;
  const button = (
    <Button type="submit" label={label} variant={variant} size={size} isLoading={pending}>
      {shown}
    </Button>
  );
  if (wide || inFooter) return button;
  // The main button of a form in a dialog gets the dialog's footer: Cancel, then
  // the action. A small row button ("Up", "Remove") stays where it is.
  if (inDialog && !shown && size !== "sm") return <FormActions>{button}</FormActions>;
  return <HStack>{button}</HStack>;
}

// ───────────── Form layout ─────────────
//
// Every form reads the same way (docs/REDESIGN_STRATEGY.md §3.4):
// - fields grouped in sections: on a wide form the section's title and a line
//   of help sit on the left, its fields on the right; narrow forms (a dialog, a
//   drawer, a phone) stack them. The switch follows the form's own width;
// - inside a section, short fields pair up in two columns (FieldGrid);
// - one footer: an optional note on the left, then Cancel, then the main action.

const FooterContext = createContext(false);

// The card a page-level form sits in: reading width, roomy padding.
export function FormCard({ children, label, width = 960 }: { children: ReactNode; label?: string; width?: number }) {
  return (
    <Card maxWidth={width} padding={6} role={label ? "region" : undefined} aria-label={label}>
      {children}
    </Card>
  );
}

// Sections separated by a hairline. Empty children (a section a role cannot see) are skipped.
export function FormSections({ children }: { children: ReactNode }) {
  const sections = Children.toArray(children).filter(Boolean);
  return (
    <VStack gap={6}>
      {sections.map((section, index) => (
        <Fragment key={index}>
          {index > 0 ? <Divider /> : null}
          {section}
        </Fragment>
      ))}
    </VStack>
  );
}

export function FormSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <VStack gap={0} className="@container">
      <Grid gap={4} className="@2xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] @2xl:gap-8">
        <VStack gap={1}>
          <Heading level={3} accessibilityLevel={2}>
            {title}
          </Heading>
          {description ? (
            <Text type="supporting" color="secondary">
              {description}
            </Text>
          ) : null}
        </VStack>
        <VStack gap={4}>{children}</VStack>
      </Grid>
    </VStack>
  );
}

// Short fields side by side, two per row where there is room.
export function FieldGrid({ children, columns = 2 }: { children: ReactNode; columns?: 2 | 3 | 4 }) {
  return (
    <Grid columns={{ minWidth: columns > 2 ? 160 : 220, max: columns, repeat: "fit" }} gap={4}>
      {children}
    </Grid>
  );
}

// The foot of a form. In a dialog: Cancel closes it, the action comes last.
// On a page: a hairline above, the note on the left, Cancel back to `cancelHref`.
export function FormActions({ children, note, cancelHref }: { children: ReactNode; note?: string; cancelHref?: string }) {
  const { t } = usePreferences();
  const close = useFormClose();
  const cancel = close ? (
    <Button label={t("common.cancel")} variant="secondary" onClick={close} />
  ) : cancelHref ? (
    <Button label={t("common.cancel")} variant="secondary" href={cancelHref} />
  ) : null;
  const actions = (
    <HStack gap={2} hAlign="end" vAlign="center" wrap="wrap" className="max-sm:w-full max-sm:*:flex-1">
      {cancel}
      {children}
    </HStack>
  );
  return (
    <FooterContext.Provider value={true}>
      {close ? (
        <VStack gap={2} className="pt-2">
          {note ? (
            <Text type="supporting" color="secondary">
              {note}
            </Text>
          ) : null}
          {actions}
        </VStack>
      ) : (
        <VStack gap={4}>
          <Divider />
          <HStack hAlign="between" vAlign="center" gap={4} wrap="wrap">
            {note ? (
              <Text type="supporting" color="secondary" className="min-w-48 flex-1">
                {note}
              </Text>
            ) : (
              <HStack gap={0}>{null}</HStack>
            )}
            {actions}
          </HStack>
        </VStack>
      )}
    </FooterContext.Provider>
  );
}

// The answer of the last submission: what to fix, or what was done.
export function FormMessages({ state }: { state: FormState }) {
  // A problem interrupts (role alert); a confirmation is read out politely.
  const announce = useAnnounce();
  const { t } = usePreferences();
  // Inside a dialog, a saved form closes it; the confirmation shows over the
  // page. A one-time link keeps the dialog open: the person still has to copy it.
  const done = useFormDone();
  const closes = done !== null && !state?.link;
  const ok = state?.ok;
  useEffect(() => {
    if (!ok) return;
    if (closes) done(ok);
    else announce(ok);
  }, [ok, announce, state, closes, done]);
  if (!state?.error && !state?.ok && !state?.link) return null;
  if (closes && !state.error) return null;
  return (
    <VStack gap={2}>
      {state.error ? <Banner status="error" title={state.error} role="alert" /> : null}
      {state.ok ? <Banner status="success" title={state.ok} /> : null}
      {state.link ? (
        <TextInput label={t("ui.oneTimeLink")} value={state.link} isReadOnly description={t("ui.oneTimeLinkHint")} width="100%" />
      ) : null}
    </VStack>
  );
}

// Changes each time a submission succeeds. Used as `key` on a group of fields
// so they start empty again for the next entry.
export function useResetKey(state: FormState): number {
  const [seen, setSeen] = useState(state);
  const [key, setKey] = useState(0);
  if (state !== seen) {
    setSeen(state);
    if (state?.ok) setKey(key + 1);
  }
  return key;
}

// A form that is one button: the action needs nothing but the click.
export function ButtonForm({
  action,
  label,
  shown,
  variant = "secondary",
  size = "md",
}: {
  action: () => Promise<FormState>;
  label: string;
  shown?: string;
  variant?: "primary" | "secondary" | "ghost" | "destructive";
  // "lg": the main action of a screen, easy to hit with a thumb.
  size?: "sm" | "md" | "lg";
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction}>
      <VStack gap={2}>
        <FormMessages state={state} />
        <SubmitButton label={label} shown={shown} variant={variant} size={size} />
      </VStack>
    </form>
  );
}

// An action that cannot be taken back with one click (archive, remove, mark
// as paid): the button opens a short dialog that says what will happen, and
// only its button does it. The first button is never red; the confirming one
// is, when the action removes or ends something.
export function ConfirmAction({
  action,
  label,
  shown,
  title,
  description,
  confirm,
  tone = "destructive",
  variant = "secondary",
  size = "md",
}: {
  action: () => Promise<FormState>;
  // The opening button's accessible text; name the record ("Archive Otis").
  label: string;
  // A shorter visible text for the opening button ("Archive").
  shown?: string;
  title?: string;
  // What happens, in one sentence.
  description: string;
  // The confirming button's text, naming the result ("Archive the supplier").
  confirm: string;
  tone?: "destructive" | "primary";
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md" | "lg";
}) {
  return (
    <ActionDialog label={label} shown={shown} title={title ?? label} description={description} variant={variant} size={size} width={440}>
      <ButtonForm action={action} label={confirm} variant={tone} />
    </ActionDialog>
  );
}
