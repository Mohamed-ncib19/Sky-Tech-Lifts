// What a form action answers: a problem to fix, a confirmation, or a one-time link.
export type FormState = { error?: string; ok?: string; link?: string } | undefined;
export type FormAction = (previous: FormState, formData: FormData) => Promise<FormState>;
