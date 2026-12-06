"use client";

import { useActionState, useEffect, useState, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { DateInput } from "@astryxdesign/core/DateInput";
import { useAnnounce } from "@astryxdesign/core/hooks";
import { Selector } from "@astryxdesign/core/Selector";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useFormDone } from "./action-dialog";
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
}) {
  const [value, setValue] = useState(props.defaultValue ?? "");
  return (
    <TextInput
      label={props.label}
      htmlName={props.name}
      type={props.type ?? "text"}
      value={value}
      onChange={setValue}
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
}) {
  const [value, setValue] = useState(props.defaultValue ?? "");
  return (
    <TextArea
      label={props.label}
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
      placeholder={props.placeholder ?? "Choose…"}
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
  const button = (
    <Button type="submit" label={label} variant={variant} size={size} isLoading={pending}>
      {shown}
    </Button>
  );
  return wide ? button : <HStack>{button}</HStack>;
}

// The answer of the last submission: what to fix, or what was done.
export function FormMessages({ state }: { state: FormState }) {
  // A problem interrupts (role alert); a confirmation is read out politely.
  const announce = useAnnounce();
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
        <TextInput label="One-time link" value={state.link} isReadOnly description="Copy it and send it to the person." width="100%" />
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
