"use client";

import Image from "next/image";
import { useActionState } from "react";
import type { FormAction } from "@/ui/form-state";
import css from "./site.module.css";

type Labels = {
  name: string;
  namePlaceholder: string;
  email: string;
  emailPlaceholder: string;
  service: string;
  services: { value: string; label: string }[];
  floors: string;
  notes: string;
  notesPlaceholder: string;
  note: string;
  send: string;
  sending: string;
};

// The quote request of the website. Sent to the server action, which tells the
// staff; the answer (thanks, or what to fix) shows under the button.
export function QuoteForm({ action, labels }: { action: FormAction; labels: Labels }) {
  const [state, submit, pending] = useActionState(action, undefined);
  return (
    <form action={submit} className={css.form}>
      <fieldset className={css.row}>
        <label className={css.field}>
          <span className={css.label}>{labels.name}</span>
          <input name="name" required minLength={2} maxLength={120} autoComplete="name" placeholder={labels.namePlaceholder} className={css.control} />
        </label>
        <label className={css.field}>
          <span className={css.label}>{labels.email}</span>
          <span className={css.withIcon}>
            <Image src="/site/mail.svg" alt="" width={16} height={16} className={css.inputIcon} />
            <input
              name="email"
              type="email"
              required
              maxLength={200}
              autoComplete="email"
              placeholder={labels.emailPlaceholder}
              className={css.control}
            />
          </span>
        </label>
      </fieldset>
      <fieldset className={css.row}>
        <label className={css.field}>
          <span className={css.label}>{labels.service}</span>
          <select name="service" required defaultValue={labels.services[0]?.value} className={css.select}>
            {labels.services.map((service) => (
              <option key={service.value} value={service.value}>
                {service.label}
              </option>
            ))}
          </select>
        </label>
        <label className={css.field}>
          <span className={css.label}>{labels.floors}</span>
          <input name="floors" type="number" min={1} max={200} step={1} inputMode="numeric" placeholder="8" className={css.control} />
        </label>
      </fieldset>
      <label className={css.field}>
        <span className={css.label}>{labels.notes}</span>
        <textarea name="notes" maxLength={2000} rows={3} placeholder={labels.notesPlaceholder} className={css.textarea} />
      </label>
      {/* Left empty by people; robots fill it and their request is dropped. */}
      <label className={css.trap} aria-hidden="true">
        Company
        <input name="company" tabIndex={-1} autoComplete="off" />
      </label>
      <footer className={css.formFoot}>
        <p className={css.formNote}>{labels.note}</p>
        <button type="submit" className={css.primary} disabled={pending}>
          {pending ? labels.sending : labels.send}
        </button>
        {state?.ok || state?.error ? (
          <p role="status" className={css.message} data-tone={state.error ? "error" : "ok"}>
            {state.error ?? state.ok}
          </p>
        ) : null}
      </footer>
    </form>
  );
}
